import json
from flask import Blueprint, jsonify, request
from sqlalchemy.orm import selectinload
from ..extensions import db
from ..models import (
    CustomerServiceRequest,
    Notification,
    Profession,
    ProviderProfile,
    User,
)
from ..services.ai_assistant import run_ai_assistant
from ..services.geo import resolve_location_query, suggest_locations
from ..services.search_engine import match_professions, search_providers
from ..services.security import auth_required, check_rate_limit, get_current_user
from ..services.serializers import serialize_provider_detail

discovery_bp = Blueprint("discovery", __name__, url_prefix="/api")


@discovery_bp.get("/health")
def health():
    return jsonify({"status": "ok", "service": "nearhelp-api", "version": "1.0.0"}), 200


@discovery_bp.get("/professions")
def list_professions():
    lang = request.args.get("lang", "en")
    include_pending = request.args.get("include_pending") == "true"
    parent = request.args.get("category", "").strip()
    q = request.args.get("q", "").strip().lower()

    query = Profession.query.options(
        selectinload(Profession.aliases),
        selectinload(Profession.translations),
        selectinload(Profession.subcategories),
    )
    if not include_pending:
        query = query.filter_by(is_approved=True, status="approved")
    if parent:
        query = query.filter_by(parent_category=parent)

    profs = query.order_by(Profession.is_featured.desc(), Profession.canonical_name.asc()).all()
    if q:
        matched_ids = {p.id for p, _ in match_professions(q, lang=lang)}
        profs = [p for p in profs if p.id in matched_ids or q in p.canonical_name.lower()]

    return jsonify({"professions": [p.to_dict(lang=lang) for p in profs]}), 200


@discovery_bp.get("/locations/suggest")
def location_suggestions():
    q = request.args.get("q", "")
    return jsonify({"locations": suggest_locations(q)}), 200


@discovery_bp.get("/locations/resolve")
def location_resolve():
    q = request.args.get("q", "")
    pin = request.args.get("pin_code", "")
    city = request.args.get("city", "")
    hit = resolve_location_query(query=q, pin_code=pin, city=city)
    if not hit:
        return jsonify({"found": False, "location": None}), 200
    return jsonify({"found": True, "location": hit}), 200


@discovery_bp.get("/search")
def search():
    viewer = get_current_user()
    q = request.args.get("q", "")
    profession_id = request.args.get("profession_id", type=int)
    category = request.args.get("category", "")
    lat = request.args.get("lat", type=float)
    lng = request.args.get("lng", type=float)
    radius_km = request.args.get("radius_km", default=25.0, type=float)
    city = request.args.get("city", "")
    locality = request.args.get("locality", "")
    pin_code = request.args.get("pin_code", "")
    sort_by = request.args.get("sort_by", "relevance")
    provider_type = request.args.get("provider_type", "")
    available_now = request.args.get("available_now") == "true"
    available_today = request.args.get("available_today") == "true"
    verified_only = request.args.get("verified_only") == "true"
    lang = request.args.get("lang", "en")

    # Resolve coordinates from textual city/locality/PIN if lat/lng absent
    if (lat is None or lng is None) and (city or locality or pin_code):
        loc_hit = resolve_location_query(query=locality or city, pin_code=pin_code, city=city)
        if loc_hit:
            lat = loc_hit["lat"]
            lng = loc_hit["lng"]

    payload = search_providers(
        query=q,
        profession_id=profession_id,
        category=category,
        ref_lat=lat,
        ref_lng=lng,
        radius_km=radius_km,
        city=city,
        locality=locality,
        pin_code=pin_code,
        sort_by=sort_by,
        provider_type=provider_type,
        available_now=available_now,
        available_today=available_today,
        verified_only=verified_only,
        lang=lang,
        viewer_user=viewer,
    )
    return jsonify(payload), 200


@discovery_bp.get("/providers/<int:provider_id>")
def get_provider_profile(provider_id: int):
    viewer = get_current_user()
    prov = db.session.get(ProviderProfile, provider_id)
    if not prov or (prov.user and (not prov.user.is_active or prov.user.is_suspended)):
        return jsonify({"error": "Provider not found."}), 404

    lat = request.args.get("lat", type=float)
    lng = request.args.get("lng", type=float)
    lang = request.args.get("lang", "en")
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=viewer, ref_lat=lat, ref_lng=lng, lang=lang)}), 200


@discovery_bp.post("/service-requests")
@auth_required
def create_missing_service_request():
    """Customer 'Request a Service Not Listed' workflow with intelligent demand grouping."""
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    requested_prof = (data.get("requested_profession") or "").strip()
    work_desc = (data.get("work_description") or "").strip()
    city = (data.get("city") or "").strip()
    locality = (data.get("locality") or "").strip()
    pin_code = (data.get("pin_code") or "").strip()
    urgency = data.get("urgency") if data.get("urgency") in ("low", "normal", "high", "emergency") else "normal"
    preferred_availability = (data.get("preferred_availability") or "").strip()
    photos = data.get("photos") if isinstance(data.get("photos"), list) else []

    if len(requested_prof) < 2 or len(work_desc) < 5:
        return jsonify({"error": "Please enter the requested profession and describe the work needed."}), 400

    norm_prof = " ".join(requested_prof.lower().split())
    group_key = f"{norm_prof}::{city.lower() or 'any'}"

    # Check if an approved profession already matches
    matched = match_professions(requested_prof)
    matched_id = matched[0][0].id if matched and matched[0][1] >= 0.85 else None

    # Check existing group demand
    existing_count = CustomerServiceRequest.query.filter_by(normalized_profession=norm_prof).count()
    is_group = existing_count >= 1 or bool(data.get("is_group_request", False))

    req_obj = CustomerServiceRequest(
        customer_user_id=user.id,
        requested_profession=requested_prof[:160],
        normalized_profession=norm_prof[:160],
        matched_profession_id=matched_id,
        work_description=work_desc,
        city=city[:120],
        locality=locality[:160],
        pin_code=pin_code[:20],
        urgency=urgency,
        preferred_availability=preferred_availability[:160],
        photos_json=json.dumps(photos[:5]),
        group_key=group_key[:180],
        is_group_request=is_group,
        status="grouped" if is_group else "open",
    )
    db.session.add(req_obj)

    # Notify admins about new missing-service demand
    admins = User.query.filter_by(role="admin", is_active=True).all()
    for adm in admins:
        db.session.add(
            Notification(
                user_id=adm.id,
                title=f"Service Demand: {requested_prof}",
                body=f"Customer in {locality or city or 'your platform'} requested '{requested_prof}'. Total requests: {existing_count + 1}.",
                category="admin_demand",
                link_url="/admin",
            )
        )
    db.session.commit()

    return jsonify(
        {
            "request": req_obj.to_dict(),
            "demand_count": existing_count + 1,
            "message": "Your request has been saved. We will notify you as soon as a qualified provider joins or the category is published—without making unverified promises.",
        }
    ), 201


@discovery_bp.get("/service-requests")
@auth_required
def list_my_service_requests():
    user = get_current_user()
    if user.role == "admin":
        reqs = CustomerServiceRequest.query.order_by(CustomerServiceRequest.created_at.desc()).all()
    else:
        reqs = CustomerServiceRequest.query.filter_by(customer_user_id=user.id).order_by(CustomerServiceRequest.created_at.desc()).all()
    return jsonify({"requests": [r.to_dict() for r in reqs]}), 200


@discovery_bp.post("/ai/assistant")
@auth_required
def ai_assistant():
    """Auth-gated NearHelp AI Assistant (never exposed to unauthenticated visitors)."""
    if not check_rate_limit("ai", limit=25, window_seconds=60):
        return jsonify({"error": "AI rate limit reached. Please wait a moment."}), 429

    user = get_current_user()
    data = request.get_json(silent=True) or {}
    message = data.get("message", "")
    lat = data.get("lat")
    lng = data.get("lng")
    city = data.get("city", "")
    lang = data.get("lang", user.preferred_language or "en")

    if (lat is None or lng is None) and user.customer_profile:
        lat = user.customer_profile.latitude
        lng = user.customer_profile.longitude
        city = city or user.customer_profile.city

    result = run_ai_assistant(message=message, user=user, ref_lat=lat, ref_lng=lng, city=city, lang=lang)
    return jsonify(result), 200

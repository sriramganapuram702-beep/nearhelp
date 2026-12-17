import json
from flask import Blueprint, jsonify, request
from ..extensions import db
from ..models import (
    AvailabilitySchedule,
    Booking,
    CustomProfessionSubmission,
    Notification,
    Profession,
    ProfessionAlias,
    ProviderLocation,
    ProviderPortfolio,
    ProviderProfile,
    ProviderServiceListing,
    ProviderSkill,
    Subscription,
    User,
    VerificationRecord,
)
from ..services.geo import resolve_location_query, sanitize_slug
from ..services.search_engine import match_professions
from ..services.security import auth_required, get_current_user, record_audit
from ..services.serializers import serialize_provider_detail
from .auth import _compute_user_works_payload

provider_bp = Blueprint("provider", __name__, url_prefix="/api/provider")


def _ensure_provider_profile(user: User) -> ProviderProfile:
    if user.role == "customer":
        user.role = "provider"
    prov = user.provider_profile
    if not prov:
        prov = ProviderProfile(
            user_id=user.id,
            display_name=user.full_name or user.email.split("@")[0].title(),
            provider_type="individual",
            is_demo=False,
        )
        db.session.add(prov)
        db.session.flush()
    return prov


@provider_bp.get("/dashboard")
@auth_required
def provider_dashboard():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    db.session.commit()

    works_payload = _compute_user_works_payload(user)
    submissions = CustomProfessionSubmission.query.filter_by(submitted_by_user_id=user.id).order_by(CustomProfessionSubmission.created_at.desc()).all()
    bookings = Booking.query.filter_by(provider_id=prov.id).order_by(Booking.created_at.desc()).all()

    return jsonify(
        {
            "provider": serialize_provider_detail(prov, viewer_user=user),
            "works_summary": works_payload,
            "bookings": [b.to_dict() for b in bookings],
            "custom_profession_submissions": [s.to_dict() for s in submissions],
        }
    ), 200


@provider_bp.put("/profile")
@auth_required
def update_provider_profile():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}

    if data.get("display_name"):
        prov.display_name = data["display_name"].strip()[:160]
        user.full_name = prov.display_name
    if "business_name" in data:
        prov.business_name = (data["business_name"] or "").strip()[:180] or None
    if data.get("provider_type") in ("individual", "business"):
        prov.provider_type = data["provider_type"]
    if "bio" in data:
        prov.bio = (data["bio"] or "").strip()
    if "experience_years" in data and data["experience_years"] is not None:
        prov.experience_years = max(0.0, float(data["experience_years"]))
    if "experience_details" in data:
        prov.experience_details = (data["experience_details"] or "").strip()
    if data.get("phone"):
        user.phone = data["phone"].strip()[:32]
    if data.get("phone_public_mode") in ("public", "booking_only", "hidden"):
        prov.phone_public_mode = data["phone_public_mode"]
        user.consent_phone_share = data["phone_public_mode"] == "public"
    if "whatsapp_enabled" in data:
        prov.whatsapp_enabled = bool(data["whatsapp_enabled"])
    if "whatsapp_number" in data:
        prov.whatsapp_number = (data["whatsapp_number"] or "").strip()[:32] or None
    if data.get("availability_status") in ("available_now", "available_today", "busy", "offline"):
        prov.availability_status = data["availability_status"]
        prov.is_available_now = data["availability_status"] == "available_now"
    if "is_available_now" in data:
        prov.is_available_now = bool(data["is_available_now"])
        if prov.is_available_now:
            prov.availability_status = "available_now"
    if isinstance(data.get("languages"), list):
        prov.languages_json = json.dumps([str(x).strip() for x in data["languages"] if str(x).strip()])
    if isinstance(data.get("working_hours"), dict):
        prov.working_hours_json = json.dumps(data["working_hours"])
    if isinstance(data.get("service_modes"), dict):
        sm = data["service_modes"]
        prov.service_mode_shop = bool(sm.get("shop", prov.service_mode_shop))
        prov.service_mode_visit = bool(sm.get("visit_customer", prov.service_mode_visit))
        prov.service_mode_own_premises = bool(sm.get("own_premises", prov.service_mode_own_premises))
        prov.service_mode_remote = bool(sm.get("remote_online", prov.service_mode_remote))

    if isinstance(data.get("skills"), list):
        ProviderSkill.query.filter_by(provider_id=prov.id).delete()
        seen_sk = set()
        for sk in data["skills"]:
            clean = str(sk).strip()
            if clean and clean.lower() not in seen_sk:
                seen_sk.add(clean.lower())
                db.session.add(ProviderSkill(provider_id=prov.id, skill_name=clean[:120]))

    if isinstance(data.get("schedules"), list):
        AvailabilitySchedule.query.filter_by(provider_id=prov.id).delete()
        for item in data["schedules"]:
            db.session.add(
                AvailabilitySchedule(
                    provider_id=prov.id,
                    day_of_week=int(item.get("day_of_week", 0)),
                    start_time=str(item.get("start_time", "09:00"))[:10],
                    end_time=str(item.get("end_time", "19:00"))[:10],
                    is_available=bool(item.get("is_available", True)),
                )
            )

    record_audit(user.id, "provider_profile_updated", "provider", prov.id)
    db.session.commit()
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=user)}), 200


@provider_bp.post("/services")
@auth_required
def add_provider_service_or_custom_profession():
    """
    Allows a provider to register for an existing profession OR enter a custom profession not listed.
    Prevents duplicate categories via case/alias normalization and creates a pending submission for admin review.
    """
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}

    profession_id = data.get("profession_id")
    custom_profession_name = (data.get("custom_profession_name") or "").strip()
    parent_category = (data.get("parent_category") or "General Services").strip()
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    starting_price = data.get("starting_price")
    price_unit = data.get("price_unit") if data.get("price_unit") in ("per_visit", "per_hour", "fixed", "quote_only") else "per_visit"
    warranty_terms = (data.get("warranty_terms") or "").strip() or None
    is_emergency = bool(data.get("is_emergency_supported", False))
    skills = data.get("skills") if isinstance(data.get("skills"), list) else []
    synonyms = data.get("synonyms") if isinstance(data.get("synonyms"), list) else []

    prof = None
    submission = None

    if profession_id:
        prof = db.session.get(Profession, int(profession_id))
        if not prof:
            return jsonify({"error": "Selected profession not found."}), 404
    elif custom_profession_name:
        normalized = " ".join(custom_profession_name.lower().split())
        # Check exact canonical or alias match to prevent capitalization/spelling duplicates
        existing = Profession.query.filter(db.func.lower(Profession.canonical_name) == normalized).first()
        if not existing:
            alias_hit = ProfessionAlias.query.filter(db.func.lower(ProfessionAlias.alias) == normalized).first()
            if alias_hit:
                existing = db.session.get(Profession, alias_hit.profession_id)
        if not existing:
            fuzzy_hits = match_professions(custom_profession_name)
            if fuzzy_hits and fuzzy_hits[0][1] >= 0.92:
                existing = fuzzy_hits[0][0]

        if existing and existing.is_approved:
            prof = existing
        else:
            # Create pending profession entry + admin review submission
            if not existing:
                slug_base = sanitize_slug(custom_profession_name)
                slug = slug_base
                counter = 1
                while Profession.query.filter_by(slug=slug).first():
                    counter += 1
                    slug = f"{slug_base}-{counter}"
                prof = Profession(
                    slug=slug,
                    canonical_name=custom_profession_name[:160],
                    parent_category=parent_category[:120],
                    description=description or f"Custom profession submitted by {prov.display_name}",
                    is_approved=False,
                    status="pending",
                    created_by_user_id=user.id,
                )
                db.session.add(prof)
                db.session.flush()
            else:
                prof = existing

            submission = CustomProfessionSubmission(
                submitted_by_user_id=user.id,
                provider_profile_id=prov.id,
                proposed_name=custom_profession_name[:160],
                normalized_name=normalized[:160],
                parent_category=parent_category[:120],
                description=description,
                skills_json=json.dumps([str(s).strip() for s in skills if str(s).strip()]),
                synonyms_json=json.dumps([str(s).strip() for s in synonyms if str(s).strip()]),
                status="pending",
                target_profession_id=prof.id,
            )
            db.session.add(submission)

            # Notify admins
            for adm in User.query.filter_by(role="admin", is_active=True).all():
                db.session.add(
                    Notification(
                        user_id=adm.id,
                        title=f"New Custom Profession: {custom_profession_name}",
                        body=f"{prov.display_name} submitted '{custom_profession_name}' under {parent_category} for approval.",
                        category="admin_category",
                        link_url="/admin",
                    )
                )
    else:
        return jsonify({"error": "Select an existing profession or enter a custom profession name."}), 400

    listing = ProviderServiceListing(
        provider_id=prov.id,
        profession_id=prof.id,
        title=title or f"{prof.canonical_name} Service",
        description=description or prov.bio or f"Professional {prof.canonical_name} service.",
        starting_price=float(starting_price) if starting_price not in (None, "") else None,
        price_unit=price_unit,
        warranty_terms=warranty_terms,
        is_emergency_supported=is_emergency,
        is_active=True,
    )
    db.session.add(listing)

    # Also attach any new skills
    existing_skills = {s.skill_name.lower() for s in prov.skills}
    for sk in skills:
        clean = str(sk).strip()
        if clean and clean.lower() not in existing_skills:
            existing_skills.add(clean.lower())
            db.session.add(ProviderSkill(provider_id=prov.id, skill_name=clean[:120]))

    record_audit(user.id, "provider_service_added", "provider_service", prov.id, {"profession": prof.canonical_name})
    db.session.commit()

    return jsonify(
        {
            "profession": prof.to_dict(),
            "custom_submission": submission.to_dict() if submission else None,
            "provider": serialize_provider_detail(prov, viewer_user=user),
        }
    ), 201


@provider_bp.delete("/services/<int:listing_id>")
@auth_required
def delete_provider_service(listing_id: int):
    user = get_current_user()
    if not user.provider_profile:
        return jsonify({"error": "Provider profile not found."}), 404
    listing = ProviderServiceListing.query.filter_by(id=listing_id, provider_id=user.provider_profile.id).first()
    if not listing:
        return jsonify({"error": "Service listing not found."}), 404
    db.session.delete(listing)
    db.session.commit()
    return jsonify({"message": "Service listing removed."}), 200


@provider_bp.post("/locations")
@auth_required
def upsert_provider_location():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}

    city = (data.get("city") or "").strip()
    town = (data.get("town") or city).strip()
    locality = (data.get("locality") or "").strip()
    pin_code = (data.get("pin_code") or "").strip()
    lat = data.get("latitude")
    lng = data.get("longitude")
    if (lat is None or lng is None) and (city or locality or pin_code):
        hit = resolve_location_query(locality or city, pin_code=pin_code, city=city)
        if hit:
            lat = hit["lat"]
            lng = hit["lng"]
            city = city or hit["city"]
            locality = locality or hit["locality"]
            pin_code = pin_code or hit["pin_code"]

    if lat is None or lng is None:
        lat, lng = 17.4483, 78.3915

    is_primary = bool(data.get("is_primary", len(prov.locations) == 0))
    if is_primary:
        for existing in prov.locations:
            existing.is_primary = False

    loc = ProviderLocation(
        provider_id=prov.id,
        city=city or "Hyderabad",
        town=town or city or "Hyderabad",
        locality=locality or "Central",
        pin_code=pin_code,
        latitude=float(lat),
        longitude=float(lng),
        coverage_radius_km=float(data.get("coverage_radius_km") or 10.0),
        public_area_label=(data.get("public_area_label") or f"{locality or 'Local Area'}, {city or 'City'}")[:200],
        private_address=(data.get("private_address") or "").strip()[:300] or None,
        is_primary=is_primary,
    )
    db.session.add(loc)
    db.session.commit()
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=user)}), 201


@provider_bp.post("/portfolio")
@auth_required
def add_portfolio_item():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    image_url = (data.get("image_url") or "").strip()
    if not title or not image_url:
        return jsonify({"error": "Title and image are required."}), 400
    item = ProviderPortfolio(
        provider_id=prov.id,
        title=title[:160],
        description=(data.get("description") or "").strip(),
        image_url=image_url,
    )
    db.session.add(item)
    db.session.commit()
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=user)}), 201


@provider_bp.post("/verifications")
@auth_required
def submit_verification_credential():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}
    cred_title = (data.get("credential_title") or "").strip()
    doc_type = (data.get("document_type") or "trade_certificate").strip()
    issuer = (data.get("issuer") or "").strip()
    if not cred_title:
        return jsonify({"error": "Credential title is required."}), 400

    rec = VerificationRecord(
        provider_id=prov.id,
        document_type=doc_type[:64],
        credential_title=cred_title[:180],
        issuer=issuer[:160],
        document_url=(data.get("document_url") or "").strip() or None,
        status="pending",
    )
    prov.verification_status = "pending"
    db.session.add(rec)
    for adm in User.query.filter_by(role="admin", is_active=True).all():
        db.session.add(
            Notification(
                user_id=adm.id,
                title=f"Verification Request: {prov.display_name}",
                body=f"Submitted '{cred_title}' ({doc_type}) for verification.",
                category="admin_verification",
                link_url="/admin",
            )
        )
    db.session.commit()
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=user)}), 201


@provider_bp.put("/subscription")
@auth_required
def update_subscription_plan():
    user = get_current_user()
    prov = _ensure_provider_profile(user)
    data = request.get_json(silent=True) or {}
    plan = data.get("plan_name", "free")
    prices = {"free": 0.0, "pro": 299.0, "business": 799.0}
    if plan not in prices:
        return jsonify({"error": "Invalid plan."}), 400
    prov.subscription_tier = plan
    db.session.add(Subscription(provider_id=prov.id, plan_name=plan, price_monthly=prices[plan], status="active"))
    record_audit(user.id, "subscription_updated", "provider", prov.id, {"plan": plan})
    db.session.commit()
    return jsonify({"provider": serialize_provider_detail(prov, viewer_user=user)}), 200

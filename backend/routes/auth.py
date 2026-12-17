import json
import secrets
from datetime import datetime, timezone
from flask import Blueprint, jsonify, make_response, request
from ..extensions import db
from ..models import (
    Booking,
    CustomerProfile,
    Notification,
    Profession,
    ProviderLocation,
    ProviderProfile,
    ProviderServiceListing,
    ProviderSkill,
    SavedProvider,
    User,
    calculate_app_charges,
    utcnow,
)
from ..services.geo import resolve_location_query
from ..services.security import (
    attach_session_cookie,
    auth_required,
    check_rate_limit,
    clear_session_cookie,
    create_user_session,
    get_current_user,
    hash_password,
    issue_email_otp,
    record_audit,
    verify_email_otp,
    verify_password,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
profile_bp = Blueprint("profile", __name__, url_prefix="/api/profile")


def _compute_user_works_payload(user: User) -> dict:
    """Compute works done (for provider) or ordered works (for seeker) with 2% app fee breakdown."""
    if user.role == "provider" and user.provider_profile:
        bookings = (
            Booking.query.filter_by(provider_id=user.provider_profile.id)
            .order_by(Booking.preferred_date.desc(), Booking.created_at.desc())
            .all()
        )
        mode = "provider"
    else:
        bookings = (
            Booking.query.filter_by(customer_user_id=user.id)
            .order_by(Booking.preferred_date.desc(), Booking.created_at.desc())
            .all()
        )
        mode = "seeker"

    works = []
    total_gross = 0.0
    total_app_fee = 0.0
    total_net = 0.0
    completed_count = 0

    for b in bookings:
        effective = b.final_price if b.final_price is not None else b.quoted_price
        charges = calculate_app_charges(effective, b.app_fee_percent or 2.0)
        if b.status == "completed":
            completed_count += 1
        if effective is not None and b.status not in ("cancelled", "rejected"):
            total_gross += charges["gross_price"]
            total_app_fee += charges["app_fee_amount"]
            total_net += charges["net_provider_amount"]

        works.append(
            {
                "id": b.id,
                "booking_code": b.booking_code,
                "service_title": b.service_title,
                "work_description": b.work_description,
                "date": b.preferred_date,
                "time": b.preferred_time,
                "completed_date": b.completed_at.strftime("%Y-%m-%d") if b.completed_at else None,
                "status": b.status,
                "counterparty_name": b.customer.full_name if mode == "provider" and b.customer else (b.provider.display_name if b.provider else "Provider"),
                "location": b.service_location_text,
                "gross_price": charges["gross_price"],
                "app_fee_percent": charges["app_fee_percent"],
                "app_fee_deducted": charges["app_fee_amount"],
                "net_amount": charges["net_provider_amount"],
            }
        )

    return {
        "mode": mode,
        "total_works_count": len(works),
        "completed_works_count": completed_count,
        "total_gross_amount": round(total_gross, 2),
        "total_app_charges_deducted": round(total_app_fee, 2),
        "total_net_amount": round(total_net, 2),
        "app_fee_percent": 2.0,
        "works": works,
    }


def _serialize_user_session(user: User) -> dict:
    cust_prof = user.customer_profile.to_dict() if user.customer_profile else None
    prov = user.provider_profile
    prov_summary = None
    if prov:
        primary_loc = next((l for l in prov.locations if l.is_primary), prov.locations[0] if prov.locations else None)
        prov_summary = {
            "id": prov.id,
            "display_name": prov.display_name,
            "business_name": prov.business_name,
            "provider_type": prov.provider_type,
            "bio": prov.bio,
            "experience_years": prov.experience_years,
            "experience_details": prov.experience_details,
            "experience_verification_level": prov.experience_verification_level,
            "phone_public_mode": prov.phone_public_mode,
            "whatsapp_enabled": prov.whatsapp_enabled,
            "availability_status": prov.availability_status,
            "is_available_now": prov.is_available_now,
            "verification_status": prov.verification_status,
            "subscription_tier": prov.subscription_tier,
            "avg_rating": prov.avg_rating,
            "total_reviews": prov.total_reviews,
            "completed_bookings_count": prov.completed_bookings_count,
            "city": primary_loc.city if primary_loc else "",
            "locality": primary_loc.locality if primary_loc else "",
            "pin_code": primary_loc.pin_code if primary_loc else "",
        }
    unread_count = Notification.query.filter_by(user_id=user.id, is_read=False).count()
    works_summary = _compute_user_works_payload(user)

    return {
        "id": user.id,
        "email": user.email,
        "phone": user.phone,
        "role": user.role,
        "full_name": user.full_name,
        "preferred_language": user.preferred_language,
        "email_verified": user.email_verified,
        "phone_verified": user.phone_verified,
        "onboarding_completed": user.onboarding_completed,
        "referral_code": user.referral_code,
        "consent_phone_share": user.consent_phone_share,
        "is_demo": user.is_demo,
        "unread_notifications": unread_count,
        "customer_profile": cust_prof,
        "provider_profile": prov_summary,
        "works_summary": {
            "mode": works_summary["mode"],
            "total_works_count": works_summary["total_works_count"],
            "completed_works_count": works_summary["completed_works_count"],
            "total_gross_amount": works_summary["total_gross_amount"],
            "total_app_charges_deducted": works_summary["total_app_charges_deducted"],
            "total_net_amount": works_summary["total_net_amount"],
            "app_fee_percent": 2.0,
        },
    }


@auth_bp.post("/request-otp")
def request_otp():
    if not check_rate_limit("otp", limit=10, window_seconds=60):
        return jsonify({"error": "Too many OTP requests. Please wait a minute."}), 429

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    purpose = (data.get("purpose") or "login").strip()
    if "@" not in email or "." not in email.split("@")[-1]:
        return jsonify({"error": "Please provide a valid email address."}), 400

    _, delivery = issue_email_otp(email, purpose=purpose)
    if not delivery.get("sent"):
        return jsonify({"error": delivery.get("error", "Could not send verification email.")}), 500

    resp = {
        "message": f"6-digit verification code sent to {email}.",
        "delivery_mode": delivery.get("mode"),
        "existing_user": User.query.filter_by(email=email).first() is not None,
    }
    if delivery.get("dev_otp"):
        resp["dev_otp_preview"] = delivery["dev_otp"]
    return jsonify(resp), 200


@auth_bp.post("/verify-otp")
def verify_otp_and_signin():
    if not check_rate_limit("verify_otp", limit=20, window_seconds=60):
        return jsonify({"error": "Too many attempts. Please wait a minute."}), 429

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    otp = (data.get("otp") or "").strip()
    purpose = (data.get("purpose") or "login").strip()
    full_name = (data.get("full_name") or "").strip()
    requested_role = (data.get("role") or "customer").strip()
    if requested_role not in ("customer", "provider"):
        requested_role = "customer"

    ok, msg = verify_email_otp(email, otp, purpose=purpose)
    if not ok:
        return jsonify({"error": msg}), 400

    user = User.query.filter_by(email=email).first()
    is_new_user = False
    if not user:
        is_new_user = True
        user = User(
            email=email,
            role=requested_role,
            full_name=full_name or email.split("@")[0].replace(".", " ").title(),
            email_verified=True,
            onboarding_completed=False,  # Strict multi-user isolation: new email starts fresh onboarding!
            referral_code=f"NH{secrets.token_hex(3).upper()}",
            is_demo=False,
        )
        db.session.add(user)
        db.session.flush()
        db.session.add(CustomerProfile(user_id=user.id))
        db.session.add(
            Notification(
                user_id=user.id,
                title="Welcome to NearHelp!",
                body="Complete your profile setup to discover local professionals or list your skills.",
                category="system",
            )
        )
        record_audit(user.id, "user_registered_otp", "user", user.id, {"email": email, "role": requested_role})
        db.session.commit()
    else:
        if user.is_suspended:
            return jsonify({"error": f"Account suspended: {user.suspension_reason or 'Contact support'}"}), 403
        user.email_verified = True
        db.session.commit()

    raw_token = create_user_session(user)
    resp = make_response(
        jsonify(
            {
                "is_new_user": is_new_user,
                "user": _serialize_user_session(user),
                "session_token": raw_token,
            }
        ),
        200,
    )
    return attach_session_cookie(resp, raw_token)


@auth_bp.post("/register")
def register_password():
    if not check_rate_limit("register", limit=15, window_seconds=60):
        return jsonify({"error": "Too many registration attempts."}), 429

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    full_name = (data.get("full_name") or "").strip()
    phone = (data.get("phone") or "").strip()
    role = (data.get("role") or "customer").strip()
    if role not in ("customer", "provider"):
        role = "customer"

    if "@" not in email or len(password) < 6:
        return jsonify({"error": "Valid email and password (min 6 chars) are required."}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists. Please sign in."}), 409

    otp_code = (data.get("otp") or "").strip()
    email_verified = False
    if otp_code:
        ok, msg = verify_email_otp(email, otp_code, purpose="register")
        if not ok:
            return jsonify({"error": msg}), 400
        email_verified = True

    user = User(
        email=email,
        phone=phone or None,
        password_hash=hash_password(password),
        role=role,
        full_name=full_name or email.split("@")[0].title(),
        email_verified=email_verified,
        onboarding_completed=False,
        referral_code=f"NH{secrets.token_hex(3).upper()}",
        consent_phone_share=bool(data.get("consent_phone_share", False)),
        is_demo=False,
    )
    db.session.add(user)
    db.session.flush()
    db.session.add(CustomerProfile(user_id=user.id))
    record_audit(user.id, "user_registered_password", "user", user.id, {"role": role})
    db.session.commit()

    raw_token = create_user_session(user)
    resp = make_response(
        jsonify({"is_new_user": True, "user": _serialize_user_session(user), "session_token": raw_token}),
        201,
    )
    return attach_session_cookie(resp, raw_token)


@auth_bp.post("/login")
def login_password():
    if not check_rate_limit("login", limit=20, window_seconds=60):
        return jsonify({"error": "Too many login attempts. Please try again later."}), 429

    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not verify_password(password, user.password_hash):
        return jsonify({"error": "Invalid email or password."}), 401
    if user.is_suspended:
        return jsonify({"error": f"Account suspended: {user.suspension_reason or 'Contact support'}"}), 403

    raw_token = create_user_session(user)
    record_audit(user.id, "user_login", "user", user.id)
    db.session.commit()

    resp = make_response(
        jsonify({"user": _serialize_user_session(user), "session_token": raw_token}),
        200,
    )
    return attach_session_cookie(resp, raw_token)


@auth_bp.post("/logout")
def logout():
    from flask import g

    user = get_current_user()
    if user and hasattr(g, "current_session") and g.current_session:
        g.current_session.revoked = True
        db.session.commit()
    resp = make_response(jsonify({"message": "Signed out cleanly."}), 200)
    return clear_session_cookie(resp)


@auth_bp.get("/me")
def me():
    user = get_current_user()
    if not user:
        return jsonify({"authenticated": False, "user": None}), 200
    return jsonify({"authenticated": True, "user": _serialize_user_session(user)}), 200


@auth_bp.post("/onboarding")
@auth_required
def complete_onboarding():
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    if data.get("full_name"):
        user.full_name = data["full_name"].strip()[:160]
    if data.get("phone"):
        user.phone = data["phone"].strip()[:32]
    if data.get("preferred_language") in ("en", "te", "hi"):
        user.preferred_language = data["preferred_language"]
    if "consent_phone_share" in data:
        user.consent_phone_share = bool(data["consent_phone_share"])

    role = data.get("role")
    if role in ("customer", "provider") and user.role != "admin":
        user.role = role

    city = (data.get("city") or "").strip()
    locality = (data.get("locality") or "").strip()
    pin_code = (data.get("pin_code") or "").strip()
    lat = data.get("latitude")
    lng = data.get("longitude")
    if (lat is None or lng is None) and (city or locality or pin_code):
        loc_hit = resolve_location_query(locality or city, pin_code=pin_code, city=city)
        if loc_hit:
            lat = loc_hit["lat"]
            lng = loc_hit["lng"]
            city = city or loc_hit["city"]
            locality = locality or loc_hit["locality"]
            pin_code = pin_code or loc_hit["pin_code"]

    cust = user.customer_profile
    if not cust:
        cust = CustomerProfile(user_id=user.id)
        db.session.add(cust)
    cust.city = city or cust.city
    cust.town = city or cust.town
    cust.locality = locality or cust.locality
    cust.pin_code = pin_code or cust.pin_code
    if lat is not None and lng is not None:
        cust.latitude = float(lat)
        cust.longitude = float(lng)
    if data.get("search_radius_km"):
        cust.search_radius_km = float(data["search_radius_km"])

    # If onboarding as provider, create initial ProviderProfile if missing
    if user.role == "provider" and not user.provider_profile:
        prov = ProviderProfile(
            user_id=user.id,
            display_name=(data.get("business_name") or user.full_name or "Local Professional").strip(),
            business_name=(data.get("business_name") or "").strip() or None,
            provider_type=data.get("provider_type") if data.get("provider_type") in ("individual", "business") else "individual",
            bio=(data.get("bio") or "").strip(),
            experience_years=float(data.get("experience_years") or 1.0),
            experience_details=(data.get("experience_details") or "Self-declared field experience").strip(),
            languages_json=json.dumps(data.get("languages") or ["English"]),
            phone_public_mode=data.get("phone_public_mode") if data.get("phone_public_mode") in ("public", "booking_only", "hidden") else "booking_only",
            whatsapp_enabled=bool(data.get("whatsapp_enabled", False)),
            whatsapp_number=user.phone,
            is_available_now=bool(data.get("is_available_now", True)),
            availability_status="available_now" if data.get("is_available_now", True) else "available_today",
            is_demo=False,
        )
        db.session.add(prov)
        db.session.flush()
        db.session.add(
            ProviderLocation(
                provider_id=prov.id,
                city=city or "Hyderabad",
                town=city or "Hyderabad",
                locality=locality or "Central",
                pin_code=pin_code or "",
                latitude=float(lat if lat is not None else 17.4483),
                longitude=float(lng if lng is not None else 78.3915),
                coverage_radius_km=float(data.get("coverage_radius_km") or 10.0),
                public_area_label=f"{locality or 'Local Area'}, {city or 'City'}",
                is_primary=True,
            )
        )
        for sk in data.get("skills") or []:
            if isinstance(sk, str) and sk.strip():
                db.session.add(ProviderSkill(provider_id=prov.id, skill_name=sk.strip()))

    user.onboarding_completed = True
    record_audit(user.id, "onboarding_completed", "user", user.id, {"role": user.role})
    db.session.commit()
    return jsonify({"user": _serialize_user_session(user)}), 200


@profile_bp.get("/works")
@auth_required
def get_profile_works():
    user = get_current_user()
    return jsonify(_compute_user_works_payload(user)), 200


@profile_bp.get("/sync")
@auth_required
def get_sync_state():
    user = get_current_user()
    saved_ids = [s.provider_id for s in SavedProvider.query.filter_by(customer_user_id=user.id).all()]
    return jsonify(
        {
            "user": _serialize_user_session(user),
            "saved_provider_ids": saved_ids,
            "works": _compute_user_works_payload(user),
            "synced_at": utcnow().isoformat(),
        }
    ), 200


@profile_bp.post("/sync")
@auth_required
def sync_profile_edits():
    """
    Dual-tier persistence sync endpoint.
    Applies partial updates cleanly with cross-module isolation (never overwrites unrelated modules).
    """
    user = get_current_user()
    data = request.get_json(silent=True) or {}

    # User-level permanent profile edits
    if "full_name" in data and str(data["full_name"]).strip():
        user.full_name = str(data["full_name"]).strip()[:160]
    if "phone" in data:
        user.phone = str(data["phone"]).strip()[:32] or None
    if data.get("preferred_language") in ("en", "te", "hi"):
        user.preferred_language = data["preferred_language"]
    if "consent_phone_share" in data:
        user.consent_phone_share = bool(data["consent_phone_share"])
    if "consent_marketing" in data:
        user.consent_marketing = bool(data["consent_marketing"])

    # Customer profile partial edits (cross-module isolated: only touches fields explicitly provided)
    cust = user.customer_profile
    if not cust:
        cust = CustomerProfile(user_id=user.id)
        db.session.add(cust)

    if "location" in data and isinstance(data["location"], dict):
        loc = data["location"]
        if "city" in loc:
            cust.city = str(loc["city"])[:120]
        if "town" in loc:
            cust.town = str(loc["town"])[:120]
        if "locality" in loc:
            cust.locality = str(loc["locality"])[:160]
        if "pin_code" in loc:
            cust.pin_code = str(loc["pin_code"])[:20]
        if loc.get("latitude") is not None and loc.get("longitude") is not None:
            cust.latitude = float(loc["latitude"])
            cust.longitude = float(loc["longitude"])
        if loc.get("search_radius_km") is not None:
            cust.search_radius_km = float(loc["search_radius_km"])

    if "contact_visibility" in data and data["contact_visibility"] in ("booking_only", "private"):
        cust.contact_visibility = data["contact_visibility"]
    if "family_members" in data and isinstance(data["family_members"], list):
        cust.family_members_json = json.dumps(data["family_members"][:12])
    if "recent_searches" in data and isinstance(data["recent_searches"], list):
        cust.recent_searches_json = json.dumps(data["recent_searches"][:15])
    if "recently_viewed_ids" in data and isinstance(data["recently_viewed_ids"], list):
        cust.recently_viewed_ids_json = json.dumps(data["recently_viewed_ids"][:20])
    if "preferences" in data and isinstance(data["preferences"], dict):
        existing_prefs = json.loads(cust.preferences_json or "{}")
        existing_prefs.update(data["preferences"])
        cust.preferences_json = json.dumps(existing_prefs)

    db.session.commit()
    return jsonify({"user": _serialize_user_session(user), "synced_at": utcnow().isoformat()}), 200


@profile_bp.post("/export-data")
@auth_required
def export_personal_data():
    user = get_current_user()
    user.data_export_requested_at = utcnow()
    record_audit(user.id, "data_export_requested", "user", user.id)
    db.session.commit()
    return jsonify(
        {
            "exported_at": utcnow().isoformat(),
            "account": _serialize_user_session(user),
            "works": _compute_user_works_payload(user),
        }
    ), 200


@profile_bp.post("/delete-account")
@auth_required
def delete_own_account():
    user = get_current_user()
    if user.role == "admin":
        return jsonify({"error": "Admin accounts cannot be self-deleted."}), 400
    user.is_active = False
    user.email = f"deleted_{user.id}_{secrets.token_hex(4)}@deleted.nearhelp"
    user.phone = None
    user.full_name = "Deleted User"
    record_audit(user.id, "account_deleted", "user", user.id)
    db.session.commit()
    resp = make_response(jsonify({"message": "Account deactivated and personal identifiers scrubbed."}), 200)
    return clear_session_cookie(resp)

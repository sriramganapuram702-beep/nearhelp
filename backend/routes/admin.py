import json
from flask import Blueprint, jsonify, request
from sqlalchemy import func
from ..extensions import db
from ..models import (
    AdminSetting,
    AuditLog,
    Booking,
    Complaint,
    CustomerServiceRequest,
    CustomProfessionSubmission,
    Notification,
    Profession,
    ProfessionAlias,
    ProfessionTranslation,
    ProviderProfile,
    ProviderServiceListing,
    Review,
    Subcategory,
    User,
    VerificationRecord,
    utcnow,
)
from ..services.geo import sanitize_slug
from ..services.security import get_current_user, record_audit, roles_required

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/overview")
@roles_required("admin")
def admin_overview():
    total_customers = User.query.filter_by(role="customer", is_active=True).count()
    total_providers = ProviderProfile.query.count()
    active_providers = (
        ProviderProfile.query.join(User, ProviderProfile.user_id == User.id)
        .filter(User.is_active == True, User.is_suspended == False)
        .count()
    )
    total_categories = Profession.query.filter_by(is_approved=True, status="approved").count()
    pending_custom_reqs = CustomProfessionSubmission.query.filter_by(status="pending").count()
    customer_service_reqs = CustomerServiceRequest.query.count()
    total_bookings = Booking.query.count()
    completed_bookings = Booking.query.filter_by(status="completed").count()
    cancelled_bookings = Booking.query.filter_by(status="cancelled").count()
    open_complaints = Complaint.query.filter(Complaint.status.in_(["open", "investigating"])).count()
    suspended_users = User.query.filter_by(is_suspended=True).count()

    # Grouped customer demand statistics for missing services
    grouped_demand = (
        db.session.query(
            CustomerServiceRequest.normalized_profession,
            func.max(CustomerServiceRequest.requested_profession).label("label"),
            func.count(CustomerServiceRequest.id).label("request_count"),
            func.max(CustomerServiceRequest.city).label("top_city"),
            func.max(CustomerServiceRequest.created_at).label("latest_at"),
            func.max(CustomerServiceRequest.status).label("status"),
        )
        .group_by(CustomerServiceRequest.normalized_profession)
        .order_by(func.count(CustomerServiceRequest.id).desc())
        .all()
    )

    demand_rows = [
        {
            "normalized_profession": row.normalized_profession,
            "requested_profession": row.label,
            "request_count": row.request_count,
            "top_city": row.top_city,
            "latest_at": row.latest_at.isoformat() if row.latest_at else None,
            "status": row.status,
        }
        for row in grouped_demand
    ]

    # Revenue / 2% platform charge summary across bookings
    all_bookings = Booking.query.filter(Booking.status.notin_(["cancelled", "rejected"])).all()
    gross_volume = round(sum((b.final_price if b.final_price is not None else (b.quoted_price or 0.0)) for b in all_bookings), 2)
    app_fee_total = round(sum((b.app_fee_amount or 0.0) for b in all_bookings), 2)

    return jsonify(
        {
            "metrics": {
                "registered_customers": total_customers,
                "registered_providers": total_providers,
                "active_providers": active_providers,
                "total_categories": total_categories,
                "pending_custom_professions": pending_custom_reqs,
                "customer_service_requests": customer_service_reqs,
                "total_bookings": total_bookings,
                "completed_bookings": completed_bookings,
                "cancelled_bookings": cancelled_bookings,
                "open_complaints": open_complaints,
                "suspended_accounts": suspended_users,
                "gross_booking_volume": gross_volume,
                "platform_app_fees_collected": app_fee_total,
            },
            "service_demand": demand_rows,
            "customer_requests": [r.to_dict() for r in CustomerServiceRequest.query.order_by(CustomerServiceRequest.created_at.desc()).limit(50).all()],
        }
    ), 200


@admin_bp.get("/categories/submissions")
@roles_required("admin")
def list_custom_submissions():
    subs = CustomProfessionSubmission.query.order_by(CustomProfessionSubmission.created_at.desc()).all()
    return jsonify({"submissions": [s.to_dict() for s in subs]}), 200


@admin_bp.post("/categories/submissions/<int:sub_id>/review")
@roles_required("admin")
def review_custom_submission(sub_id: int):
    """
    Approve, reject (with reason), rename, add synonyms/subcategories, or merge duplicate custom professions.
    Also notifies any customers who requested this missing service once published!
    """
    admin = get_current_user()
    sub = db.session.get(CustomProfessionSubmission, sub_id)
    if not sub:
        return jsonify({"error": "Custom profession submission not found."}), 404

    data = request.get_json(silent=True) or {}
    action = data.get("action")  # approve, reject, merge
    if action not in ("approve", "reject", "merge"):
        return jsonify({"error": "Action must be 'approve', 'reject', or 'merge'."}), 400

    sub.reviewed_by_user_id = admin.id
    sub.reviewed_at = utcnow()
    sub.admin_notes = (data.get("admin_notes") or "").strip()

    target_prof = db.session.get(Profession, sub.target_profession_id) if sub.target_profession_id else None

    if action == "reject":
        reason = (data.get("rejection_reason") or data.get("admin_notes") or "Does not meet platform policy").strip()
        sub.status = "rejected"
        sub.admin_notes = reason
        if target_prof and not target_prof.is_approved:
            target_prof.status = "rejected"
            target_prof.rejection_reason = reason
        db.session.add(
            Notification(
                user_id=sub.submitted_by_user_id,
                title=f"Profession Submission Rejected: {sub.proposed_name}",
                body=f"Reason: {reason}",
                category="category_review",
            )
        )
        record_audit(admin.id, "custom_profession_rejected", "custom_submission", sub.id, {"reason": reason})
        db.session.commit()
        return jsonify({"submission": sub.to_dict()}), 200

    if action == "merge":
        merge_into_id = data.get("merge_into_profession_id")
        if not merge_into_id:
            return jsonify({"error": "merge_into_profession_id is required to merge."}), 400
        dest = db.session.get(Profession, int(merge_into_id))
        if not dest:
            return jsonify({"error": "Target profession to merge into not found."}), 404

        if target_prof and target_prof.id != dest.id:
            ProviderServiceListing.query.filter_by(profession_id=target_prof.id).update({"profession_id": dest.id})
            target_prof.status = "merged"
            target_prof.is_approved = False
            target_prof.merged_into_id = dest.id

        # Add proposed name as alias on destination profession
        alias_text = sub.proposed_name.lower().strip()
        if not ProfessionAlias.query.filter_by(profession_id=dest.id, alias=alias_text).first():
            db.session.add(ProfessionAlias(profession_id=dest.id, alias=alias_text, language="en"))

        sub.status = "merged"
        sub.target_profession_id = dest.id
        published_prof = dest
    else:
        # Approve & optionally rename/categorize/add synonyms & subcategories
        final_name = (data.get("canonical_name") or sub.proposed_name).strip()
        final_cat = (data.get("parent_category") or sub.parent_category or "General Services").strip()
        if not target_prof:
            target_prof = Profession(
                slug=sanitize_slug(final_name),
                canonical_name=final_name,
                parent_category=final_cat,
                description=sub.description or f"{final_name} services.",
                is_approved=True,
                status="approved",
                created_by_user_id=sub.submitted_by_user_id,
            )
            db.session.add(target_prof)
            db.session.flush()
        else:
            target_prof.canonical_name = final_name
            target_prof.parent_category = final_cat
            target_prof.is_approved = True
            target_prof.status = "approved"

        aliases_to_add = set([final_name.lower(), sub.proposed_name.lower()] + [str(s).lower().strip() for s in (data.get("synonyms") or [])])
        for al in aliases_to_add:
            if al and not ProfessionAlias.query.filter_by(profession_id=target_prof.id, alias=al).first():
                db.session.add(ProfessionAlias(profession_id=target_prof.id, alias=al, language="en"))

        for sub_name in data.get("subcategories") or []:
            clean_sub = str(sub_name).strip()
            if clean_sub and not Subcategory.query.filter_by(profession_id=target_prof.id, name=clean_sub).first():
                db.session.add(Subcategory(profession_id=target_prof.id, name=clean_sub, slug=sanitize_slug(clean_sub)))

        if data.get("te_name"):
            db.session.add(ProfessionTranslation(profession_id=target_prof.id, language="te", display_name=data["te_name"], description=target_prof.description))
        if data.get("hi_name"):
            db.session.add(ProfessionTranslation(profession_id=target_prof.id, language="hi", display_name=data["hi_name"], description=target_prof.description))

        sub.status = "approved"
        sub.target_profession_id = target_prof.id
        published_prof = target_prof

    # Notify submitting provider
    db.session.add(
        Notification(
            user_id=sub.submitted_by_user_id,
            title=f"Profession Approved: {published_prof.canonical_name}",
            body=f"'{sub.proposed_name}' is now published under {published_prof.canonical_name} and visible in search.",
            category="category_review",
        )
    )

    # Notify customers who previously requested this missing service!
    matching_reqs = CustomerServiceRequest.query.filter(
        CustomerServiceRequest.normalized_profession.in_([sub.normalized_name, published_prof.canonical_name.lower()]),
        CustomerServiceRequest.status.in_(["open", "grouped"]),
    ).all()
    for cr in matching_reqs:
        cr.matched_profession_id = published_prof.id
        cr.status = "category_approved"
        cr.notified_at = utcnow()
        db.session.add(
            Notification(
                user_id=cr.customer_user_id,
                title=f"Requested Service Now Available: {published_prof.canonical_name}",
                body=f"A provider for '{published_prof.canonical_name}' has joined NearHelp. Search now to view profiles!",
                category="service_available",
                link_url=f"/explore?q={published_prof.canonical_name}",
            )
        )

    record_audit(admin.id, f"custom_profession_{action}", "profession", published_prof.id, {"submission_id": sub.id})
    db.session.commit()
    return jsonify({"submission": sub.to_dict(), "profession": published_prof.to_dict()}), 200


@admin_bp.post("/categories")
@roles_required("admin")
def create_profession():
    admin = get_current_user()
    data = request.get_json(silent=True) or {}
    name = (data.get("canonical_name") or "").strip()
    if not name:
        return jsonify({"error": "canonical_name is required."}), 400
    if Profession.query.filter(db.func.lower(Profession.canonical_name) == name.lower()).first():
        return jsonify({"error": "Profession already exists."}), 409

    prof = Profession(
        slug=sanitize_slug(name),
        canonical_name=name[:160],
        parent_category=(data.get("parent_category") or "General Services")[:120],
        description=(data.get("description") or f"{name} services."),
        is_emergency=bool(data.get("is_emergency", False)),
        is_regulated=bool(data.get("is_regulated", False)),
        is_featured=bool(data.get("is_featured", False)),
        is_approved=True,
        status="approved",
        created_by_user_id=admin.id,
    )
    db.session.add(prof)
    db.session.flush()
    for al in [name.lower()] + [str(a).lower().strip() for a in (data.get("aliases") or []) if str(a).strip()]:
        db.session.add(ProfessionAlias(profession_id=prof.id, alias=al, language="en"))
    for lang_code, key in [("te", "te_name"), ("hi", "hi_name")]:
        if data.get(key):
            db.session.add(ProfessionTranslation(profession_id=prof.id, language=lang_code, display_name=data[key], description=prof.description))
    record_audit(admin.id, "profession_created", "profession", prof.id, {"name": name})
    db.session.commit()
    return jsonify({"profession": prof.to_dict()}), 201


@admin_bp.put("/categories/<int:prof_id>")
@roles_required("admin")
def update_profession(prof_id: int):
    admin = get_current_user()
    prof = db.session.get(Profession, prof_id)
    if not prof:
        return jsonify({"error": "Profession not found."}), 404
    data = request.get_json(silent=True) or {}
    if data.get("canonical_name"):
        prof.canonical_name = data["canonical_name"].strip()[:160]
    if data.get("parent_category"):
        prof.parent_category = data["parent_category"].strip()[:120]
    if "description" in data:
        prof.description = data["description"]
    if "is_featured" in data:
        prof.is_featured = bool(data["is_featured"])
    if "is_emergency" in data:
        prof.is_emergency = bool(data["is_emergency"])
    if isinstance(data.get("aliases"), list):
        for al in data["aliases"]:
            clean = str(al).lower().strip()
            if clean and not ProfessionAlias.query.filter_by(profession_id=prof.id, alias=clean).first():
                db.session.add(ProfessionAlias(profession_id=prof.id, alias=clean, language="en"))
    record_audit(admin.id, "profession_updated", "profession", prof.id)
    db.session.commit()
    return jsonify({"profession": prof.to_dict()}), 200


@admin_bp.get("/users")
@roles_required("admin")
def list_users():
    q = (request.args.get("q") or "").strip().lower()
    users = User.query.order_by(User.created_at.desc()).all()
    rows = []
    for u in users:
        if q and q not in u.email.lower() and q not in (u.full_name or "").lower():
            continue
        prov = u.provider_profile
        rows.append(
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "email_verified": u.email_verified,
                "is_active": u.is_active,
                "is_suspended": u.is_suspended,
                "suspension_reason": u.suspension_reason,
                "is_demo": u.is_demo,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "provider_id": prov.id if prov else None,
                "provider_verification_status": prov.verification_status if prov else None,
                "is_featured_sponsored": prov.is_featured_sponsored if prov else False,
            }
        )
    return jsonify({"users": rows}), 200


@admin_bp.patch("/users/<int:user_id>")
@roles_required("admin")
def manage_user(user_id: int):
    admin = get_current_user()
    target = db.session.get(User, user_id)
    if not target:
        return jsonify({"error": "User not found."}), 404
    data = request.get_json(silent=True) or {}

    if "is_suspended" in data:
        target.is_suspended = bool(data["is_suspended"])
        target.suspension_reason = (data.get("suspension_reason") or "").strip() if target.is_suspended else None
    if target.provider_profile:
        if data.get("verification_status") in ("unverified", "pending", "verified", "rejected"):
            target.provider_profile.verification_status = data["verification_status"]
            VerificationRecord.query.filter_by(provider_id=target.provider_profile.id).update({"status": data["verification_status"]})
            db.session.add(
                Notification(
                    user_id=target.id,
                    title=f"Verification Status: {data['verification_status'].title()}",
                    body="Your provider verification status has been updated by NearHelp Admin.",
                    category="verification",
                )
            )
        if "is_featured_sponsored" in data:
            target.provider_profile.is_featured_sponsored = bool(data["is_featured_sponsored"])

    record_audit(admin.id, "admin_user_updated", "user", target.id, data)
    db.session.commit()
    return jsonify({"ok": True}), 200


@admin_bp.get("/bookings")
@roles_required("admin")
def admin_bookings():
    rows = Booking.query.order_by(Booking.created_at.desc()).limit(100).all()
    return jsonify({"bookings": [b.to_dict() for b in rows]}), 200


@admin_bp.get("/reviews")
@roles_required("admin")
def admin_reviews():
    rows = Review.query.order_by(Review.is_flagged.desc(), Review.created_at.desc()).limit(100).all()
    return jsonify({"reviews": [r.to_dict() for r in rows]}), 200


@admin_bp.patch("/reviews/<int:review_id>")
@roles_required("admin")
def moderate_review(review_id: int):
    admin = get_current_user()
    rev = db.session.get(Review, review_id)
    if not rev:
        return jsonify({"error": "Review not found."}), 404
    data = request.get_json(silent=True) or {}
    if data.get("moderation_status") in ("published", "under_review", "hidden"):
        rev.moderation_status = data["moderation_status"]
    if data.get("dispute_status") in ("none", "open", "resolved"):
        rev.dispute_status = data["dispute_status"]
    if "is_flagged" in data:
        rev.is_flagged = bool(data["is_flagged"])
    record_audit(admin.id, "review_moderated", "review", rev.id, data)
    db.session.commit()
    return jsonify({"review": rev.to_dict()}), 200


@admin_bp.get("/complaints")
@roles_required("admin")
def admin_complaints():
    rows = Complaint.query.order_by(Complaint.created_at.desc()).all()
    return jsonify(
        {
            "complaints": [
                {
                    "id": c.id,
                    "reporter_user_id": c.reporter_user_id,
                    "reported_user_id": c.reported_user_id,
                    "booking_id": c.booking_id,
                    "subject": c.subject,
                    "description": c.description,
                    "status": c.status,
                    "admin_notes": c.admin_notes,
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }
                for c in rows
            ]
        }
    ), 200


@admin_bp.patch("/complaints/<int:comp_id>")
@roles_required("admin")
def update_complaint(comp_id: int):
    admin = get_current_user()
    comp = db.session.get(Complaint, comp_id)
    if not comp:
        return jsonify({"error": "Complaint not found."}), 404
    data = request.get_json(silent=True) or {}
    if data.get("status") in ("open", "investigating", "resolved", "dismissed"):
        comp.status = data["status"]
    if "admin_notes" in data:
        comp.admin_notes = data["admin_notes"]
    record_audit(admin.id, "complaint_updated", "complaint", comp.id, data)
    db.session.commit()
    return jsonify({"ok": True}), 200


@admin_bp.get("/audit-logs")
@roles_required("admin")
def get_audit_logs():
    logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(80).all()
    return jsonify(
        {
            "logs": [
                {
                    "id": l.id,
                    "actor_user_id": l.actor_user_id,
                    "action": l.action,
                    "entity_type": l.entity_type,
                    "entity_id": l.entity_id,
                    "details": json.loads(l.details_json or "{}"),
                    "ip_address": l.ip_address,
                    "created_at": l.created_at.isoformat() if l.created_at else None,
                }
                for l in logs
            ]
        }
    ), 200


@admin_bp.get("/settings")
@roles_required("admin")
def get_settings():
    rows = AdminSetting.query.all()
    return jsonify({"settings": {r.key: json.loads(r.value_json) for r in rows}}), 200


@admin_bp.put("/settings")
@roles_required("admin")
def update_settings():
    admin = get_current_user()
    data = request.get_json(silent=True) or {}
    for k, v in data.items():
        row = AdminSetting.query.filter_by(key=k).first()
        if not row:
            row = AdminSetting(key=k, value_json=json.dumps(v))
            db.session.add(row)
        else:
            row.value_json = json.dumps(v)
    record_audit(admin.id, "settings_updated", "admin_settings", None, list(data.keys()))
    db.session.commit()
    return jsonify({"ok": True}), 200

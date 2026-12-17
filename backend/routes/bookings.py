import json
import secrets
from datetime import datetime, timezone
from flask import Blueprint, jsonify, request
from ..extensions import db
from ..models import (
    Booking,
    Complaint,
    Message,
    Notification,
    ProviderProfile,
    ProviderServiceListing,
    Quotation,
    QuotationRequest,
    Review,
    SavedProvider,
    User,
    calculate_app_charges,
    utcnow,
)
from ..services.security import auth_required, get_current_user, record_audit
from ..services.serializers import serialize_provider_summary

bookings_bp = Blueprint("bookings", __name__, url_prefix="/api")

VALID_BOOKING_STATUSES = {
    "pending",
    "provider_notified",
    "accepted",
    "rejected",
    "quotation_submitted",
    "awaiting_customer_confirmation",
    "confirmed",
    "work_started",
    "completed",
    "cancelled",
    "disputed",
}


def _recalculate_provider_stats(provider: ProviderProfile):
    published = Review.query.filter_by(provider_id=provider.id, moderation_status="published").all()
    if published:
        provider.total_reviews = len(published)
        provider.avg_rating = round(sum(r.rating for r in published) / len(published), 2)
    else:
        provider.total_reviews = 0
        provider.avg_rating = 0.0
    provider.completed_bookings_count = Booking.query.filter_by(provider_id=provider.id, status="completed").count()


@bookings_bp.get("/customer/dashboard")
@auth_required
def customer_dashboard():
    user = get_current_user()
    bookings = Booking.query.filter_by(customer_user_id=user.id).order_by(Booking.created_at.desc()).all()
    saved_links = SavedProvider.query.filter_by(customer_user_id=user.id).all()
    saved_providers = []
    for link in saved_links:
        prov = db.session.get(ProviderProfile, link.provider_id)
        if prov:
            saved_providers.append(serialize_provider_summary(prov, viewer_user=user))
    quotations = Quotation.query.filter_by(customer_user_id=user.id).order_by(Quotation.created_at.desc()).all()
    notifications = Notification.query.filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(30).all()
    complaints = Complaint.query.filter_by(reporter_user_id=user.id).order_by(Complaint.created_at.desc()).all()

    return jsonify(
        {
            "bookings": [b.to_dict() for b in bookings],
            "saved_providers": saved_providers,
            "quotations": [q.to_dict() for q in quotations],
            "notifications": [n.to_dict() for n in notifications],
            "complaints": [
                {
                    "id": c.id,
                    "subject": c.subject,
                    "description": c.description,
                    "status": c.status,
                    "admin_notes": c.admin_notes,
                    "created_at": c.created_at.isoformat() if c.created_at else None,
                }
                for c in complaints
            ],
        }
    ), 200


@bookings_bp.get("/bookings")
@auth_required
def list_bookings():
    user = get_current_user()
    if user.role == "admin":
        rows = Booking.query.order_by(Booking.created_at.desc()).all()
    elif user.role == "provider" and user.provider_profile:
        rows = Booking.query.filter(
            (Booking.provider_id == user.provider_profile.id) | (Booking.customer_user_id == user.id)
        ).order_by(Booking.created_at.desc()).all()
    else:
        rows = Booking.query.filter_by(customer_user_id=user.id).order_by(Booking.created_at.desc()).all()
    return jsonify({"bookings": [b.to_dict() for b in rows]}), 200


@bookings_bp.post("/bookings")
@auth_required
def create_booking():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    provider_id = data.get("provider_id")
    if not provider_id:
        return jsonify({"error": "Provider selection is required."}), 400
    prov = db.session.get(ProviderProfile, int(provider_id))
    if not prov:
        return jsonify({"error": "Provider not found."}), 404
    if prov.user_id == user.id:
        return jsonify({"error": "You cannot book your own provider account."}), 400

    listing_id = data.get("service_listing_id")
    listing = db.session.get(ProviderServiceListing, int(listing_id)) if listing_id else None
    service_title = (data.get("service_title") or (listing.title if listing else "Service Booking")).strip()
    work_desc = (data.get("work_description") or "").strip()
    preferred_date = (data.get("preferred_date") or datetime.now().strftime("%Y-%m-%d")).strip()
    preferred_time = (data.get("preferred_time") or "10:00").strip()
    loc_text = (data.get("service_location_text") or "").strip()
    if not work_desc or not loc_text:
        return jsonify({"error": "Work description and service location are required."}), 400

    quoted_price = data.get("quoted_price")
    if quoted_price is None and listing and listing.starting_price is not None:
        quoted_price = listing.starting_price
    if quoted_price is not None:
        quoted_price = float(quoted_price)

    booking = Booking(
        booking_code=f"NH-{datetime.now().strftime('%y%m')}-{secrets.token_hex(2).upper()}",
        customer_user_id=user.id,
        provider_id=prov.id,
        service_listing_id=listing.id if listing else None,
        profession_id=listing.profession_id if listing else data.get("profession_id"),
        service_title=service_title[:180],
        work_description=work_desc,
        photos_json=json.dumps((data.get("photos") or [])[:5]),
        preferred_date=preferred_date[:20],
        preferred_time=preferred_time[:32],
        service_location_text=loc_text[:255],
        service_latitude=data.get("service_latitude"),
        service_longitude=data.get("service_longitude"),
        status="provider_notified",
        quoted_price=quoted_price,
        app_fee_percent=2.0,
        is_recurring=bool(data.get("is_recurring", False)),
        recurrence_rule=data.get("recurrence_rule"),
        warranty_days=int(data.get("warranty_days") or 0),
    )
    booking.sync_charges()
    db.session.add(booking)
    db.session.flush()

    db.session.add(
        Notification(
            user_id=prov.user_id,
            title=f"New Booking Request ({booking.booking_code})",
            body=f"{user.full_name} requested '{booking.service_title}' on {preferred_date} at {preferred_time}.",
            category="booking",
            link_url="/provider",
        )
    )
    record_audit(user.id, "booking_created", "booking", booking.id, {"code": booking.booking_code})
    db.session.commit()
    return jsonify({"booking": booking.to_dict()}), 201


@bookings_bp.patch("/bookings/<int:booking_id>/status")
@auth_required
def update_booking_status(booking_id: int):
    user = get_current_user()
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "Booking not found."}), 404

    is_customer = booking.customer_user_id == user.id
    is_provider = user.provider_profile and booking.provider_id == user.provider_profile.id
    is_admin = user.role == "admin"
    if not (is_customer or is_provider or is_admin):
        return jsonify({"error": "Not authorized for this booking."}), 403

    data = request.get_json(silent=True) or {}
    new_status = (data.get("status") or "").strip()
    if new_status and new_status not in VALID_BOOKING_STATUSES:
        return jsonify({"error": f"Invalid booking status '{new_status}'."}), 400

    # Handle rescheduling
    if data.get("preferred_date") or data.get("preferred_time"):
        if data.get("preferred_date"):
            booking.preferred_date = str(data["preferred_date"])[:20]
        if data.get("preferred_time"):
            booking.preferred_time = str(data["preferred_time"])[:32]
        booking.reschedule_count += 1

    # Handle price / quotation updates
    if "quoted_price" in data and data["quoted_price"] is not None:
        booking.quoted_price = float(data["quoted_price"])
    if "final_price" in data and data["final_price"] is not None:
        booking.final_price = float(data["final_price"])
    if "cancellation_reason" in data:
        booking.cancellation_reason = str(data["cancellation_reason"])[:500]

    if new_status:
        # Enforce sensible role transitions
        if new_status in ("accepted", "rejected", "quotation_submitted", "work_started") and not (is_provider or is_admin):
            return jsonify({"error": "Only the provider can set this booking status."}), 403
        booking.status = new_status
        if new_status == "completed":
            if booking.final_price is None:
                booking.final_price = booking.quoted_price or 0.0
            booking.completed_at = utcnow()
            _recalculate_provider_stats(booking.provider)

    booking.sync_charges()

    # Notify counterparty
    target_user_id = booking.customer_user_id if is_provider else booking.provider.user_id
    db.session.add(
        Notification(
            user_id=target_user_id,
            title=f"Booking {booking.booking_code} updated: {booking.status.replace('_', ' ').title()}",
            body=f"Service '{booking.service_title}' is now '{booking.status}'.",
            category="booking",
            link_url="/bookings",
        )
    )
    record_audit(user.id, "booking_status_updated", "booking", booking.id, {"status": booking.status})
    db.session.commit()
    return jsonify({"booking": booking.to_dict()}), 200


@bookings_bp.post("/quotations/request")
@auth_required
def create_multi_quotation_request():
    """Customer broadcasts a work request to multiple nearby providers for competitive estimates."""
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    description = (data.get("description") or "").strip()
    locality = (data.get("locality") or "").strip()
    city = (data.get("city") or "").strip()
    preferred_date = (data.get("preferred_date") or datetime.now().strftime("%Y-%m-%d")).strip()
    provider_ids = data.get("provider_ids") if isinstance(data.get("provider_ids"), list) else []

    if not title or not description:
        return jsonify({"error": "Title and work description are required."}), 400

    req_obj = QuotationRequest(
        customer_user_id=user.id,
        profession_id=data.get("profession_id"),
        title=title[:180],
        description=description,
        city=city[:120],
        locality=locality[:160],
        preferred_date=preferred_date[:20],
        target_provider_ids_json=json.dumps([int(pid) for pid in provider_ids]),
        photos_json=json.dumps((data.get("photos") or [])[:5]),
    )
    db.session.add(req_obj)
    db.session.flush()

    for pid in provider_ids:
        prov = db.session.get(ProviderProfile, int(pid))
        if prov:
            db.session.add(
                Notification(
                    user_id=prov.user_id,
                    title=f"Quotation Request: {title}",
                    body=f"{user.full_name} requested an estimate in {locality or city}.",
                    category="quotation",
                    link_url="/provider",
                )
            )
    db.session.commit()
    return jsonify({"quotation_request": {"id": req_obj.id, "title": req_obj.title, "status": req_obj.status}}), 201


@bookings_bp.get("/quotations/requests")
@auth_required
def list_quotation_requests():
    user = get_current_user()
    all_reqs = QuotationRequest.query.order_by(QuotationRequest.created_at.desc()).all()
    items = []
    for r in all_reqs:
        target_ids = json.loads(r.target_provider_ids_json or "[]")
        is_owner = r.customer_user_id == user.id
        is_target = user.provider_profile and (not target_ids or user.provider_profile.id in target_ids)
        if is_owner or is_target or user.role == "admin":
            quotes = Quotation.query.filter_by(quotation_request_id=r.id).order_by(Quotation.estimated_price.asc()).all()
            items.append(
                {
                    "id": r.id,
                    "customer_user_id": r.customer_user_id,
                    "profession_id": r.profession_id,
                    "title": r.title,
                    "description": r.description,
                    "city": r.city,
                    "locality": r.locality,
                    "preferred_date": r.preferred_date,
                    "status": r.status,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                    "quotations": [q.to_dict() for q in quotes],
                }
            )
    return jsonify({"requests": items}), 200


@bookings_bp.post("/quotations")
@auth_required
def submit_quotation():
    user = get_current_user()
    if not user.provider_profile:
        return jsonify({"error": "Only providers can submit quotations."}), 403
    prov = user.provider_profile
    data = request.get_json(silent=True) or {}

    req_id = data.get("quotation_request_id")
    booking_id = data.get("booking_id")
    labour = float(data.get("labour_charges") or 0.0)
    material = float(data.get("material_charges") or 0.0)
    estimated = float(data.get("estimated_price") or (labour + material))
    if estimated <= 0:
        return jsonify({"error": "Estimated price must be greater than zero."}), 400

    customer_id = None
    if req_id:
        qr = db.session.get(QuotationRequest, int(req_id))
        if not qr:
            return jsonify({"error": "Quotation request not found."}), 404
        customer_id = qr.customer_user_id
    elif booking_id:
        bk = db.session.get(Booking, int(booking_id))
        if not bk:
            return jsonify({"error": "Booking not found."}), 404
        customer_id = bk.customer_user_id
        bk.quoted_price = estimated
        bk.status = "awaiting_customer_confirmation"
        bk.sync_charges()
    else:
        return jsonify({"error": "Quotation request ID or booking ID is required."}), 400

    charges = calculate_app_charges(estimated, 2.0)
    quote = Quotation(
        quotation_request_id=int(req_id) if req_id else None,
        booking_id=int(booking_id) if booking_id else None,
        provider_id=prov.id,
        customer_user_id=customer_id,
        estimated_price=estimated,
        labour_charges=labour,
        material_charges=material,
        app_fee_amount=charges["app_fee_amount"],
        expected_completion_time=(data.get("expected_completion_time") or "Same day")[:120],
        availability_note=(data.get("availability_note") or "Available on requested date")[:255],
        conditions=(data.get("conditions") or "Estimate subject to on-site inspection")[:500],
        is_estimate=True,
    )
    db.session.add(quote)
    db.session.add(
        Notification(
            user_id=customer_id,
            title=f"New Estimate from {prov.display_name}",
            body=f"Estimated ₹{estimated:.2f} (includes transparent 2% app fee breakdown).",
            category="quotation",
            link_url="/bookings",
        )
    )
    db.session.commit()
    return jsonify({"quotation": quote.to_dict()}), 201


@bookings_bp.post("/quotations/<int:quote_id>/respond")
@auth_required
def respond_to_quotation(quote_id: int):
    user = get_current_user()
    quote = db.session.get(Quotation, quote_id)
    if not quote:
        return jsonify({"error": "Quotation not found."}), 404
    if quote.customer_user_id != user.id:
        return jsonify({"error": "Only the requesting customer can accept or decline this quotation."}), 403

    data = request.get_json(silent=True) or {}
    action = data.get("action")
    if action not in ("accept", "decline"):
        return jsonify({"error": "Action must be 'accept' or 'decline'."}), 400

    if action == "decline":
        quote.status = "declined"
        db.session.commit()
        return jsonify({"quotation": quote.to_dict()}), 200

    quote.status = "accepted"
    booking = None
    if quote.quotation_request_id:
        qr = db.session.get(QuotationRequest, quote.quotation_request_id)
        if qr:
            qr.status = "awarded"
            # Decline competing quotes on same request
            Quotation.query.filter(
                Quotation.quotation_request_id == qr.id, Quotation.id != quote.id
            ).update({"status": "declined"})
            booking = Booking(
                booking_code=f"NH-{datetime.now().strftime('%y%m')}-{secrets.token_hex(2).upper()}",
                customer_user_id=user.id,
                provider_id=quote.provider_id,
                profession_id=qr.profession_id,
                service_title=qr.title,
                work_description=qr.description,
                preferred_date=qr.preferred_date,
                preferred_time="10:00",
                service_location_text=f"{qr.locality}, {qr.city}".strip(", "),
                status="confirmed",
                quoted_price=quote.estimated_price,
                app_fee_percent=2.0,
            )
            booking.sync_charges()
            db.session.add(booking)
            db.session.flush()
            quote.booking_id = booking.id
    elif quote.booking_id:
        booking = db.session.get(Booking, quote.booking_id)
        if booking:
            booking.quoted_price = quote.estimated_price
            booking.status = "confirmed"
            booking.sync_charges()

    db.session.add(
        Notification(
            user_id=quote.provider.user_id,
            title="Quotation Accepted!",
            body=f"{user.full_name} accepted your estimate of ₹{quote.estimated_price:.2f}.",
            category="quotation",
            link_url="/provider",
        )
    )
    db.session.commit()
    return jsonify({"quotation": quote.to_dict(), "booking": booking.to_dict() if booking else None}), 200


@bookings_bp.get("/messages")
@auth_required
def list_messages():
    user = get_current_user()
    peer_id = request.args.get("peer_user_id", type=int)
    query = Message.query.filter((Message.sender_user_id == user.id) | (Message.recipient_user_id == user.id))
    if peer_id:
        query = query.filter((Message.sender_user_id == peer_id) | (Message.recipient_user_id == peer_id))
    msgs = query.order_by(Message.created_at.asc()).all()
    return jsonify({"messages": [m.to_dict() for m in msgs]}), 200


@bookings_bp.post("/messages")
@auth_required
def send_message():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    recipient_user_id = data.get("recipient_user_id")
    if not recipient_user_id and data.get("provider_id"):
        prov = db.session.get(ProviderProfile, int(data["provider_id"]))
        if prov:
            recipient_user_id = prov.user_id
    content = (data.get("content") or "").strip()
    msg_type = data.get("message_type") if data.get("message_type") in ("text", "callback_request") else "text"

    if not recipient_user_id or not content:
        return jsonify({"error": "Recipient and message content are required."}), 400
    if int(recipient_user_id) == user.id:
        return jsonify({"error": "Cannot send a message to yourself."}), 400

    msg = Message(
        sender_user_id=user.id,
        recipient_user_id=int(recipient_user_id),
        booking_id=data.get("booking_id"),
        content=content[:2000],
        message_type=msg_type,
    )
    db.session.add(msg)
    db.session.add(
        Notification(
            user_id=int(recipient_user_id),
            title="Callback Request" if msg_type == "callback_request" else f"New message from {user.full_name}",
            body=content[:140],
            category="message",
            link_url="/messages",
        )
    )
    db.session.commit()
    return jsonify({"message": msg.to_dict()}), 201


@bookings_bp.post("/reviews")
@auth_required
def create_review():
    """
    Verified-booking review endpoint:
    Strictly enforces that only customers with a qualifying completed booking can publish verified-booking reviews,
    and blocks duplicate reviews for the same booking.
    """
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    booking_id = data.get("booking_id")
    rating = int(data.get("rating") or 0)
    comment = (data.get("comment") or "").strip()
    title = (data.get("title") or "").strip()

    if rating < 1 or rating > 5 or len(comment) < 5:
        return jsonify({"error": "Rating (1-5) and a genuine written comment are required."}), 400

    if not booking_id:
        return jsonify({"error": "A qualifying completed booking is required to publish a verified review."}), 403

    booking = db.session.get(Booking, int(booking_id))
    if not booking or booking.customer_user_id != user.id:
        return jsonify({"error": "Booking not found for your account."}), 403
    if booking.status != "completed":
        return jsonify({"error": "Only completed bookings can be reviewed."}), 403

    existing = Review.query.filter_by(booking_id=booking.id).first()
    if existing:
        return jsonify({"error": "You have already submitted a review for this booking."}), 409

    review = Review(
        booking_id=booking.id,
        provider_id=booking.provider_id,
        customer_user_id=user.id,
        rating=rating,
        title=title[:160],
        comment=comment[:2000],
        photos_json=json.dumps((data.get("photos") or [])[:4]),
        is_verified_booking=True,
    )
    db.session.add(review)
    db.session.flush()
    _recalculate_provider_stats(booking.provider)
    db.session.add(
        Notification(
            user_id=booking.provider.user_id,
            title=f"New {rating}-Star Verified Review",
            body=f"{user.full_name} reviewed booking {booking.booking_code}.",
            category="review",
            link_url="/provider",
        )
    )
    record_audit(user.id, "review_published", "review", review.id, {"booking_id": booking.id, "rating": rating})
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 201


@bookings_bp.post("/reviews/<int:review_id>/respond")
@auth_required
def provider_respond_review(review_id: int):
    user = get_current_user()
    review = db.session.get(Review, review_id)
    if not review:
        return jsonify({"error": "Review not found."}), 404
    if not user.provider_profile or review.provider_id != user.provider_profile.id:
        return jsonify({"error": "Only the reviewed provider can respond."}), 403
    data = request.get_json(silent=True) or {}
    response_text = (data.get("response") or "").strip()
    if not response_text:
        return jsonify({"error": "Response text is required."}), 400
    review.provider_response = response_text[:1500]
    review.provider_responded_at = utcnow()
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 200


@bookings_bp.post("/reviews/<int:review_id>/flag")
@auth_required
def flag_review(review_id: int):
    user = get_current_user()
    review = db.session.get(Review, review_id)
    if not review:
        return jsonify({"error": "Review not found."}), 404
    data = request.get_json(silent=True) or {}
    review.is_flagged = True
    review.flag_reason = (data.get("reason") or "Reported for moderation")[:255]
    review.dispute_status = "open"
    record_audit(user.id, "review_flagged", "review", review.id, {"reason": review.flag_reason})
    db.session.commit()
    return jsonify({"review": review.to_dict()}), 200


@bookings_bp.post("/saved-providers/toggle")
@auth_required
def toggle_saved_provider():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    provider_id = data.get("provider_id")
    if not provider_id:
        return jsonify({"error": "provider_id required."}), 400
    existing = SavedProvider.query.filter_by(customer_user_id=user.id, provider_id=int(provider_id)).first()
    if existing:
        db.session.delete(existing)
        saved = False
    else:
        db.session.add(SavedProvider(customer_user_id=user.id, provider_id=int(provider_id)))
        saved = True
    db.session.commit()
    return jsonify({"saved": saved, "provider_id": int(provider_id)}), 200


@bookings_bp.post("/complaints")
@auth_required
def submit_complaint():
    user = get_current_user()
    data = request.get_json(silent=True) or {}
    subject = (data.get("subject") or "").strip()
    desc = (data.get("description") or "").strip()
    if not subject or not desc:
        return jsonify({"error": "Subject and description are required."}), 400
    comp = Complaint(
        reporter_user_id=user.id,
        reported_user_id=data.get("reported_user_id"),
        booking_id=data.get("booking_id"),
        subject=subject[:180],
        description=desc,
    )
    db.session.add(comp)
    db.session.commit()
    return jsonify({"complaint_id": comp.id, "status": comp.status}), 201


@bookings_bp.get("/notifications")
@auth_required
def get_notifications():
    user = get_current_user()
    rows = Notification.query.filter_by(user_id=user.id).order_by(Notification.created_at.desc()).limit(40).all()
    return jsonify({"notifications": [n.to_dict() for n in rows]}), 200


@bookings_bp.post("/notifications/read")
@auth_required
def mark_notifications_read():
    user = get_current_user()
    Notification.query.filter_by(user_id=user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return jsonify({"ok": True}), 200

import hashlib
import hmac
import json
import os
import secrets
import smtplib
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from functools import wraps
from urllib.parse import quote

import bcrypt
from flask import current_app, g, jsonify, request

from ..extensions import db
from ..models import AuditLog, Booking, EmailOTP, User, UserSession, utcnow

# Simple in-memory rate limiter (per IP + bucket)
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


def check_rate_limit(bucket: str, limit: int = 30, window_seconds: int = 60) -> bool:
    if current_app.config.get("TESTING"):
        return True
    ip = request.headers.get("X-Forwarded-For", request.remote_addr or "local").split(",")[0].strip()
    key = f"{bucket}:{ip}"
    now = time.time()
    recent = [ts for ts in _RATE_BUCKETS[key] if now - ts < window_seconds]
    if len(recent) >= limit:
        _RATE_BUCKETS[key] = recent
        return False
    recent.append(now)
    _RATE_BUCKETS[key] = recent
    return True


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_otp_code() -> str:
    return f"{secrets.randbelow(900000) + 100000}"


def send_otp_email(recipient_email: str, otp_code: str, purpose: str = "login") -> dict:
    """Send 6-digit OTP via SMTP when configured; otherwise use safe dev fallback."""
    smtp_email = current_app.config.get("SMTP_EMAIL", "").strip()
    smtp_pass = current_app.config.get("SMTP_APP_PASSWORD", "").strip()
    smtp_host = current_app.config.get("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(current_app.config.get("SMTP_PORT", 587))
    from_name = current_app.config.get("SMTP_FROM_NAME", "NearHelp")
    dev_fallback = current_app.config.get("DEV_OTP_FALLBACK", True)

    if smtp_email and smtp_pass:
        if "gmail" in smtp_host.lower():
            smtp_pass = smtp_pass.replace(" ", "")
        msg = EmailMessage()
        msg["Subject"] = f"NearHelp Verification Code: {otp_code}"
        msg["From"] = f"{from_name} <{smtp_email}>"
        msg["To"] = recipient_email
        msg.set_content(
            f"Hello,\n\n"
            f"Your NearHelp {purpose} verification code is: {otp_code}\n"
            f"This code expires in 10 minutes.\n\n"
            f"If you did not request this code, please ignore this email.\n\n"
            f"- NearHelp Security Team"
        )
        msg.add_alternative(
            f"""<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;">
              <h2 style="color:#0A192F;margin:0 0 8px;">NEAR<span style="color:#0D9488;">HELP</span> Security</h2>
              <p style="color:#475569;font-size:14px;">Use this 6-digit verification code for your <strong>{purpose}</strong> request:</p>
              <div style="font-size:32px;font-weight:800;letter-spacing:6px;color:#0D9488;background:#f0fdfa;padding:16px;text-align:center;border-radius:12px;margin:16px 0;">{otp_code}</div>
              <p style="color:#64748b;font-size:12px;">This code expires in 10 minutes. Never share this code with anyone.</p>
            </div>""",
            subtype="html",
        )
        try:
            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=12) as server:
                    server.login(smtp_email, smtp_pass)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
                    server.ehlo()
                    server.starttls()
                    server.login(smtp_email, smtp_pass)
                    server.send_message(msg)
            return {"sent": True, "mode": "smtp"}
        except Exception as exc:
            current_app.logger.error("SMTP OTP send failed: %s", exc)
            if not dev_fallback:
                return {"sent": False, "mode": "smtp_error", "error": str(exc)}

    if dev_fallback:
        current_app.logger.info("[NearHelp DEV OTP] %s -> %s", recipient_email, otp_code)
        return {"sent": True, "mode": "dev_fallback", "dev_otp": otp_code}

    return {"sent": False, "mode": "unconfigured", "error": "SMTP credentials not configured"}


def issue_email_otp(email: str, purpose: str = "login") -> tuple[EmailOTP, dict]:
    normalized_email = email.strip().lower()
    # Invalidate prior unconsumed OTPs for same email & purpose
    EmailOTP.query.filter_by(email=normalized_email, purpose=purpose, consumed=False).update({"consumed": True})
    otp_code = generate_otp_code()
    record = EmailOTP(
        email=normalized_email,
        otp_hash=hash_token(f"{normalized_email}:{otp_code}"),
        purpose=purpose,
        expires_at=utcnow() + timedelta(minutes=10),
    )
    db.session.add(record)
    db.session.commit()
    delivery = send_otp_email(normalized_email, otp_code, purpose)
    return record, delivery


def verify_email_otp(email: str, otp_code: str, purpose: str = "login") -> tuple[bool, str]:
    normalized_email = email.strip().lower()
    otp_clean = (otp_code or "").strip()
    record = (
        EmailOTP.query.filter_by(email=normalized_email, purpose=purpose, consumed=False)
        .order_by(EmailOTP.created_at.desc())
        .first()
    )
    if not record:
        return False, "No active verification code found. Please request a new OTP."
    now = utcnow()
    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now:
        record.consumed = True
        db.session.commit()
        return False, "Verification code has expired. Please request a new OTP."
    if record.attempts >= 5:
        record.consumed = True
        db.session.commit()
        return False, "Too many failed OTP attempts. Please request a new OTP."

    expected_hash = hash_token(f"{normalized_email}:{otp_clean}")
    if not hmac.compare_digest(record.otp_hash, expected_hash):
        record.attempts += 1
        db.session.commit()
        return False, "Invalid verification code."

    record.consumed = True
    db.session.commit()
    return True, "verified"


def create_user_session(user: User) -> str:
    raw_token = secrets.token_urlsafe(48)
    days = int(current_app.config.get("SESSION_DURATION_DAYS", 30))
    sess = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        user_agent=(request.headers.get("User-Agent") or "")[:280],
        ip_address=(request.headers.get("X-Forwarded-For", request.remote_addr or ""))[:60],
        expires_at=utcnow() + timedelta(days=days),
    )
    user.last_login_at = utcnow()
    db.session.add(sess)
    db.session.commit()
    return raw_token


def attach_session_cookie(response, raw_token: str):
    days = int(current_app.config.get("SESSION_DURATION_DAYS", 30))
    response.set_cookie(
        current_app.config["SESSION_COOKIE_NAME"],
        raw_token,
        max_age=days * 86400,
        httponly=True,
        secure=current_app.config.get("COOKIE_SECURE", False),
        samesite=current_app.config.get("COOKIE_SAMESITE", "Lax"),
        path="/",
    )
    return response


def clear_session_cookie(response):
    response.delete_cookie(current_app.config["SESSION_COOKIE_NAME"], path="/")
    return response


def get_current_user() -> User | None:
    if hasattr(g, "current_user"):
        return g.current_user

    raw_token = request.cookies.get(current_app.config["SESSION_COOKIE_NAME"])
    if not raw_token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    if not raw_token:
        g.current_user = None
        return None

    token_h = hash_token(raw_token)
    sess = UserSession.query.filter_by(token_hash=token_h, revoked=False).first()
    if not sess:
        g.current_user = None
        return None

    expires_at = sess.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < utcnow():
        sess.revoked = True
        db.session.commit()
        g.current_user = None
        return None

    user = db.session.get(User, sess.user_id)
    if not user or not user.is_active or user.is_suspended:
        g.current_user = None
        return None

    g.current_user = user
    g.current_session = sess
    return user


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required", "code": "AUTH_REQUIRED"}), 401
        return fn(*args, **kwargs)

    return wrapper


def roles_required(*roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if not user:
                return jsonify({"error": "Authentication required", "code": "AUTH_REQUIRED"}), 401
            if user.role not in roles:
                return jsonify({"error": "Insufficient permissions", "code": "FORBIDDEN"}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def record_audit(actor_user_id: int | None, action: str, entity_type: str, entity_id=None, details=None):
    try:
        ip = request.headers.get("X-Forwarded-For", request.remote_addr or "")[:60] if request else ""
    except RuntimeError:
        ip = ""
    log = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details_json=json.dumps(details or {}),
        ip_address=ip,
    )
    db.session.add(log)


def can_view_provider_phone(provider, viewer_user: User | None) -> bool:
    """Enforce strict privacy consent rules for exposing phone / WhatsApp contacts."""
    if not provider or not provider.user:
        return False
    if provider.phone_public_mode == "hidden":
        return False
    if not viewer_user:
        # Never expose phone numbers in unauthenticated public APIs / HTML source
        return False
    if viewer_user.id == provider.user_id or viewer_user.role == "admin":
        return True
    if provider.phone_public_mode == "public" and provider.user.consent_phone_share:
        return True
    # booking_only: unlock if viewer has an active/accepted/confirmed/completed booking with this provider
    qualifying = Booking.query.filter(
        Booking.customer_user_id == viewer_user.id,
        Booking.provider_id == provider.id,
        Booking.status.in_(["accepted", "quotation_submitted", "awaiting_customer_confirmation", "confirmed", "work_started", "completed"]),
    ).first()
    return qualifying is not None


def serialize_provider_contact(provider, viewer_user: User | None) -> dict:
    allowed = can_view_provider_phone(provider, viewer_user)
    phone = provider.user.phone if (allowed and provider.user and provider.user.phone) else None
    wa_num = (provider.whatsapp_number or phone) if (allowed and provider.whatsapp_enabled) else None
    wa_digits = "".join(ch for ch in (wa_num or "") if ch.isdigit())
    return {
        "contact_unlocked": allowed,
        "phone_public_mode": provider.phone_public_mode,
        "phone": phone,
        "call_url": f"tel:{phone}" if phone else None,
        "whatsapp_enabled": bool(provider.whatsapp_enabled and wa_digits),
        "whatsapp_url": f"https://wa.me/{wa_digits}?text={quote('Hello, I found your profile on NearHelp.')}" if wa_digits else None,
        "in_platform_messaging": True,
        "callback_request_supported": True,
    }

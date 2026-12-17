from datetime import datetime, timezone
import json
from .extensions import db


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _json_loads(raw: str | None, default):
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


def calculate_app_charges(gross_amount: float | None, fee_percent: float = 2.0) -> dict:
    """Calculate transparent 2% platform app charge deduction on a work price."""
    if gross_amount is None:
        return {
            "gross_price": 0.0,
            "app_fee_percent": fee_percent,
            "app_fee_amount": 0.0,
            "net_provider_amount": 0.0,
        }
    gross = round(max(0.0, float(gross_amount)), 2)
    fee = round(gross * (fee_percent / 100.0), 2)
    net = round(gross - fee, 2)
    return {
        "gross_price": gross,
        "app_fee_percent": fee_percent,
        "app_fee_amount": fee,
        "net_provider_amount": net,
    }


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(32), nullable=True, index=True)
    password_hash = db.Column(db.String(255), nullable=True)
    role = db.Column(db.String(32), nullable=False, default="customer", index=True)  # customer, provider, admin
    full_name = db.Column(db.String(160), nullable=False, default="")
    avatar_url = db.Column(db.String(500), nullable=True)
    preferred_language = db.Column(db.String(10), nullable=False, default="en")
    email_verified = db.Column(db.Boolean, nullable=False, default=False)
    phone_verified = db.Column(db.Boolean, nullable=False, default=False)
    mfa_enabled = db.Column(db.Boolean, nullable=False, default=False)
    onboarding_completed = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    is_suspended = db.Column(db.Boolean, nullable=False, default=False)
    suspension_reason = db.Column(db.String(500), nullable=True)
    referral_code = db.Column(db.String(32), unique=True, nullable=True, index=True)
    referred_by_code = db.Column(db.String(32), nullable=True)
    consent_phone_share = db.Column(db.Boolean, nullable=False, default=False)
    consent_marketing = db.Column(db.Boolean, nullable=False, default=False)
    data_export_requested_at = db.Column(db.DateTime(timezone=True), nullable=True)
    is_demo = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
    last_login_at = db.Column(db.DateTime(timezone=True), nullable=True)

    customer_profile = db.relationship("CustomerProfile", backref="user", uselist=False, cascade="all, delete-orphan")
    provider_profile = db.relationship("ProviderProfile", backref="user", uselist=False, cascade="all, delete-orphan")


class EmailOTP(db.Model):
    __tablename__ = "email_otps"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), nullable=False, index=True)
    otp_hash = db.Column(db.String(255), nullable=False)
    purpose = db.Column(db.String(32), nullable=False, default="login")
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    attempts = db.Column(db.Integer, nullable=False, default=0)
    consumed = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class UserSession(db.Model):
    __tablename__ = "user_sessions"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = db.Column(db.String(128), unique=True, nullable=False, index=True)
    user_agent = db.Column(db.String(300), nullable=True)
    ip_address = db.Column(db.String(64), nullable=True)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    revoked = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class CustomerProfile(db.Model):
    __tablename__ = "customer_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    city = db.Column(db.String(120), nullable=False, default="")
    town = db.Column(db.String(120), nullable=False, default="")
    locality = db.Column(db.String(160), nullable=False, default="")
    pin_code = db.Column(db.String(20), nullable=False, default="")
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    search_radius_km = db.Column(db.Float, nullable=False, default=10.0)
    contact_visibility = db.Column(db.String(32), nullable=False, default="booking_only")
    family_members_json = db.Column(db.Text, nullable=True)
    recent_searches_json = db.Column(db.Text, nullable=True)
    recently_viewed_ids_json = db.Column(db.Text, nullable=True)
    preferences_json = db.Column(db.Text, nullable=True)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "city": self.city,
            "town": self.town,
            "locality": self.locality,
            "pin_code": self.pin_code,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "search_radius_km": self.search_radius_km,
            "contact_visibility": self.contact_visibility,
            "family_members": _json_loads(self.family_members_json, []),
            "recent_searches": _json_loads(self.recent_searches_json, []),
            "recently_viewed_ids": _json_loads(self.recently_viewed_ids_json, []),
            "preferences": _json_loads(self.preferences_json, {}),
        }


class Profession(db.Model):
    __tablename__ = "professions"

    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(160), unique=True, nullable=False, index=True)
    canonical_name = db.Column(db.String(160), unique=True, nullable=False, index=True)
    parent_category = db.Column(db.String(120), nullable=False, default="General Services", index=True)
    description = db.Column(db.Text, nullable=False, default="")
    icon_name = db.Column(db.String(64), nullable=False, default="Briefcase")
    is_emergency = db.Column(db.Boolean, nullable=False, default=False)
    is_regulated = db.Column(db.Boolean, nullable=False, default=False)
    is_featured = db.Column(db.Boolean, nullable=False, default=False)
    is_approved = db.Column(db.Boolean, nullable=False, default=True, index=True)
    status = db.Column(db.String(32), nullable=False, default="approved", index=True)  # approved, pending, rejected, merged
    merged_into_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=True)
    rejection_reason = db.Column(db.String(500), nullable=True)
    created_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    demand_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    aliases = db.relationship("ProfessionAlias", backref="profession", cascade="all, delete-orphan")
    translations = db.relationship("ProfessionTranslation", backref="profession", cascade="all, delete-orphan")
    subcategories = db.relationship("Subcategory", backref="profession", cascade="all, delete-orphan")

    def to_dict(self, lang: str = "en"):
        trans_map = {t.language: {"name": t.display_name, "description": t.description} for t in self.translations}
        localized_name = trans_map.get(lang, {}).get("name") or self.canonical_name
        localized_desc = trans_map.get(lang, {}).get("description") or self.description
        return {
            "id": self.id,
            "slug": self.slug,
            "canonical_name": self.canonical_name,
            "display_name": localized_name,
            "parent_category": self.parent_category,
            "description": localized_desc,
            "icon_name": self.icon_name,
            "is_emergency": self.is_emergency,
            "is_regulated": self.is_regulated,
            "is_featured": self.is_featured,
            "is_approved": self.is_approved,
            "status": self.status,
            "merged_into_id": self.merged_into_id,
            "demand_count": self.demand_count,
            "aliases": [{"id": a.id, "alias": a.alias, "language": a.language} for a in self.aliases],
            "translations": trans_map,
            "subcategories": [{"id": s.id, "name": s.name, "slug": s.slug} for s in self.subcategories],
        }


class ProfessionAlias(db.Model):
    __tablename__ = "profession_aliases"

    id = db.Column(db.Integer, primary_key=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id", ondelete="CASCADE"), nullable=False, index=True)
    alias = db.Column(db.String(160), nullable=False, index=True)
    language = db.Column(db.String(16), nullable=False, default="en")


class ProfessionTranslation(db.Model):
    __tablename__ = "profession_translations"

    id = db.Column(db.Integer, primary_key=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id", ondelete="CASCADE"), nullable=False, index=True)
    language = db.Column(db.String(10), nullable=False, index=True)
    display_name = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")


class Subcategory(db.Model):
    __tablename__ = "subcategories"

    id = db.Column(db.Integer, primary_key=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id", ondelete="CASCADE"), nullable=False, index=True)
    name = db.Column(db.String(160), nullable=False)
    slug = db.Column(db.String(160), nullable=False, index=True)


class CustomProfessionSubmission(db.Model):
    __tablename__ = "custom_profession_submissions"

    id = db.Column(db.Integer, primary_key=True)
    submitted_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    provider_profile_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="SET NULL"), nullable=True)
    proposed_name = db.Column(db.String(160), nullable=False)
    normalized_name = db.Column(db.String(160), nullable=False, index=True)
    parent_category = db.Column(db.String(120), nullable=False, default="General Services")
    description = db.Column(db.Text, nullable=False, default="")
    skills_json = db.Column(db.Text, nullable=True)
    synonyms_json = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected, merged
    target_profession_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=True)
    admin_notes = db.Column(db.Text, nullable=True)
    reviewed_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    reviewed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "submitted_by_user_id": self.submitted_by_user_id,
            "provider_profile_id": self.provider_profile_id,
            "proposed_name": self.proposed_name,
            "normalized_name": self.normalized_name,
            "parent_category": self.parent_category,
            "description": self.description,
            "skills": _json_loads(self.skills_json, []),
            "synonyms": _json_loads(self.synonyms_json, []),
            "status": self.status,
            "target_profession_id": self.target_profession_id,
            "admin_notes": self.admin_notes,
            "reviewed_at": self.reviewed_at.isoformat() if self.reviewed_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class ProviderProfile(db.Model):
    __tablename__ = "provider_profiles"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    display_name = db.Column(db.String(160), nullable=False, index=True)
    business_name = db.Column(db.String(180), nullable=True)
    provider_type = db.Column(db.String(32), nullable=False, default="individual", index=True)  # individual, business
    bio = db.Column(db.Text, nullable=False, default="")
    experience_years = db.Column(db.Float, nullable=False, default=0.0)
    experience_details = db.Column(db.Text, nullable=False, default="")
    experience_verification_level = db.Column(
        db.String(40), nullable=False, default="self_declared"
    )  # self_declared, work_history_verified, qualification_verified, portfolio_demonstrated
    languages_json = db.Column(db.Text, nullable=True)
    phone_public_mode = db.Column(db.String(32), nullable=False, default="booking_only")  # public, booking_only, hidden
    whatsapp_enabled = db.Column(db.Boolean, nullable=False, default=False)
    whatsapp_number = db.Column(db.String(32), nullable=True)
    service_mode_shop = db.Column(db.Boolean, nullable=False, default=False)
    service_mode_visit = db.Column(db.Boolean, nullable=False, default=True)
    service_mode_own_premises = db.Column(db.Boolean, nullable=False, default=False)
    service_mode_remote = db.Column(db.Boolean, nullable=False, default=False)
    working_hours_json = db.Column(db.Text, nullable=True)
    availability_status = db.Column(db.String(32), nullable=False, default="available_today", index=True)
    is_available_now = db.Column(db.Boolean, nullable=False, default=False, index=True)
    verification_status = db.Column(db.String(32), nullable=False, default="unverified", index=True)
    is_featured_sponsored = db.Column(db.Boolean, nullable=False, default=False)
    subscription_tier = db.Column(db.String(32), nullable=False, default="free")
    avg_rating = db.Column(db.Float, nullable=False, default=0.0)
    total_reviews = db.Column(db.Integer, nullable=False, default=0)
    completed_bookings_count = db.Column(db.Integer, nullable=False, default=0)
    response_time_minutes = db.Column(db.Integer, nullable=False, default=30)
    is_demo = db.Column(db.Boolean, nullable=False, default=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    skills = db.relationship("ProviderSkill", backref="provider", cascade="all, delete-orphan")
    service_listings = db.relationship("ProviderServiceListing", backref="provider", cascade="all, delete-orphan")
    locations = db.relationship("ProviderLocation", backref="provider", cascade="all, delete-orphan")
    portfolios = db.relationship("ProviderPortfolio", backref="provider", cascade="all, delete-orphan")
    verifications = db.relationship("VerificationRecord", backref="provider", cascade="all, delete-orphan")
    schedules = db.relationship("AvailabilitySchedule", backref="provider", cascade="all, delete-orphan")


class ProviderSkill(db.Model):
    __tablename__ = "provider_skills"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_name = db.Column(db.String(120), nullable=False, index=True)


class ProviderServiceListing(db.Model):
    __tablename__ = "provider_service_listings"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=False, index=True)
    subcategory_id = db.Column(db.Integer, db.ForeignKey("subcategories.id"), nullable=True)
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    starting_price = db.Column(db.Float, nullable=True)
    price_unit = db.Column(db.String(32), nullable=False, default="per_visit")
    warranty_terms = db.Column(db.String(255), nullable=True)
    is_emergency_supported = db.Column(db.Boolean, nullable=False, default=False)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    profession = db.relationship("Profession")


class ProviderLocation(db.Model):
    __tablename__ = "provider_locations"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    city = db.Column(db.String(120), nullable=False, index=True)
    town = db.Column(db.String(120), nullable=False, default="")
    locality = db.Column(db.String(160), nullable=False, default="", index=True)
    pin_code = db.Column(db.String(20), nullable=False, default="", index=True)
    latitude = db.Column(db.Float, nullable=False, index=True)
    longitude = db.Column(db.Float, nullable=False, index=True)
    coverage_radius_km = db.Column(db.Float, nullable=False, default=10.0)
    public_area_label = db.Column(db.String(200), nullable=False, default="")
    private_address = db.Column(db.String(300), nullable=True)  # NEVER exposed publicly
    is_primary = db.Column(db.Boolean, nullable=False, default=True)


class ProviderPortfolio(db.Model):
    __tablename__ = "provider_portfolios"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False, default="")
    image_url = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class VerificationRecord(db.Model):
    __tablename__ = "verification_records"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    document_type = db.Column(db.String(64), nullable=False)
    credential_title = db.Column(db.String(180), nullable=False)
    issuer = db.Column(db.String(160), nullable=False, default="")
    document_url = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(32), nullable=False, default="pending")  # pending, verified, rejected
    reviewer_notes = db.Column(db.Text, nullable=True)
    reviewed_by_user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class AvailabilitySchedule(db.Model):
    __tablename__ = "availability_schedules"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    day_of_week = db.Column(db.Integer, nullable=False)  # 0=Mon..6=Sun
    start_time = db.Column(db.String(10), nullable=False, default="09:00")
    end_time = db.Column(db.String(10), nullable=False, default="19:00")
    is_available = db.Column(db.Boolean, nullable=False, default=True)


class CustomerServiceRequest(db.Model):
    __tablename__ = "customer_service_requests"

    id = db.Column(db.Integer, primary_key=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    requested_profession = db.Column(db.String(160), nullable=False)
    normalized_profession = db.Column(db.String(160), nullable=False, index=True)
    matched_profession_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=True)
    work_description = db.Column(db.Text, nullable=False)
    city = db.Column(db.String(120), nullable=False, default="")
    locality = db.Column(db.String(160), nullable=False, default="")
    pin_code = db.Column(db.String(20), nullable=False, default="")
    urgency = db.Column(db.String(32), nullable=False, default="normal")  # low, normal, high, emergency
    preferred_availability = db.Column(db.String(160), nullable=False, default="")
    photos_json = db.Column(db.Text, nullable=True)
    group_key = db.Column(db.String(180), nullable=False, index=True)
    is_group_request = db.Column(db.Boolean, nullable=False, default=False)
    status = db.Column(db.String(32), nullable=False, default="open", index=True)
    notified_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "customer_user_id": self.customer_user_id,
            "requested_profession": self.requested_profession,
            "normalized_profession": self.normalized_profession,
            "matched_profession_id": self.matched_profession_id,
            "work_description": self.work_description,
            "city": self.city,
            "locality": self.locality,
            "pin_code": self.pin_code,
            "urgency": self.urgency,
            "preferred_availability": self.preferred_availability,
            "photos": _json_loads(self.photos_json, []),
            "group_key": self.group_key,
            "is_group_request": self.is_group_request,
            "status": self.status,
            "notified_at": self.notified_at.isoformat() if self.notified_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    booking_code = db.Column(db.String(32), unique=True, nullable=False, index=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    service_listing_id = db.Column(db.Integer, db.ForeignKey("provider_service_listings.id"), nullable=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=True)
    service_title = db.Column(db.String(180), nullable=False, default="Service Booking")
    work_description = db.Column(db.Text, nullable=False)
    photos_json = db.Column(db.Text, nullable=True)
    preferred_date = db.Column(db.String(20), nullable=False)  # Local YYYY-MM-DD
    preferred_time = db.Column(db.String(32), nullable=False, default="10:00")
    service_location_text = db.Column(db.String(255), nullable=False)
    service_latitude = db.Column(db.Float, nullable=True)
    service_longitude = db.Column(db.Float, nullable=True)
    status = db.Column(db.String(40), nullable=False, default="pending", index=True)
    quoted_price = db.Column(db.Float, nullable=True)
    final_price = db.Column(db.Float, nullable=True)
    app_fee_percent = db.Column(db.Float, nullable=False, default=2.0)
    app_fee_amount = db.Column(db.Float, nullable=False, default=0.0)
    net_provider_amount = db.Column(db.Float, nullable=False, default=0.0)
    is_recurring = db.Column(db.Boolean, nullable=False, default=False)
    recurrence_rule = db.Column(db.String(64), nullable=True)
    warranty_days = db.Column(db.Integer, nullable=False, default=0)
    cancellation_reason = db.Column(db.String(500), nullable=True)
    reschedule_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)

    customer = db.relationship("User", foreign_keys=[customer_user_id])
    provider = db.relationship("ProviderProfile", foreign_keys=[provider_id])

    def sync_charges(self):
        effective = self.final_price if self.final_price is not None else self.quoted_price
        calc = calculate_app_charges(effective, self.app_fee_percent or 2.0)
        self.app_fee_amount = calc["app_fee_amount"]
        self.net_provider_amount = calc["net_provider_amount"]

    def to_dict(self):
        effective = self.final_price if self.final_price is not None else self.quoted_price
        charges = calculate_app_charges(effective, self.app_fee_percent or 2.0)
        return {
            "id": self.id,
            "booking_code": self.booking_code,
            "customer_user_id": self.customer_user_id,
            "customer_name": self.customer.full_name if self.customer else "Customer",
            "provider_id": self.provider_id,
            "provider_user_id": self.provider.user_id if self.provider else None,
            "provider_name": self.provider.display_name if self.provider else "Provider",
            "service_listing_id": self.service_listing_id,
            "profession_id": self.profession_id,
            "service_title": self.service_title,
            "work_description": self.work_description,
            "photos": _json_loads(self.photos_json, []),
            "preferred_date": self.preferred_date,
            "preferred_time": self.preferred_time,
            "service_location_text": self.service_location_text,
            "service_latitude": self.service_latitude,
            "service_longitude": self.service_longitude,
            "status": self.status,
            "quoted_price": self.quoted_price,
            "final_price": self.final_price,
            "effective_price": charges["gross_price"],
            "app_fee_percent": charges["app_fee_percent"],
            "app_fee_amount": charges["app_fee_amount"],
            "net_provider_amount": charges["net_provider_amount"],
            "is_recurring": self.is_recurring,
            "recurrence_rule": self.recurrence_rule,
            "warranty_days": self.warranty_days,
            "cancellation_reason": self.cancellation_reason,
            "reschedule_count": self.reschedule_count,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
        }


class QuotationRequest(db.Model):
    __tablename__ = "quotation_requests"

    id = db.Column(db.Integer, primary_key=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    profession_id = db.Column(db.Integer, db.ForeignKey("professions.id"), nullable=True)
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=False)
    city = db.Column(db.String(120), nullable=False, default="")
    locality = db.Column(db.String(160), nullable=False, default="")
    preferred_date = db.Column(db.String(20), nullable=False)
    target_provider_ids_json = db.Column(db.Text, nullable=True)
    photos_json = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(32), nullable=False, default="open")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class Quotation(db.Model):
    __tablename__ = "quotations"

    id = db.Column(db.Integer, primary_key=True)
    quotation_request_id = db.Column(db.Integer, db.ForeignKey("quotation_requests.id", ondelete="CASCADE"), nullable=True, index=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id", ondelete="CASCADE"), nullable=True, index=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    estimated_price = db.Column(db.Float, nullable=False)
    labour_charges = db.Column(db.Float, nullable=False, default=0.0)
    material_charges = db.Column(db.Float, nullable=False, default=0.0)
    app_fee_amount = db.Column(db.Float, nullable=False, default=0.0)
    expected_completion_time = db.Column(db.String(120), nullable=False, default="Same day")
    availability_note = db.Column(db.String(255), nullable=False, default="")
    conditions = db.Column(db.Text, nullable=False, default="")
    is_estimate = db.Column(db.Boolean, nullable=False, default=True)
    status = db.Column(db.String(32), nullable=False, default="submitted")  # submitted, accepted, declined
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    provider = db.relationship("ProviderProfile")

    def to_dict(self):
        charges = calculate_app_charges(self.estimated_price, 2.0)
        return {
            "id": self.id,
            "quotation_request_id": self.quotation_request_id,
            "booking_id": self.booking_id,
            "provider_id": self.provider_id,
            "provider_name": self.provider.display_name if self.provider else "Provider",
            "provider_rating": self.provider.avg_rating if self.provider else 0.0,
            "provider_reviews": self.provider.total_reviews if self.provider else 0,
            "customer_user_id": self.customer_user_id,
            "estimated_price": self.estimated_price,
            "labour_charges": self.labour_charges,
            "material_charges": self.material_charges,
            "app_fee_percent": 2.0,
            "app_fee_amount": charges["app_fee_amount"],
            "net_provider_amount": charges["net_provider_amount"],
            "expected_completion_time": self.expected_completion_time,
            "availability_note": self.availability_note,
            "conditions": self.conditions,
            "is_estimate": self.is_estimate,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Message(db.Model):
    __tablename__ = "messages"

    id = db.Column(db.Integer, primary_key=True)
    sender_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True, index=True)
    content = db.Column(db.Text, nullable=False)
    message_type = db.Column(db.String(32), nullable=False, default="text")  # text, callback_request, system
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    sender = db.relationship("User", foreign_keys=[sender_user_id])
    recipient = db.relationship("User", foreign_keys=[recipient_user_id])

    def to_dict(self):
        return {
            "id": self.id,
            "sender_user_id": self.sender_user_id,
            "sender_name": self.sender.full_name if self.sender else "User",
            "recipient_user_id": self.recipient_user_id,
            "recipient_name": self.recipient.full_name if self.recipient else "User",
            "booking_id": self.booking_id,
            "content": self.content,
            "message_type": self.message_type,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Review(db.Model):
    __tablename__ = "reviews"

    id = db.Column(db.Integer, primary_key=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id", ondelete="SET NULL"), unique=True, nullable=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    rating = db.Column(db.Integer, nullable=False)
    title = db.Column(db.String(160), nullable=False, default="")
    comment = db.Column(db.Text, nullable=False)
    photos_json = db.Column(db.Text, nullable=True)
    is_verified_booking = db.Column(db.Boolean, nullable=False, default=False)
    provider_response = db.Column(db.Text, nullable=True)
    provider_responded_at = db.Column(db.DateTime(timezone=True), nullable=True)
    is_flagged = db.Column(db.Boolean, nullable=False, default=False)
    flag_reason = db.Column(db.String(255), nullable=True)
    moderation_status = db.Column(db.String(32), nullable=False, default="published")  # published, under_review, hidden
    dispute_status = db.Column(db.String(32), nullable=False, default="none")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    customer = db.relationship("User", foreign_keys=[customer_user_id])

    def to_dict(self):
        return {
            "id": self.id,
            "booking_id": self.booking_id,
            "provider_id": self.provider_id,
            "customer_user_id": self.customer_user_id,
            "customer_name": self.customer.full_name if self.customer else "Verified Customer",
            "rating": self.rating,
            "title": self.title,
            "comment": self.comment,
            "photos": _json_loads(self.photos_json, []),
            "is_verified_booking": self.is_verified_booking,
            "provider_response": self.provider_response,
            "provider_responded_at": self.provider_responded_at.isoformat() if self.provider_responded_at else None,
            "is_flagged": self.is_flagged,
            "flag_reason": self.flag_reason,
            "moderation_status": self.moderation_status,
            "dispute_status": self.dispute_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class SavedProvider(db.Model):
    __tablename__ = "saved_providers"

    id = db.Column(db.Integer, primary_key=True)
    customer_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    list_name = db.Column(db.String(64), nullable=False, default="favourites")
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = db.Column(db.String(180), nullable=False)
    body = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(48), nullable=False, default="general")
    link_url = db.Column(db.String(255), nullable=True)
    is_read = db.Column(db.Boolean, nullable=False, default=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "body": self.body,
            "category": self.category,
            "link_url": self.link_url,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Complaint(db.Model):
    __tablename__ = "complaints"

    id = db.Column(db.Integer, primary_key=True)
    reporter_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    reported_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    booking_id = db.Column(db.Integer, db.ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True)
    review_id = db.Column(db.Integer, db.ForeignKey("reviews.id", ondelete="SET NULL"), nullable=True)
    subject = db.Column(db.String(180), nullable=False)
    description = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(32), nullable=False, default="open")  # open, investigating, resolved, dismissed
    admin_notes = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class Subscription(db.Model):
    __tablename__ = "subscriptions"

    id = db.Column(db.Integer, primary_key=True)
    provider_id = db.Column(db.Integer, db.ForeignKey("provider_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    plan_name = db.Column(db.String(32), nullable=False, default="free")
    price_monthly = db.Column(db.Float, nullable=False, default=0.0)
    status = db.Column(db.String(32), nullable=False, default="active")
    started_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=True)


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    action = db.Column(db.String(120), nullable=False, index=True)
    entity_type = db.Column(db.String(64), nullable=False)
    entity_id = db.Column(db.String(64), nullable=True)
    details_json = db.Column(db.Text, nullable=True)
    ip_address = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)


class AdminSetting(db.Model):
    __tablename__ = "admin_settings"

    id = db.Column(db.Integer, primary_key=True)
    key = db.Column(db.String(120), unique=True, nullable=False, index=True)
    value_json = db.Column(db.Text, nullable=False, default="{}")
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

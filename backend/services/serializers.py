import json
from datetime import datetime, timezone
from ..models import ProviderProfile, Review, _json_loads
from .security import serialize_provider_contact
from .geo import haversine_km


def serialize_provider_summary(provider: ProviderProfile, viewer_user=None, ref_lat: float | None = None, ref_lng: float | None = None, lang: str = "en", distance_km: float | None = None) -> dict:
    primary_loc = next((l for l in provider.locations if l.is_primary), provider.locations[0] if provider.locations else None)
    if distance_km is None and ref_lat is not None and ref_lng is not None and primary_loc:
        distance_km = haversine_km(ref_lat, ref_lng, primary_loc.latitude, primary_loc.longitude)

    listings = [l for l in provider.service_listings if l.is_active]
    prices = [l.starting_price for l in listings if l.starting_price is not None]
    min_price = min(prices) if prices else None

    professions = []
    seen_prof_ids = set()
    for l in listings:
        if l.profession and l.profession.id not in seen_prof_ids:
            seen_prof_ids.add(l.profession.id)
            professions.append(l.profession.to_dict(lang=lang))

    contact = serialize_provider_contact(provider, viewer_user)

    return {
        "id": provider.id,
        "user_id": provider.user_id,
        "display_name": provider.display_name,
        "business_name": provider.business_name,
        "provider_type": provider.provider_type,
        "avatar_url": provider.user.avatar_url if provider.user else None,
        "bio": provider.bio,
        "experience_years": provider.experience_years,
        "experience_details": provider.experience_details,
        "experience_verification_level": provider.experience_verification_level,
        "languages": _json_loads(provider.languages_json, ["English"]),
        "availability_status": provider.availability_status,
        "is_available_now": provider.is_available_now,
        "verification_status": provider.verification_status,
        "is_featured_sponsored": provider.is_featured_sponsored,
        "subscription_tier": provider.subscription_tier,
        "avg_rating": round(provider.avg_rating, 2),
        "total_reviews": provider.total_reviews,
        "completed_bookings_count": provider.completed_bookings_count,
        "response_time_minutes": provider.response_time_minutes,
        "is_demo": provider.is_demo,
        "starting_price": min_price,
        "service_modes": {
            "shop": provider.service_mode_shop,
            "visit_customer": provider.service_mode_visit,
            "own_premises": provider.service_mode_own_premises,
            "remote_online": provider.service_mode_remote,
        },
        "skills": [s.skill_name for s in provider.skills],
        "professions": professions,
        "services": [
            {
                "id": l.id,
                "profession_id": l.profession_id,
                "profession_name": l.profession.canonical_name if l.profession else "",
                "title": l.title,
                "description": l.description,
                "starting_price": l.starting_price,
                "price_unit": l.price_unit,
                "warranty_terms": l.warranty_terms,
                "is_emergency_supported": l.is_emergency_supported,
            }
            for l in listings
        ],
        "location": {
            "city": primary_loc.city if primary_loc else "",
            "town": primary_loc.town if primary_loc else "",
            "locality": primary_loc.locality if primary_loc else "",
            "pin_code": primary_loc.pin_code if primary_loc else "",
            # Never expose exact private residential address publicly; return approximate area & jittered/area coords
            "public_area_label": (primary_loc.public_area_label or f"{primary_loc.locality}, {primary_loc.city}") if primary_loc else "",
            "latitude": primary_loc.latitude if primary_loc else None,
            "longitude": primary_loc.longitude if primary_loc else None,
            "coverage_radius_km": primary_loc.coverage_radius_km if primary_loc else 10.0,
        },
        "distance_km": distance_km,
        "contact": contact,
    }


def serialize_provider_detail(provider: ProviderProfile, viewer_user=None, ref_lat: float | None = None, ref_lng: float | None = None, lang: str = "en") -> dict:
    base = serialize_provider_summary(provider, viewer_user=viewer_user, ref_lat=ref_lat, ref_lng=ref_lng, lang=lang)
    reviews = (
        Review.query.filter_by(provider_id=provider.id, moderation_status="published")
        .order_by(Review.created_at.desc())
        .all()
    )
    star_dist = {str(s): 0 for s in range(1, 6)}
    for r in reviews:
        star_dist[str(max(1, min(5, r.rating)))] += 1

    base["portfolios"] = [
        {"id": p.id, "title": p.title, "description": p.description, "image_url": p.image_url}
        for p in provider.portfolios
    ]
    base["verifications"] = [
        {
            "id": v.id,
            "document_type": v.document_type,
            "credential_title": v.credential_title,
            "issuer": v.issuer,
            "status": v.status,
        }
        for v in provider.verifications
    ]
    base["schedules"] = [
        {
            "day_of_week": s.day_of_week,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "is_available": s.is_available,
        }
        for s in sorted(provider.schedules, key=lambda x: x.day_of_week)
    ]
    base["working_hours"] = _json_loads(provider.working_hours_json, {})
    base["locations_all"] = [
        {
            "id": loc.id,
            "city": loc.city,
            "town": loc.town,
            "locality": loc.locality,
            "pin_code": loc.pin_code,
            "public_area_label": loc.public_area_label or f"{loc.locality}, {loc.city}",
            "latitude": loc.latitude,
            "longitude": loc.longitude,
            "coverage_radius_km": loc.coverage_radius_km,
            "is_primary": loc.is_primary,
        }
        for loc in provider.locations
    ]
    base["reviews"] = [r.to_dict() for r in reviews]
    base["rating_distribution"] = star_dist
    return base

from difflib import SequenceMatcher
import math
import re
from sqlalchemy.orm import selectinload
from ..models import Profession, ProfessionAlias, ProfessionTranslation, ProviderProfile, ProviderServiceListing, User
from .geo import haversine_km
from .serializers import serialize_provider_summary

# Problem description -> canonical profession keywords mapping for smart NLU search
PROBLEM_INTENT_KEYWORDS = {
    "Plumber": ["tap", "leak", "leaking", "pipe", "sink", "bathroom", "toilet", "drain", "flush", "water line", "geyser pipe", "plumbing"],
    "Electrician": ["wire", "wiring", "short circuit", "mcb", "switch", "socket", "fan", "light", "power", "inverter", "shock", "voltage"],
    "Cleaner": ["clean", "cleaning", "dust", "mop", "deep clean", "sofa clean", "kitchen clean", "sanitiz", "washroom"],
    "Housekeeping Worker": ["housekeeping", "maid", "daily chores", "utensils", "domestic help"],
    "Sweeper": ["sweep", "sweeper", "broom", "yard sweep", "street sweep", "garbage", "jhadoo", "జాడు", "ఊడ్చే"],
    "Carpenter": ["wood", "door", "hinge", "cupboard", "wardrobe", "furniture", "lock", "shelf", "cabinet"],
    "Painter": ["paint", "painting", "wall", "putty", "waterproof", "whitewash", "primer", "texture"],
    "Water Tank Cleaner": ["water tank", "overhead tank", "sump", "tank cleaning"],
    "Pest Control Professional": ["cockroach", "termite", "ant", "mosquito", "bedbug", "rat", "rodent", "pest"],
    "Gardener": ["garden", "lawn", "plants", "pruning", "landscaping", "trees"],
    "School Tutor": ["school", "homework", "tuition", "class 1", "class 10", "cbse", "icse", "state board"],
    "Mathematics Teacher": ["math", "maths", "mathematics", "algebra", "geometry", "calculus", "trigonometry"],
    "Science Teacher": ["science", "physics", "chemistry", "biology"],
    "Language Tutor": ["english", "telugu", "hindi", "spoken english", "grammar", "ielts"],
    "Music Teacher": ["music", "singing", "guitar", "piano", "keyboard", "carnatic", "vocal", "tabla"],
    "Dance Teacher": ["dance", "kuchipudi", "bharatanatyam", "hip hop", "choreography"],
    "Yoga Instructor": ["yoga", "pranayama", "meditation", "stretching"],
    "Fitness Trainer": ["gym", "fitness", "weight loss", "workout", "personal trainer"],
    "Car Mechanic": ["car", "engine", "brake", "clutch", "ac gas", "car service", "car breakdown"],
    "Bike Mechanic": ["bike", "scooter", "motorcycle", "two wheeler", "puncture", "chain", "activa"],
    "Mobile Repair Technician": ["phone", "mobile", "screen crack", "battery replace", "charging port", "smartphone"],
    "Laptop Repair Technician": ["laptop", "motherboard", "ssd", "ram", "keyboard", "hinge", "windows install"],
    "CCTV Installer": ["cctv", "camera", "dvr", "nvr", "surveillance", "security camera"],
    "Website Developer": ["website", "web app", "react", "ecommerce", "landing page", "wordpress"],
    "Photographer": ["photo", "wedding shoot", "portrait", "candid", "pre wedding"],
    "Electrician & AC Technician": ["ac", "air conditioner", "cooling", "split ac"],
    "Accountant": ["gst", "itr", "tax", "accounting", "bookkeeping", "audit", "balance sheet"],
    "Legal Professional": ["lawyer", "advocate", "legal", "contract", "property doc", "affidavit"],
    "Tailor": ["stitch", "blouse", "alteration", "suit", "pant", "dress"],
    "Beautician": ["bridal", "facial", "waxing", "mehendi", "hair", "salon at home"],
    "Catering": ["catering", "food", "party food", "biryani", "function meals"],
}


def _tokenize(text: str) -> list[str]:
    return [t for t in re.split(r"[^\w\u0900-\u097f\u0c00-\u0c7f]+", (text or "").lower()) if t]


def _fuzzy_score(a: str, b: str) -> float:
    a_l = (a or "").strip().lower()
    b_l = (b or "").strip().lower()
    if not a_l or not b_l:
        return 0.0
    if a_l == b_l:
        return 1.0
    if a_l in b_l or b_l in a_l:
        return 0.9
    return SequenceMatcher(None, a_l, b_l).ratio()


def match_professions(query: str, lang: str = "en") -> list[tuple[Profession, float]]:
    q = (query or "").strip().lower()
    if not q:
        return []
    tokens = _tokenize(q)

    professions = (
        Profession.query.options(
            selectinload(Profession.aliases),
            selectinload(Profession.translations),
            selectinload(Profession.subcategories),
        )
        .filter_by(is_approved=True, status="approved")
        .all()
    )
    scored: list[tuple[Profession, float]] = []

    for prof in professions:
        best = 0.0
        # Canonical name match
        best = max(best, _fuzzy_score(q, prof.canonical_name))
        for tok in tokens:
            if len(tok) >= 3:
                best = max(best, _fuzzy_score(tok, prof.canonical_name) * 0.92)

        # Parent category & description
        if q in (prof.parent_category or "").lower():
            best = max(best, 0.72)
        if q in (prof.description or "").lower():
            best = max(best, 0.68)

        # Aliases & local language terms
        for alias_obj in prof.aliases:
            s = _fuzzy_score(q, alias_obj.alias)
            best = max(best, s * 0.97)
            for tok in tokens:
                if len(tok) >= 3:
                    best = max(best, _fuzzy_score(tok, alias_obj.alias) * 0.9)

        # Translations
        for tr in prof.translations:
            best = max(best, _fuzzy_score(q, tr.display_name) * 0.98)

        # Subcategories
        for sub in prof.subcategories:
            best = max(best, _fuzzy_score(q, sub.name) * 0.92)

        # Problem-intent keywords
        intent_kws = PROBLEM_INTENT_KEYWORDS.get(prof.canonical_name, [])
        for kw in intent_kws:
            if kw in q:
                best = max(best, 0.88)
            else:
                for tok in tokens:
                    if len(tok) >= 3 and _fuzzy_score(tok, kw) >= 0.82:
                        best = max(best, 0.78)

        if best >= 0.52:
            scored.append((prof, round(best, 3)))

    scored.sort(key=lambda item: item[1], reverse=True)
    return scored


def search_providers(
    query: str = "",
    profession_id: int | None = None,
    category: str = "",
    ref_lat: float | None = None,
    ref_lng: float | None = None,
    radius_km: float = 25.0,
    city: str = "",
    locality: str = "",
    pin_code: str = "",
    sort_by: str = "relevance",
    provider_type: str = "",
    available_now: bool = False,
    available_today: bool = False,
    verified_only: bool = False,
    lang: str = "en",
    viewer_user=None,
) -> dict:
    q = (query or "").strip()
    matched_profs = match_professions(q, lang=lang) if q else []
    matched_prof_scores = {p.id: score for p, score in matched_profs}

    providers = (
        ProviderProfile.query.options(
            selectinload(ProviderProfile.user),
            selectinload(ProviderProfile.locations),
            selectinload(ProviderProfile.skills),
            selectinload(ProviderProfile.service_listings)
            .selectinload(ProviderServiceListing.profession)
            .selectinload(Profession.aliases),
            selectinload(ProviderProfile.service_listings)
            .selectinload(ProviderServiceListing.profession)
            .selectinload(Profession.translations),
            selectinload(ProviderProfile.service_listings)
            .selectinload(ProviderServiceListing.profession)
            .selectinload(Profession.subcategories),
        )
        .join(User, ProviderProfile.user_id == User.id)
        .filter(User.is_active == True, User.is_suspended == False)
        .all()
    )

    q_tokens = _tokenize(q)
    results = []

    for prov in providers:
        # Type filter
        if provider_type in ("individual", "business") and prov.provider_type != provider_type:
            continue
        if available_now and not prov.is_available_now:
            continue
        if available_today and prov.availability_status not in ("available_now", "available_today"):
            continue
        if verified_only and prov.verification_status != "verified":
            continue

        # Location & distance check
        best_dist = None
        location_matched = True
        if ref_lat is not None and ref_lng is not None:
            if prov.locations:
                dists = [haversine_km(ref_lat, ref_lng, loc.latitude, loc.longitude) for loc in prov.locations]
                best_dist = min(dists)
                # Allow remote/online providers even outside radius, otherwise enforce radius
                max_allowed = max(radius_km, max((loc.coverage_radius_km for loc in prov.locations), default=0))
                if best_dist > radius_km and not prov.service_mode_remote:
                    location_matched = False
            elif not prov.service_mode_remote:
                location_matched = False
        else:
            # Textual location filters when coordinates aren't specified
            if city or locality or pin_code:
                loc_ok = False
                for loc in prov.locations:
                    c_ok = (not city) or (city.lower() in (loc.city or "").lower() or city.lower() in (loc.town or "").lower())
                    l_ok = (not locality) or (locality.lower() in (loc.locality or "").lower())
                    p_ok = (not pin_code) or (pin_code == (loc.pin_code or ""))
                    if c_ok and l_ok and p_ok:
                        loc_ok = True
                        break
                if not loc_ok and not prov.service_mode_remote:
                    location_matched = False

        if not location_matched:
            continue

        # Category / Profession filter
        listings = [l for l in prov.service_listings if l.is_active]
        if profession_id:
            if not any(l.profession_id == profession_id for l in listings):
                continue
        if category:
            if not any(l.profession and category.lower() in (l.profession.parent_category or "").lower() for l in listings):
                continue

        # Relevance score
        relevance = 0.0
        if not q:
            relevance = 0.7
        else:
            # Profession match
            for l in listings:
                if l.profession_id in matched_prof_scores:
                    relevance = max(relevance, matched_prof_scores[l.profession_id])
                relevance = max(relevance, _fuzzy_score(q, l.title) * 0.95)
                if q.lower() in (l.description or "").lower():
                    relevance = max(relevance, 0.72)
            # Skill match
            for sk in prov.skills:
                relevance = max(relevance, _fuzzy_score(q, sk.skill_name) * 0.92)
                for tok in q_tokens:
                    if len(tok) >= 3:
                        relevance = max(relevance, _fuzzy_score(tok, sk.skill_name) * 0.85)
            # Provider name / bio match
            relevance = max(relevance, _fuzzy_score(q, prov.display_name) * 0.88)
            if prov.business_name:
                relevance = max(relevance, _fuzzy_score(q, prov.business_name) * 0.88)
            if q.lower() in (prov.bio or "").lower():
                relevance = max(relevance, 0.65)

            if relevance < 0.50:
                continue

        # Multi-signal ranking (never rank only by raw average rating)
        # Bayesian smoothed rating + review volume + reliability (completed bookings) + responsiveness + proximity + verification
        bayesian_rating = ((prov.avg_rating * prov.total_reviews) + (3.8 * 3)) / max(1, prov.total_reviews + 3)
        volume_bonus = min(1.0, math.log1p(prov.total_reviews) / 3.5)
        reliability_bonus = min(1.0, math.log1p(prov.completed_bookings_count) / 4.0)
        responsiveness_score = max(0.0, 1.0 - (min(prov.response_time_minutes, 180) / 180.0))
        availability_bonus = 1.0 if prov.is_available_now else (0.6 if prov.availability_status == "available_today" else 0.2)
        verified_bonus = 1.0 if prov.verification_status == "verified" else 0.0
        proximity_score = 1.0 / (1.0 + (best_dist or 5.0) / 5.0) if best_dist is not None else 0.5

        composite_score = (
            relevance * 0.34
            + proximity_score * 0.22
            + (bayesian_rating / 5.0) * 0.16
            + volume_bonus * 0.07
            + reliability_bonus * 0.07
            + responsiveness_score * 0.05
            + availability_bonus * 0.05
            + verified_bonus * 0.04
        )

        card = serialize_provider_summary(
            prov,
            viewer_user=viewer_user,
            ref_lat=ref_lat,
            ref_lng=ref_lng,
            lang=lang,
            distance_km=best_dist,
        )
        card["relevance_score"] = round(relevance, 3)
        card["ranking_score"] = round(composite_score, 4)
        results.append(card)

    # Sorting modes
    if sort_by == "nearest":
        results.sort(key=lambda x: (x["distance_km"] if x["distance_km"] is not None else 9999.0, -x["ranking_score"]))
    elif sort_by == "highest_rated":
        results.sort(key=lambda x: (-x["avg_rating"], -x["total_reviews"], -x["ranking_score"]))
    elif sort_by == "most_reviewed":
        results.sort(key=lambda x: (-x["total_reviews"], -x["avg_rating"]))
    elif sort_by == "most_experienced":
        results.sort(key=lambda x: (-x["experience_years"], -x["ranking_score"]))
    elif sort_by == "lowest_price":
        results.sort(key=lambda x: (x["starting_price"] if x["starting_price"] is not None else 999999.0, -x["ranking_score"]))
    elif sort_by == "highest_rated_verified":
        results = [r for r in results if r["verification_status"] == "verified"]
        results.sort(key=lambda x: (-x["avg_rating"], -x["total_reviews"]))
    else:
        results.sort(key=lambda x: (-x["ranking_score"], x["distance_km"] if x["distance_km"] is not None else 9999.0))

    return {
        "query": q,
        "total": len(results),
        "matched_professions": [p.to_dict(lang=lang) for p, _ in matched_profs[:5]],
        "providers": results,
    }

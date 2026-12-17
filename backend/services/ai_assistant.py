import json
import os
import requests
from .search_engine import match_professions, search_providers


def run_ai_assistant(
    message: str,
    user,
    ref_lat: float | None = None,
    ref_lng: float | None = None,
    city: str = "",
    lang: str = "en",
) -> dict:
    """
    Context-aware NearHelp AI Assistant.
    Always queries real platform DB records; never fabricates providers, prices, or ratings.
    Falls back cleanly to deterministic NLU when external LLM keys are not configured.
    """
    text = (message or "").strip()
    if not text:
        return {
            "reply": "Tell me what service or skill you are looking for (for example, 'My bathroom tap is leaking' or 'Need a Class 10 maths tutor'), and I will search real providers near you.",
            "suggested_professions": [],
            "providers": [],
            "suggest_custom_request": False,
            "mode": "fallback",
        }

    matched = match_professions(text, lang=lang)
    top_profs = [p.to_dict(lang=lang) for p, _ in matched[:3]]

    search_res = search_providers(
        query=text,
        ref_lat=ref_lat,
        ref_lng=ref_lng,
        radius_km=25.0,
        city=city,
        lang=lang,
        viewer_user=user,
    )
    providers = search_res["providers"][:4]

    # Build grounded checklist / advice based on matched profession
    primary_prof = top_profs[0]["canonical_name"] if top_profs else None
    prep_tips = []
    if primary_prof == "Plumber":
        prep_tips = [
            "Share whether the leak is from a tap cartridge, angle valve, or concealed pipe.",
            "Take a quick photo of the fitting and turn off the nearby isolation valve if water is flowing continuously.",
        ]
    elif "Teacher" in (primary_prof or "") or "Tutor" in (primary_prof or ""):
        prep_tips = [
            "Mention the student's grade/board (CBSE, ICSE, State, or Degree) and preferred schedule.",
            "Specify whether you prefer home visits or online sessions.",
        ]
    elif primary_prof in ("Cleaner", "Housekeeping Worker", "Sweeper"):
        prep_tips = [
            "Mention the home size (e.g., 2BHK, 3BHK, or commercial space) and whether cleaning supplies are provided.",
        ]
    else:
        prep_tips = [
            "Describe the problem clearly, share your locality, and attach photos if helpful so providers can give accurate estimates.",
        ]

    # Optional external LLM enhancement strictly grounded in DB results
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()

    grounded_context = {
        "matched_categories": [p["canonical_name"] for p in top_profs],
        "real_providers_found": [
            {
                "name": p["display_name"],
                "city": p["location"]["city"],
                "locality": p["location"]["locality"],
                "distance_km": p["distance_km"],
                "starting_price": p["starting_price"],
                "avg_rating": p["avg_rating"],
                "total_reviews": p["total_reviews"],
                "availability": p["availability_status"],
                "is_demo": p["is_demo"],
            }
            for p in providers
        ],
    }

    ai_reply = None
    ai_mode = "local_nlu"

    if groq_key or openai_key:
        try:
            endpoint = "https://api.groq.com/openai/v1/chat/completions" if groq_key else "https://api.openai.com/v1/chat/completions"
            api_key = groq_key or openai_key
            model = "llama-3.1-8b-instant" if groq_key else "gpt-4o-mini"
            sys_prompt = (
                "You are NearHelp AI Assistant. You ONLY recommend categories and providers present in the JSON context below. "
                "NEVER invent provider names, prices, ratings, or availability. Note that NearHelp charges a transparent 2% platform fee on bookings. "
                "If zero real providers are found, advise the user to submit 'Request a Service Not Listed'. Keep replies concise and helpful.\n"
                f"GROUNDED_DATABASE_CONTEXT: {json.dumps(grounded_context)}"
            )
            resp = requests.post(
                endpoint,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": text},
                    ],
                    "temperature": 0.2,
                    "max_tokens": 260,
                },
                timeout=8,
            )
            if resp.ok:
                data = resp.json()
                ai_reply = data["choices"][0]["message"]["content"].strip()
                ai_mode = "llm_grounded"
        except Exception:
            ai_reply = None

    if not ai_reply:
        if providers:
            cat_str = ", ".join(p["canonical_name"] for p in top_profs) if top_profs else "local services"
            ai_reply = (
                f"I matched your request to **{cat_str}** and found **{len(providers)}** matching provider(s) "
                f"in our database{' near ' + city if city else ''}. "
                f"Tip: {prep_tips[0]}"
            )
        elif top_profs:
            ai_reply = (
                f"Your request matches **{top_profs[0]['canonical_name']}**, but there are currently no matching providers "
                f"registered within your selected area. You can submit a **Request a Service Not Listed** or widen your search radius, "
                f"and we will notify you as soon as a provider joins."
            )
        else:
            ai_reply = (
                "I couldn't find an existing category or provider for that exact request yet. "
                "NearHelp supports any legitimate profession—click **Request a Service Not Listed** below so we can notify nearby professionals and add the category."
            )

    return {
        "reply": ai_reply,
        "suggested_professions": top_profs,
        "providers": providers,
        "prep_tips": prep_tips,
        "suggest_custom_request": len(providers) == 0,
        "mode": ai_mode,
    }

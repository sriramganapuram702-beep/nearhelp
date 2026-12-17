import os
import tempfile
import pytest

from backend.app import create_app
from backend.extensions import db


@pytest.fixture()
def client():
    fd, db_path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}",
            "DEV_OTP_FALLBACK": True,
            "SMTP_EMAIL": "",
            "SEED_DEMO_DATA": True,
        }
    )
    with app.test_client() as test_client:
        yield test_client
    with app.app_context():
        db.session.remove()
        db.engine.dispose()
    if os.path.exists(db_path):
        os.remove(db_path)


def _login_otp(client, email, role="customer", full_name="Test User"):
    r1 = client.post("/api/auth/request-otp", json={"email": email, "purpose": "login"})
    assert r1.status_code == 200
    otp = r1.get_json()["dev_otp_preview"]
    r2 = client.post(
        "/api/auth/verify-otp",
        json={"email": email, "otp": otp, "purpose": "login", "role": role, "full_name": full_name},
    )
    assert r2.status_code == 200
    return r2.get_json()


def test_health_and_seeded_professions(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    profs = client.get("/api/professions?lang=te").get_json()["professions"]
    assert len(profs) >= 60
    names = {p["canonical_name"] for p in profs}
    assert "Plumber" in names
    assert "Sweeper" in names
    assert "Mathematics Teacher" in names


def test_otp_auth_multi_user_isolation_and_onboarding(client):
    # First brand-new user via OTP starts with onboarding_completed=False
    u1 = _login_otp(client, "alice.new@example.com", role="customer", full_name="Alice")
    assert u1["is_new_user"] is True
    assert u1["user"]["onboarding_completed"] is False

    ob1 = client.post(
        "/api/auth/onboarding",
        json={"role": "customer", "full_name": "Alice Sharma", "city": "Hyderabad", "locality": "Madhapur", "pin_code": "500081"},
    )
    assert ob1.status_code == 200
    assert ob1.get_json()["user"]["onboarding_completed"] is True

    # Logout and sign in with a DIFFERENT email -> strict isolation & fresh onboarding
    client.post("/api/auth/logout")
    u2 = _login_otp(client, "bob.new@example.com", role="provider", full_name="Bob")
    assert u2["is_new_user"] is True
    assert u2["user"]["onboarding_completed"] is False
    assert u2["user"]["email"] == "bob.new@example.com"


def test_permanent_profile_sync_and_cross_module_isolation(client):
    _login_otp(client, "sync.user@example.com", role="customer", full_name="Sync User")
    client.post("/api/auth/onboarding", json={"role": "customer", "city": "Hyderabad", "locality": "Kondapur"})

    # Save recent searches first
    r1 = client.post("/api/profile/sync", json={"recent_searches": ["Plumber", "Cleaner"]})
    assert r1.status_code == 200

    # Edit profile name & location -> recent_searches must NOT be overwritten
    r2 = client.post(
        "/api/profile/sync",
        json={"full_name": "Sync User Updated", "location": {"city": "Bengaluru", "locality": "Indiranagar", "pin_code": "560038"}},
    )
    assert r2.status_code == 200
    user_data = r2.get_json()["user"]
    assert user_data["full_name"] == "Sync User Updated"
    assert user_data["customer_profile"]["city"] == "Bengaluru"
    assert user_data["customer_profile"]["recent_searches"] == ["Plumber", "Cleaner"]


def test_fuzzy_multilingual_location_search_and_privacy(client):
    # Typo query "plumer" near Madhapur Hyderabad
    res = client.get("/api/search?q=plumer&lat=17.4483&lng=78.3915&radius_km=15&sort_by=nearest")
    assert res.status_code == 200
    data = res.get_json()
    assert data["total"] >= 1
    first = data["providers"][0]
    assert "Plumber" in [p["canonical_name"] for p in first["professions"]]
    # Unauthenticated public API MUST NOT leak phone number for booking_only providers or private addresses
    assert "private_address" not in first["location"]
    assert first["contact"]["phone"] is None

    # Local Telugu term search "నల్లా"
    te_res = client.get("/api/search?q=నల్లా&city=Hyderabad")
    assert te_res.status_code == 200
    assert te_res.get_json()["total"] >= 1

    # Problem description search
    prob_res = client.get("/api/search?q=my%20bathroom%20tap%20is%20leaking&city=Hyderabad")
    assert prob_res.status_code == 200
    assert prob_res.get_json()["total"] >= 1


def test_custom_profession_missing_request_and_admin_approval(client):
    # 1. Customer requests a missing profession
    _login_otp(client, "seeker1@example.com", role="customer", full_name="Seeker One")
    req_res = client.post(
        "/api/service-requests",
        json={
            "requested_profession": "Solar Panel Pigeon Netting",
            "work_description": "Need anti-bird netting installed under rooftop solar panels.",
            "city": "Hyderabad",
            "locality": "Madhapur",
            "urgency": "normal",
        },
    )
    assert req_res.status_code == 201

    # 2. Provider registers & submits custom profession
    client.post("/api/auth/logout")
    _login_otp(client, "prov.custom@example.com", role="provider", full_name="Kiran Netting")
    client.post("/api/auth/onboarding", json={"role": "provider", "full_name": "Kiran Netting", "city": "Hyderabad", "locality": "Madhapur"})
    svc_res = client.post(
        "/api/provider/services",
        json={
            "custom_profession_name": "Solar Panel Pigeon Netting",
            "parent_category": "Home Services",
            "title": "UV-Stabilized Solar Netting",
            "starting_price": 1800,
            "skills": ["Bird Netting", "Solar Safety"],
        },
    )
    assert svc_res.status_code == 201
    sub_id = svc_res.get_json()["custom_submission"]["id"]

    # Non-admin cannot access admin endpoints
    assert client.get("/api/admin/overview").status_code == 403

    # 3. Admin logs in and approves custom profession -> customer gets notified & profession becomes searchable
    client.post("/api/auth/logout")
    login_adm = client.post("/api/auth/login", json={"email": "admin@nearhelp.in", "password": "NearHelpAdmin@2026"})
    assert login_adm.status_code == 200

    app_res = client.post(
        f"/api/admin/categories/submissions/{sub_id}/review",
        json={"action": "approve", "synonyms": ["pigeon net", "solar net"], "subcategories": ["Rooftop Solar Net"]},
    )
    assert app_res.status_code == 200
    assert app_res.get_json()["profession"]["is_approved"] is True

    # Search now returns the newly approved custom profession provider!
    search_res = client.get("/api/search?q=Solar%20Panel%20Pigeon%20Netting&city=Hyderabad")
    assert search_res.status_code == 200
    assert search_res.get_json()["total"] >= 1

    # Customer received notification
    client.post("/api/auth/logout")
    _login_otp(client, "seeker1@example.com")
    notifs = client.get("/api/notifications").get_json()["notifications"]
    assert any("Solar Panel Pigeon Netting" in n["title"] for n in notifs)


def test_booking_2_percent_app_charge_quotation_and_verified_review(client):
    # Provider sets up service
    _login_otp(client, "prov.work@example.com", role="provider", full_name="Mahesh Electrician")
    client.post("/api/auth/onboarding", json={"role": "provider", "full_name": "Mahesh Electrician", "phone": "+919900112233", "city": "Hyderabad", "locality": "Gachibowli"})
    profs = client.get("/api/professions?q=Electrician").get_json()["professions"]
    elec_id = profs[0]["id"]
    p_svc = client.post("/api/provider/services", json={"profession_id": elec_id, "title": "MCB Box Repair", "starting_price": 1000})
    prov_id = p_svc.get_json()["provider"]["id"]

    # Customer creates booking
    client.post("/api/auth/logout")
    _login_otp(client, "cust.work@example.com", role="customer", full_name="Divya Customer")
    client.post("/api/auth/onboarding", json={"role": "customer", "full_name": "Divya Customer", "city": "Hyderabad", "locality": "Gachibowli"})
    bk_res = client.post(
        "/api/bookings",
        json={
            "provider_id": prov_id,
            "service_title": "MCB Box Repair",
            "work_description": "Main breaker trips frequently.",
            "preferred_date": "2026-12-18",
            "preferred_time": "11:00",
            "service_location_text": "Gachibowli, Hyderabad",
            "quoted_price": 1000,
        },
    )
    assert bk_res.status_code == 201
    booking = bk_res.get_json()["booking"]
    assert booking["app_fee_percent"] == 2.0
    assert booking["app_fee_amount"] == 20.0
    assert booking["net_provider_amount"] == 980.0

    # Review BEFORE completion must be rejected!
    bad_rev = client.post("/api/reviews", json={"booking_id": booking["id"], "rating": 5, "comment": "Too early review"})
    assert bad_rev.status_code == 403

    # Provider completes booking with final_price=1500 -> 2% = 30.0, net = 1470.0
    client.post("/api/auth/logout")
    _login_otp(client, "prov.work@example.com")
    upd = client.patch(f"/api/bookings/{booking['id']}/status", json={"status": "completed", "final_price": 1500})
    assert upd.status_code == 200
    done_bk = upd.get_json()["booking"]
    assert done_bk["app_fee_amount"] == 30.0
    assert done_bk["net_provider_amount"] == 1470.0

    # Provider profile works endpoint shows No. of Works Done + Date + Price + 2% App Charge Deducted
    prov_works = client.get("/api/profile/works").get_json()
    assert prov_works["mode"] == "provider"
    assert prov_works["completed_works_count"] == 1
    assert prov_works["total_app_charges_deducted"] == 30.0
    assert prov_works["total_net_amount"] == 1470.0
    assert prov_works["works"][0]["date"] == "2026-12-18"
    assert prov_works["works"][0]["gross_price"] == 1500.0
    assert prov_works["works"][0]["app_fee_deducted"] == 30.0

    # Customer submits verified review & checks seeker ordered works
    client.post("/api/auth/logout")
    _login_otp(client, "cust.work@example.com")
    cust_works = client.get("/api/profile/works").get_json()
    assert cust_works["mode"] == "seeker"
    assert cust_works["total_works_count"] == 1
    assert cust_works["total_app_charges_deducted"] == 30.0

    rev_res = client.post("/api/reviews", json={"booking_id": booking["id"], "rating": 5, "title": "Safe & quick fix", "comment": "Fixed the MCB neatly."})
    assert rev_res.status_code == 201
    assert rev_res.get_json()["review"]["is_verified_booking"] is True

    # Duplicate review for same booking blocked
    dup_rev = client.post("/api/reviews", json={"booking_id": booking["id"], "rating": 4, "comment": "Duplicate attempt"})
    assert dup_rev.status_code == 409


def test_multi_quotation_and_auth_gated_ai(client):
    # AI assistant must be auth-gated (401 when logged out)
    assert client.post("/api/ai/assistant", json={"message": "Tap leaking"}).status_code == 401

    _login_otp(client, "ai.seeker@example.com", role="customer", full_name="AI Seeker")
    ai_res = client.post("/api/ai/assistant", json={"message": "My bathroom tap is leaking", "city": "Hyderabad"})
    assert ai_res.status_code == 200
    ai_data = ai_res.get_json()
    assert any(p["canonical_name"] == "Plumber" for p in ai_data["suggested_professions"])
    assert len(ai_data["providers"]) >= 1

    # Multi-quotation broadcast & provider response
    prov_id = ai_data["providers"][0]["id"]
    qr_res = client.post(
        "/api/quotations/request",
        json={
            "title": "Bathroom mixer replacement",
            "description": "Need old mixer replaced with new Jaquar fitting.",
            "city": "Hyderabad",
            "locality": "Madhapur",
            "preferred_date": "2026-12-20",
            "provider_ids": [prov_id],
        },
    )
    assert qr_res.status_code == 201

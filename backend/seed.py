import json
from datetime import datetime, timedelta, timezone
from .extensions import db
from .models import (
    AdminSetting,
    AvailabilitySchedule,
    Booking,
    CustomerProfile,
    CustomerServiceRequest,
    Profession,
    ProfessionAlias,
    ProfessionTranslation,
    ProviderLocation,
    ProviderPortfolio,
    ProviderProfile,
    ProviderServiceListing,
    ProviderSkill,
    Review,
    Subcategory,
    User,
    VerificationRecord,
    calculate_app_charges,
)
from .services.geo import sanitize_slug
from .services.security import hash_password


# Comprehensive multi-language initial profession catalog
# (canonical_name, parent_category, te_name, hi_name, aliases, subcategories, is_emergency, is_regulated, icon_name)
INITIAL_PROFESSIONS = [
    # HOME SERVICES
    ("Plumber", "Home Services", "ప్లంబర్ (కుళాయి రిపేర్)", "प्लंबर (नल मिस्त्री)", ["plumer", "plumbing", "pipe repair", "tap leak", "నల్లా", "కుళాయి", "नल", "पाइप"], ["Tap & Mixer Repair", "Pipe Leak Fix", "Bathroom Fitting"], True, False, "Wrench"),
    ("Electrician", "Home Services", "ఎలక్ట్రీషియన్", "इलेक्ट्रीशियन (बिजली मिस्त्री)", ["electrican", "wiring", "switch repair", "కరెంట్", "బిజలీ", "బిజలి"], ["Wiring & MCB", "Fan & Light Install", "Inverter Setup"], True, True, "Zap"),
    ("Sweeper", "Home Services", "స్వీపర్ (శుభ్రత కార్మికుడు)", "सफाई कर्मी (स्वीपर)", ["sweeping", "jhadoo", "జాడు", "ఊడ్చేవారు", "झाड़ू"], ["Outdoor Sweeping", "Premises Cleaning", "Drain Sweeping"], False, False, "Sparkles"),
    ("Cleaner", "Home Services", "క్లీనర్ (ఇంటి శుభ్రత)", "क्लीनर (सफाई)", ["deep cleaning", "home cleaning", "maid", "క్లీనింగ్", "सफाई"], ["Deep Home Cleaning", "Bathroom Sanitization", "Sofa & Carpet Cleaning"], False, False, "Sparkles"),
    ("Carpenter", "Home Services", "వడ్రంగి (కార్పెంటర్)", "बढ़ई (कारपेंटर)", ["woodwork", "furniture repair", "వడ్రంగి", "लकड़ी का काम"], ["Door & Hinge Repair", "Custom Wardrobe", "Furniture Assembly"], False, False, "Hammer"),
    ("Painter", "Home Services", "పెయింటర్", "पेंटर (रंगाई)", ["wall painting", "whitewash", "పుట్టీ", "रंगाई"], ["Interior Painting", "Exterior Waterproofing", "Texture Finish"], False, False, "Paintbrush"),
    ("Housekeeping Worker", "Home Services", "హౌస్ కీపింగ్", "हाउसकीपिंग वर्कर", ["domestic helper", "maid", "పనిమనిషి", "घरेलू मदद"], ["Daily Housekeeping", "Commercial Housekeeping"], False, False, "Home"),
    ("Gardener", "Home Services", "తోటమాలి", "माली", ["gardening", "lawn care", "తోట", "बागवानी"], ["Lawn Maintenance", "Plant Pruning"], False, False, "Trees"),
    ("Pest Control Professional", "Home Services", "పెస్ట్ కంట్రోల్", "पेस्ट कंट्रोल", ["termite", "cockroach", "చీమలు", "कीट नियंत्रण"], ["Termite Treatment", "Cockroach & Ant Control"], False, True, "ShieldAlert"),
    ("Water Tank Cleaner", "Home Services", "వాటర్ ట్యాంక్ క్లీనర్", "पानी की टंकी की सफाई", ["tank cleaning", "sump cleaning", "ట్యాంక్", "टंकी"], ["Overhead Tank Cleaning", "Underground Sump Cleaning"], False, False, "Droplets"),
    ("Mason", "Home Services", "మేస్త్రీ", "राजमिस्त्री", ["brickwork", "cement work", "తాపీ మేస్త్రీ", "मिस्त्री"], ["Tiling & Flooring", "Plastering & Brick"], False, False, "Building2"),
    ("Roofer", "Home Services", "రూఫర్ (పైకప్పు మరమ్మతు)", "छत मरम्मत", ["roof waterproofing", "slab leak", "పైకప్పు"], ["Roof Waterproofing", "Sheet Roofing"], False, False, "Home"),
    ("Construction Worker", "Home Services", "నిర్మాణ కార్మికుడు", "निर्माण मजदूर", ["civil labor", "helper", "కూలీ", "मजदूर"], ["Civil Renovation", "Site Assistance"], False, False, "HardHat"),
    ("Interior Designer", "Home Services", "ఇంటీరియర్ డిజైనర్", "इंटीरियर डिज़ाइनर", ["home decor", "modular kitchen", "ఇంటీరియర్"], ["Modular Kitchen", "3D Home Interiors"], False, False, "LayoutGrid"),

    # EDUCATION
    ("School Tutor", "Education", "స్కూల్ ట్యూటర్", "स्कूल ट्यूटर", ["home tuition", "homework help", "ట్యూషన్", "ट्यूशन"], ["Primary Classes (1-5)", "High School (6-10)"], False, False, "BookOpen"),
    ("College Tutor", "Education", "కాలేజ్ ట్యూటర్", "कॉलेज ट्यूटर", ["degree tuition", "btech tutor", "లెక్చరర్"], ["Engineering Subjects", "Commerce & Degree"], False, False, "GraduationCap"),
    ("Mathematics Teacher", "Education", "గణిత ఉపాధ్యాయుడు", "गणित शिक्षक", ["maths", "math tutor", "లెక్కలు", "गणित"], ["CBSE/ICSE Maths", "Olympiad & JEE Maths"], False, False, "Calculator"),
    ("Science Teacher", "Education", "సైన్స్ టీచర్", "विज्ञान शिक्षक", ["physics", "chemistry", "biology", "సైన్స్", "विज्ञान"], ["Physics & Chemistry", "Biology Coaching"], False, False, "Atom"),
    ("Language Tutor", "Education", "భాషా బోధకుడు", "भाषा शिक्षक", ["spoken english", "telugu tutor", "hindi tutor", "ఇంగ్లీష్"], ["Spoken English", "Telugu & Hindi"], False, False, "Languages"),
    ("Music Teacher", "Education", "సంగీత గురువు", "संगीत शिक्षक", ["guitar", "carnatic", "keyboard", "సంగీతం", "संगीत"], ["Vocal & Carnatic", "Guitar & Keyboard"], False, False, "Music"),
    ("Dance Teacher", "Education", "నృత్య గురువు", "नृत्य शिक्षक", ["kuchipudi", "choreography", "డాన్స్", "नृत्य"], ["Classical Dance", "Contemporary & Wedding"], False, False, "Sparkles"),
    ("Sports Coach", "Education", "స్పోర్ట్స్ కోచ్", "खेल कोच", ["cricket coach", "badminton", "ఆటలు"], ["Cricket & Athletics", "Badminton & Tennis"], False, False, "Trophy"),
    ("Competitive Exam Trainer", "Education", "పోటీ పరీక్షల శిక్షకుడు", "प्रतियोगी परीक्षा प्रशिक्षक", ["upsc", "ssc", "eamcet", "neet", "jee"], ["JEE & NEET", "Bank & SSC"], False, False, "Award"),
    ("Computer Instructor", "Education", "కంప్యూటర్ టీచర్", "कंप्यूटर प्रशिक्षक", ["coding", "ms office", "python", "కంప్యూటర్"], ["MS Office & Basics", "Programming & Python"], False, False, "Laptop"),
    ("Online Tutor", "Education", "ఆన్‌లైన్ ట్యూటర్", "ऑनलाइन ट्यूटर", ["remote tutor", "zoom classes", "ఆన్లైన్"], ["1-on-1 Live Online", "Doubt Clearing"], False, False, "Video"),

    # AUTOMOTIVE
    ("Bike Mechanic", "Automotive", "బైక్ మెకానిక్", "बाइक मैकेनिक", ["two wheeler", "scooter repair", "బైక్", "बाइक"], ["General Servicing", "Roadside Breakdown"], True, False, "Bike"),
    ("Car Mechanic", "Automotive", "కార్ మెకానిక్", "कार मैकेनिक", ["auto mechanic", "car service", "కారు", "कार"], ["Engine Diagnostics", "Brake & Clutch"], True, False, "Car"),
    ("Vehicle Electrician", "Automotive", "వెహికల్ ఎలక్ట్రీషియన్", "वाहन इलेक्ट्रीशियन", ["car battery", "ecm", "బ్యాటరీ"], ["Battery Jumpstart", "Car Wiring & Lighting"], True, False, "Zap"),
    ("Tyre Repairer", "Automotive", "టైర్ రిపేర్", "टायर मरम्मत", ["puncture", "tyre change", "పంచర్", "पंचर"], ["Tubeless Puncture", "Stepney Replacement"], True, False, "CircleDot"),
    ("Vehicle Washer", "Automotive", "వాహన వాషింగ్", "वाहन धुलाई", ["car wash", "bike wash", "కార్ వాష్"], ["Doorstep Foam Wash", "Interior Vacuuming"], False, False, "Droplets"),
    ("Automobile Technician", "Automotive", "ఆటోమొబైల్ టెక్నీషియన్", "ऑटोमोबाइल तकनीशियन", ["vehicle inspection", "ac gas"], ["Pre-purchase Inspection", "Car AC Service"], False, False, "Settings"),
    ("Roadside Assistance Provider", "Automotive", "రోడ్‌సైడ్ అసిస్టెన్స్", "रोडसाइड सहायता", ["towing", "emergency car", "టోయింగ్"], ["Emergency Towing", "Jumpstart & Fuel"], True, False, "Truck"),

    # TECHNOLOGY
    ("Mobile Repair Technician", "Technology", "మొబైల్ రిపేర్", "मोबाइल रिपेयर", ["phone screen", "smartphone repair", "ఫోన్", "मोबाइल"], ["Screen Replacement", "Battery & Charging Port"], False, False, "Smartphone"),
    ("Laptop Repair Technician", "Technology", "ల్యాప్‌టాప్ రిపేర్", "लैपटॉप रिपेयर", ["notebook repair", "ssd upgrade", "ల్యాప్టాప్"], ["OS & Software Fix", "Hardware & Hinge Repair"], False, False, "Laptop"),
    ("Computer Technician", "Technology", "కంప్యూటర్ టెక్నీషియన్", "कंप्यूटर तकनीशियन", ["pc repair", "desktop", "కంప్యూటర్"], ["PC Assembly", "Virus & Network Fix"], False, False, "Monitor"),
    ("Software Developer", "Technology", "సాఫ్ట్‌వేర్ డెవలపర్", "सॉफ्टवेयर डेवलपर", ["app developer", "python", "react", "సాఫ్ట్వేర్"], ["Custom Apps", "Automation Scripts"], False, False, "Code2"),
    ("Website Developer", "Technology", "వెబ్‌సైట్ డెవలపర్", "वेबसाइट डेवलपर", ["web design", "ecommerce", "వెబ్సైట్"], ["Business Websites", "E-Commerce Stores"], False, False, "Globe"),
    ("Network Technician", "Technology", "నెట్‌వర్క్ టెక్నీషియన్", "नेटवर्क तकनीशियन", ["wifi setup", "router", "lan", "వైఫై"], ["Home Mesh Wi-Fi", "Office LAN Cabling"], False, False, "Wifi"),
    ("CCTV Installer", "Technology", "సీసీటీవీ ఇన్‌స్టాలర్", "सीसीटीवी इंस्टॉलर", ["security camera", "dvr", "కెమెరా"], ["Home CCTV Kit", "Commercial Surveillance"], False, False, "Camera"),

    # CREATIVE SERVICES
    ("Photographer", "Creative Services", "ఫోటోగ్రాఫర్", "फोटोग्राफर", ["wedding photography", "portrait", "ఫోటో"], ["Event & Wedding", "Product & Portrait"], False, False, "Camera"),
    ("Videographer", "Creative Services", "వీడియోగ్రాఫర్", "वीडियोग्राफर", ["drone shoot", "event video", "వీడియో"], ["4K Event Shoot", "Promo Reels"], False, False, "Video"),
    ("Graphic Designer", "Creative Services", "గ్రాఫిక్ డిజైనర్", "ग्राफिक डिज़ाइनर", ["logo design", "poster", "డిజైన్"], ["Brand Identity & Logos", "Social Media Creatives"], False, False, "Palette"),
    ("Video Editor", "Creative Services", "వీడియో ఎడిటర్", "वीडियो एडिटर", ["reels editing", "youtube edit"], ["YouTube & Reels Edit", "Wedding Highlight Film"], False, False, "Film"),
    ("Content Writer", "Creative Services", "కంటెంట్ రైటర్", "कंटेंट राइटर", ["copywriter", "blog writer"], ["SEO Articles", "Website Copy"], False, False, "PenTool"),
    ("Makeup Artist", "Creative Services", "మేకప్ ఆర్టిస్ట్", "मेकअप आर्टिस्ट", ["bridal makeup", "mehendi", "మేకప్"], ["Bridal Makeup", "Party Makeup"], False, False, "Sparkles"),
    ("Event Decorator", "Creative Services", "ఈవెంట్ డెకరేటర్", "इवेंट डेकोरेटर", ["balloon decor", "mandap", "డెకరేషన్"], ["Birthday & Baby Shower", "Wedding Stage Decor"], False, False, "PartyPopper"),
    ("Animator", "Creative Services", "యానిమేటర్", "एनिमेटर", ["motion graphics", "2d animation"], ["Explainer Videos", "3D Motion Graphics"], False, False, "Clapperboard"),

    # PERSONAL & COMMUNITY SERVICES
    ("Tailor", "Personal and Community Services", "టైలర్ (దర్జీ)", "दर्जी (टेलर)", ["stitching", "alterations", "blouse", "దర్జీ", "सिलाई"], ["Blouse & Ethnic Wear", "Alterations & Repairs"], False, False, "Scissors"),
    ("Barber", "Personal and Community Services", "బార్బర్ (క్షౌరశాల)", "नाई", ["haircut at home", "grooming", "జుట్టు", "नाई"], ["Home Haircut", "Beard & Grooming"], False, False, "Scissors"),
    ("Beautician", "Personal and Community Services", "బ్యూటీషియన్", "ब्यूटीशियन", ["salon at home", "facial", "బ్యూటీ"], ["Home Facial & Waxing", "Hair Styling"], False, False, "Heart"),
    ("Fitness Trainer", "Personal and Community Services", "ఫిట్‌నెస్ ట్రైనర్", "फिटनेस ट्रेनर", ["personal trainer", "gym coach"], ["Weight Loss Coaching", "Strength Training"], False, False, "Dumbbell"),
    ("Yoga Instructor", "Personal and Community Services", "యోగా గురువు", "योग प्रशिक्षक", ["pranayama", "meditation", "యోగా", "योग"], ["Home Yoga", "Therapeutic Yoga"], False, False, "Sun"),
    ("Motivational Speaker", "Personal and Community Services", "మోటివేషనల్ స్పీకర్", "मोटिवेशनल स्पीकर", ["keynote", "youth talk"], ["Corporate Workshops", "College Seminars"], False, False, "Mic"),
    ("Public Speaking Coach", "Personal and Community Services", "పబ్లిక్ స్పీకింగ్ కోచ్", "पब्लिक स्पीकिंग कोच", ["communication coach", "presentation"], ["Stage Confidence", "Executive Speaking"], False, False, "Mic"),
    ("Event Host", "Personal and Community Services", "ఈవెంట్ హోస్ట్ (యాంకర్)", "इवेंट होस्ट (एंकर)", ["anchor", "emcee"], ["Wedding Emcee", "Corporate Host"], False, False, "Mic"),
    ("Personal Assistant", "Personal and Community Services", "పర్సనల్ అసిస్టెంట్", "पर्सनल असिस्टेंट", ["errands", "elder support", "admin help"], ["Daily Errands", "Appointment Management"], False, False, "UserCheck"),

    # PROFESSIONAL SERVICES
    ("Accountant", "Professional Services", "అకౌంటెంట్", "अकाउंटेंट (लेखाकार)", ["bookkeeping", "gst filing", "ఖాతా"], ["GST & Bookkeeping", "Payroll & Tally"], False, True, "Calculator"),
    ("Tax Consultant", "Professional Services", "టాక్స్ కన్సల్టెంట్", "कर सलाहकार", ["itr", "income tax", "పన్ను"], ["Income Tax Return", "Business Tax Planning"], False, True, "FileText"),
    ("Business Consultant", "Professional Services", "బిజినెస్ కన్సల్టెంట్", "बिज़नेस कंसल्टेंट", ["startup advisor", "msme"], ["MSME Registration", "Growth Strategy"], False, False, "Briefcase"),
    ("Legal Professional", "Professional Services", "న్యాయ సలహాదారు (లాయర్)", "कानूनी सलाहकार (वकील)", ["advocate", "lawyer", "agreement", "వకీలు", "वकील"], ["Property Documentation", "Legal Agreements"], False, True, "Scale"),
    ("Architect", "Professional Services", "ఆర్కిటెక్ట్", "आर्किटेक्ट", ["building plan", "floor plan"], ["Residential Floor Plans", "3D Elevation"], False, True, "Compass"),
    ("Interior Consultant", "Professional Services", "ఇంటీరియర్ కన్సల్టెంట్", "इंटीरियर कंसल्टेंट", ["space planning", "vastu"], ["Space Optimization", "Material Selection"], False, False, "Layers"),
    ("Marketing Consultant", "Professional Services", "మార్కెటింగ్ కన్సల్టెంట్", "मार्केटिंग कंसल्टेंट", ["brand strategy", "local ads"], ["Local Growth Campaigns", "Brand Positioning"], False, False, "TrendingUp"),

    # BUSINESS SERVICES
    ("Printing Service", "Business Services", "ప్రింటింగ్ సర్వీస్", "प्रिंटिंग सेवा", ["brochures", "visiting cards", "ప్రింటింగ్"], ["Visiting Cards & Flyers", "Flex & Banners"], False, False, "Printer"),
    ("Advertising Service", "Business Services", "అడ్వర్టైజింగ్ సర్వీస్", "विज्ञापन सेवा", ["hoardings", "pamphlet"], ["Outdoor Hoardings", "Local Promotions"], False, False, "Megaphone"),
    ("Delivery Service", "Business Services", "డెలివరీ సర్వీస్", "डिलीवरी सेवा", ["courier", "parcel pickup", "డెలివరీ"], ["Same-Day City Parcel", "Document Pickup"], False, False, "Package"),
    ("Catering", "Business Services", "కేటరింగ్ సర్వీస్", "कैटरिंग सेवा", ["event food", "party catering", "వంట", "खानपान"], ["Home Party Catering", "Corporate Lunch Boxes"], False, False, "UtensilsCrossed"),
    ("Event Management", "Business Services", "ఈవెంట్ మేనేజ్‌మెంట్", "इवेंट मैनेजमेंट", ["wedding planner", "birthday"], ["Full Event Execution", "Sound & Lighting"], False, False, "Calendar"),
    ("Office Maintenance", "Business Services", "ఆఫీస్ మెయింటెనెన్స్", "ऑफिस रखरखाव", ["facility management", "amc"], ["Daily Facility Upkeep", "Electrical & Plumbing AMC"], False, False, "Building"),
    ("Data Entry", "Business Services", "డేటా ఎంట్రీ", "डेटा एंट्री", ["typing", "excel digitization"], ["Spreadsheet Digitization", "Document Typing"], False, False, "Keyboard"),
    ("Digital Marketing", "Business Services", "డిజిటల్ మార్కెటింగ్", "डिजिटल मार्केटिंग", ["seo", "google ads", "social media"], ["Google Business Profile", "Social Media Ads"], False, False, "BarChart3"),
]


def seed_database():
    """Idempotently seed core multilingual professions, admin account, and clearly labeled demo records."""
    # 1. Admin Settings
    if not AdminSetting.query.filter_by(key="platform_fee_percent").first():
        db.session.add(AdminSetting(key="platform_fee_percent", value_json=json.dumps({"percent": 2.0, "label": "2% Transparent Platform Charge"})))
        db.session.commit()

    # 2. Professions Catalog
    prof_by_name: dict[str, Profession] = {p.canonical_name: p for p in Profession.query.all()}
    for name, parent, te_name, hi_name, aliases, subs, is_emerg, is_reg, icon in INITIAL_PROFESSIONS:
        if name in prof_by_name:
            continue
        prof = Profession(
            slug=sanitize_slug(name),
            canonical_name=name,
            parent_category=parent,
            description=f"Verified & community-trusted {name.lower()} services in your locality.",
            icon_name=icon,
            is_emergency=is_emerg,
            is_regulated=is_reg,
            is_featured=name in ("Plumber", "Electrician", "Sweeper", "Cleaner", "Mathematics Teacher", "Car Mechanic", "Mobile Repair Technician", "Photographer"),
            is_approved=True,
            status="approved",
        )
        db.session.add(prof)
        db.session.flush()
        prof_by_name[name] = prof

        # Translations
        db.session.add(ProfessionTranslation(profession_id=prof.id, language="en", display_name=name, description=prof.description))
        db.session.add(ProfessionTranslation(profession_id=prof.id, language="te", display_name=te_name, description=prof.description))
        db.session.add(ProfessionTranslation(profession_id=prof.id, language="hi", display_name=hi_name, description=prof.description))

        # Aliases
        for al in set([name.lower()] + aliases):
            db.session.add(ProfessionAlias(profession_id=prof.id, alias=al.lower(), language="local"))

        # Subcategories
        for sub_name in subs:
            db.session.add(Subcategory(profession_id=prof.id, name=sub_name, slug=sanitize_slug(sub_name)))

    db.session.commit()

    # 3. Admin Account (real operational admin)
    admin_user = User.query.filter_by(email="admin@nearhelp.in").first()
    if not admin_user:
        admin_user = User(
            email="admin@nearhelp.in",
            phone="+919000000001",
            password_hash=hash_password("NearHelpAdmin@2026"),
            role="admin",
            full_name="NearHelp Platform Admin",
            preferred_language="en",
            email_verified=True,
            phone_verified=True,
            onboarding_completed=True,
            referral_code="NHADMIN1",
            is_demo=False,
        )
        db.session.add(admin_user)
        db.session.flush()
        db.session.add(CustomerProfile(user_id=admin_user.id, city="Hyderabad", locality="Madhapur", pin_code="500081", latitude=17.4483, longitude=78.3915))
        db.session.commit()

    # 4. Demo Customer + Demo Showcase Providers (strictly flagged is_demo=True)
    demo_customer = User.query.filter_by(email="customer.demo@nearhelp.in").first()
    if not demo_customer:
        demo_customer = User(
            email="customer.demo@nearhelp.in",
            phone="+919848011223",
            password_hash=hash_password("DemoCustomer@2026"),
            role="customer",
            full_name="Ananya Rao (Demo)",
            preferred_language="en",
            email_verified=True,
            phone_verified=True,
            onboarding_completed=True,
            referral_code="NHCUST01",
            consent_phone_share=False,
            is_demo=True,
        )
        db.session.add(demo_customer)
        db.session.flush()
        db.session.add(
            CustomerProfile(
                user_id=demo_customer.id,
                city="Hyderabad",
                town="Hyderabad",
                locality="Madhapur",
                pin_code="500081",
                latitude=17.4483,
                longitude=78.3915,
                search_radius_km=15.0,
            )
        )
        db.session.commit()

    demo_providers_spec = [
        {
            "email": "ramesh.plumber.demo@nearhelp.in",
            "full_name": "Ramesh Kumar",
            "display_name": "Ramesh Plumbing & Tank Care",
            "business_name": "Ramesh Plumbing & Tank Care",
            "provider_type": "individual",
            "phone": "+919848100101",
            "city": "Hyderabad",
            "locality": "Madhapur",
            "pin_code": "500081",
            "lat": 17.4501,
            "lng": 78.3928,
            "exp_years": 9.0,
            "exp_level": "work_history_verified",
            "exp_details": "9 years handling residential plumbing, bathroom fittings, and overhead tank sanitation across Madhapur & Kondapur.",
            "languages": ["English", "Telugu", "Hindi"],
            "bio": "Fast, clean residential plumbing specialist covering tap replacements, concealed leaks, bathroom fittings, and overhead water tank cleaning.",
            "professions": [
                ("Plumber", "Emergency Tap & Pipe Leak Repair", 350.0, "per_visit", "30-day workmanship warranty", True),
                ("Water Tank Cleaner", "Overhead & Sump Tank Sanitization", 850.0, "fixed", "Food-grade sanitization guarantee", False),
            ],
            "skills": ["Leak Detection", "Bathroom Fitting", "CPVC & UPVC Piping", "Water Tank Cleaning", "Geyser Plumbing"],
            "rating": 4.8,
            "reviews_count": 2,
            "completed": 14,
            "available_now": True,
            "verified": "verified",
            "phone_mode": "booking_only",
            "wa": True,
        },
        {
            "email": "lakshmi.tutors.demo@nearhelp.in",
            "full_name": "Lakshmi Narayana",
            "display_name": "Lakshmi Academic & Maths Studio",
            "business_name": "Lakshmi Academic & Maths Studio",
            "provider_type": "individual",
            "phone": "+919848100102",
            "city": "Hyderabad",
            "locality": "Kukatpally",
            "pin_code": "500072",
            "lat": 17.4932,
            "lng": 78.4012,
            "exp_years": 7.0,
            "exp_level": "qualification_verified",
            "exp_details": "M.Sc. Mathematics graduate; 7 years coaching CBSE, ICSE, and Telangana State Board students (Classes 6–12).",
            "languages": ["English", "Telugu"],
            "bio": "Concept-first Mathematics and Science tutoring with weekly progress reports, available both at student's home and live online.",
            "professions": [
                ("Mathematics Teacher", "1-on-1 School & Board Maths Coaching", 500.0, "per_hour", "Free 30-min diagnostic session", False),
                ("School Tutor", "All-Subject Homework & Exam Prep", 450.0, "per_hour", None, False),
            ],
            "skills": ["CBSE Maths", "Algebra & Trigonometry", "Science Foundation", "Online Interactive Classes"],
            "rating": 4.9,
            "reviews_count": 1,
            "completed": 22,
            "available_now": True,
            "verified": "verified",
            "phone_mode": "public",
            "wa": True,
        },
        {
            "email": "suresh.electro.demo@nearhelp.in",
            "full_name": "Suresh Reddy",
            "display_name": "VoltSafe Electrical & CCTV Services",
            "business_name": "VoltSafe Electrical & CCTV Services",
            "provider_type": "business",
            "phone": "+919848100103",
            "city": "Hyderabad",
            "locality": "Gachibowli",
            "pin_code": "500032",
            "lat": 17.4418,
            "lng": 78.3522,
            "exp_years": 11.0,
            "exp_level": "qualification_verified",
            "exp_details": "Licensed wireman & certified CCTV technician serving gated communities and offices in West Hyderabad.",
            "languages": ["English", "Telugu", "Hindi"],
            "bio": "24x7 emergency electrical troubleshooting, MCB distribution upgrades, inverter installation, and HD CCTV camera setup.",
            "professions": [
                ("Electrician", "Short-Circuit & MCB Diagnostics", 400.0, "per_visit", "60-day service warranty", True),
                ("CCTV Installer", "4-Camera HD CCTV Installation", 2400.0, "fixed", "1-year installation support", False),
            ],
            "skills": ["MCB & Wiring", "Inverter Backup", "CCTV DVR/NVR", "Smart Switches"],
            "rating": 4.7,
            "reviews_count": 1,
            "completed": 19,
            "available_now": True,
            "verified": "verified",
            "phone_mode": "booking_only",
            "wa": True,
        },
        {
            "email": "padma.clean.demo@nearhelp.in",
            "full_name": "Padma Devi",
            "display_name": "Padma Home Cleaning & Sweeping",
            "business_name": None,
            "provider_type": "individual",
            "phone": "+919848100104",
            "city": "Hyderabad",
            "locality": "Kondapur",
            "pin_code": "500084",
            "lat": 17.4605,
            "lng": 78.3611,
            "exp_years": 5.0,
            "exp_level": "portfolio_demonstrated",
            "exp_details": "5 years of residential deep cleaning, courtyard sweeping, and eco-safe kitchen sanitization.",
            "languages": ["Telugu", "Hindi"],
            "bio": "Dependable, thorough home cleaning, kitchen degreasing, and compound sweeping services with eco-friendly supplies.",
            "professions": [
                ("Cleaner", "2BHK / 3BHK Deep Cleaning", 1200.0, "fixed", "Satisfaction re-clean guarantee", False),
                ("Sweeper", "Courtyard & Apartment Premises Sweeping", 300.0, "per_visit", None, False),
            ],
            "skills": ["Deep Cleaning", "Sweeping", "Kitchen Sanitization", "Sofa Vacuuming"],
            "rating": 4.6,
            "reviews_count": 1,
            "completed": 11,
            "available_now": False,
            "verified": "verified",
            "phone_mode": "booking_only",
            "wa": False,
        },
        {
            "email": "vikram.auto.demo@nearhelp.in",
            "full_name": "Vikram Singh",
            "display_name": "Vikram Rapid Auto & Bike Care",
            "business_name": "Vikram Rapid Auto & Bike Care",
            "provider_type": "business",
            "phone": "+919848100105",
            "city": "Hyderabad",
            "locality": "Banjara Hills",
            "pin_code": "500034",
            "lat": 17.4175,
            "lng": 78.4368,
            "exp_years": 12.0,
            "exp_level": "work_history_verified",
            "exp_details": "12 years running multi-brand car & two-wheeler diagnostics and mobile roadside assistance.",
            "languages": ["English", "Hindi", "Telugu"],
            "bio": "Doorstep battery jumpstart, flat tyre fix, periodic car & bike servicing, and emergency roadside recovery.",
            "professions": [
                ("Car Mechanic", "Doorstep Car Diagnostics & Service", 700.0, "per_visit", "15-day checkup warranty", True),
                ("Bike Mechanic", "Two-Wheeler Full Service", 450.0, "per_visit", None, True),
            ],
            "skills": ["OBD Diagnostics", "Battery Jumpstart", "Tyre Puncture", "Engine Tune-Up"],
            "rating": 4.8,
            "reviews_count": 1,
            "completed": 27,
            "available_now": True,
            "verified": "verified",
            "phone_mode": "public",
            "wa": True,
        },
        {
            "email": "arjun.tech.demo@nearhelp.in",
            "full_name": "Arjun Varma",
            "display_name": "Arjun Digital & Laptop Studio",
            "business_name": "Arjun Digital & Laptop Studio",
            "provider_type": "individual",
            "phone": "+919848100106",
            "city": "Bengaluru",
            "locality": "Indiranagar",
            "pin_code": "560038",
            "lat": 12.9784,
            "lng": 77.6408,
            "exp_years": 6.0,
            "exp_level": "portfolio_demonstrated",
            "exp_details": "Full-stack web developer and certified laptop hardware specialist.",
            "languages": ["English", "Hindi", "Telugu"],
            "bio": "Same-day laptop SSD/RAM upgrades, OS recovery, and custom responsive business websites for local entrepreneurs.",
            "professions": [
                ("Laptop Repair Technician", "Laptop Diagnostics & SSD Upgrade", 500.0, "per_visit", "90-day hardware labor warranty", False),
                ("Website Developer", "Responsive Business Website", 8500.0, "fixed", "30-day launch support", False),
            ],
            "skills": ["React & TypeScript", "Laptop Motherboard", "SSD Upgrade", "Wi-Fi Mesh"],
            "rating": 4.9,
            "reviews_count": 1,
            "completed": 16,
            "available_now": True,
            "verified": "verified",
            "phone_mode": "booking_only",
            "wa": True,
        },
    ]

    created_demo_providers = []
    for spec in demo_providers_spec:
        existing_u = User.query.filter_by(email=spec["email"]).first()
        if existing_u:
            if existing_u.provider_profile:
                created_demo_providers.append(existing_u.provider_profile)
            continue

        u = User(
            email=spec["email"],
            phone=spec["phone"],
            password_hash=hash_password("DemoProvider@2026"),
            role="provider",
            full_name=spec["full_name"],
            preferred_language="en",
            email_verified=True,
            phone_verified=True,
            onboarding_completed=True,
            consent_phone_share=(spec["phone_mode"] == "public"),
            referral_code=f"NHDEMO{len(created_demo_providers) + 1}",
            is_demo=True,
        )
        db.session.add(u)
        db.session.flush()

        prov = ProviderProfile(
            user_id=u.id,
            display_name=spec["display_name"],
            business_name=spec["business_name"],
            provider_type=spec["provider_type"],
            bio=spec["bio"],
            experience_years=spec["exp_years"],
            experience_details=spec["exp_details"],
            experience_verification_level=spec["exp_level"],
            languages_json=json.dumps(spec["languages"]),
            phone_public_mode=spec["phone_mode"],
            whatsapp_enabled=spec["wa"],
            whatsapp_number=spec["phone"] if spec["wa"] else None,
            service_mode_visit=True,
            service_mode_remote=("Website Developer" in [p[0] for p in spec["professions"]] or "Mathematics Teacher" in [p[0] for p in spec["professions"]]),
            availability_status="available_now" if spec["available_now"] else "available_today",
            is_available_now=spec["available_now"],
            verification_status=spec["verified"],
            avg_rating=spec["rating"],
            total_reviews=spec["reviews_count"],
            completed_bookings_count=spec["completed"],
            response_time_minutes=12 if spec["available_now"] else 28,
            is_demo=True,
        )
        db.session.add(prov)
        db.session.flush()

        db.session.add(
            ProviderLocation(
                provider_id=prov.id,
                city=spec["city"],
                town=spec["city"],
                locality=spec["locality"],
                pin_code=spec["pin_code"],
                latitude=spec["lat"],
                longitude=spec["lng"],
                coverage_radius_km=15.0,
                public_area_label=f"{spec['locality']}, {spec['city']}",
                private_address="Demo Private Address (Protected)",
                is_primary=True,
            )
        )

        for sk in spec["skills"]:
            db.session.add(ProviderSkill(provider_id=prov.id, skill_name=sk))

        for prof_name, title, price, unit, warranty, emerg in spec["professions"]:
            prof_obj = prof_by_name.get(prof_name)
            if prof_obj:
                db.session.add(
                    ProviderServiceListing(
                        provider_id=prov.id,
                        profession_id=prof_obj.id,
                        title=title,
                        description=spec["bio"],
                        starting_price=price,
                        price_unit=unit,
                        warranty_terms=warranty,
                        is_emergency_supported=emerg,
                    )
                )

        if spec["verified"] == "verified":
            db.session.add(
                VerificationRecord(
                    provider_id=prov.id,
                    document_type="identity_and_trade",
                    credential_title="Demo Showcase Verification Record",
                    issuer="NearHelp Verification Desk",
                    status="verified",
                )
            )

        for day in range(7):
            db.session.add(AvailabilitySchedule(provider_id=prov.id, day_of_week=day, start_time="08:00", end_time="20:00", is_available=(day != 6)))

        created_demo_providers.append(prov)

    db.session.commit()

    # 5. Seed initial completed demo bookings + verified reviews (with 2% app fee breakdown)
    if Booking.query.count() == 0 and created_demo_providers:
        ramesh = created_demo_providers[0]
        lakshmi = created_demo_providers[1] if len(created_demo_providers) > 1 else ramesh
        charges1 = calculate_app_charges(950.0, 2.0)
        b1 = Booking(
            booking_code="NH-DEMO-1001",
            customer_user_id=demo_customer.id,
            provider_id=ramesh.id,
            profession_id=prof_by_name["Plumber"].id if "Plumber" in prof_by_name else None,
            service_title="Kitchen Sink Mixer & Pipe Leak Fix",
            work_description="Replaced leaking kitchen angle valve and sealed sink drain line.",
            preferred_date=(datetime.now() - timedelta(days=4)).strftime("%Y-%m-%d"),
            preferred_time="10:30",
            service_location_text="Madhapur, Hyderabad",
            service_latitude=17.4483,
            service_longitude=78.3915,
            status="completed",
            quoted_price=950.0,
            final_price=950.0,
            app_fee_percent=2.0,
            app_fee_amount=charges1["app_fee_amount"],
            net_provider_amount=charges1["net_provider_amount"],
            warranty_days=30,
            completed_at=datetime.now(timezone.utc) - timedelta(days=4),
        )
        charges2 = calculate_app_charges(1500.0, 2.0)
        b2 = Booking(
            booking_code="NH-DEMO-1002",
            customer_user_id=demo_customer.id,
            provider_id=lakshmi.id,
            profession_id=prof_by_name["Mathematics Teacher"].id if "Mathematics Teacher" in prof_by_name else None,
            service_title="Class 10 CBSE Trigonometry Coaching (3 hrs)",
            work_description="Focused board exam preparation and practice worksheets.",
            preferred_date=(datetime.now() - timedelta(days=2)).strftime("%Y-%m-%d"),
            preferred_time="17:00",
            service_location_text="Madhapur, Hyderabad",
            service_latitude=17.4483,
            service_longitude=78.3915,
            status="completed",
            quoted_price=1500.0,
            final_price=1500.0,
            app_fee_percent=2.0,
            app_fee_amount=charges2["app_fee_amount"],
            net_provider_amount=charges2["net_provider_amount"],
            completed_at=datetime.now(timezone.utc) - timedelta(days=2),
        )
        db.session.add_all([b1, b2])
        db.session.flush()

        db.session.add(
            Review(
                booking_id=b1.id,
                provider_id=ramesh.id,
                customer_user_id=demo_customer.id,
                rating=5,
                title="Punctual and clean plumbing fix",
                comment="Arrived on time in Madhapur, fixed the valve leak neatly, and shared transparent billing.",
                is_verified_booking=True,
                provider_response="Thank you for trusting NearHelp and our service!",
                provider_responded_at=datetime.now(timezone.utc) - timedelta(days=3),
            )
        )
        db.session.add(
            Review(
                booking_id=b2.id,
                provider_id=lakshmi.id,
                customer_user_id=demo_customer.id,
                rating=5,
                title="Clear concepts and patient teaching",
                comment="Explained trigonometry identities step by step. Highly recommended.",
                is_verified_booking=True,
            )
        )
        db.session.commit()

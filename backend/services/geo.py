import math
import re

# Built-in Indian cities, towns, localities & PIN codes for instant offline-capable geocoding
KNOWN_LOCATIONS = [
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Madhapur", "pin_code": "500081", "lat": 17.4483, "lng": 78.3915},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Gachibowli", "pin_code": "500032", "lat": 17.4401, "lng": 78.3489},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Kukatpally", "pin_code": "500072", "lat": 17.4948, "lng": 78.3996},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Banjara Hills", "pin_code": "500034", "lat": 17.4156, "lng": 78.4347},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Jubilee Hills", "pin_code": "500033", "lat": 17.4326, "lng": 78.4071},
    {"city": "Hyderabad", "town": "Secunderabad", "locality": "Secunderabad", "pin_code": "500003", "lat": 17.4399, "lng": 78.4983},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Ameerpet", "pin_code": "500016", "lat": 17.4375, "lng": 78.4482},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "LB Nagar", "pin_code": "500074", "lat": 17.3457, "lng": 78.5522},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Kondapur", "pin_code": "500084", "lat": 17.4622, "lng": 78.3568},
    {"city": "Hyderabad", "town": "Hyderabad", "locality": "Begumpet", "pin_code": "500016", "lat": 17.4447, "lng": 78.4664},
    {"city": "Vijayawada", "town": "Vijayawada", "locality": "Benz Circle", "pin_code": "520010", "lat": 16.4997, "lng": 80.6560},
    {"city": "Vijayawada", "town": "Vijayawada", "locality": "Moghalrajpuram", "pin_code": "520010", "lat": 16.5062, "lng": 80.6480},
    {"city": "Visakhapatnam", "town": "Visakhapatnam", "locality": "MVP Colony", "pin_code": "530017", "lat": 17.7413, "lng": 83.3340},
    {"city": "Visakhapatnam", "town": "Visakhapatnam", "locality": "Dwaraka Nagar", "pin_code": "530016", "lat": 17.7289, "lng": 83.3075},
    {"city": "Warangal", "town": "Warangal", "locality": "Hanamkonda", "pin_code": "506001", "lat": 18.0086, "lng": 79.5588},
    {"city": "Tirupati", "town": "Tirupati", "locality": "Tirupati Urban", "pin_code": "517501", "lat": 13.6288, "lng": 79.4192},
    {"city": "Bengaluru", "town": "Bengaluru", "locality": "Indiranagar", "pin_code": "560038", "lat": 12.9784, "lng": 77.6408},
    {"city": "Bengaluru", "town": "Bengaluru", "locality": "Koramangala", "pin_code": "560034", "lat": 12.9352, "lng": 77.6245},
    {"city": "Bengaluru", "town": "Bengaluru", "locality": "Whitefield", "pin_code": "560066", "lat": 12.9698, "lng": 77.7500},
    {"city": "Chennai", "town": "Chennai", "locality": "T Nagar", "pin_code": "600017", "lat": 13.0418, "lng": 80.2341},
    {"city": "Chennai", "town": "Chennai", "locality": "Adyar", "pin_code": "600020", "lat": 13.0012, "lng": 80.2565},
    {"city": "Mumbai", "town": "Mumbai", "locality": "Andheri West", "pin_code": "400053", "lat": 19.1364, "lng": 72.8296},
    {"city": "Mumbai", "town": "Mumbai", "locality": "Bandra West", "pin_code": "400050", "lat": 19.0596, "lng": 72.8295},
    {"city": "Delhi", "town": "New Delhi", "locality": "Connaught Place", "pin_code": "110001", "lat": 28.6315, "lng": 77.2167},
    {"city": "Pune", "town": "Pune", "locality": "Kothrud", "pin_code": "411038", "lat": 18.5074, "lng": 73.8077},
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two coordinates in kilometers."""
    r = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r * c, 2)


def resolve_location_query(query: str | None = None, pin_code: str | None = None, city: str | None = None):
    """Resolve city/locality/PIN code into coordinates using known locations table."""
    q = (query or "").strip().lower()
    pin = (pin_code or "").strip()
    c = (city or "").strip().lower()

    if pin:
        for loc in KNOWN_LOCATIONS:
            if loc["pin_code"] == pin:
                return loc

    if q:
        # Exact locality or city or pin match first
        for loc in KNOWN_LOCATIONS:
            if q in (loc["locality"].lower(), loc["city"].lower(), loc["town"].lower(), loc["pin_code"]):
                return loc
        # Partial match
        for loc in KNOWN_LOCATIONS:
            hay = f"{loc['locality']} {loc['town']} {loc['city']} {loc['pin_code']}".lower()
            if q in hay:
                return loc

    if c:
        for loc in KNOWN_LOCATIONS:
            if c in loc["city"].lower() or c in loc["town"].lower():
                return loc

    return None


def suggest_locations(query: str = ""):
    q = (query or "").strip().lower()
    if not q:
        return KNOWN_LOCATIONS
    results = []
    for loc in KNOWN_LOCATIONS:
        hay = f"{loc['locality']} {loc['town']} {loc['city']} {loc['pin_code']}".lower()
        if q in hay:
            results.append(loc)
    return results


def sanitize_slug(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", (text or "").strip().lower()).strip("-")
    return cleaned or "service"

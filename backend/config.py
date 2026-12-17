import os
from datetime import timedelta


def _default_sqlite_uri() -> str:
    custom_path = os.getenv("NEARHELP_DB_PATH")
    if custom_path:
        return f"sqlite:///{custom_path}"
    # On Vercel serverless without DATABASE_URL, filesystem outside /tmp is read-only
    if os.getenv("VERCEL"):
        return "sqlite:////tmp/nearhelp.db"
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "instance"))
    os.makedirs(base_dir, exist_ok=True)
    db_file = os.path.join(base_dir, "nearhelp.db")
    return f"sqlite:///{db_file}"


def _normalize_database_url(url: str | None) -> str:
    if not url:
        return _default_sqlite_uri()
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg://", 1)
    elif url.startswith("postgresql://") and "+psycopg" not in url:
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    return url


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "nearhelp-dev-secret-change-in-production-9f8a7b6c")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", SECRET_KEY)
    SQLALCHEMY_DATABASE_URI = _normalize_database_url(os.getenv("DATABASE_URL"))
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_pre_ping": True,
    }

    # Session & Cookie Security (long-lived persistent login across weeks)
    SESSION_COOKIE_NAME = "nearhelp_session"
    SESSION_DURATION_DAYS = 30
    PERMANENT_SESSION_LIFETIME = timedelta(days=30)
    COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true" or bool(os.getenv("VERCEL"))
    COOKIE_SAMESITE = "Lax"

    # SMTP OTP Configuration
    SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
    SMTP_EMAIL = os.getenv("SMTP_EMAIL", "")
    SMTP_APP_PASSWORD = os.getenv("SMTP_APP_PASSWORD", "")
    SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "NearHelp")
    DEV_OTP_FALLBACK = os.getenv("NEARHELP_DEV_OTP_FALLBACK", "true").lower() == "true"

    # Platform Fees
    PLATFORM_APP_FEE_PERCENT = float(os.getenv("PLATFORM_APP_FEE_PERCENT", "2.0"))

    # AI Integration
    GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")

    # File Upload Limits
    MAX_CONTENT_LENGTH = 8 * 1024 * 1024  # 8 MB
    SEED_DEMO_DATA = os.getenv("SEED_DEMO_DATA", "true").lower() == "true"

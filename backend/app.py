import os
from dotenv import load_dotenv
from flask import Flask, jsonify
from .config import Config
from .extensions import db, migrate
from .routes.admin import admin_bp
from .routes.auth import auth_bp, profile_bp
from .routes.bookings import bookings_bp
from .routes.discovery import discovery_bp
from .routes.provider import provider_bp
from .seed import seed_database

load_dotenv()


def create_app(test_config: dict | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    migrate.init_app(app, db)

    # Register blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(profile_bp)
    app.register_blueprint(discovery_bp)
    app.register_blueprint(provider_bp)
    app.register_blueprint(bookings_bp)
    app.register_blueprint(admin_bp)

    # Security & CORS headers
    @app.after_request
    def apply_security_headers(response):
        origin = response.headers.get("Access-Control-Allow-Origin")
        if not origin:
            req_origin = None
            from flask import request as fl_req

            req_origin = fl_req.headers.get("Origin")
            allowed = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")]
            if req_origin and (req_origin in allowed or os.getenv("VERCEL_URL")):
                response.headers["Access-Control-Allow-Origin"] = req_origin
                response.headers["Access-Control-Allow-Credentials"] = "true"
                response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
                response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    @app.errorhandler(404)
    def not_found(_err):
        return jsonify({"error": "Resource not found"}), 404

    @app.errorhandler(500)
    def internal_error(_err):
        return jsonify({"error": "Internal server error"}), 500

    with app.app_context():
        from sqlalchemy import inspect
        from .models import Profession

        try:
            if not inspect(db.engine).has_table("users"):
                db.create_all()
        except Exception as ddl_exc:
            db.session.rollback()
            app.logger.warning("DDL check skipped safely: %s", ddl_exc)

        if app.config.get("SEED_DEMO_DATA", True):
            try:
                if Profession.query.count() == 0:
                    seed_database()
            except Exception as seed_exc:
                db.session.rollback()
                app.logger.warning("Seed check skipped safely: %s", seed_exc)

    return app


app = create_app()

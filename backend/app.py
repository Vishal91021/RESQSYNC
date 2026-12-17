import os
from pathlib import Path
import sqlite3
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.routing import BaseConverter
from config import Config
from src.db.connection import close_db, init_db
from src.db.seed import seed_database
from src.routes.activity_logs import activity_logs_bp
from src.routes.allocations import allocations_bp
from src.routes.analytics import analytics_bp
from src.routes.auth import auth_bp
from src.routes.dispatches import dispatches_bp
from src.routes.health import health_bp
from src.routes.incident_needs import incident_needs_bp
from src.routes.incidents import incidents_bp
from src.routes.organizations import organizations_bp
from src.routes.resources import resources_bp
from src.routes.shelters import shelters_bp
from src.routes.stream import stream_bp
from src.routes.teams import teams_bp
from src.routes.units import units_bp
from src.routes.users import users_bp
from src.utils.errors import ApiError


class _NonApiPathConverter(BaseConverter):
    """Match any frontend SPA path while excluding /api and /api/*."""

    regex = r"(?!api(?:/|$)).*"
    part_isolating = False


def create_app(config_object=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_object)
    app.url_map.strict_slashes = False
    app.url_map.converters["non_api_path"] = _NonApiPathConverter

    trusted_proxies = max(0, int(app.config.get("TRUSTED_PROXY_COUNT", 0)))
    if trusted_proxies > 0:
        app.wsgi_app = ProxyFix(
            app.wsgi_app,
            x_for=trusted_proxies,
            x_proto=trusted_proxies,
            x_host=trusted_proxies,
        )

    origins = [o.strip() for o in app.config["CORS_ORIGINS"].split(",") if o.strip()]
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": origins,
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization"],
                "supports_credentials": True,
            }
        },
    )

    init_db(app.config["DATABASE_PATH"])
    if app.config.get("AUTO_SEED", False):
        seed_database(app.config["DATABASE_PATH"])

    app.teardown_appcontext(close_db)

    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)
    app.register_blueprint(organizations_bp)
    app.register_blueprint(users_bp)
    app.register_blueprint(incidents_bp)
    app.register_blueprint(incident_needs_bp)
    app.register_blueprint(resources_bp)
    app.register_blueprint(allocations_bp)
    app.register_blueprint(teams_bp)
    app.register_blueprint(units_bp)
    app.register_blueprint(dispatches_bp)
    app.register_blueprint(shelters_bp)
    app.register_blueprint(analytics_bp)
    app.register_blueprint(activity_logs_bp)
    app.register_blueprint(stream_bp)

    frontend_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"

    @app.after_request
    def apply_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

    @app.get("/", defaults={"path": ""})
    @app.get("/<non_api_path:path>")
    def serve_frontend(path: str):
        if not frontend_dist.is_dir():
            return jsonify({"error": "Frontend build not found"}), 404
        candidate = (frontend_dist / path).resolve()
        if path and str(candidate).startswith(str(frontend_dist.resolve())) and candidate.is_file():
            return send_from_directory(str(frontend_dist), path)
        return send_from_directory(str(frontend_dist), "index.html")

    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError):
        return jsonify({"error": err.message}), err.status_code

    @app.errorhandler(sqlite3.IntegrityError)
    def handle_sqlite_integrity(err: sqlite3.IntegrityError):
        app.logger.warning("Database integrity error: %s", err)
        return jsonify({"error": "Database constraint violation"}), 409

    @app.errorhandler(400)
    def handle_bad_request(_err):
        return jsonify({"error": "Bad request"}), 400

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"error": "Endpoint not found"}), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_err):
        return jsonify({"error": "Method not allowed"}), 405

    @app.errorhandler(Exception)
    def handle_unexpected_error(err: Exception):
        if isinstance(err, HTTPException):
            return jsonify({"error": err.description or "Request error"}), err.code or 500
        app.logger.exception("Unhandled server exception")
        return jsonify({"error": "Internal server error"}), 500

    return app


if __name__ == "__main__":
    application = create_app()
    debug_enabled = os.environ.get("RESQSYNC_DEBUG", "false").lower() == "true"
    application.run(host="127.0.0.1", port=5000, debug=debug_enabled, threaded=True)

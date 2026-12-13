# RESQSYNC — Emergency Response & Rescue Resource Coordination Platform

RESQSYNC is a full-stack emergency response and rescue resource coordination platform built with **React + Vite**, **Python Flask**, **SQLite**, and **Leaflet + OpenStreetMap**. It provides incident triage, advisory rule-based resource matching, dynamic shortage reallocation, responder fleet dispatch tracking, safe shelter occupancy management, and real-time Server-Sent Events (SSE) synchronization behind role-based JWT authentication.

---

## 1. Project Title and Overview

**RESQSYNC** unifies emergency incident intake, field responder readiness, relief inventory, rescue teams, safe shelters, and human-in-the-loop decision support inside a responsive dark-navy operations console. Every operational recommendation remains strictly **advisory**: RESQSYNC surfaces transparent multi-factor scoring and recalculations while human coordinators retain final dispatch and allocation authority.

---

## 2. Problem Statement

During urban floods, fires, structural collapses, earthquakes, and major road accidents, emergency coordinators face fragmented workflows:
- Incident reports, supply stock, rescue teams, and shelter occupancy live in disconnected spreadsheets or siloed channels.
- Dispatchers lack real-time visibility into unit proximity, stock shortages, and changing field availability.
- Opaque "black-box" recommendations erode operator trust when lives and time-critical logistics are at stake.

---

## 3. Project Objectives

1. **Centralize Situational Awareness**: Track incidents, responder units, rescue teams, relief resources, dispatches, and safe shelters in a single SQLite-backed source of truth.
2. **Deliver Transparent Advisory Matching**: Rank suitable available resources with explainable rule-by-rule scores rather than opaque heuristics.
3. **Support Dynamic Shortage Reallocation**: Automatically recalculate ranked alternatives when resources become unavailable or depleted, and persist coordinator decisions and stock changes.
4. **Synchronize Operations in Real Time**: Push Server-Sent Events (`/api/stream`) so connected dashboards, maps, and matching screens update without manual polling.
5. **Enforce Role-Based Safety**: Restrict dispatch, shelter capacity, inventory, and administrative controls by authenticated user role (`Coordinator`, `Organization / Resource Manager`, `Viewer`, `admin`, `dispatcher`, `responder`, `citizen`).

---

## 4. Key Features

- **Protected Operations Console & JWT Authentication**: Registration, login, server-side JWT `jti` revocation on logout (`/api/auth/logout`), session restoration (`/api/auth/me`), failed-login rate limiting, and protected React routes.
- **Operations Dashboard (`/dashboard`)**: Live SQLite KPIs (Total Incidents, New Incidents, Verified Incidents, Available Resources, Response Teams & fleet units), Recent Incident Reports with quick verification, Leaflet Map Preview, Emergency Statistics with Safe Shelter capacity totals, and Recent Activity feed.
- **Incident Management (`/incidents`)**: Full CRUD with confirmation delete modal, categories (`Fire`, `Flood`, `Earthquake`, `Building Collapse`, `Accident`), priorities (`Critical`, `High`, `Medium`, `Low`), verification states (`New`, `Under Review`, `Verified`, `Duplicate`), multi-filter search, and intake modal (`Report Incident`) with map coordinate picking.
- **Responder Units & Dispatch Lifecycle (`/units`, `/map`)**: Register units (`ambulance`, `fire_engine`, `rescue_squad`, `police`, `drone`), edit callsigns/types/capacity/GPS coordinates, update status (`available`, `dispatched`, `on_scene`, `offline`), atomic dispatch assignment with Haversine distance & ETA estimation, and lifecycle transitions (`en_route` → `arrived` → `cleared`).
- **Safe Shelters Management (`/shelters`)**: Create and edit relief shelters, adjust occupied/total capacity with over-capacity validation, view computed available capacity, and auto-transition `open` ↔ `full` states (plus manual `closed`).
- **Resource & Rescue Team Management (`/resources`, `/teams`)**: Full CRUD, search/filtering, availability tracking (`Available`, `Assigned`, `Unavailable`), capability tracking, and fresh timestamps.
- **Smart Resource Matching & Dynamic Reallocation (`/matching`)**: 6-rule transparent scoring engine, exclusion of unavailable/insufficient stock, structured `incident_needs` integration, stock-tracked `POST /api/allocations` with double-allocation and negative-stock prevention, and atomic `POST /api/allocations/<id>/reallocate`.
- **Interactive Command Map & Live Sync (`/map`)**: OpenStreetMap tiles centered on India (`22.9734, 78.6569`, zoom `5`), distinct category/unit/resource/shelter markers, popups, layer toggles, dispatch vector lines, tile error handling, and live SSE status pill (`LIVE SYNC`).
- **Operational Analytics & Audit Trail (`/analytics`)**: Summary counters, severity/category breakdowns, `incident_logs` timeline (`Recent Command Activity`), and system-wide `activity_logs` (`System & Audit Activity Logs`).

---

## 5. Technology Stack

| Layer | Technologies Used |
|---|---|
| **Frontend** | React `18.3.1`, Vite `6.1.0`, React Router DOM `7.1.5`, Leaflet `1.9.4`, React-Leaflet `4.2.1`, Lucide React `0.475.0`, OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) |
| **Backend** | Python `3.12`, Flask `3.1.0`, Flask-Cors `5.0.1`, PyJWT `2.10.1`, Werkzeug `3.1.3`, EventSource SSE (`/api/stream`) |
| **Database** | SQLite 3 (`backend/instance/resqsync.db`) with `PRAGMA foreign_keys = ON` and `sqlite3.Row` |
| **Testing** | `pytest 8.3.5` (30 automated backend API, RBAC, rate-limiting & DB tests), live HTTP verification |

---

## 6. Frontend Architecture

The React SPA (`frontend/src/`) uses:
- **`App.jsx` & `ProtectedRoute`**: Public landing (`/`, `/login`, `/register`) and JWT-authenticated operational shell (`AppShell`) serving `/dashboard`, `/incidents`, `/map`, `/resources`, `/matching`, `/teams`, `/units`, `/shelters`, and `/analytics`.
- **Context Providers**:
  - `AuthContext.jsx`: Connects directly to `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, and `/api/auth/me`, persisting bearer tokens in `localStorage` (`resqsync_token`) and exposing `canDispatch` and `canOperate` permission flags.
  - `LiveSyncContext.jsx`: Maintains a single `EventSource` connection to `/api/stream` with toast notifications and subscription hooks so all mounted pages reload automatically on server events.
- **API Client (`frontend/src/api/`)**: `client.js` injects `Authorization: Bearer <token>` and uses `VITE_API_BASE_URL` (defaulting to `/api` for both Vite dev proxy and Flask production static serving). Domain modules (`authApi.js`, `incidentsApi.js`, `resourcesApi.js`, `teamsApi.js`, `unitsApi.js`, `dispatchesApi.js`, `sheltersApi.js`) keep network logic decoupled from page components.

---

## 7. Backend Architecture

The Flask application (`backend/app.py` factory `create_app()`) organizes functionality cleanly into modular layers:
- **`backend/src/routes/` (15 Blueprints)**: `auth.py`, `incidents.py`, `incident_needs.py`, `resources.py`, `allocations.py`, `teams.py`, `units.py`, `dispatches.py`, `shelters.py`, `organizations.py`, `users.py`, `analytics.py`, `activity_logs.py`, `health.py`, `stream.py`.
- **`backend/src/middleware/auth.py`**: HS256 JWT generation (`sub`, `exp`, `jti`), token verification, SQLite-backed `revoked_tokens` denylist check, and `@auth_required` / `@role_required(...)` decorators.
- **`backend/src/services/`**:
  - `login_rate_limiter.py`: SQLite-backed rolling 15-minute failed-login tracking, lockout enforcement, IP rate limiting, and audit logging.
  - `matching_service.py`: Deterministic 100-point advisory scoring engine.
  - `dispatch_service.py`: Haversine distance, unit-type ETA speed estimates, unit recommendations, atomic unit dispatch & incident/unit status synchronization.
  - `event_bus.py`: Thread-safe `queue.Queue` broadcaster powering `/api/stream`.
- **`backend/src/models/` & `src/utils/`**: Parameterized SQL models (`user.py`, `organization.py`, `incident_need.py`, `activity_log.py`), structured `ApiError` exceptions, and input validators (`validators.py`).
- **Security & Production Serving**: Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), persistent brute-force login rate limiting (`429`), optional `ProxyFix` when `RESQSYNC_TRUSTED_PROXY_COUNT > 0`, `RESQSYNC_DEBUG` disabled by default (`False`), and static SPA fallback serving `frontend/dist/` when built.

---

## 8. Database Structure

SQLite schema defined in `backend/src/db/schema.sql` (`PRAGMA foreign_keys = ON`):

| Table | Purpose |
|---|---|
| `organizations` | Partner agencies (`Medical`, `Fire & Rescue`, `NGO`, `Government`, `Volunteer`, `Utility`, `Logistics`) |
| `users` | Registered operators and read-only users with Werkzeug salted password hashes (`scrypt`/`pbkdf2`) and `role` checks |
| `revoked_tokens` | Logged-out JWT `jti` identifiers enforced server-side until token expiration |
| `login_attempt_events` | Persistent rolling-window timestamps for failed login tracking (`account` and `ip` scopes) |
| `login_lockouts` | Active 15-minute lockout deadlines persisting across Flask server restarts |
| `incidents` | Emergency reports with category, `severity`, `priority`, `verification_status`, `reported_needs`, `status`, GPS coordinates, and timestamps |
| `incident_needs` | Structured resource requirements linked to `incidents(id)` via `ON DELETE CASCADE` |
| `incident_logs` | Incident-specific command & dispatch timeline (`incident_reported`, `incident_updated`, `unit_dispatched`, `unit_arrived`, `unit_cleared`, `resource_allocated`, `resource_released`, `resource_reallocated`, `coordinator_decision`) |
| `resources` | Relief stock & equipment inventory (`name`, `resource_type`, `quantity >= 0`, `location`, coordinates, `organization`, `availability`) |
| `rescue_teams` | Specialized teams (`team_name`, `organization`, `capability`, `current_location`, `status`) |
| `responder_units` | GPS-tracked response vehicles/drones (`callsign` unique, `unit_type`, `status`, coordinates, `capacity`, `leader_user_id`) |
| `dispatches` | Unit-to-incident assignments linking `incidents(id)` and `responder_units(id)` with `distance_km`, `eta_minutes`, and timestamps |
| `shelters` | Relief shelters (`capacity_total`, `capacity_used`, `status` in `open`/`full`/`closed`, supplies, phone, coordinates) |
| `allocations` | Stock-tracked resource allocations (`Active`, `Released`, `Cancelled`, `Proposed`, `Approved`) linked to incidents and resources |
| `coordinator_decisions` | Recorded human matching & reallocation choices (`reallocated`, `marked_unavailable`, `selected`, `no_match_acknowledged`, `deferred`) |
| `activity_logs` | System-wide immutable audit log (`entity_type`, `entity_id`, `actor_id`, `actor_name`, `action`, `details`, `created_at`) |

---

## 9. Project Folder Structure

```text
RESQSYNC/
├── .env.example                   # Safe environment placeholder template (no secrets)
├── .gitignore
├── LICENSE                        # MIT License + third-party attribution notices
├── README.md
├── backend/
│   ├── app.py                     # Flask app factory, ProxyFix, security headers & SPA static serving
│   ├── config.py                  # Config & TestConfig (env-driven SECRET_KEY, rate limits, DB path, CORS, JWT TTL)
│   ├── requirements.txt           # Flask, Flask-Cors, PyJWT, Werkzeug, pytest
│   ├── instance/
│   │   └── resqsync.db            # Auto-initialized SQLite database (gitignored)
│   ├── src/
│   │   ├── db/                    # connection.py, schema.sql, seed.py
│   │   ├── middleware/            # auth.py (JWT creation, revocation, @role_required)
│   │   ├── models/                # activity_log.py, base.py, incident_need.py, organization.py, user.py
│   │   ├── routes/                # 15 modular Flask Blueprints
│   │   ├── services/              # dispatch_service.py, login_rate_limiter.py, matching_service.py, event_bus.py
│   │   └── utils/                 # errors.py, validators.py
│   └── tests/                     # 12 pytest modules (30 automated backend tests)
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js             # Dev server (port 5173) + /api proxy -> 127.0.0.1:5000
│   └── src/
│       ├── api/                   # REST client & endpoint wrappers
│       ├── components/            # auth, common, dashboard, dispatch, incidents, landing, layout, map, resources, teams
│       ├── context/               # AuthContext.jsx, LiveSyncContext.jsx
│       ├── data/                  # Offline sample fallback constants (mockDashboardData.js, mockMapData.js)
│       ├── pages/                 # Landing, Login, Register, Dashboard, Incidents, CommandCenter, Matching, Resources, Teams, Units, Shelters, Analytics
│       ├── styles/                # tokens.css, global.css, landing.css
│       └── utils/                 # authValidation.js, constants.js, geo.js
├── docs/
│   ├── architecture_diagram.png
│   ├── RESQSYNC_Final_Demo_Script.md
│   ├── RESQSYNC_Hackathon_Presentation.pptx
│   └── RESQSYNC_Hackathon_Presentation.pdf
└── screenshots/                   # Captured 1440x900 live UI screenshots
```

---

## 10. Installation Requirements

- **Windows 10 / 11** with **PowerShell 5.1+**
- **Python 3.12+** (with `venv` and `pip`)
- **Node.js 18+** and **npm**
- Internet connectivity for loading OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`)

---

## 11. Step-by-Step Setup Instructions

### Backend Setup (Windows PowerShell)

```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Optional environment variables (template in `.env.example`, defaults in `backend/config.py`):
- `RESQSYNC_SECRET_KEY`: Secret key for HS256 JWT signing (set a strong random key in production).
- `RESQSYNC_JWT_HOURS`: Token expiry hours (default `24`).
- `RESQSYNC_DB_PATH`: SQLite database path (default `backend/instance/resqsync.db`).
- `RESQSYNC_AUTO_SEED`: `true` / `false` (default `true` — seeds initial sample data only when tables are empty).
- `RESQSYNC_CORS_ORIGINS`: Comma-separated allowed origins (default `http://localhost:5173,http://127.0.0.1:5173`).
- `RESQSYNC_DEBUG`: `false` by default; set `true` only during local debugging.
- `RESQSYNC_LOGIN_ACCOUNT_MAX_ATTEMPTS`: Failed login threshold per account per window (default `10`).
- `RESQSYNC_LOGIN_IP_MAX_ATTEMPTS`: Failed login threshold per IP across usernames (default `20`).
- `RESQSYNC_LOGIN_WINDOW_SECONDS`: Rolling attempt window in seconds (default `900` / 15 min).
- `RESQSYNC_LOGIN_LOCKOUT_SECONDS`: Lockout duration in seconds after exceeding limit (default `900` / 15 min).
- `RESQSYNC_TRUSTED_PROXY_COUNT`: Number of trusted reverse proxies for `ProxyFix` (`0` disables trusting forwarded IP headers).

### Frontend Setup (Windows PowerShell)

```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\frontend
npm install
```

---

## 12. How to Run Frontend and Backend

### Development Mode (Two Terminals)

**Terminal 1 — Flask API (`http://127.0.0.1:5000`):**
```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\backend
.\.venv\Scripts\python.exe app.py
```

**Terminal 2 — React + Vite Dev Server (`http://localhost:5173`):**
```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\frontend
npm run dev
```

### Production Build & Single-Server Mode

```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\frontend
npm run build

cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\backend
.\.venv\Scripts\python.exe app.py
```
When `frontend/dist` exists, Flask serves the built SPA directly alongside `/api/*` with `debug=False`.

### Automated Backend Test Suite

```powershell
cd C:\Users\drash\OneDrive\Desktop\RESQSYNC\backend
.\.venv\Scripts\pytest.exe -v
```

---

## 13. API Overview

| Prefix / Route | Methods | Description |
|---|---|---|
| `/api/health` | `GET` | Health status check |
| `/api/stream` | `GET` | Server-Sent Events (SSE) live update stream |
| `/api/auth` | `POST /register`, `POST /login`, `POST /logout`, `GET /me` | Registration, JWT login, server-side token revocation, current user |
| `/api/incidents` | `GET`, `POST`, `GET /<id>`, `PUT/PATCH /<id>`, `DELETE /<id>` | Incident CRUD, search, category/priority/verification filters & incident logs |
| `/api/incidents/<id>/needs` & `/api/incident-needs` | `GET`, `POST`, `PUT/PATCH /<id>`, `DELETE /<id>` | Structured incident resource requirement CRUD |
| `/api/incidents/<id>/recommended-units` | `GET` | Distance + category ranked available responder units |
| `/api/resources` | `GET`, `POST`, `PUT/PATCH /<id>`, `DELETE /<id>` | Resource inventory CRUD & filtering |
| `/api/resources/match` & `/api/resources/decisions` | `GET`, `POST` | Advisory rule-based matching & coordinator decision log |
| `/api/allocations` | `GET`, `POST`, `PATCH /<id>`, `POST /<id>/reallocate`, `GET /suggestions`, `GET/POST /decisions` | Stock-tracked allocations, release, and atomic shortage reallocation |
| `/api/teams` | `GET`, `POST`, `PUT/PATCH /<id>`, `DELETE /<id>` | Rescue team CRUD & status management |
| `/api/units` | `GET`, `POST`, `PATCH /<id>` | Responder fleet CRUD, coordinates, and status updates |
| `/api/dispatches` | `GET`, `POST`, `PATCH /<id>` | Unit assignment & lifecycle transitions (`en_route` → `arrived` → `cleared`) |
| `/api/shelters` | `GET`, `POST`, `PATCH /<id>` | Safe shelter creation, occupancy validation & status updates |
| `/api/organizations` & `/api/users` & `/api/roles` | `GET`, `POST`, `PUT/PATCH`, `DELETE` | Organization management, role catalog, and Admin/Coordinator user RBAC management |
| `/api/analytics/summary` | `GET` | Aggregated incident, unit, shelter, and recent command log metrics |
| `/api/activity-logs` | `GET`, `POST` | Queryable system-wide audit logs |

---

## 14. Authentication and User Roles

RESQSYNC uses **Werkzeug** salted password hashing and **HS256 JWT Bearer tokens** (`jti` revocation on logout).

| Role | Access Capabilities |
|---|---|
| `admin` | Full system access including user/organization administration, unit/shelter/dispatch management, incident/resource/team CRUD |
| `dispatcher` | Operational command, unit registration & dispatch, shelter management, incident/resource/team CRUD, user directory view |
| `Coordinator` | Incident triage/verification, unit registration & dispatch, shelter updates, smart resource matching, allocations & reallocation, user management |
| `Organization / Resource Manager` | Resource CRUD, rescue team CRUD, shelter creation/occupancy updates, stock allocations & reallocation |
| `responder` | Field dispatch status updates (`arrived`/`cleared`), unit status updates, shelter occupancy/status updates |
| `Viewer` / `citizen` | Read-only access to dashboards, maps, analytics, and matching views; allowed to submit new incident intake reports, blocked (`403`) from modifying/deleting records or dispatching |

**Seeded Demo Accounts (`backend/src/db/seed.py`, password: `resqsync123`):**
- Admin: `admin@resqsync.org`
- Dispatcher: `dispatcher@resqsync.org`
- Responder: `responder@resqsync.org`
- Citizen (Read-Only): `citizen@resqsync.org`

*(Self-registration at `/register` supports `Coordinator`, `Organization / Resource Manager`, and `Viewer`; attempts to self-register privileged `admin`/`dispatcher`/`responder` roles safely downgrade to `citizen`.)*

**Brute-Force & Rate-Limit Protection (`backend/src/services/login_rate_limiter.py`):**
- Maximum **10 failed login attempts** per normalized email within a rolling **15-minute** (`900s`) window, triggering a persistent **15-minute lockout** (`HTTP 429`: *"Too many failed login attempts. Please try again after 15 minutes."*).
- Persistent **IP-based rate limiting** (default `20` failed attempts per 15-minute rolling window across usernames) protects against username-spraying attacks.
- Client IPs rely on `request.remote_addr` and ignore spoofed `X-Forwarded-For` headers unless `RESQSYNC_TRUSTED_PROXY_COUNT > 0` configures Werkzeug `ProxyFix`.
- Successful login resets the account's failed-attempt counter, while lock state persists across Flask server restarts in SQLite and all blocked/failed events are logged without exposing passwords or confirming account existence.

---

## 15. Smart Resource Matching Explanation

Implemented in `backend/src/services/matching_service.py` (`GET /api/resources/match` and `/matching`):
1. **Hard Exclusion Gates**:
   - Excludes any resource whose `availability != 'Available'`.
   - Excludes any resource with `quantity < required_quantity` or `quantity <= 0`.
   - Excludes resources whose type and keywords do not match incident category or reported needs (`capability_score == 0`).
2. **Transparent 100-Point Scoring**:
   - **Capability Match (0–35 pts)**: Reported-needs token overlap + primary/secondary category affinity (`Fire`, `Flood`, `Earthquake`, `Building Collapse`, `Accident`).
   - **Resource Availability (15 pts)**: Verified `Available` status.
   - **Sufficient Quantity (11–15 pts)**: `15` for `>= 2x` headroom, `11` for meeting exact requirement.
   - **Distance from Incident (2–15 pts)**: Haversine distance brackets (`<=2 km`, `<=5 km`, `<=10 km`, `<=20 km`, `>20 km`).
   - **Coordinator-Reviewed Urgency (1–10 pts)**: Verified Critical/High incidents score `10`; `Under Review` scores `6`; `New` scores `4`; `Duplicate` scores `1`.
   - **Information Freshness (2–10 pts)**: Age since `updated_at` (`<=30m` = `10`, `<=120m` = `8`, `<=24h` = `5`, stale = `2`).
3. If zero resources qualify, the engine explicitly returns **`No Match Available`** alongside exclusion counts (`unavailable_or_assigned`, `insufficient_quantity`, `capability_mismatch`).

---

## 16. Dynamic Resource Reallocation Explanation

When stock shortages occur on `/matching`:
1. **Stock-Tracked Allocation (`POST /api/allocations`)**: Coordinators allocate specific quantities to an active incident, preventing double allocation (`409`) and negative/over-stock allocation (`400`), deducting `resources.quantity` (auto-marking `Assigned` at `0`), and logging to `activity_logs` and `incident_logs`.
2. **Shortage Reallocation (`POST /api/resources/decisions` or `POST /api/allocations/<id>/reallocate`)**:
   - Marking a primary resource `Unavailable` or triggering `Reallocate` transitions the old allocation to `Released`, updates resource availability/stock, allocates the replacement resource, recalculates ranked alternatives immediately, persists the coordinator decision in `coordinator_decisions`, and broadcasts SSE updates to connected views.

---

## 17. Interactive Map and Live Sync

- **System Architecture (`docs/architecture_diagram.png`)**:

![RESQSYNC System Architecture](docs/architecture_diagram.png)

- **Map (`TacticalMap.jsx`, `MapPreviewCard.jsx`)**: Uses Leaflet + free OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`) centered on India (`22.9734, 78.6569`, zoom `5`), with color-coded category markers, XSS-escaped responder unit pins, `[R]` resource markers, `[H]` shelter pins, straight-line situational dispatch vectors (explicitly marked non-route-verified), zoom/reset controls, and `TileErrorBanner`.
- **Live Sync (`LiveSyncContext.jsx` + `stream.py`)**: Maintains an SSE `EventSource` connection updating the TopBar `LIVE SYNC` badge, firing toasts, and triggering automatic view refreshes on `incident.*`, `dispatch.*`, `unit.updated`, `shelter.updated`, `resource.*`, `team.*`, and `decision.recorded`.

---

## 18. Screenshots

All screenshots below were captured from the running RESQSYNC application at `1440×900`:

| Screen | Preview |
|---|---|
| **Landing Page** | ![Landing Page](screenshots/landing.png) |
| **Login Page** | ![Login Page](screenshots/login.png) |
| **Main Dashboard** | ![Main Dashboard](screenshots/dashboard.png) |
| **Incident Management** | ![Incident Management](screenshots/incidents.png) |
| **Responder Units** | ![Responder Units](screenshots/units.png) |
| **Safe Shelters** | ![Safe Shelters](screenshots/shelters.png) |
| **Resource Management** | ![Resource Management](screenshots/resources.png) |
| **Smart Resource Matching & Reallocation** | ![Smart Resource Matching](screenshots/matching.png) |
| **Dispatch Management Modal** | ![Dispatch Management](screenshots/dispatch.png) |
| **Interactive Command Map** | ![Interactive Map](screenshots/map.png) |
| **Analytics Dashboard** | ![Analytics Dashboard](screenshots/analytics.png) |
| **Audit & Activity Logs** | ![Activity Logs](screenshots/activity-logs.png) |
| **Role-Based Read-Only UI (`Citizen` / `Viewer`)** | ![Role-Based UI](screenshots/rbac-viewer.png) |

---

## 19. Future Improvements

- WebSocket/Redis-backed event bus for multi-worker WSGI horizontal scaling beyond single-process SSE queues.
- Geospatial indexing and clustering for dense map markers sharing default city coordinates.
- Dedicated Admin User & Organization Management UI page backed by the existing `/api/users` and `/api/organizations` endpoints.
- Offline tile caching and Progressive Web App (PWA) field-responder mode.

---

## 20. Contributors and License

- **Project**: RESQSYNC — Emergency Response and Rescue Resource Coordination Platform
- **Repository**: [https://github.com/Vishal91021/RESQSYNC](https://github.com/Vishal91021/RESQSYNC)
- **License**: Licensed under the **MIT License** ([LICENSE](LICENSE)). OpenStreetMap map tiles (`© OpenStreetMap contributors`) and external dependencies retain their respective upstream licenses.

# RESQSYNC — Final Hackathon Demonstration Script (5–7 Minutes)

**Total Runtime Target:** ~6 minutes 15 seconds (fits cleanly inside a 5–7 minute hackathon slot with Q&A buffer)  
**Verified Demo Accounts (`backend/src/db/seed.py`, password: `resqsync123`):**
- **Dispatcher / Coordinator View**: `dispatcher@resqsync.org` (`Elena Vance (Dispatch)`)
- **Admin View**: `admin@resqsync.org` (`Cmdr. Aarav Rao`)
- **Responder View**: `responder@resqsync.org` (`Capt. Vikram Nair`)
- **Read-Only Citizen / Viewer View**: `citizen@resqsync.org` (`Priya Sharma`)

**Reference Materials:**
- [README.md](../README.md)
- [System Architecture Diagram](architecture_diagram.png)
- [Presentation Deck](RESQSYNC_Hackathon_Presentation.pptx)
- Live Application Screenshots: `screenshots/` (`landing.png` through `rbac-viewer.png`)

---

## Section 1: Opening Introduction *(0:00 – 0:45 | ~45s)*

### English Speaking Script
> "Good morning judges. Emergency response rarely fails because responders don't care—it fails because coordination breaks down in the first 15 minutes. Today, we are presenting **RESQSYNC**, a full-stack emergency coordination and rescue resource management platform built with React, Python Flask, SQLite, and OpenStreetMap. RESQSYNC connects incident reporting, live responder dispatch, shelter capacity tracking, and transparent rule-based resource matching into one synchronized command view—while keeping humans in final control."

### Hinglish Practice Explanation
> "Good morning judges. Emergency situations mein sabse bada problem yeh nahi hota ki teams nahi hain—problem hota hai ki pehle 15 minutes mein information aur coordination toot jaata hai. Aaj hum present kar rahe hain **RESQSYNC**, ek full-stack emergency response aur rescue resource coordination platform jo React, Flask, SQLite aur Leaflet OpenStreetMap par bana hai. Yeh incident intake, unit dispatch, shelter tracking aur explainable resource matching ko ek saath sync karta hai, bina autonomous AI dispatch ke risk ke."

**Demo Action:** Start on the Landing Page (`/`), show the hero overview and "Sign In" button (`screenshots/landing.png`).

---

## Section 2: Problem Statement *(0:45 – 1:25 | ~40s)*

### English Speaking Script
> "Right now, local control rooms juggle phone calls, spreadsheets for medical kits and boats, radio logs for ambulances, and static updates from relief shelters. Because inventory and unit statuses are disconnected, dispatchers risk sending a team to an area without checking whether supplies are actually available, or wasting critical minutes when a primary depot runs out. Even worse, black-box automated recommendations don't explain *why* a resource was chosen."

### Hinglish Practice Explanation
> "Abhi crisis ke time control rooms ko alag-alag calls, spreadsheets, aur manual radio updates sambhalne padte hain. Stock kahan available hai, kaunsi ambulance free hai, ya shelter bhar gaya hai—yeh sab alag jagah rehta hai. Agar ek primary supply unavailable ho jaye toh backup dhundhne mein time waste hota hai, aur agar system bina reason bataye kuch suggest kare toh coordinators uspe trust nahi kar paate."

**Demo Action:** Reference Slide 2–3 in the deck or transition to `/login` (`screenshots/login.png`).

---

## Section 3: Proposed Solution *(1:25 – 2:00 | ~35s)*

### English Speaking Script
> "RESQSYNC solves this with three design principles. First, a unified SQLite-backed operational database linking incidents, structured needs, units, teams, shelters, allocations, and audit logs. Second, a transparent 100-point rule-based matching engine that explains every score and recalculates alternatives the moment stock changes. Third, live Server-Sent Events synchronization across every screen so coordinators see updates the instant they happen."

### Hinglish Practice Explanation
> "RESQSYNC is problem ko teen cheezon se solve karta hai. Pehla, ek single SQLite database jisme incidents, units, teams, shelters aur allocations linked hain. Doosra, ek transparent 100-point rule-based matching engine jo har suggestion ka clear reason dikhata hai aur shortage hone par turant recalculate karta hai. Teesra, Server-Sent Events live sync jisse poori team ko bina page reload kiye instant updates milte hain."

---

## Section 4: Live Application Demonstration *(2:00 – 5:00 | ~3m 00s)*

### 4A. Login & Role-Based Dashboard *(2:00 – 2:30)*
- **Action:** On `/login`, enter `dispatcher@resqsync.org` / `resqsync123` and sign in -> redirects to `/dashboard` (`screenshots/dashboard.png`). Point out TopBar (`Elena Vance (Dispatch)`, `LIVE SYNC` green badge), the 5 KPI cards (`Total Incidents`, `New Incidents`, `Verified Incidents`, `Available Resources`, `Response Teams`), `Map Preview`, `Emergency Statistics`, and `SAFE SHELTERS` bed count.
- **English:** "We log in via JWT-authenticated Flask endpoints. Immediately on the Dashboard, coordinators see live SQLite metrics: total vs verified incidents, available resource stock, active rescue teams and responder units, shelter bed capacity, and live command activity."
- **Hinglish:** "Hum `dispatcher@resqsync.org` se JWT login karte hain. Dashboard par turant SQLite se live counts dikhte hain—total aur verified incidents, available stock, ready responder units, shelter capacity aur recent command logs."

### 4B. Incident Creation & Triage *(2:30 – 2:55)*
- **Action:** Click **Incidents** in Sidebar (`/incidents`, `screenshots/incidents.png`). Click **Create Incident Report**, create demo incident: Title `"Demo Canal Flooding — Sector 14"`, Category `Flood`, Priority `High`, Verification `Verified`, Location `"Sector 14 Canal"`, Description `"Rising water levels requiring pumps & boats"`, Reported Needs `"4 Rescue Boats"`. Click **Create Incident**.
- **English:** "Next, in Incident Management, we log a new Flood incident with reported needs and verify it. It saves directly to SQLite and broadcasts an SSE event across the platform."
- **Hinglish:** "Incident Management mein hum ek demo Flood report create aur verify karte hain. Yeh seedha SQLite mein save hota hai aur live SSE toast trigger karta hai."

### 4C. Responder Units, Shelters & Resources *(2:55 – 3:30)*
- **Action:**
  1. Click **Responder Units** (`/units`, `screenshots/units.png`) -> show unit fleet (`MED-101`, `MED-102`, `FIRE-202`, etc.) and click **Edit** or change a status dropdown.
  2. Click **Safe Shelters** (`/shelters`, `screenshots/shelters.png`) -> show occupancy progress bar (`capacity_used / capacity_total` + `avail` beds) and click `+ 10` then `- 10` to show over-capacity validation and live update.
  3. Click **Resources** (`/resources`, `screenshots/resources.png`) -> show `Swift-Water Rescue Boats`, `Trauma Medical Kits`, etc. with live quantities and availability statuses.
- **English:** "We have dedicated modules for Responder Units with GPS coordinates and crew capacity, Safe Shelters that enforce occupancy cannot exceed total capacity, and Relief Resource inventory."
- **Hinglish:** "Iske baad Responder Units page par hum fleet status aur edit controls dekhte hain, Safe Shelters par occupied vs available capacity validation dikhate hain, aur Resources mein stock aur availability dekhte hain."

### 4D. Smart Resource Matching & Dynamic Reallocation *(3:30 – 4:15)*
- **Action:** Click **Resource Match** (`/matching`, `screenshots/matching.png`). Select `"Demo Canal Flooding — Sector 14"` (or `#3 Flash Flooding at Harbor Underpass`), set Minimum Required Quantity to `4`. Point out ranked suggestions and the 6 score bars (`Capability Match 35`, `Availability 15`, `Quantity 15`, `Distance 15`, `Urgency 10`, `Freshness 10`). Click **Allocate Stock** on the top match -> show remaining quantity drop and `Active` allocation in `Resource Allocations`. Now simulate a shortage by clicking **Reallocate** (or **Mark Unavailable & Reallocate**) -> show the previous resource marked `Unavailable` / `Released`, the backup resource allocated automatically into a new `Active` row, and `Coordinator Decision Log` updated. Test quantity `999` -> `"No Match Available"`.
- **English:** "Now look at our core engine: Smart Resource Matching. Every suggestion shows an exact 100-point breakdown—no black box. We can allocate stock cleanly—double allocation and negative stock are blocked—and if a resource suddenly drops out, clicking Reallocate releases the old allocation, shifts stock to the best available backup, recalculates matches, and logs the coordinator's decision."
- **Hinglish:** "Ab dekhte hain Smart Resource Matching. Har suggestion ke saath 100-point ka transparent breakdown aata hai. Hum `Allocate Stock` karke real stock deduct kar sakte hain, aur agar shortage aaye toh `Reallocate` se purani allocation release hokar next best resource allocate ho jaata hai aur decision log ho jaata hai. Quantity 999 dene par clean `No Match Available` milta hai."

### 4E. Interactive Map, Dispatch & Analytics/Logs *(4:15 – 5:00)*
- **Action:** Click **Command Map** (`/map`, `screenshots/map.png`). Show OpenStreetMap India/Bengaluru view, toggle `MAP LAYERS` (`Incidents`, `Resources`, `Units`, `Shelters`, `Ref Vectors`), click the active incident -> open **Incident Briefing**, click **Dispatch Unit** (`screenshots/dispatch.png`), dispatch `MED-102` (ranked with distance & ETA), then click **Clear** to return it to `available`. Finally open **Analytics & Logs** (`/analytics`, `screenshots/analytics.png`, `screenshots/activity-logs.png`) to show summary counters, severity/category bars, `Recent Command Activity`, and `System & Audit Activity Logs`. *(Cleanup reminder after demo: delete only the temporary demo incident on `/incidents` if desired.)*
- **English:** "On the Command Map, OpenStreetMap displays live SQLite incidents, responder units, resource depots, shelters, and straight-line dispatch vectors. Clicking an incident lets coordinators dispatch an available unit with Haversine distance and ETA, pushing live updates across connected views, and every event lands cleanly in Analytics & Audit Logs."
- **Hinglish:** "Command Map par OpenStreetMap ke saath live incidents, units, resource depots aur shelters dikhte hain. Kisi bhi incident par click karke hum available unit dispatch kar sakte hain with Haversine distance aur ETA, aur saare audit events Analytics & Activity Logs mein save rehte hain."

---

## Section 5: Technology Explanation *(5:00 – 5:30 | ~30s)*

### English Speaking Script
> "Under the hood, the frontend is built with React 18, Vite, React Router v7, and Leaflet using OpenStreetMap tiles—no paid map keys required. The backend is modular Python Flask organized into 15 Blueprints, JWT RBAC middleware, and in-process Server-Sent Events (`EventSource`). All data persists in SQLite (`PRAGMA foreign_keys = ON`) across 14 structured tables with parameterized queries, Werkzeug salted password hashing, and production SPA static serving."

### Hinglish Practice Explanation
> "Tech stack ki baat karein toh frontend React 18, Vite, React Router aur free OpenStreetMap + Leaflet par chalta hai—koi paid API key nahi chahiye. Backend Python Flask mein 15 modular Blueprints, JWT RBAC security aur SSE live sync stream par bana hai. Data SQLite mein parameterized queries aur foreign key constraints ke saath safely persist hota hai."

---

## Section 6: Unique Features *(5:30 – 5:50 | ~20s)*

### English Speaking Script
> "Three things set RESQSYNC apart: explainable 6-factor scoring instead of black-box AI, human-in-the-loop safety where the system never autonomously dispatches teams, and atomic stock-aware shortage reallocation backed by immutable audit logs."

### Hinglish Practice Explanation
> "RESQSYNC ko alag banati hain teen baatein: transparent 6-rule scoring bina black-box ke, human-in-the-loop safety jisme system khud team dispatch nahi karta, aur stock-aware shortage reallocation with full audit trail."

---

## Section 7: Future Scope *(5:50 – 6:05 | ~15s)*

### English Speaking Script
> "Moving forward, we plan Redis-backed event streaming for multi-worker cloud scaling, spatial marker clustering for dense urban zones, offline-first PWA support for low-connectivity field units, and a dedicated Admin portal for managing users and partner organizations."

### Hinglish Practice Explanation
> "Aage chal kar hum Redis-backed SSE scaling, dense map marker clustering, offline-first field PWA support, aur Admin user/organization management UI add kar sakte hain."

---

## Section 8: Closing Statement *(6:05 – 6:20 | ~15s)*

### English Speaking Script
> "In disasters, clarity saves minutes and minutes save lives. RESQSYNC turns fragmented emergency chaos into transparent, synchronized action. Thank you—we're ready for your questions."

### Hinglish Practice Explanation
> "Emergency mein clarity time bachati hai, aur time lives bachata hai. RESQSYNC chaos ko transparent aur synchronized coordination mein badalta hai. Thank you—ab hum aapke questions ke liye ready hain."

---

## 10 Likely Judge Questions & Accurate Answers

1. **Q: Why rule-based matching instead of an ML model?**  
   **A:** During emergencies, coordinators must verify *why* a resource is suggested. Our deterministic 6-rule engine (`Capability 35`, `Availability 15`, `Quantity 15`, `Distance 15`, `Urgency 10`, `Freshness 10`) is 100% auditable, fast (`~18.5 ms`), requires zero training data, and never hallucinates stock.

2. **Q: Does RESQSYNC ever dispatch emergency units automatically?**  
   **A:** No. All matching outputs set `"advisory_only": true`. Dispatching units (`POST /api/dispatches`) and allocating stock (`POST /api/allocations`) always require explicit action by an authorized human role.

3. **Q: How do you prevent double allocation or negative stock?**  
   **A:** `POST /api/allocations` checks SQLite for existing `Active`/`Approved`/`Proposed` allocations for the same `(incident_id, resource_id)` (returning `409 Conflict`) and rejects quantities above current stock (`400 Bad Request`) inside an atomic commit.

4. **Q: How does live sync work without heavy polling?**  
   **A:** Flask exposes `/api/stream` backed by a thread-safe `EventBus` (`queue.Queue`). Mutations publish domain events (`incident.created`, `dispatch.created`, `resource.updated`, etc.), and React's `LiveSyncContext` listens via browser-native `EventSource` to refresh active views.

5. **Q: Do your interactive maps rely on any paid tile provider or routing claims?**  
   **A:** No. Maps use standard OpenStreetMap tiles (`tile.openstreetmap.org`) with proper attribution and display straight-line dispatch reference vectors clearly labeled `"Situational reference only — map paths are not field-verified for safety."`

6. **Q: What happens when a logged-out user tries to open operational pages directly?**  
   **A:** `ProtectedRoute` in `App.jsx` redirects unauthenticated requests on operational routes (`/dashboard`, `/incidents`, `/map`, etc.) to `/login`, while `POST /api/auth/logout` records the JWT's `jti` in SQLite's `revoked_tokens` table so replaying logged-out tokens fails with `401`.

7. **Q: How are user permissions enforced across roles?**  
   **A:** Both frontend (`canDispatch`, `canOperate`) and backend (`@role_required`, `_check_mutation_role`) enforce permissions: `Viewer` and `citizen` can view data and submit new incident intake reports, but receive HTTP `403` on edits, deletes, dispatches, shelter changes, or stock allocations.

8. **Q: Does the app lose data when the backend restarts?**  
   **A:** No. All 14 SQLite tables persist on disk in `backend/instance/resqsync.db` with `PRAGMA foreign_keys = ON`, verified across full Flask server stop/restart cycles.

9. **Q: How does Dynamic Reallocation handle when NO suitable backup resource exists?**  
   **A:** When all compatible available resources with sufficient quantity are exhausted, the matching engine recalculates and returns `"No Match Available"`, and the coordinator can log a `"No Match Available"` acknowledgement in `coordinator_decisions`.

10. **Q: Can RESQSYNC run in production without Vite's dev server?**  
    **A:** Yes. After `npm run build`, Flask (`RESQSYNC_DEBUG=false` by default) serves `frontend/dist` directly on port `5000` alongside `/api/*` endpoints with security headers.

---

## 5 Challenging Technical Questions & Crisp Answers

1. **Q: What happens to your in-process `EventBus` if you deploy Flask behind multiple Gunicorn workers?**  
   **A:** Right now `EventBus` uses in-memory `queue.Queue` sets per Python process, so multi-worker scaling requires swapping `EventBus` with Redis Pub/Sub (listed in Future Scope). For single-process threaded Flask (`threaded=True`), it delivers events in ~`3.4 ms`.

2. **Q: How do you protect Leaflet custom markers (`L.divIcon`) from Stored XSS if a unit callsign contains HTML?**  
   **A:** Both `TacticalMap.jsx` and `MapPreviewCard.jsx` pass `callsign` through `escapeHtml()` (escaping `&`, `<`, `>`, `"`, `'`) before interpolating into `L.divIcon({ html })`.

3. **Q: How do you ensure `capacity_used` in shelters cannot drift above `capacity_total` when total capacity is lowered?**  
   **A:** `PATCH /api/shelters/<id>` evaluates effective `cap_total` and `cap_used` together before writing SQLite and rejects any payload where `cap_used > cap_total` with HTTP `400`, preventing both over-occupied additions and downward total-capacity inconsistencies.

4. **Q: Wait—if `POST /api/incidents` is open so citizens or intake scripts can report emergencies, how do you prevent unauthenticated users from tampering with existing incidents or dispatches?**  
   **A:** Unauthenticated/public intake only reaches `POST /api/incidents` for new report creation (or `citizen`/`Viewer` tokens can submit new reports), while editing, verifying, deleting, dispatching (`POST /api/dispatches`), allocating (`POST /api/allocations`), and modifying shelters/units enforce server-side role guards returning `401`/`403`. *(For internet-facing deployments, requiring auth on `POST /api/incidents` or adding CAPTCHA/rate limiting is straightforward.)*

5. **Q: What measurable latency did RESQSYNC achieve under larger datasets?**  
   **A:** In our benchmark on an isolated SQLite copy with `259` incidents and `106` resources, `GET /api/incidents` responded in `45.16 ms`, 6-rule matching over `106` resources in `53.51 ms`, and `GET /api/analytics/summary` in `20.64 ms`.

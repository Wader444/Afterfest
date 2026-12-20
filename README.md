# AfterFest Enterprise

A multi-role campus tech fest logistics, wayfinding, and live shuttle dispatch platform. Built with separate credential-based portals for **Students**, **Attendees**, **Organizers**, **Dispatchers**, and **Admins** — running zero-setup locally or serverless on **AWS (HTTP API + Lambda + DynamoDB)**.

## Portals & Separation of Concerns

| Portal | Route | Role(s) | Capabilities |
|--------|-------|---------|--------------|
| **Sign In / Register** | `/login` | Public | Dedicated role tabs, scrypt-verified email/password login, self-signup for Students/Attendees |
| **Rider Board & Wayfinding** | `/rider` | `student`, `attendee` (public read) | Live shuttle departures, atomic last-seat reservations, QR boarding pass, seat cancellation, fest events & RSVP, interactive SVG campus map, live alerts |
| **Organizer Console** | `/organizer` | `organizer`, `admin` | Event CRUD & venue/gate mapping, attendee pass check-in, campus broadcasts, **Surge Requests** to Dispatchers |
| **Dispatch Desk** | `/dispatcher` | `dispatcher`, `admin` | Fleet/trip CRUD, seat allotments, gate moves (`previousGate` diff), Gate Board, Boarding Pass scanner, passenger manifest & reassignment, Surge Queue approval |
| **Command Center** | `/admin` | `admin` | Executive KPIs, gate crowd pressure bars, IAM credential issuance & suspension, immutable Audit Log |

## Run Locally (Zero Setup)

Requires **Node.js 22+**.

```sh
node backend/server.mjs
```

Open **http://127.0.0.1:8787/login** (the production frontend bundle is pre-built in `frontend/dist`).

### Demo Credentials (Local Sandbox Only)

| Role | Email | Password |
|------|-------|----------|
| Student | `student@afterfest.demo` | `Student@2026` |
| Attendee | `attendee@afterfest.demo` | `Attendee@2026` |
| Organizer | `organizer@afterfest.demo` | `Organizer@2026` |
| Dispatcher | `dispatcher@afterfest.demo` | `Dispatch@2026` |
| Admin Ops | `admin@afterfest.demo` | `Admin@2026` |

### Develop Frontend & Backend Separately

Terminal 1:
```sh
node backend/server.mjs
```

Terminal 2:
```sh
cd frontend
npm ci
npm run dev
```

## Verify & Test

```sh
# Backend RBAC, auth, atomic seat race, check-in, and surge workflow tests
node --test backend/api.test.mjs

# Frontend TypeScript check + production build
cd frontend && npm run build
```

## Deploy to the Cloud & Record Demo

See **[DEPLOY.md](DEPLOY.md)** for full AWS SAM + DynamoDB + Amplify deployment instructions, SPA rewrite rules, security checklist, and the product demo video script.

See **[DEMO.md](DEMO.md)** for the concise recording runbook.

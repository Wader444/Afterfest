# AfterFest · Winter Hacks 2026

**[Open the live departure board](https://xde3wq094j.execute-api.ap-south-1.amazonaws.com/rider)** · [Sign in](https://xde3wq094j.execute-api.ap-south-1.amazonaws.com/login) · [Verification results](aws/VERIFICATION.md)

At 20:40, two students leave the winter festival for the same metro shuttle. There is one seat. AfterFest lets them check the gate, reserve that seat once and bring a QR pass to the driver. Try **Events → Wayfind** to find the pickup point. All people, events and trips are fictional.

React and TypeScript run in the browser. Amazon API Gateway routes HTTPS traffic to a Node.js Lambda function that serves the site and the API. Amazon DynamoDB commits the seat decrement, rider hold, pass code and booking together. CloudFormation provisions the stack in Mumbai. The board refreshes every five seconds while visible.

[AWS deployment and private sign-in guide](aws/README.md) · [Downloadable CloudFormation template](aws/releases/AfterFest-AWS.json)

The Mumbai deployment serves the UI and API from the same HTTPS address. In CloudFormation, open **afterfest-campus → Outputs → Website** for the login link. Anyone can view the rider board. Use fictional data for demos.

A multi-role campus tech fest logistics, wayfinding, and live shuttle dispatch platform. Built with separate credential-based portals for **Students**, **Attendees**, **Organizers**, **Dispatchers**, and **Admins** — running zero-setup locally or serverless on **AWS (HTTP API + Lambda + DynamoDB)**.

## Portals & Separation of Concerns

| Portal | Route | Role(s) | Capabilities |
|--------|-------|---------|--------------|
| **Sign In / Register** | `/login` | Public | Dedicated role tabs, scrypt-verified email/password login, self-signup for Students/Attendees |
| **Rider Board & Wayfinding** | `/rider` | `student`, `attendee` (public read) | Live shuttle departures, atomic last-seat reservations, QR boarding pass, seat cancellation, fest events & RSVP, interactive SVG campus map, live alerts |
| **Organizer Console** | `/organizer` | `organizer`, `admin` | Event CRUD & venue/gate mapping, attendee pass check-in, campus broadcasts, **Surge Requests** to Dispatchers |
| **Dispatch Desk** | `/dispatcher` | `dispatcher`, `admin` | Fleet/trip CRUD, seat allotments, gate moves (`previousGate` diff), Gate Board, Boarding Pass scanner, passenger manifest & reassignment, Surge Queue approval |
| **Command Center** | `/admin` | `admin` | Executive KPIs, gate crowd pressure bars, app account creation and suspension, audit log |

## Run locally

Requires **Node.js 22+**.

```sh
cd frontend
npm ci
npm run build
cd ..
node backend/server.mjs
```

Open **http://127.0.0.1:8787/login**. These local accounts are separate from the AWS deployment.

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
node --test backend/api.test.mjs aws/package.test.mjs
node backend/load.local.mjs

# Frontend TypeScript check + production build
cd frontend && npm run build
```

## Deploy to the Cloud & Record Demo

Use the [single-stack guide](aws/README.md) for the deployed version. The [older SAM guide](DEPLOY.md) describes a separate installation.

See **[DEMO.md](DEMO.md)** for the concise recording runbook.


## Credits

Team Revengers used ChatGPT and OpenAI Codex for development, deployment, testing and demo preparation. The artwork is drawn in SVG in this repository. The frontend uses React and React DOM (MIT), node-qrcode (MIT), TypeScript (Apache-2.0) and Vite (MIT). The hosted backend uses the AWS SDK for JavaScript v3 (Apache-2.0) supplied by Lambda. See the [project license](LICENSE) and the packages’ own license notices.

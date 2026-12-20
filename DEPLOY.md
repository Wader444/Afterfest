# AfterFest Enterprise — Cloud Deployment & Product Demo Guide

> The current Mumbai deployment uses the [single-stack guide](aws/README.md). Follow that guide for updates and staff access. The separate SAM setup below uses publicly known demo passwords and is only suitable for an isolated sandbox. Never run its seed script against the active stack.

---

## 1. Architecture Overview

```text
Browser (React 19 + TypeScript SPA)
  ├─ /login        (Separate role tabs + credential sign-in & rider signup)
  ├─ /rider        (Student / Attendee: Shuttles, QR Pass, Events, Campus Map, Alerts)
  ├─ /organizer    (Event Team: Events CRUD, Check-in, Broadcasts, Surge Requests)
  ├─ /dispatcher   (Fleet Ops: Trips CRUD, Gate Board, Boarding Scanner, Manifest, Surge Queue)
  └─ /admin        (Command Center: KPIs, IAM Credential Issuance, Immutable Audit Log)
          │
          │  HTTPS + Bearer JWT (HMAC-SHA256, scrypt password hashing)
          ▼
AWS API Gateway (HTTP API v2, CORS locked to FrontendOrigin)
          │
          ▼
AWS Lambda (Node.js 22, single handler backend/lambda.mjs)
          │
          ▼
Amazon DynamoDB (single-table PAY_PER_REQUEST + Point-in-Time Recovery)
  pk prefixes: user#, email#, trip#, venue#, event#, rsvp#, reservation#,
               announcement#, surge#, audit#
```

Key enterprise properties:
- **Zero race conditions:** Last-seat bookings and passenger reassignments execute inside `TransactWriteCommand` conditional transactions with idempotency keys (`requestId`).
- **Role isolation:** Backend enforces JWT role claims on every mutation and sensitive read. Self-registration is locked to `student` and `attendee` only.
- **Cross-team workflow:** Organizers submit crowd-surge requests → Dispatchers approve and auto-deploy extra shuttles → Riders see updated gates and passes automatically.

---

## 2. Prerequisites

Install locally before deploying:
1. **Node.js 22+** (`node -v`)
2. **AWS CLI v2** (`aws --version`) authenticated via SSO/IAM role (`aws sts get-caller-identity`)
3. **AWS SAM CLI** (`sam --version`)

Never commit AWS keys, `JwtSecret`, or demo passwords into Git or `frontend/.env*` files.

---

## 3. Deploy the Backend (AWS SAM + Lambda + DynamoDB)

Generate a strong random `JwtSecret` (32+ chars):

```powershell
# PowerShell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Validate and deploy the stack from the `backend` folder:

```powershell
cd backend
sam validate --lint
sam deploy `
  --stack-name afterfest-enterprise `
  --region ap-south-1 `
  --capabilities CAPABILITY_IAM `
  --resolve-s3 `
  --parameter-overrides `
    FrontendOrigin=http://localhost:5173 `
    JwtSecret=PASTE_YOUR_64_CHAR_HEX_SECRET `
    ShowDemoAccounts=true
```

> **Sandbox warning.** Setting `ShowDemoAccounts=false` only hides the quick-fill buttons. Change or disable all seeded credentials before exposing any deployment.

Record the stack outputs shown at the end:
- `ApiBase` — e.g. `https://abc123.execute-api.ap-south-1.amazonaws.com`
- `TableName` — e.g. `afterfest-enterprise-BoardTable-XXXXXXXX`

---

## 4. Seed the DynamoDB Table

From the `backend` folder, run the idempotent seed script (safe to re-run; it uses `attribute_not_exists(pk)` so it never overwrites live data):

```powershell
node seed-aws.mjs YOUR_TABLE_NAME ap-south-1
```

This seeds:
- 5 role-based starter accounts (`student`, `attendee`, `organizer`, `dispatcher`, `admin` `@afterfest.demo`)
- 10 campus venues & pickup gates (`Gate 1`–`Gate 4`)
- 6 shuttle departures (including `metro-2040` with **1 remaining seat** for the race-condition demo!)
- 8 tech fest sessions across tracks
- 3 live announcements, 1 pending Organizer→Dispatcher surge request, and initial audit logs

---

## 5. Deploy the Frontend (Option A: AWS Amplify Hosting — Recommended)

1. Push your repo to GitHub (make sure `.env.local` and secrets are NOT committed).
2. Open **AWS Amplify Console** → **Create new app** → **Host web app** (or upload `frontend/dist` manually).
3. Configure **Environment Variables** in Amplify:
   - `VITE_API_BASE_URL` = your `ApiBase` output (no trailing slash)
4. Configure **Build settings**:
   - App root: `frontend`
   - Build command: `npm ci && npm run build`
   - Output directory: `dist`
5. **CRITICAL — Add SPA Rewrite Rule** in Amplify → **Hosting** → **Rewrites and redirects**:
   - Source address: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>`
   - Target address: `/index.html`
   - Type: `200 (Rewrite)`
   *(This ensures direct visits/refreshes on `/login`, `/organizer`, `/dispatcher`, and `/admin` load properly!)*
6. Copy your live Amplify HTTPS origin (e.g. `https://main.d123456.amplifyapp.com`) — **no trailing slash**.
7. Update the backend CORS parameter to match the exact Amplify origin:

```powershell
cd backend
sam deploy `
  --stack-name afterfest-enterprise `
  --region ap-south-1 `
  --capabilities CAPABILITY_IAM `
  --resolve-s3 `
  --parameter-overrides `
    FrontendOrigin=https://main.d123456.amplifyapp.com `
    JwtSecret=SAME_SECRET_AS_BEFORE `
    ShowDemoAccounts=true
```

---

## 6. Option B: Fast Static Deploy via S3 + CloudFront (or Vercel / Netlify)

### Vercel / Netlify
- Set root directory to `frontend`, build command `npm run build`, output directory `dist`.
- Add env var `VITE_API_BASE_URL=https://YOUR-API-ID.execute-api.ap-south-1.amazonaws.com`.
- Add SPA fallback rewrite (`/* -> /index.html`, HTTP 200).
- Update `FrontendOrigin` on the SAM stack to your deployed HTTPS URL.

### Local UI pointed at live AWS API (fastest for recording!)
```powershell
cd frontend
"VITE_API_BASE_URL=https://YOUR-API-ID.execute-api.ap-south-1.amazonaws.com" | Out-File -Encoding ascii .env.local
npm run dev
```
Open `http://localhost:5173/login` (use `localhost`, not `127.0.0.1`, so CORS matches `FrontendOrigin=http://localhost:5173`).

---

## 7. Pre-Demo Smoke Test Checklist

Run through these checks against your deployed HTTPS URL before recording:

1. `GET {ApiBase}/api/health` returns `{"status":"ok","service":"afterfest-enterprise",...}`
2. Open `/login` — verify all 5 role tabs render cleanly.
3. Open **two independent browsers** (e.g., Chrome + Edge/Incognito):
   - Sign in as `student@afterfest.demo` / `Student@2026` in Window A.
   - Sign in as `attendee@afterfest.demo` / `Attendee@2026` in Window B.
   - Both view **20:40 Metro Station · Gate 2 · 1 seat left**.
   - Click **Reserve one seat** simultaneously → strictly **one** gets a QR Boarding Pass; the other gets `409` conflict with next departure suggested.
4. Open `/organizer` (sign in as `organizer@afterfest.demo` / `Organizer@2026`):
   - Create/edit an event or submit a **Surge Request**.
5. Open `/dispatcher` (sign in as `dispatcher@afterfest.demo` / `Dispatch@2026`):
   - Move `20:40 Metro Station` from **Gate 2 → Gate 1** → confirm rider boarding pass updates automatically on next poll!
   - Open **Surge Queue** → click **Approve & Deploy Shuttle** → confirm the new shuttle appears immediately on the rider board.
   - Open **Boarding Scanner** → enter the winner's 6-character pass code → verify status changes to **Boarded** (and second scan is rejected).
6. Open `/admin` (sign in as `admin@afterfest.demo` / `Admin@2026`):
   - Verify live KPIs, Gate crowd pressure bars, issue a new Dispatcher credential (copy temp password), and scroll the **Audit Log**.

---

## 8. Product Demo Video Script (2:45 – 3:00 min)

Use side-by-side browser windows at 1920×1080 (zoom 100%, bookmarks bar hidden) so viewers can literally watch changes propagate between roles in real time.

| Time | What to Show on Screen | Narration Point |
|------|------------------------|-----------------|
| **0:00–0:20** | `/login` split-screen hero with role tabs | *"When a 2,000-person tech fest ends at night, printed schedules fail — students don't know which gate has seats, and organizers can't coordinate with buses. Meet AfterFest Enterprise: one multi-role logistics OS deployed on AWS."* |
| **0:20–0:50** | Rider Portal (`/rider`) + interactive **Campus Map** tab | *"Students and attendees sign in with their own credentials, RSVP to sessions, and click any venue on the live campus map to see the exact walking path to the nearest shuttle gate."* |
| **0:50–1:25** | Two side-by-side windows (`student` & `attendee`) racing for **20:40 Metro Station (1 seat left)** | *"Watch what happens when two riders race for the very last seat at the same moment. DynamoDB `TransactWrite` guarantees atomic allocation — one gets a QR boarding pass, the other is cleanly redirected to the next departure with zero double-booking."* |
| **1:25–1:55** | **Organizer** (`/organizer`) submits a Surge Request → **Dispatcher** (`/dispatcher`) clicks **Approve & Deploy Shuttle** | *"Roles are strictly separated. Organizers manage events and request extra capacity when keynotes overflow. Dispatchers approve it with one click, instantly deploying a new shuttle to the campus board."* |
| **1:55–2:20** | Dispatcher moves **20:40 Metro Station** from Gate 2 → Gate 1; Rider pass updates live; Boarding Scanner checks in the pass | *"When the bus changes gates, the rider's pass updates automatically — and the boarding scanner prevents duplicate check-ins."* |
| **2:20–2:50** | **Admin Command Center** (`/admin`): KPIs, IAM credential issuance, Audit Log + quick flash of AWS Lambda/DynamoDB console | *"Admins issue temporary credentials for every role, monitor gate crowd pressure, and review an immutable audit trail of every action — all running serverless on AWS Lambda, HTTP API, and DynamoDB."* |

---

## 9. Cleanup After Demo

To avoid ongoing charges when you finish:

```powershell
# Delete backend stack & DynamoDB table
sam delete --stack-name afterfest-enterprise --region ap-south-1
```

If you created an Amplify app, Vercel project, or S3/CloudFront distribution, delete it from its console as well.

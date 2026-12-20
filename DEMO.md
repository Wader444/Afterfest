# Demo Runbook — AfterFest Enterprise (target: 2:50)

For the AWS demo, follow the [private sign-in steps](aws/README.md#sign-in-privately) before recording. Keep the initial passwords off screen.

- **0:00–0:20**: Open `/login`. Introduce the campus fest logistics problem: attendees don't know which building connects to which gate or which shuttle still has seats. Show the dedicated role tabs (`Student`, `Attendee`, `Organizer`, `Dispatcher`, `Admin`).
- **0:20–0:50**: Sign in as **Student** (`student@afterfest.demo`). Browse **Events**, click **Wayfind**, and highlight the interactive **Campus Map** connecting Main Auditorium → Gate 2 (2 min walk).
- **0:50–1:25**: Open two independent browsers side by side (`student@afterfest.demo` and `attendee@afterfest.demo`). Both reserve the **1 remaining seat** on **20:40 Metro Station**. Show one winning QR Boarding Pass and the other cleanly receiving a `409 Conflict` redirect.
- **1:25–1:55**: Switch to **Organizer** (`/organizer`). Show strict role separation (organizers manage events, not buses). Submit a **Surge Request** to Dispatchers. Switch to **Dispatcher** (`/dispatcher`) and click **Approve & Deploy Shuttle**.
- **1:55–2:20**: From Dispatcher, move **20:40 Metro Station** from Gate 2 → Gate 1; watch the Student boarding pass update automatically. Scan the pass code in **Boarding Scanner** to mark the passenger boarded and show duplicate-scan rejection.
- **2:20–2:50**: Open **Admin Command Center** (`/admin`). Show live fleet KPIs, gate crowd pressure bars, issuing a new staff credential with a one-time temp password, and the immutable **Audit Log**.

## Recording Checklist

1. Seed fresh demo data (`node backend/seed-aws.mjs` on a clean table, or restart `node backend/server.mjs` locally).
2. Confirm `GET /api/health` returns `200 OK` against the deployed backend before filming.
3. Hide browser bookmarks and personal notifications; keep zoom at 100% on 1920×1080.
4. State clearly that campus events and passenger records are synthetic demo data.

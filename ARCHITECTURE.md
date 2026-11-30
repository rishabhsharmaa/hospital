# Architecture

```mermaid
flowchart LR
    subgraph Client
        SPA[React SPA<br/>Vite + Router]
    end
    subgraph Hosting
        Vercel[Vercel<br/>static dist]
        Render[Render web service<br/>Node + Express]
        Atlas[MongoDB Atlas]
        SMTP[SMTP provider]
    end
    SPA -->|HTTPS JSON + multipart| Render
    Render -->|Mongoose| Atlas
    Render -->|nodemailer| SMTP
    Render --> Queue[(in-memory job queue)]
    Vercel -->|serves| SPA
```

## Request flow

Browser → Express (`helmet`, `cors`, `express.json`, `morgan`) → `express-validator`
input checks → `requireAuth` (JWT access token) → `requireRole('admin')` where needed →
route handler (Mongoose) → uniform error shape `{ error: { code, message, details } }`.
All notable events (signup/login, CRUD, merges, jobs, emails) go through winston to
stdout and `backend/logs/combined.log`.

## Data model

`User` (role: user/admin) · `Patient` (`patientId` unique, `externalIds[]`,
`mergedInto` for folded duplicates) · `Doctor` · `Appointment` (status machine
scheduled/completed/cancelled) · `Prescription` (drug items + `attachmentPath`) ·
`Admission` (`dischargeDate: null` = still admitted, `diagnosisCode: null` = free text
only) · `LabTest` · `Bill` · `RefreshToken` (sha256 hash, single-use rotation).

Seeded messiness mirrors the source registers: ~40% of admissions carry a free-text
diagnosis with no ICD code, ~15% have no discharge date, and 6 patients exist twice
under different IDs (same phone). The admin UI surfaces duplicates and merges them by
re-pointing appointments/prescriptions/admissions and folding IDs into `externalIds`.

## Dashboard metrics (`backend/src/utils/metrics.js`, pure + unit-tested)

- **ALOS** = mean(`discharge − admit`) over discharges with a valid date pair.
- **Bed occupancy** = open admissions / `TOTAL_BEDS`.
- **30-day readmission** = discharges followed by another admission of the same patient
  within (0, 30] days, over all index discharges. Boundary-tested at exactly 30/31 days.

## Weakest part and scaling plan

The API process is stateful in two places: the in-memory job queue and local-disk
uploads. That caps us at one instance (a second instance would lose jobs and 404 on
`/uploads/*`). Scaling order: (1) object storage (S3) for uploads, keeping only the
path in Mongo; (2) BullMQ + Redis so jobs survive restarts and parallel workers, with
idempotency keys on email jobs; (3) cache `/api/admin/metrics` (5-min TTL) and move the
aggregation to a Mongo pipeline; (4) run N stateless API instances behind Render's load
balancer using the existing `/api/health` check; (5) Atlas read-preference secondaries
for dashboards.

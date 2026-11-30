# Clinic Appointment & E-Prescription Platform

Full-stack clinic system for a fictional Jaipur health-insurance TPA: patient and staff
sign-up/login (JWT + refresh rotation, RBAC), CRUD for patients, doctors, appointments and
e-prescriptions, search with filters, file/image upload, an admin dashboard (average length
of stay, bed occupancy, 30-day readmission rate, duplicate-registration merge), email
notifications and a background job queue.

- Backend: Node.js + Express + MongoDB (Mongoose) — [`backend/`](backend/)
- Frontend: React 18 + Vite + React Router — [`frontend/`](frontend/)
- API reference: [`docs/API.md`](docs/API.md) and [`docs/openapi.yaml`](docs/openapi.yaml)
- Architecture: [`ARCHITECTURE.md`](ARCHITECTURE.md)

## Quick start (local, no MongoDB install needed)

The backend starts an in-memory MongoDB automatically when `MONGODB_URI` is unset,
so the whole stack runs with two terminals:

```bash
# terminal 1 — backend (http://localhost:4000)
cd backend
cp .env.example .env
npm install
npm run seed     # anonymised data for 4 hospitals, incl. messy cases
npm start

# terminal 2 — frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Demo accounts (created by the seed): `admin@example.com / Admin123!`,
`user@example.com / User12345!`.

With Docker (uses real MongoDB):

```bash
docker compose up --build
```

## Configuration

All settings come from environment variables — see [`backend/.env.example`](backend/.env.example)
and [`frontend/.env.example`](frontend/.env.example). Production secrets (`JWT_*`,
`MONGODB_URI`, `SMTP_URL`) are injected by the host (Render/Vercel); nothing secret is
committed — CI fails the build if a secret-shaped string appears in the repo.

## Tests

```bash
cd backend && npm test   # unit (metrics) + API (auth, CRUD, RBAC, uploads, jobs)
```

GitHub Actions runs backend tests and the frontend production build on every push
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Deploy

- Backend → Render: [`render.yaml`](render.yaml) (web service, `npm ci` + `npm start`,
  health check on `/api/health`). Set `MONGODB_URI` (Atlas), `JWT_ACCESS_SECRET`,
  `JWT_REFRESH_SECRET`, `FRONTEND_URL`, optionally `SMTP_URL`.
- Frontend → Vercel: [`frontend/vercel.json`](frontend/vercel.json). Set `VITE_API_URL`
  to the Render backend URL.

## Scaling note

The weakest part is the single-process backend: the job queue and email sender live in
memory, so a second instance would double-send and lose jobs on restart. The fix is
BullMQ + Redis for the queue, a managed SMTP/messaging provider, read replicas for the
dashboard aggregations, and horizontal stateless API instances behind the existing health
check. See [`ARCHITECTURE.md`](ARCHITECTURE.md).
# hospital

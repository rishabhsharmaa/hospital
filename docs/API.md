# API Reference

Base URL: `http://localhost:4000` (dev) · all routes except `/api/auth/*` and
`/api/health` need `Authorization: Bearer <accessToken>`.
Errors always look like `{ "error": { "code": "STRING", "message": "...", "details?": [...] } }`.

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | — | Liveness probe |
| POST | `/api/auth/signup` | — | `{name, email, password}` → user + tokens |
| POST | `/api/auth/login` | — | `{email, password}` → user + tokens |
| POST | `/api/auth/refresh` | — | `{refreshToken}` → rotated token pair |
| POST | `/api/auth/logout` | — | `{refreshToken}` revokes it |
| GET | `/api/auth/me` | user | Current user |
| GET | `/api/patients?search=&hospital=&gender=&page=&limit=` | user | Search + filter |
| POST | `/api/patients` | user | Create (auto `patientId` if omitted) |
| GET/PUT | `/api/patients/:id` | user | Read / update |
| DELETE | `/api/patients/:id` | admin | Delete |
| POST | `/api/patients/:id/merge` | admin | `{secondaryId}` folds a duplicate registration |
| GET/POST | `/api/doctors`, `/api/doctors/:id` (+ PUT/DELETE) | user / admin writes | Doctor CRUD |
| GET | `/api/appointments?status=&doctor=&patient=&hospital=&from=&to=` | user | Filtered list |
| POST | `/api/appointments` | user | Book (date must be future, patient/doctor must exist) |
| PUT/DELETE | `/api/appointments/:id` | user | Reschedule/status / cancel |
| GET/POST | `/api/prescriptions` (+ `GET /:id`, `DELETE /:id`) | user | E-prescription CRUD, ≥1 drug item |
| POST | `/api/uploads` | user | Multipart `file` (PNG/JPEG/WEBP/PDF ≤5MB) → `{url, path}` |
| GET | `/api/admin/metrics` | admin | ALOS, occupancy, 30-day readmission, per-hospital, totals |
| GET | `/api/admin/duplicates` | admin | Duplicate-registration candidate groups |
| POST | `/api/admin/reports` | admin | Enqueue census report → `{jobId}` (202) |
| GET | `/api/admin/jobs/:id` | admin | Job status (`queued/running/done/failed`) |

Machine-readable contract: [`openapi.yaml`](openapi.yaml).

## Examples

```bash
# sign up
curl -s localhost:4000/api/auth/signup -H 'Content-Type: application/json' \
  -d '{"name":"Asha","email":"asha@example.com","password":"Password123!"}'

# book an appointment (replace TOKEN, PATIENT, DOCTOR)
curl -s localhost:4000/api/appointments -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"patient\":\"$PATIENT\",\"doctor\":\"$DOCTOR\",\"hospital\":\"Jaipur City Hospital\",\"date\":\"2030-01-15T10:00:00Z\"}"

# admin metrics
curl -s localhost:4000/api/admin/metrics -H "Authorization: Bearer $ADMIN_TOKEN"
```

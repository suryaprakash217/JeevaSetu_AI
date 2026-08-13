# JeevaSetu AI — API Documentation

> Base URL: `http://localhost:8000/api/v1`
> All protected endpoints require `Authorization: Bearer <access_token>`

---

## Authentication

### POST /auth/login
Login with email and password.

**Request:**
```json
{ "email": "user@example.com", "password": "your-password" }
```

**Response `200`:**
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "bearer",
  "role": "patient",
  "user_id": "uuid",
  "name": "Ramila Ben"
}
```

### POST /auth/refresh
Refresh an access token.

**Request:** `{ "refresh_token": "eyJ..." }`

### GET /auth/me
Returns current user info. Requires auth.

---

## Users

### POST /users/register
Public registration — creates PATIENT accounts only.

**Request:**
```json
{
  "email": "patient@example.com",
  "password": "securepass",
  "full_name": "Ramila Ben",
  "phone": "+919876543210",
  "language_pref": "gu"
}
```

### POST /users/admin/create
Create any-role user. **Requires administrator role.**

### GET /users/me
Returns current authenticated user.

---

## Triage

### POST /triage/
Run the AI triage agent on submitted symptoms.

**⚠️ Disclaimer:** Returns preliminary risk indicators only — NOT a medical diagnosis.

**Request:**
```json
{
  "symptoms_raw": "તાવ, માથાનો દુઃખાવો અને ઉધરસ",
  "patient_id": "optional-patient-uuid",
  "locale": "gu",
  "include_trace": false
}
```

**Response `201`:**
```json
{
  "session_id": "uuid",
  "severity": "yellow",
  "rationale": "Multiple moderate-risk symptoms detected...",
  "recommendations": [
    "Visit your nearest PHC or ASHA worker within 24 hours.",
    "Monitor symptoms closely."
  ],
  "disclaimer": "⚠️ આ માત્ર પ્રારંભિક જોખમ સૂચક છે...",
  "escalation_required": false,
  "confidence": 0.75,
  "source": "hybrid",
  "symptoms_structured": {
    "primary": ["fever", "headache"],
    "associated": ["cough"],
    "duration": null,
    "severity_reported": "moderate"
  },
  "ai_provider": "ibm_granite",
  "created_at": "2024-01-01T10:00:00Z"
}
```

**Severity values:**
| Value    | Meaning                          |
|----------|----------------------------------|
| `green`  | Low risk — self-care appropriate |
| `yellow` | Moderate — see doctor in 24h    |
| `red`    | High risk — immediate care       |

### GET /triage/history
Returns recent triage sessions for the current user.

**Query params:** `limit` (default 20, max 100), `patient_id`

---

## Patients

### POST /patients/
Register a new patient. **Requires:** asha_worker, phc_staff, administrator.

**Request:**
```json
{
  "name": "Ramu Patel",
  "name_gu": "રામુ પટેલ",
  "gender": "male",
  "phone": "+919876543210",
  "village": "Vagad",
  "district": "Tapi",
  "language_pref": "gu",
  "chronic_conditions": ["Diabetes", "Hypertension"]
}
```

### GET /patients/
List patients. Supports `search` and `limit` query params.

### GET /patients/{patient_id}
Get a single patient record.

---

## Inventory

### GET /inventory/
List medicine inventory. Optional `phc_id` filter.

**Response item:**
```json
{
  "id": "uuid",
  "phc_id": "uuid",
  "medicine_name": "Paracetamol 500mg",
  "quantity": 450,
  "unit": "tablets",
  "reorder_threshold": 100,
  "status": "adequate",
  "expiry_date": null,
  "last_updated": "2024-01-01T08:00:00Z"
}
```

**Status values:** `adequate` | `low` | `critical` | `out_of_stock`

### PATCH /inventory/
Update or create an inventory entry. **Requires:** asha_worker, phc_staff, administrator.

---

## Voice

### POST /voice/transcribe
Upload audio for server-side STT transcription.

**Form data:** `audio` (file), `language` (default `gu-IN`)

**Response:**
```json
{
  "transcript": "તાવ અને ઉધરસ",
  "confidence": 0.92,
  "language_detected": "gu-IN",
  "provider": "ibm_watson"
}
```

### GET /voice/providers
Returns available STT providers and supported languages.

---

## Command Center

### GET /command/stats
Dashboard statistics. **Requires:** phc_staff, administrator.

**Response:**
```json
{
  "total_today": 42,
  "severity_breakdown": { "green": 28, "yellow": 11, "red": 3 },
  "stock_alerts": 4,
  "pending_followups": 7,
  "available_doctors": 3
}
```

### GET /command/recent-triages
Recent triage sessions across all users. **Requires:** phc_staff, administrator.

---

## WebSocket

### WS /ws/triage-feed
Real-time triage event feed for command center.

**Client → Server:**
```
ping
```

**Server → Client:**
```json
{ "type": "triage_update", "payload": { "session_id": "...", "severity": "red", ... } }
{ "type": "pong" }
```

---

## Error Responses

All errors follow the FastAPI default format:

```json
{ "detail": "Human-readable error message" }
```

| Code | Meaning                        |
|------|-------------------------------|
| 400  | Validation error / bad request |
| 401  | Missing or invalid JWT         |
| 403  | Insufficient role              |
| 404  | Resource not found             |
| 500  | Internal server error          |

---

## Interactive Docs

FastAPI auto-generates OpenAPI docs:
- Swagger UI: `http://localhost:8000/api/docs`
- ReDoc: `http://localhost:8000/api/redoc`
- OpenAPI JSON: `http://localhost:8000/api/openapi.json`

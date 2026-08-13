# Development Setup — JeevaSetu AI

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| Python | 3.11+ | https://python.org |
| Node.js | 18+ | https://nodejs.org |
| PostgreSQL | 15+ | https://postgresql.org |
| Git | any | https://git-scm.com |

---

## 1. Clone the repository

```bash
git clone <repository-url>
cd jeevasetu-ai
```

---

## 2. Database setup

```bash
# Create a PostgreSQL database
psql -U postgres -c "CREATE DATABASE jeevasetu;"
psql -U postgres -c "CREATE USER jeevasetu WITH PASSWORD 'yourpassword';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE jeevasetu TO jeevasetu;"
```

---

## 3. Backend setup

```bash
cd backend

# Create and activate virtual environment
python -m venv .venv
source .venv/bin/activate          # macOS/Linux
# .venv\Scripts\activate           # Windows

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
```

Edit `backend/.env`:
```bash
SECRET_KEY=<run: openssl rand -hex 32>
DATABASE_URL=postgresql+asyncpg://jeevasetu:yourpassword@localhost:5432/jeevasetu
# IBM credentials (optional for local dev)
IBM_WATSONX_API_KEY=
IBM_WATSONX_URL=
IBM_WATSONX_PROJECT_ID=
```

```bash
# Apply database migrations
alembic upgrade head

# Start the API server
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

**Verify:** http://localhost:8000/health → `{"status":"ok"}`
**API Docs:** http://localhost:8000/api/docs

---

## 4. Frontend setup

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local
# VITE_API_BASE_URL=/api/v1  (proxied via Vite — no change needed for dev)

# Start dev server
npm run dev
```

**Verify:** http://localhost:5173

---

## 5. Create demo accounts

With the backend running, create demo accounts:

```bash
# Register a patient
curl -s -X POST http://localhost:8000/api/v1/users/register \
  -H "Content-Type: application/json" \
  -d '{"email":"patient@demo.local","password":"demo","full_name":"Demo Patient","language_pref":"gu"}'

# Login to get a token
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"patient@demo.local","password":"demo"}' | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# Test triage endpoint
curl -s -X POST http://localhost:8000/api/v1/triage/ \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"symptoms_raw":"fever and headache","locale":"en"}'
```

---

## 6. IBM Granite configuration (optional for local dev)

1. Go to https://cloud.ibm.com and create an IBM Cloud account
2. Create a **watsonx.ai** project at https://dataplatform.cloud.ibm.com
3. Generate an **API key** at https://cloud.ibm.com/iam/apikeys
4. Copy your **project ID** from the project settings

Add to `backend/.env`:
```bash
IBM_WATSONX_API_KEY=your-api-key
IBM_WATSONX_URL=https://us-south.ml.cloud.ibm.com
IBM_WATSONX_PROJECT_ID=your-project-id
IBM_GRANITE_MODEL_ID=ibm/granite-13b-instruct-v2
```

Restart the backend — you'll see `ai.provider.selected provider=ibm_granite` in the logs.

Without IBM credentials, the **FallbackProvider** is used — the app works for UI development
with clearly labelled stub responses.

---

## 7. Voice / STT configuration

**Default (browser):** No configuration needed. The `VoiceInput` component uses the
Web Speech API directly in the browser.

**IBM Watson STT:**
```bash
# backend/.env
STT_PROVIDER=ibm_watson
IBM_WATSON_STT_API_KEY=your-watson-api-key
IBM_WATSON_STT_URL=https://api.us-south.speech-to-text.watson.cloud.ibm.com
```

**Google Cloud STT:**
```bash
STT_PROVIDER=google
GOOGLE_CLOUD_STT_CREDENTIALS_JSON={"type":"service_account","project_id":"..."}
```

---

## 8. Running tests

```bash
cd backend
pytest tests/ -v --cov=app
```

---

## 9. Building for production

```bash
# Frontend build
cd frontend
npm run build
# Output in frontend/dist/

# Backend production start
cd backend
gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

---

## Common Issues

| Issue | Solution |
|---|---|
| `SECRET_KEY` not set | Generate with `openssl rand -hex 32` |
| DB connection refused | Check PostgreSQL is running and DATABASE_URL is correct |
| IBM not working | Check credentials and set `DEBUG=true` to see logs |
| CORS errors | Add your frontend URL to `CORS_ORIGINS` in `.env` |
| Voice not working | Use Chrome/Edge; Safari has limited Web Speech API support |

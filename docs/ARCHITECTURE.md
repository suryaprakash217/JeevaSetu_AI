# JeevaSetu AI — Architecture Document

> **Hackathon Prototype** — Preliminary triage and escalation only. NOT a medical diagnosis system.

---

## 1. System Overview

JeevaSetu AI ("Life Bridge AI") connects rural and tribal communities in Gujarat with healthcare
services through an AI-powered triage and escalation platform.

**Three primary interfaces:**
1. **Patient Portal** — voice-first symptom triage, severity result, teleconsultation booking
2. **ASHA/PHC Worker Interface** — patient registration, inventory, offline support, follow-ups
3. **Healthcare Command Center** — real-time dashboard, severity analytics, doctor queue

---

## 2. Technology Stack

| Layer | Technology | Reason |
|---|---|---|
| Frontend | React 18 + Vite + TypeScript | Fast DX, type safety, PWA-ready |
| Styling | Tailwind CSS | Rapid utility-first, responsive |
| State | Zustand | Lightweight, no boilerplate |
| Routing | React Router v6 | Standard SPA routing |
| Forms | React Hook Form + Zod | Validation, offline resilience |
| Maps | Leaflet + OpenStreetMap | No API key, open-source |
| Backend | Python 3.11 + FastAPI | Async, type-safe, fast |
| Database | PostgreSQL + SQLAlchemy async | Reliable, production-grade |
| Migrations | Alembic | Versioned schema changes |
| Auth | JWT (python-jose) + bcrypt | Stateless, role-based |
| AI Primary | IBM Granite via watsonx.ai | IBM platform requirement |
| AI Fallback | Rule-based classifier | Offline / dev mode |
| STT | Abstracted (browser / IBM / Google / Azure) | Swappable |
| Realtime | WebSocket (FastAPI) | Command center live feed |
| PWA | vite-plugin-pwa + Workbox | Offline ASHA workers |

---

## 3. AI Architecture

### 3.1 Provider Abstraction

All AI calls go through the `AIProvider` abstract base class in
[`backend/app/ai/base.py`](../backend/app/ai/base.py).

```
AIProvider (ABC)
├── GraniteProvider      — IBM watsonx.ai (primary)
└── FallbackProvider     — Rule-based stubs (dev only)
```

**Adding a new provider:**
1. Create a class in `backend/app/ai/providers/` implementing `AIProvider`
2. Add selection logic in `backend/app/ai/registry.py`
3. Add config flags in `backend/app/core/config.py`

### 3.2 Triage Agent (ReAct Loop)

```
Input: symptoms_raw (voice/text, any language)
  │
  ▼
Step 1: extract_symptoms
  └─ LLM (IBM Granite): parse raw text → structured symptoms JSON
  │
  ▼
Step 2: rule_based_classify
  └─ Fast rule engine: red-flag patterns → immediate RED if matched
  │
  ▼
Step 3: llm_classify (if not RED with high confidence)
  └─ LLM (IBM Granite): structured symptoms → severity + rationale
  │
  ▼
Step 4: merge_results
  └─ Conservative merge: higher severity always wins
  │
  ▼
Output: TriageOutput {severity, rationale, recommendations, disclaimer, agent_trace}
```

Every output includes a **hard-coded disclaimer** — never LLM-generated.

### 3.3 STT Abstraction

```
STTProvider (ABC)
├── BrowserSTTProvider   — Web Speech API (no server cost)
├── IBMWatsonSTTProvider — IBM Watson STT
├── GoogleSTTProvider    — Google Cloud STT v2 (gu-IN)
└── AzureSTTProvider     — Azure Cognitive Services
```

Selected by `STT_PROVIDER` env var. Adding a new tribal language model:
1. Implement `STTProvider` in `backend/app/voice/stt.py`
2. Map language code in `VoiceInput.tsx`

---

## 4. Data Model (PostgreSQL)

```
users ──────────────────── asha_worker_profiles
  │                              │
  │                              ├─── patients ──────────── triage_sessions
  │                              │        │                       │
  │                         phc_staff_    ├─── consultations ─────┘
  │                         profiles      │         │
  │                              │        │    prescriptions
  │                           phcs        │
  │                              │        └─── followup_reminders
  │                              └─── inventory
  │
  └──────────────────────── audit_logs
```

---

## 5. Security

- All credentials via environment variables — never in source code
- Passwords hashed with bcrypt
- JWTs signed with `SECRET_KEY` (HS256)
- Role-based access control on every protected endpoint
- `require_roles()` dependency enforces role checks in FastAPI
- CORS restricted to configured origins
- PII fields excluded from audit log payloads

---

## 6. Offline Strategy

1. **PWA** — `vite-plugin-pwa` + Workbox service worker
2. **Offline queue** — Zustand + localStorage, syncs on reconnect
3. **Rule-based triage** — runs entirely client-side (no network required)
4. **Offline indicator** — `OfflineBanner` component shows queue depth

---

## 7. Disclaimer Strategy

The triage disclaimer is a **compile-time constant** in
[`triage_agent.py`](../backend/app/ai/agents/triage_agent.py):

```python
DISCLAIMERS = {
  "en": "⚠️ This is a preliminary risk indicator only ...",
  "gu": "⚠️ આ માત્ર પ્રારંભિક જોખમ સૂચક છે ...",
  "hi": "⚠️ यह केवल प्रारंभिक जोखिम संकेतक है ...",
}
```

It is:
- Applied after every triage (line `finalResult.disclaimer = disclaimer`)
- Rendered in `TriageCard.tsx` via `DisclaimerBanner`
- Present in every API response (`disclaimer` field is required)

---

*Version 2.0 — Python/FastAPI + React/Vite architecture*

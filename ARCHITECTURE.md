# JeevaSetu AI — Architecture Document

> **Hackathon Prototype** | Lead Architect Review  
> This is a preliminary-triage and escalation platform — it is NOT a medical-diagnosis system.

---

## 1. Problem Statement Summary

JeevaSetu AI ("Life Bridge AI") is an agentic healthcare access platform for rural and tribal
communities in Gujarat. Core requirements:

| Requirement | Module |
|---|---|
| Preliminary symptom triage | `triage-agent` |
| Gujarati + tribal-dialect voice input | `voice-gateway` |
| Severity classification (not diagnosis) | `risk-classifier` |
| Teleconsultation scheduling / VOIP | `consult-service` |
| Medicine stock tracking | `inventory-service` |
| Chronic patient follow-up | `followup-agent` |
| ASHA / PHC worker assistance | `worker-interface` |

---

## 2. Design Principles

1. **Agentic, not chatbot** — LLM agents with tool-calling loops, not single-shot Q&A.
2. **Explainable triage** — every severity classification ships a human-readable rationale.
3. **Never diagnose** — outputs are labelled "preliminary triage / risk indicator only".
4. **Offline-resilient** — ASHA workers operate in low-connectivity zones; PWA + local cache.
5. **Multilingual first** — Gujarati (gu-IN), Hindi (hi-IN), and Adivasi dialect hints baked in at input layer.
6. **Modular monorepo** — independent services that can be deployed separately or as a single unit.
7. **Audit trail** — every agent action is logged with timestamp, actor, and rationale.

---

## 3. High-Level Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER (Next.js 14 PWA)                │
│                                                                      │
│  ┌─────────────────┐  ┌──────────────────┐  ┌──────────────────┐   │
│  │  Patient Portal │  │ ASHA/PHC Worker  │  │ Command Center   │   │
│  │  (app/patient)  │  │  (app/worker)    │  │  (app/command)   │   │
│  └────────┬────────┘  └────────┬─────────┘  └────────┬─────────┘   │
└───────────┼────────────────────┼─────────────────────┼─────────────┘
            │                    │                      │
            └────────────────────┼──────────────────────┘
                                 │  HTTPS / WebSocket
┌────────────────────────────────▼─────────────────────────────────────┐
│                         API GATEWAY  (Next.js API Routes)            │
│                        /api/v1/...                                   │
└───┬──────────────┬───────────────┬──────────────┬────────────────────┘
    │              │               │              │
    ▼              ▼               ▼              ▼
┌────────┐  ┌──────────┐  ┌────────────┐  ┌──────────────┐
│Triage  │  │ Voice    │  │ Consult    │  │ Inventory    │
│Agent   │  │ Gateway  │  │ Service    │  │ Service      │
│(LLM)   │  │(STT/TTS) │  │(Scheduling)│  │(Stock Mgmt)  │
└───┬────┘  └────┬─────┘  └─────┬──────┘  └──────┬───────┘
    │             │              │                 │
    ▼             ▼              │                 │
┌──────────┐  ┌───────┐         │                 │
│ Risk     │  │ Lang  │         │                 │
│Classifier│  │Detect │         │                 │
│ (rules + │  │(gu/hi/│         │                 │
│  LLM)    │  │tribal)│         │                 │
└───┬──────┘  └───────┘         │                 │
    │                            │                 │
    ▼                            ▼                 ▼
┌─────────────────────────────────────────────────────────┐
│                    DATA LAYER                           │
│  PostgreSQL (Supabase)  │  Redis (cache/queues)         │
│  Prisma ORM             │  Blob Storage (recordings)    │
└─────────────────────────────────────────────────────────┘
    │
    ▼
┌────────────────────────────────────┐
│        LLM Provider Layer          │
│  Primary:   Google Gemini 1.5 Pro  │
│  Fallback:  Groq (Llama-3.1-70B)   │
│  STT/TTS:   Google Cloud Speech    │
│             + ElevenLabs (TTS)     │
└────────────────────────────────────┘
```

---

## 4. Three Primary Interfaces

### 4.1 Patient Portal (`/app/patient`)
- Voice-first UI with large tap targets (rural UX)
- Gujarati / Hindi / English language toggle
- Symptom input: voice or text
- Triage result card with colour-coded severity (Green / Yellow / Red)
- "Connect to Doctor" CTA → teleconsultation booking
- View past encounters and follow-up reminders

### 4.2 ASHA / PHC Worker Interface (`/app/worker`)
- Patient registration form (offline-capable)
- Guided symptom capture flow (structured form + voice notes)
- Patient list with pending follow-ups
- Medicine inventory status per village
- Escalation panel (send case to PHC / district hospital)
- Offline sync queue visible in UI

### 4.3 Healthcare Command Center (`/app/command`)
- Real-time dashboard (active cases, severity breakdown)
- Geographic heat-map of triage requests
- Doctor availability / teleconsult queue
- Stock alerts (low inventory threshold notifications)
- Chronic patient cohort management
- Audit log viewer

---

## 5. Agentic Workflows

### 5.1 Triage Agent (`/lib/agents/triage-agent.ts`)
```
User symptoms (voice/text)
  → Language detection
  → Translation to English (if needed)
  → Structured symptom extraction (LLM tool call: extractSymptoms)
  → Severity classification (LLM tool call: classifyRisk)
  → Recommendation generation (LLM tool call: generateRecommendation)
  → Audit log write
  → Response to user (in source language)
```
The agent runs a **ReAct-style loop** (Reason → Act → Observe) using LangChain.js.
It has access to tools: `extractSymptoms`, `classifyRisk`, `lookupMedicine`,
`checkDoctorAvailability`, `createFollowupReminder`.

### 5.2 Follow-up Agent (`/lib/agents/followup-agent.ts`)
- Cron-triggered (daily at 08:00 IST)
- Reads chronic patient register
- Generates personalised follow-up messages in Gujarati
- Dispatches via WhatsApp Business API / SMS (Exotel)

### 5.3 Risk Classifier (`/lib/risk/classifier.ts`)
- Rule-based fast path (vital sign thresholds, red-flag symptoms)
- LLM-based nuanced path for ambiguous cases
- Always returns: `{ level: 'green'|'yellow'|'red', rationale: string, disclaimer: string }`
- `disclaimer` is hard-coded: "This is a preliminary risk indicator only. Please consult a qualified healthcare professional."

---

## 6. Voice Gateway

| Component | Technology |
|---|---|
| Browser STT | Web Speech API (offline fallback) |
| Server-side STT | Google Cloud Speech-to-Text v2 (gu-IN, hi-IN) |
| Dialect hints | Custom phrases / boost for tribal vocabulary |
| TTS response | ElevenLabs multilingual v2 (Gujarati voice) |
| Audio storage | Supabase Storage (for ASHA recordings) |

Tribal dialect support strategy:
- Phrase boost list for Bhili, Gamit, Dubla vocabulary (mapped to Gujarati equivalents)
- Post-processing normalization layer in `/lib/voice/dialect-normalizer.ts`
- Community-contributed vocabulary expansion (stored in DB, loaded at runtime)

---

## 7. Data Models (Prisma Schema Summary)

```
Patient          — id, name, dob, village, asha_id, language_pref, chronic_conditions[]
TriageSession    — id, patient_id, symptoms_raw, symptoms_structured, severity, rationale,
                   created_by, created_at, audio_url, disclaimer
Consultation     — id, session_id, doctor_id, scheduled_at, status, notes
Prescription     — id, consultation_id, medicines[], instructions_gu (Gujarati text)
Inventory        — id, phc_id, medicine_name, quantity, reorder_threshold, last_updated
FollowupReminder — id, patient_id, due_date, channel, status, message_gu
ASHAWorker       — id, name, village, phc_id, phone, language_pref
AuditLog         — id, actor_id, action, entity_type, entity_id, payload, timestamp
```

---

## 8. Proposed Folder Structure

```
jeevasetu-ai/
├── app/                          # Next.js 14 App Router
│   ├── (auth)/                   # Login / registration routes
│   ├── patient/                  # Patient portal pages
│   │   ├── page.tsx              # Home / symptom input
│   │   ├── triage/page.tsx       # Triage result
│   │   └── consult/page.tsx      # Teleconsultation
│   ├── worker/                   # ASHA/PHC worker pages
│   │   ├── page.tsx              # Worker dashboard
│   │   ├── register/page.tsx     # Patient registration
│   │   ├── inventory/page.tsx    # Medicine stock
│   │   └── followups/page.tsx    # Follow-up list
│   ├── command/                  # Healthcare command center
│   │   ├── page.tsx              # Dashboard
│   │   ├── cases/page.tsx        # Case management
│   │   └── analytics/page.tsx    # Analytics / heatmap
│   └── api/
│       └── v1/
│           ├── triage/route.ts
│           ├── voice/transcribe/route.ts
│           ├── voice/synthesize/route.ts
│           ├── consult/route.ts
│           ├── inventory/route.ts
│           ├── followup/route.ts
│           └── patients/route.ts
│
├── lib/
│   ├── agents/
│   │   ├── triage-agent.ts       # ReAct triage agent (LangChain)
│   │   ├── followup-agent.ts     # Chronic follow-up agent
│   │   └── agent-tools.ts        # Shared agent tool definitions
│   ├── risk/
│   │   ├── classifier.ts         # Risk classification (rules + LLM)
│   │   ├── red-flags.ts          # Hard-coded red-flag symptom list
│   │   └── severity-levels.ts    # Enum and type definitions
│   ├── voice/
│   │   ├── stt-client.ts         # Google STT wrapper
│   │   ├── tts-client.ts         # ElevenLabs TTS wrapper
│   │   └── dialect-normalizer.ts # Tribal dialect → Gujarati normalization
│   ├── db/
│   │   ├── prisma.ts             # Prisma client singleton
│   │   └── migrations/           # Prisma migration files
│   ├── llm/
│   │   ├── gemini-client.ts      # Google Gemini client
│   │   ├── groq-client.ts        # Groq fallback client
│   │   └── prompt-templates.ts   # Multilingual prompt templates
│   └── utils/
│       ├── audit-logger.ts
│       ├── i18n.ts               # Gujarati / Hindi / English strings
│       └── validators.ts
│
├── components/
│   ├── ui/                       # shadcn/ui base components
│   ├── patient/
│   │   ├── VoiceInput.tsx        # Animated voice capture button
│   │   ├── TriageCard.tsx        # Colour-coded severity result
│   │   └── SymptomHistory.tsx
│   ├── worker/
│   │   ├── PatientRegistration.tsx
│   │   ├── InventoryTable.tsx
│   │   └── FollowupList.tsx
│   └── command/
│       ├── SeverityHeatmap.tsx
│       ├── CaseFeed.tsx
│       └── StockAlerts.tsx
│
├── prisma/
│   └── schema.prisma
│
├── public/
│   └── locales/
│       ├── gu.json               # Gujarati UI strings
│       ├── hi.json               # Hindi UI strings
│       └── en.json               # English UI strings
│
├── scripts/
│   ├── seed-inventory.ts         # Seed PHC medicine data
│   └── seed-dialect-vocab.ts     # Seed tribal vocabulary boost list
│
├── .env.example
├── ARCHITECTURE.md               # This file
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

---

## 9. Required Services & Environment Variables

### 9.1 External Services

| Service | Purpose | Tier |
|---|---|---|
| **Supabase** | PostgreSQL DB + Storage + Auth | Free / Pro |
| **Google Cloud** | Speech-to-Text v2 (gu-IN, hi-IN) | Pay-per-use |
| **Google AI Studio** | Gemini 1.5 Pro (triage LLM) | Free / Pay |
| **Groq** | Llama-3.1-70B fallback LLM | Free |
| **ElevenLabs** | Gujarati TTS responses | Free / Starter |
| **Exotel / Twilio** | SMS follow-up notifications | Pay |
| **WhatsApp Business API** | Rich follow-up messages | Meta |
| **Vercel** | Deployment + Edge functions | Free / Pro |
| **Redis** (Upstash) | Session cache, rate limiting, queues | Free |

### 9.2 Environment Variables (`.env.example`)

```bash
# Database
DATABASE_URL="postgresql://..."
DIRECT_URL="postgresql://..."          # Supabase direct connection

# Auth
NEXTAUTH_SECRET="..."
NEXTAUTH_URL="http://localhost:3000"
SUPABASE_URL="https://xxx.supabase.co"
SUPABASE_ANON_KEY="..."
SUPABASE_SERVICE_ROLE_KEY="..."

# LLM
GOOGLE_GENERATIVE_AI_API_KEY="..."     # Gemini 1.5 Pro
GROQ_API_KEY="..."                     # Llama-3.1-70B fallback

# Voice
GOOGLE_CLOUD_STT_KEY="..."            # Speech-to-Text v2
ELEVENLABS_API_KEY="..."
ELEVENLABS_VOICE_ID_GU="..."          # Gujarati voice ID

# Notifications
EXOTEL_SID="..."
EXOTEL_TOKEN="..."
WHATSAPP_TOKEN="..."
WHATSAPP_PHONE_NUMBER_ID="..."

# Cache
UPSTASH_REDIS_REST_URL="..."
UPSTASH_REDIS_REST_TOKEN="..."

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_FEATURE_VOICE="true"
NEXT_PUBLIC_FEATURE_TELECONSULT="true"
```

---

## 10. Technology Stack Decision

| Layer | Choice | Rationale |
|---|---|---|
| **Framework** | Next.js 14 (App Router) | Full-stack, SSR, API routes, PWA-ready |
| **Language** | TypeScript | Type-safety for medical data models |
| **UI** | Tailwind CSS + shadcn/ui | Rapid, accessible component system |
| **ORM** | Prisma | Type-safe DB access, migration management |
| **Database** | Supabase (PostgreSQL) | Free tier, built-in auth, storage |
| **AI Orchestration** | LangChain.js | ReAct agent loop, tool-calling |
| **Primary LLM** | Google Gemini 1.5 Pro | Multilingual, long context, free tier |
| **Fallback LLM** | Groq (Llama-3.1-70B) | Low latency, free, rural connectivity |
| **STT** | Google Cloud Speech-to-Text v2 | Best-in-class gu-IN support |
| **TTS** | ElevenLabs multilingual v2 | Natural Gujarati voice |
| **State mgmt** | Zustand | Lightweight, no boilerplate |
| **Forms** | React Hook Form + Zod | Validation, offline-form resilience |
| **Charts** | Recharts | Lightweight dashboard charts |
| **Offline** | next-pwa + Workbox | Service worker, background sync |
| **Auth** | NextAuth.js v5 | Role-based (patient / worker / doctor / admin) |
| **Cache** | Upstash Redis | Edge-compatible, free tier |

---

## 11. Implementation Plan — Phased Approach

### Phase 1 — Foundation (Days 1–2)
- [ ] Scaffold Next.js 14 project with TypeScript, Tailwind, shadcn/ui
- [ ] Set up Prisma schema and Supabase connection
- [ ] Implement NextAuth with role-based access (4 roles)
- [ ] Build shared layout components and i18n (gu/hi/en)
- [ ] Create `.env.example` and project README

### Phase 2 — Core Triage Engine (Days 2–3)
- [ ] Implement `lib/risk/classifier.ts` (rule-based fast path)
- [ ] Implement `lib/agents/triage-agent.ts` (LangChain ReAct)
- [ ] Build `/api/v1/triage` route
- [ ] Build Patient Portal: VoiceInput + TriageCard components
- [ ] Integrate Google STT for Gujarati voice input
- [ ] Implement dialect normalizer for tribal vocabulary

### Phase 3 — Worker Interface (Day 3)
- [ ] Patient registration form (offline-capable)
- [ ] Follow-up list with status tracking
- [ ] Inventory management table
- [ ] Escalation workflow (send to PHC/district)
- [ ] Offline sync queue with Workbox

### Phase 4 — Command Center (Day 4)
- [ ] Real-time case feed (Server-Sent Events)
- [ ] Severity breakdown chart (Recharts)
- [ ] Stock alert dashboard
- [ ] Teleconsultation queue
- [ ] Chronic patient cohort view

### Phase 5 — Follow-up Agent + Notifications (Day 4)
- [ ] `lib/agents/followup-agent.ts` with cron trigger
- [ ] WhatsApp / SMS dispatch via Exotel
- [ ] Gujarati message templates

### Phase 6 — Polish & Hardening (Day 5)
- [ ] Audit log UI
- [ ] PWA manifest + service worker
- [ ] Disclaimer banners on every triage result
- [ ] Accessibility audit (WCAG 2.1 AA)
- [ ] Demo seed data + scripts
- [ ] Vercel deployment

---

## 12. Safety & Disclaimer Strategy

Every triage response object **must** include:

```typescript
{
  severity: 'green' | 'yellow' | 'red',
  rationale: string,           // human-readable explanation
  recommendations: string[],   // actionable next steps
  disclaimer: string,          // LOCKED: see below
  escalation_required: boolean
}
```

`disclaimer` is a hard-coded constant (never LLM-generated):
> "⚠️ This is a preliminary risk indicator only and does NOT constitute a medical diagnosis.
> Please consult a qualified healthcare professional for any medical concerns."

Gujarati equivalent is pre-translated and stored in `public/locales/gu.json`.

---

## 13. Offline Strategy for Rural Connectivity

1. **PWA** with `next-pwa` and Workbox
2. **Background sync** — form submissions queue locally when offline, sync on reconnect
3. **Cached triage rules** — `lib/risk/red-flags.ts` ships as a static asset, usable offline
4. **Fallback LLM route** — if Gemini fails, Groq is tried; if both fail, rule-only classifier runs
5. **Audio recording** — stored locally in IndexedDB, uploaded on reconnect

---

## 14. Security Considerations

- All patient data encrypted at rest (Supabase AES-256)
- PII fields hashed in audit logs
- Role-based route protection (NextAuth middleware)
- Audio recordings deleted after 30 days (configurable)
- No patient data sent to third-party LLMs — symptoms are anonymized before API calls
- Rate limiting on triage endpoint (Redis token bucket)

---

*Document version: 1.0 | Status: Approved for implementation*

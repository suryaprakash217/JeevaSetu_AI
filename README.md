# JeevaSetu AI

> **Agentic Rural & Tribal Healthcare Access Platform for Gujarat**
>
> ⚠️ **Hackathon Prototype** — Preliminary triage and risk indicators only.
> This system does NOT diagnose diseases or replace qualified medical professionals.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│          Next.js 14 App Router (TypeScript · Tailwind CSS)  │
│  ┌──────────────┐  ┌─────────────────┐  ┌────────────────┐  │
│  │ Patient      │  │  ASHA / Worker  │  │ Command Center │  │
│  │ /patient/*   │  │  /worker/*      │  │ /command/*     │  │
│  └──────┬───────┘  └────────┬────────┘  └───────┬────────┘  │
└─────────┼───────────────────┼───────────────────┼───────────┘
          │   App Router API routes (/api/v1/*)    │
┌─────────┼───────────────────┼───────────────────┼───────────┐
│         │       SERVER LAYER (Node.js)           │           │
│  ┌──────▼───────────────────▼───────────────────▼────────┐  │
│  │               API Routes (app/api/v1/*)                │  │
│  │  triage · consult · patients · inventory · command     │  │
│  └──────────┬──────────────────────────┬──────────────────┘  │
│             │                          │                      │
│  ┌──────────▼──────────┐  ┌────────────▼──────────────────┐  │
│  │   AI Agent Layer    │  │   Prisma ORM + PostgreSQL     │  │
│  │  lib/agents/        │  │   (Supabase-hosted)           │  │
│  │  triage-agent.ts    │  └───────────────────────────────┘  │
│  │  followup-agent.ts  │                                      │
│  └──────────┬──────────┘                                      │
│             │                                                  │
│  ┌──────────▼──────────────────────────────────────────────┐  │
│  │   AIProvider Registry (lib/llm/provider-registry.ts)   │  │
│  │   Priority: Granite → Gemini → Groq → Mock             │  │
│  │  ┌──────────────┐ ┌──────────┐ ┌──────┐ ┌──────────┐  │  │
│  │  │ IBM Granite  │ │  Gemini  │ │ Groq │ │  Mock    │  │  │
│  │  │ watsonx.ai   │ │ fallback │ │ last │ │ dev only │  │  │
│  │  └──────────────┘ └──────────┘ └──────┘ └──────────┘  │  │
│  └─────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 15+ (or a free Supabase project)

### 1 — Clone and configure

```bash
git clone <repo>
cd jeevasetu-ai
cp .env.example .env
# Edit .env — minimum required: DATABASE_URL, AUTH_SECRET
```

### 2 — Install dependencies and seed

```bash
npm install
npm run db:migrate     # run Prisma migrations
npm run db:seed        # load Gujarat demo dataset (50 patients, PHCs, etc.)
```

### 3 — Start the dev server

```bash
npm run dev
```

App available at: http://localhost:3000

---

## Demo Accounts

| Role          | Email                  | Password |
|---------------|------------------------|----------|
| Patient       | patient@demo.local     | demo     |
| ASHA Worker   | asha@demo.local        | demo     |
| PHC Staff     | phc@demo.local         | demo     |
| Administrator | admin@demo.local       | demo     |

See [`DEMO_SCENARIO.md`](DEMO_SCENARIO.md) for the full 10-step hackathon walkthrough.

---

## IBM Granite Configuration

JeevaSetu uses **IBM Granite via watsonx.ai** as the primary AI provider for triage, clinician summaries, and follow-up generation.

```bash
# In .env:
IBM_CLOUD_API_KEY="ibm-cloud-api-key"      # IAM API key — cloud.ibm.com → Manage → Access → API keys
IBM_PROJECT_ID="watsonx-project-uuid"       # dataplatform.cloud.ibm.com → Projects → Settings
IBM_GRANITE_MODEL="ibm/granite-13b-instruct-v2"
IBM_CLOUD_URL="https://us-south.ml.cloud.ibm.com"
```

**Without IBM credentials:** The registry automatically falls back to Gemini or Groq if their keys are set. If no provider is configured, requests fail with an explicit error (no silent fallback, no invented responses).

**Development / CI without any credentials:**
```bash
AI_MOCK_MODE=true   # enables MockProvider — all responses are clearly labelled [MOCK MODE]
```

> ⚠️ Never set `AI_MOCK_MODE=true` in production. All mock responses carry an isMock flag and `[MOCK MODE]` prefix — the UI displays a visible warning banner.

### Provider fallback chain

```
IBM_CLOUD_API_KEY + IBM_PROJECT_ID set?
  YES → IBM Granite (watsonx.ai)
  NO  →
    GOOGLE_GENERATIVE_AI_API_KEY set?
      YES → Gemini 1.5 Pro
      NO  →
        GROQ_API_KEY set?
          YES → Groq (llama-3.1-70b)
          NO  →
            AI_MOCK_MODE=true?
              YES → MockProvider (clearly labelled)
              NO  → AIProviderError(ALL_PROVIDERS_FAILED) — thrown, not swallowed
```

### Key files

| File | Purpose |
|---|---|
| [`lib/llm/types.ts`](lib/llm/types.ts) | `AIProvider` interface, `AIResponse<T>`, `AIProviderError` |
| [`lib/llm/schemas.ts`](lib/llm/schemas.ts) | Zod schemas for every AI response; `validate()`, `parseAndValidate()` |
| [`lib/llm/provider-registry.ts`](lib/llm/provider-registry.ts) | `getAIProvider()`, `callWithFallback()`, convenience wrappers |
| [`lib/llm/providers/granite.ts`](lib/llm/providers/granite.ts) | IBM watsonx.ai REST + IAM token cache |
| [`lib/llm/providers/gemini.ts`](lib/llm/providers/gemini.ts) | Gemini wrapper |
| [`lib/llm/providers/groq.ts`](lib/llm/providers/groq.ts) | Groq wrapper |
| [`lib/llm/providers/mock.ts`](lib/llm/providers/mock.ts) | Deterministic dev mock |
| [`lib/llm/prompt-templates.ts`](lib/llm/prompt-templates.ts) | All prompt strings + `callLLMWithFallback()` compat wrapper |
| [`lib/agents/triage-agent.ts`](lib/agents/triage-agent.ts) | ReAct triage loop |
| [`lib/agents/followup-agent.ts`](lib/agents/followup-agent.ts) | Daily follow-up scheduler |

---

## Teleconsultation Workflow

```
Patient → AI Triage → Consultation Recommendation
  → Doctor / PHC Availability
  → Appointment Scheduling
  → Queue Management
  → Consultation (+ Clinician Summary)
  → Follow-up
```

### API routes

| Route | Method | Description |
|---|---|---|
| `/api/v1/consult` | POST | Book appointment |
| `/api/v1/consult` | GET | List consultations |
| `/api/v1/consult/availability` | GET | Doctor slots |
| `/api/v1/consult/queue` | GET | PHC queue |
| `/api/v1/consult/[id]/status` | GET/PATCH | Status + notes + follow-up |
| `/api/v1/consult/[id]/summary` | GET | AI clinician briefing (cached) |

### Clinician safety brief

The [`/api/v1/consult/[id]/summary`](app/api/v1/consult/[id]/summary/route.ts) endpoint generates a structured briefing that includes:
- Patient snapshot (age, gender, village, chronic conditions)
- Reported symptoms (primary, associated, duration, severity)
- Risk indicators from triage
- Previous follow-up history
- AI triage summary (neutral language, no diagnosis)
- Questions for the clinician to clarify

The brief carries a mandatory disclaimer. The AI **never diagnoses or prescribes**. The clinician is solely responsible for all medical decisions.

---

## Voice / STT Configuration

```bash
# In .env:
GOOGLE_CLOUD_STT_PROJECT_ID="your-gcp-project"
GOOGLE_CLOUD_STT_KEY_FILE="./service-account.json"
# OR inline credentials:
GOOGLE_CLOUD_STT_CREDENTIALS_JSON="{}"
```

Supported languages: `gu-IN` (Gujarati, primary), `hi-IN` (Hindi), `en-IN` (English India)

If no STT credentials are configured, the app uses the browser's Web Speech API (no server round-trip).

---

## Project Structure

```
jeevasetu-ai/
├── app/                         # Next.js App Router
│   ├── api/v1/
│   │   ├── triage/              # POST triage sessions
│   │   ├── consult/             # Teleconsultation workflow
│   │   ├── patients/            # Patient records
│   │   ├── inventory/           # Medicine stock
│   │   └── command/             # Command center stats
│   ├── patient/                 # Patient portal pages
│   ├── worker/                  # ASHA/PHC worker pages
│   └── command/                 # Healthcare command center
│
├── lib/
│   ├── llm/
│   │   ├── types.ts             # AIProvider interface + errors
│   │   ├── schemas.ts           # Zod schemas + validate()
│   │   ├── provider-registry.ts # Registry + callWithFallback()
│   │   ├── prompt-templates.ts  # All prompts + compat wrapper
│   │   └── providers/
│   │       ├── granite.ts       # IBM watsonx.ai
│   │       ├── gemini.ts        # Google Gemini
│   │       ├── groq.ts          # Groq (llama-3.1)
│   │       └── mock.ts          # Dev mock
│   ├── agents/
│   │   ├── triage-agent.ts      # ReAct triage loop
│   │   └── followup-agent.ts    # Follow-up scheduler
│   ├── risk/
│   │   └── classifier.ts        # Rule-based severity classifier
│   └── utils/
│       ├── audit-logger.ts      # Server-side audit trail
│       ├── i18n.ts              # Disclaimers (gu/hi/en)
│       └── helpers.ts
│
├── components/
│   ├── command/
│   │   ├── GujaratCommandMap.tsx  # 33-district SVG map
│   │   └── AlertPanel.tsx         # Live alert feed
│   └── ...
│
├── prisma/
│   └── schema.prisma            # Full data model
│
├── scripts/
│   └── seed.ts                  # Gujarat demo dataset
│
├── .env.example                 # All env vars documented
└── DEMO_SCENARIO.md             # 10-step hackathon walkthrough
```

---

## Safety Guarantee

Every triage response includes a **hard-coded disclaimer** (`TRIAGE_DISCLAIMER` in [`lib/utils/i18n.ts`](lib/utils/i18n.ts)) that is:
- Never LLM-generated (set after all AI calls complete)
- Required in `TriageOutput.disclaimer` (enforced in [`triage-agent.ts`](lib/agents/triage-agent.ts))
- Displayed on every result card
- Available in Gujarati, Hindi, and English

Every AI response carries `isMock: boolean` and `provider: AIProviderName`. If `isMock` is `true`, the UI displays a visible warning banner. Responses from the mock provider are never presented as real AI output.

---

## Deployment

```bash
# Build
npm run build

# Start production server
npm start

# Or deploy to Vercel / Railway / Render — standard Next.js deployment
```

Environment variables required in production: `DATABASE_URL`, `AUTH_SECRET`, and at least one of the LLM provider credentials (`IBM_CLOUD_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, or `GROQ_API_KEY`).

---

*Built for the Gujarat Rural Healthcare Hackathon.*  
*JeevaSetu AI — Bridging the gap between villages and healthcare.*

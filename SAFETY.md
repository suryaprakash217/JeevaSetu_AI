# JeevaSetu AI — Safety & Limitations

> **Version:** 1.0 | **Last reviewed:** 2025  
> **Audience:** Developers, deployers, clinical supervisors, regulators

---

## 1. What This System Is

JeevaSetu AI is a **clinical decision support tool** for rural healthcare workers (ASHA workers) and
physicians operating Primary Health Centres (PHCs) in Gujarat, India.

Its AI components perform three operations only:

| Function | What it does | What it does NOT do |
|---|---|---|
| **Symptom extraction** | Parses patient-reported text into structured fields | Does not add symptoms not reported by the patient |
| **Preliminary risk triage** | Assigns a severity indicator (GREEN / YELLOW / RED) based on symptom patterns | Does not diagnose any disease |
| **Pre-consultation briefing** | Summarises reported symptoms for clinician review before a consultation | Does not prescribe medications or recommend dosages |

---

## 2. Hard Safety Rules (Enforced in Code)

These rules are not configuration options. They cannot be disabled at runtime.

### 2.1 No Diagnosis

Every AI prompt explicitly forbids diagnosis language:

> *"You must never diagnose a disease. You provide risk indicators to guide escalation decisions."*
> — [`TRIAGE_CLASSIFICATION_PROMPT`](lib/llm/prompt-templates.ts)

> *"Never use diagnosis language (e.g. do not say 'patient has X condition')"*
> — [`CLINICIAN_SUMMARY_PROMPT`](lib/llm/prompt-templates.ts)

The triage severity labels (GREEN / YELLOW / RED) are **risk indicators**, not diagnoses.
They are defined as:

- **GREEN** — Mild symptoms, no red flags, self-care appropriate
- **YELLOW** — Moderate symptoms, medical evaluation warranted within 24 hours
- **RED** — Severe symptoms or red flags present, immediate care required

None of these labels imply a specific diagnosis.

### 2.2 No Medication Prescriptions

No AI prompt in this system asks for or accepts medication names, dosages, or treatment plans.
The clinician summary schema explicitly excludes medication fields. The prompt instructs:

> *"Do not suggest specific medications"*

### 2.3 Hard-Coded Disclaimer (Never LLM-Generated)

Every triage response includes a disclaimer set **after** all AI calls complete, in server-side code:

```typescript
// lib/agents/triage-agent.ts — Step 4, line executed unconditionally
finalResult.disclaimer = TRIAGE_DISCLAIMER[locale];
```

The disclaimer text is defined in [`lib/utils/i18n.ts`](lib/utils/i18n.ts) and is never generated
by the AI. Even if the AI produces a result with no disclaimer, the agent overwrites it.

**English:**
> ⚠️ This is a preliminary risk indicator only and does NOT constitute a medical diagnosis.
> Please consult a qualified healthcare professional for any medical concerns.

**Gujarati and Hindi versions** are also hard-coded in the same file.

### 2.4 Escalation Cannot Be Suppressed

The escalation flag is set conservatively: if the **rule-based classifier** flags escalation,
the final result carries `escalationRequired: true` regardless of what the LLM says:

```typescript
// lib/agents/triage-agent.ts
const escalationRequired = ruleResult.escalationRequired || llmClassification.escalationRequired;
```

The rule-based classifier's RED detections always win over the LLM result — severity cannot be
downgraded.

### 2.5 AI Confidence Does Not Replace Clinical Judgment

The confidence score displayed in the UI is labelled **"AI indicator — not a clinical score"**.
It reflects the model's internal certainty about its own output, not a validated medical probability.
It is displayed for informational purposes only and must not be used as a clinical metric.

### 2.6 Clinician Summary Is Not a Diagnosis

The `/api/v1/consult/[id]/summary` endpoint generates a structured briefing for clinicians.
Its disclaimer is **overwritten server-side on every generation**, even if the LLM omits it:

```typescript
summary.disclaimer =
  "⚠️ This summary was automatically generated from patient-reported symptoms and AI triage data. " +
  "It is informational only. The clinician is solely responsible for all medical decisions, " +
  "diagnoses, and treatment plans. This summary does NOT constitute a diagnosis.";
```

### 2.7 Mock Mode Is Always Labelled

When `AI_MOCK_MODE=true`, every response carries `isMock: true` and `[MOCK MODE]` prefix text.
The UI displays a visible warning banner. Mock responses must never be presented as real AI output.
The mock provider throws an error if activated outside of `NODE_ENV=development` context.

---

## 3. What the System Cannot Do

| Limitation | Explanation |
|---|---|
| Cannot diagnose | No AI model in the system is authorised or prompted to produce diagnoses |
| Cannot prescribe | No medication logic exists anywhere in the system |
| Cannot replace a doctor | The system is a tool to improve access — clinical decisions require human judgment |
| Cannot guarantee accuracy | AI triage is probabilistic. Rule-based classifiers cover known red-flag patterns only |
| Cannot operate without human review | Emergency (RED) cases surface an explicit escalation flag requiring clinician action |
| Cannot process images or vitals | The system only processes text-described symptoms |
| Cannot make autonomous treatment decisions | All action buttons require explicit human confirmation |

---

## 4. Patient Data Protection

### 4.1 Data Sent to AI Providers

The following patient data may be sent to the configured AI provider (IBM Granite / Gemini / Groq):

- **Sent:** Patient-reported symptoms (free text), structured symptom fields, triage severity, village name, age, gender, chronic conditions
- **Never sent:** Full name (for summaries, only age/gender/village are sent), phone number, date of birth, aadhaar number, financial information

The context object built in [`summary/route.ts`](app/api/v1/consult/%5Bid%5D/summary/route.ts)
explicitly uses `patientAge` (computed, not DOB) and omits name and contact fields.

### 4.2 Audit Log PII/PHI Redaction

All audit log writes pass through [`anonymizePayload()`](lib/utils/audit-logger.ts), which
redacts the following keys before persistence:

**PII:** `phone`, `dob`, `name`, `email`, `address`, `nameGu`  
**PHI:** `symptomsRaw`, `symptomsStructured`, `rationale`, `consultationNotes`, `followUpNotes`, `agentTrace`, `rawText`  
**Credentials (defence-in-depth):** `password`, `token`, `apiKey`, `secret`

### 4.3 Phone Numbers

Patient and doctor phone numbers are only returned from `/api/v1/consult/[id]/status` to callers
with role `DOCTOR`, `ASHA_WORKER`, or `ADMIN`. They are never returned to `PATIENT` role.

The demo log in `followup-agent.ts` redacts phone numbers: `"to [REDACTED]"`.

### 4.4 API Credentials

IBM Cloud, Gemini, and Groq API keys are server-side environment variables only. They are:

- Never included in any API response
- Never imported from `"use client"` components
- Never logged (blocked by `anonymizePayload`)
- Documented in `.env.example` with placeholder values only

---

## 5. Input Validation

All API routes validate request bodies with Zod schemas before any processing occurs:

| Route | Schema |
|---|---|
| `POST /api/v1/triage` | `TriageRequestSchema` — min/max string lengths, enum locale |
| `POST /api/v1/consult` | `CreateConsultSchema` — typed priority, ISO datetime |
| `PATCH /api/v1/consult/[id]/status` | `UpdateConsultSchema` — enum status, max 10000 chars notes |
| `POST /api/v1/copilot/chat` | `CopilotChatSchema` — max 500 chars query |
| `POST /api/v1/copilot/action` | `ActionSchema` — discriminated union, integer days range |

Malformed requests return `400 Bad Request` with Zod error details. No processing occurs.

---

## 6. AI Output Validation

All structured AI responses are validated against Zod schemas before use. An invalid response
throws `AIProviderError(SCHEMA_VALIDATION)` — it is never silently accepted:

| Schema | Validates |
|---|---|
| `StructuredSymptomsSchema` | Symptom extraction — primary array min length, severity enum |
| `TriageClassificationSchema` | Severity locked to `GREEN\|YELLOW\|RED`, confidence 0–1, rationale min 20 chars |
| `ClinicianSummarySchema` | All briefing fields, triageSummary min/max, questionsForClinician 1–8 items |
| `FollowupMessageSchema` | Message min 10 / max 500 chars |

Schema validation prevents:
- The AI inventing new severity levels
- Empty or single-character rationales
- Missing required fields being surfaced to users

---

## 7. Emergency Escalation

When triage returns `severity: "RED"` or `escalationRequired: true`:

1. The patient UI displays a prominent red alert: *"This case requires immediate medical attention."*
2. The consultation priority is set to `EMERGENCY` automatically
3. The queue sorts EMERGENCY cases first
4. The worker consult page displays a red escalation badge
5. The clinician receives a `questionsForClinician` list highlighting urgent items

The system does **not** autonomously call ambulances or send emergency alerts — it surfaces the
information to the human decision-maker. The ASHA worker or clinician must act.

---

## 8. Human Review Requirements

| Situation | Human review required |
|---|---|
| Any RED triage result | ASHA worker must physically assess or escalate to doctor |
| Any teleconsultation booking | Doctor reviews AI briefing before starting consultation |
| Clinician notes and follow-up dates | Entered by clinician, not AI |
| Prescription | System does not generate prescriptions — doctor only |
| Follow-up scheduling | Initiated by clinician, confirmed by worker |
| AI triage summary | Doctor reads and exercises independent clinical judgment |

---

## 9. Known Limitations and Risks

| Risk | Severity | Mitigation |
|---|---|---|
| AI hallucination in triage rationale | Medium | Schema validation; rule-based check runs independently and wins on severity |
| Over-reliance on GREEN result | Medium | Every GREEN result includes "visit if symptoms worsen" recommendation |
| Language accuracy (Gujarati/Hindi) | Medium | Symptoms extracted in English; LLM prompted for multilingual input |
| Context window errors | Low | Providers throw `CONTEXT_TOO_LONG`; caught and surfaced as error, not silent fail |
| All providers unavailable | Low | `AIProviderError(ALL_PROVIDERS_FAILED)` thrown; API returns 500 with clear message |
| Mock mode in production | Low | `AI_MOCK_MODE` check enforced; all mock responses labelled `[MOCK MODE]` |
| Stale cached clinician summary | Low | Cache is per-consultation; regenerate by clearing `aiTriageSummary` field |

---

## 10. What This System Is NOT

- ❌ Not a licensed medical device
- ❌ Not a regulated diagnostic system (IVD, MDR, etc.)
- ❌ Not a substitute for in-person clinical assessment
- ❌ Not authorised for prescription generation
- ❌ Not a replacement for emergency services (call **108** for ambulance in Gujarat)
- ❌ Not validated for paediatric (under 12) or obstetric triage without human review

---

## 11. Regulatory Notice

This system is a **hackathon prototype**. It has not been:
- Reviewed or approved by the Central Drugs Standard Control Organisation (CDSCO)
- Certified as a Software as a Medical Device (SaMD)
- Validated in a clinical trial
- Approved for autonomous use without qualified clinical supervision

Before any real-world deployment, a qualified medical officer and a legal/regulatory advisor
must review the system against applicable Indian and international healthcare regulations.

---

## 12. Incident Reporting

If this system produces output that:
- Appears to diagnose a disease
- Suggests a specific medication
- Fabricates patient information
- Suppresses a legitimate escalation

Please open an issue immediately and include:
- The exact input (symptoms text)
- The full API response (JSON)
- The provider that was active (`llmProvider` field)

---

*This document must be updated whenever AI prompts, schema definitions, or escalation logic are changed.*

# JeevaSetu AI — Hackathon Live Demo Script

## Demo title
**"From voice in a Dang village to doctor on screen — in under 60 seconds"**

---

## Setup checklist (before demo)

- [ ] Run `npm run db:seed` — confirm output: 5 PHCs, 50 patients, 10 doctors, 40 triage sessions
- [ ] Start dev server: `npm run dev`
- [ ] Open browser at `http://localhost:3000`
- [ ] Have two browser tabs ready: **Patient view** and **Command Center**
- [ ] Log in as `asha@demo.com` (password: any non-empty string) for the patient/worker view
- [ ] Log in as `doctor@demo.com` in a second tab for the clinician view
- [ ] Microphone permitted in browser
- [ ] Check: command center shows demo data (if DB empty, demo mode activates automatically)

---

## Scenario background (tell the audience)

> *"Meet Ramila Ben Vasava. She is 36 years old, lives in Ahwa village in Dang district — one of the most remote tribal regions of Gujarat. She has diabetes. Her ASHA worker, Savita Rathod, is visiting her home today with a smartphone. Ramila Ben has been unwell for three days."*

---

## Step-by-step walkthrough

---

### STEP 1 — Patient speaks Gujarati into the microphone

**Navigate to:** `/patient` (Patient Home)

**Say to audience:**
> *"Ramila Ben doesn't read or write. She speaks directly in Gujarati."*

**Click the microphone button. Speak (or paste) exactly:**

```
મને ત્રણ દિવસથી ખૂબ તાવ છે, માથું ભારે છે, આંખ લાલ છે, અને શ્વાસ ચઢે છે. ઉલ્ટી પણ ૨ વખત થઈ. ડોક્ટરે ડાયાબિટીઝ છે એ કહ્યું છે.
```

**English translation** (for slides):
> *"I have had very high fever for three days. My head feels heavy. My eyes are red. I am having difficulty breathing. I also vomited twice. The doctor told me I have diabetes."*

**What the system does (narrate as it happens):**
1. Voice is sent to Google Speech-to-Text → transcribed in Gujarati
2. Text appears in the input box (or paste the translated text for reliability)

---

### STEP 2 — Symptom extraction

**Click "Check Symptoms" / "લક્ષણ તપાસો"**

**Say to audience:**
> *"The AI now extracts structured symptoms from the raw voice text — even in Gujarati."*

**What happens:**
- LLM extracts: `primary: ["high fever", "breathlessness"]`, `associated: ["vomiting"]`, `duration: "3 days"`, `history: ["diabetes"]`
- This takes ~1–2 seconds (Gemini primary, Groq fallback)

---

### STEP 3 — Triage classification

**Show the triage result card appearing:**

**Say to audience:**
> *"Two signals are merged: a rule-based classifier that flags diabetes + breathlessness + fever as high risk, and an LLM that reads the full clinical context. The conservative result wins."*

**Expected result:** 🔴 **RED — High Risk — Seek Immediate Care**

**Point out:**
- Confidence: ~93%
- `escalationRequired: true`
- The disclaimer is always shown (AI does NOT diagnose)

---

### STEP 4 — Risk classification displayed

**Show the TriageCard:**

```
🔴 HIGH RISK — Seek Immediate Care       Confidence: 93%

⚠️ This case requires immediate medical attention. A doctor has been notified.

Recommended Next Steps:
1. Immediate medical evaluation — do not delay
2. Check blood sugar level urgently (diabetes + fever = high risk)
3. Monitor breathing — if laboured, call 108 ambulance
4. Teleconsultation with doctor within 1 hour
5. Do not give any new medication until doctor review
6. ASHA worker should remain with patient until doctor contact established
```

---

### STEP 5 — Rationale / "Why this result?"

**Click "Why this result?"**

**Show:**
> *"Patient presents with 3-day high fever, breathlessness, red eyes, and vomiting. Known diabetic. Combination of respiratory distress with fever in a diabetic patient represents a high-risk scenario requiring urgent medical evaluation. Possible pneumonia, dengue, or diabetic complication cannot be excluded without clinical examination."*

**Say to audience:**
> *"The system explains its reasoning in plain language — and it explicitly says it does NOT diagnose. All medical decisions belong to the clinician."*

---

### STEP 6 — Human review recommendation

**Point to the escalation banner:**

> *"This case requires immediate medical attention. A doctor has been notified."*

**Say to audience:**
> *"The system never makes a diagnosis. It surfaces risk. It says when a human must be involved. The ASHA worker sees this clearly — it says 'human medical review required.'"*

---

### STEP 7 — Teleconsultation request

**Click "Connect to Doctor"** → navigates to `/patient/consult`

**Show the booking options. Click "Schedule Video Call"**

**The system:**
- Loads available doctors from PHC Rajpipla (Dr. Mehul Patel — General Medicine)
- Shows queue position
- Priority is automatically set to **EMERGENCY** (derived from RED triage)

**Click "Confirm Appointment"**

**Show the confirmation screen:**
```
✅ Appointment Confirmed
   Consultation ID: DEMO0001
   Queue Position:  #1
   Priority:        🔴 Emergency
   Doctor:          Dr. Mehul Patel
```

---

### STEP 8 — Patient appears on ASHA dashboard

**Switch to Worker tab. Navigate to `/worker`**

**Say to audience:**
> *"Savita Rathod's dashboard now shows Ramila Ben in her patient list. The triage session and consultation request are both visible."*

**Navigate to `/worker/consult`** — the queue management screen.

**Show:**
- Ramila Ben at position #1 in the queue (EMERGENCY, RED)
- Click her entry → right panel shows patient detail + triage data

**Click "Generate" on the AI Pre-Consultation Briefing**

**Show the clinician summary:**
```
Patient: Ramila Vasava, 36 years, Female — Ahwa, Dang
Chronic: Diabetes

Reported Symptoms:
  Primary: high fever (3 days), breathlessness, red eyes
  Associated: vomiting (×2)
  Duration: 3 days
  Patient-reported severity: Severe

Risk Indicators:
  • Fever with breathlessness in a known diabetic — possible pneumonia or DKA
  • Red eyes with fever may indicate dengue haemorrhagic fever
  • Vomiting in diabetic patient raises concern for ketoacidosis

Triage Summary:
  AI triage classifies this as RED based on respiratory distress, prolonged
  fever, and known diabetes. Patient requires prompt clinical evaluation.

Questions for Clinician:
  1. What is the current blood glucose reading?
  2. Is there laboured breathing or chest wall indrawing?
  3. Any haemorrhagic signs — bleeding gums, petechiae, rash?
  4. When was last dose of diabetes medication taken?
  5. Is there dysuria or flank pain?

⚠️ This summary is informational only. The clinician is solely responsible
   for all medical decisions.
```

---

### STEP 9 — Command Center updates

**Switch to Command Center tab: `/command`**

**Point to:**

1. **Top metrics** — "High-Risk Cases" counter includes Ramila Ben's RED triage
2. **Gujarat map** — Dang district node glows red (high risk ratio)
3. **Teleconsultation Demand** — Emergency count incremented
4. **Live Alert Feed** — shows the RED alert for Dang district

**Click the Dang node on the map:**
```
Dang District
  Cases today:  14+ (with Ramila Ben's)
  High-risk:    6
  PHC stock:    28/100 (critical)
  Consult:      3 demand
```

**Say to audience:**
> *"The district health officer sees a real-time picture of every PHC in Gujarat — risk, medicine stock, and teleconsult demand. All from a single screen."*

---

### STEP 10 — Follow-up task created

**Navigate back to `/worker/consult` → Ramila Ben's detail panel**

**Click "Add Notes / Follow-up"**

**Set:**
- Follow-up date: 3 days from today
- Notes: `Check blood sugar and temperature. Confirm TB/dengue test result.`

**Click "Save"**

**Show:**
- ✅ Follow-up reminder created (will dispatch SMS to patient in 3 days)
- Visible in follow-up backlog on command center

**Say to audience:**
> *"One click creates a follow-up task tied to the patient. The system will send an SMS or WhatsApp reminder to Ramila Ben in 3 days — in Gujarati."*

---

## Demo summary (closing)

> *"In under 60 seconds, a rural patient with no literacy spoke Gujarati into a phone. The system heard her symptoms, classified the risk, explained why it was serious, connected her to a doctor, updated the command center, and scheduled a follow-up — all while keeping a qualified clinician responsible for every medical decision.*
> 
> *This is JeevaSetu AI."*

---

## Fallback: if microphone fails

If voice input doesn't work, **paste this text** directly into the symptom text area:

```
I have had very high fever for three days. My head feels very heavy. My eyes are red. I am having difficulty breathing. I vomited twice. I am a known diabetic patient.
```

The triage result will be identical — RED, escalation required.

---

## Demo accounts

| Role | Email | Password | View |
|---|---|---|---|
| ASHA Worker | `asha@demo.com` | any | `/patient`, `/worker`, `/worker/consult` |
| Doctor | `doctor@demo.com` | any | `/worker/consult` (clinician summary) |
| Admin | `admin@demo.com` | any | `/command` (command center) |

---

## Key numbers for the demo (from seed data)

| Metric | Value |
|---|---|
| PHCs | 5 (Dang, Narmada, Chhota Udaipur, Tapi, Dahod) |
| Patients | 50 (fictional, Gujarati-named) |
| ASHA workers | 10 |
| Doctors | 10 (8 available) |
| Medicine inventory items | 100 (20 medicines × 5 PHCs) |
| Critical/OOS inventory | ~18 items across 5 PHCs |
| Past triage sessions | 40 (55% GREEN, 30% YELLOW, 15% RED) |
| Consultations | 30 (at various statuses) |
| Follow-up reminders | 20 |

---

## Pinned demo record IDs

These IDs are stable across seed re-runs:

```
Patient:      pt-001  (Ramila Chunilal Vasava, Ahwa, Dang)
Triage:       demo-triage-001
Consultation: demo-consult-001
Follow-up:    demo-followup-001
ASHA Worker:  user-asha-1 (Savita Rathod)
Doctor:       user-doc-1  (Dr. Mehul Patel)
PHC:          phc-ahwa    (PHC Ahwa, Dang)
```

---

*This document is for internal demo use. All patient identities are entirely fictional.*  
*JeevaSetu AI — Rural Healthcare AI Platform for Gujarat*

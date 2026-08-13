// ─────────────────────────────────────────────────────────────────────────────
// Comprehensive mock data — realistic Gujarati names, Gujarat locations
// Used across ALL screens; no backend calls needed
// ─────────────────────────────────────────────────────────────────────────────

export type Severity = 'green' | 'yellow' | 'red'

// ── PHC Locations (real Gujarat geography) ───────────────────────────────────
export const PHCS = [
  { id: 'phc-1', name: 'PHC Vagad',          district: 'Tapi',          lat: 21.12, lng: 73.49, doctors: 2, nurses: 6, active: true,  alertCount: 3, phone: '+912626220101', address: 'Vagad, Tapi District' },
  { id: 'phc-2', name: 'PHC Vyara',           district: 'Tapi',          lat: 21.11, lng: 73.39, doctors: 1, nurses: 4, active: true,  alertCount: 1, phone: '+912626220102', address: 'Vyara, Tapi District' },
  { id: 'phc-3', name: 'PHC Nizar',           district: 'Tapi',          lat: 21.30, lng: 73.60, doctors: 1, nurses: 3, active: true,  alertCount: 5, phone: '+912626220103', address: 'Nizar, Tapi District' },
  { id: 'phc-4', name: 'PHC Songadh',         district: 'Tapi',          lat: 21.17, lng: 73.57, doctors: 2, nurses: 5, active: true,  alertCount: 0, phone: '+912626220104', address: 'Songadh, Tapi District' },
  { id: 'phc-5', name: 'PHC Mangrol',         district: 'Surat',         lat: 21.12, lng: 73.25, doctors: 3, nurses: 8, active: true,  alertCount: 2, phone: '+912626220105', address: 'Mangrol, Surat District' },
  { id: 'phc-6', name: 'PHC Dediapada',       district: 'Narmada',       lat: 21.89, lng: 73.59, doctors: 1, nurses: 3, active: false, alertCount: 7, phone: '+912626220106', address: 'Dediapada, Narmada District' },
  { id: 'phc-7', name: 'PHC Rajpipla',        district: 'Narmada',       lat: 21.87, lng: 73.50, doctors: 2, nurses: 6, active: true,  alertCount: 1, phone: '+912626220107', address: 'Rajpipla, Narmada District' },
  { id: 'phc-8', name: 'PHC Bharuch Rural',   district: 'Bharuch',       lat: 21.72, lng: 72.99, doctors: 2, nurses: 7, active: true,  alertCount: 2, phone: '+912626220108', address: 'Bharuch Rural, Bharuch District' },
  { id: 'phc-9', name: 'PHC Limkheda',        district: 'Dahod',         lat: 22.82, lng: 74.01, doctors: 1, nurses: 4, active: true,  alertCount: 4, phone: '+912626220109', address: 'Limkheda, Dahod District' },
  { id: 'phc-10', name: 'PHC Fatepura',       district: 'Dahod',         lat: 22.93, lng: 74.25, doctors: 2, nurses: 5, active: true,  alertCount: 0, phone: '+912626220110', address: 'Fatepura, Dahod District' },
  { id: 'phc-11', name: 'PHC Jhalod',         district: 'Dahod',         lat: 22.93, lng: 74.17, doctors: 1, nurses: 3, active: true,  alertCount: 6, phone: '+912626220111', address: 'Jhalod, Dahod District' },
  { id: 'phc-12', name: 'PHC Devgadh Baria',  district: 'Dahod',         lat: 22.71, lng: 73.91, doctors: 2, nurses: 6, active: true,  alertCount: 2, phone: '+912626220112', address: 'Devgadh Baria, Dahod District' },
  { id: 'phc-13', name: 'PHC Chhota Udaipur', district: 'Chhota Udaipur',lat: 22.31, lng: 74.01, doctors: 3, nurses: 7, active: true,  alertCount: 1, phone: '+912626220113', address: 'Chhota Udaipur District' },
  { id: 'phc-14', name: 'PHC Pavi Jetpur',    district: 'Chhota Udaipur',lat: 22.42, lng: 73.93, doctors: 1, nurses: 4, active: true,  alertCount: 3, phone: '+912626220114', address: 'Pavi Jetpur, Chhota Udaipur' },
  { id: 'phc-15', name: 'PHC Vansda',         district: 'Navsari',       lat: 20.74, lng: 73.40, doctors: 2, nurses: 5, active: true,  alertCount: 0, phone: '+912626220115', address: 'Vansda, Navsari District' },
]

// ── Patients (realistic Gujarati/tribal names) ────────────────────────────────
export const PATIENTS = [
  { id: 'pt-1',  name: 'Ramilaben Bhuriya',      nameGu: 'રમીલાબેન ભૂરિયા',       age: 38, gender: 'F', village: 'Vagad',        district: 'Tapi',    phcId: 'phc-1', ashaId: 'asha-1', severity: 'red'    as Severity, chronicConditions: ['Diabetes', 'Anaemia'],   lastVisit: '2024-06-12', phone: '+917600112233' },
  { id: 'pt-2',  name: 'Manilal Gamit',           nameGu: 'મણિલાલ ગામિત',           age: 54, gender: 'M', village: 'Nizar',        district: 'Tapi',    phcId: 'phc-3', ashaId: 'asha-1', severity: 'yellow' as Severity, chronicConditions: ['Hypertension'],          lastVisit: '2024-06-15', phone: '+917600223344' },
  { id: 'pt-3',  name: 'Savitaben Vasava',        nameGu: 'સવિતાબેન વસાવા',         age: 27, gender: 'F', village: 'Songadh',      district: 'Tapi',    phcId: 'phc-4', ashaId: 'asha-2', severity: 'green'  as Severity, chronicConditions: [],                        lastVisit: '2024-06-18', phone: '+917600334455' },
  { id: 'pt-4',  name: 'Dhirubhai Tadvi',         nameGu: 'ધીરુભાઈ તડવી',           age: 61, gender: 'M', village: 'Dediapada',    district: 'Narmada', phcId: 'phc-6', ashaId: 'asha-3', severity: 'red'    as Severity, chronicConditions: ['TB', 'Malnutrition'],    lastVisit: '2024-06-10', phone: '+917600445566' },
  { id: 'pt-5',  name: 'Kantaben Chunara',        nameGu: 'કાંતાબેન ચુનારા',         age: 45, gender: 'F', village: 'Limkheda',     district: 'Dahod',   phcId: 'phc-9', ashaId: 'asha-4', severity: 'yellow' as Severity, chronicConditions: ['Diabetes'],              lastVisit: '2024-06-14', phone: '+917600556677' },
  { id: 'pt-6',  name: 'Babubhai Rathwa',         nameGu: 'બાબુભાઈ રાઠવા',           age: 33, gender: 'M', village: 'Jhalod',       district: 'Dahod',   phcId: 'phc-11', ashaId: 'asha-4', severity: 'yellow' as Severity, chronicConditions: ['Malaria (recurrent)'],  lastVisit: '2024-06-16', phone: '+917600667788' },
  { id: 'pt-7',  name: 'Kokilaben Nayka',         nameGu: 'કોકિળાબેન નાયકા',         age: 52, gender: 'F', village: 'Chhota Udaipur', district: 'Chhota Udaipur', phcId: 'phc-13', ashaId: 'asha-5', severity: 'green' as Severity, chronicConditions: [],         lastVisit: '2024-06-19', phone: '+917600778899' },
  { id: 'pt-8',  name: 'Pravinbhai Baria',        nameGu: 'પ્રવિણભાઈ બારિયા',       age: 48, gender: 'M', village: 'Devgadh Baria', district: 'Dahod',   phcId: 'phc-12', ashaId: 'asha-5', severity: 'red'   as Severity, chronicConditions: ['Heart Disease', 'Hypertension'], lastVisit: '2024-06-08', phone: '+917600889900' },
  { id: 'pt-9',  name: 'Ushaben Katara',          nameGu: 'ઉષાબેન કટારા',           age: 29, gender: 'F', village: 'Fatepura',     district: 'Dahod',   phcId: 'phc-10', ashaId: 'asha-4', severity: 'yellow' as Severity, chronicConditions: [],                        lastVisit: '2024-06-17', phone: '+917600990011' },
  { id: 'pt-10', name: 'Rameshbhai Bhil',         nameGu: 'રમેશભાઈ ભીલ',            age: 42, gender: 'M', village: 'Pavi Jetpur',  district: 'Chhota Udaipur', phcId: 'phc-14', ashaId: 'asha-5', severity: 'green' as Severity, chronicConditions: ['Asthma'],         lastVisit: '2024-06-20', phone: '+917601001122' },
  { id: 'pt-11', name: 'Lalitaben Pargi',         nameGu: 'લલિતાબેન પારગી',         age: 35, gender: 'F', village: 'Vansda',       district: 'Navsari', phcId: 'phc-15', ashaId: 'asha-6', severity: 'yellow' as Severity, chronicConditions: ['Anaemia'],               lastVisit: '2024-06-13', phone: '+917601112233' },
  { id: 'pt-12', name: 'Natubhai Dungri',         nameGu: 'નટુભાઈ ડુંગરી',           age: 67, gender: 'M', village: 'Rajpipla',     district: 'Narmada', phcId: 'phc-7', ashaId: 'asha-3', severity: 'red'    as Severity, chronicConditions: ['Diabetes', 'Heart Disease', 'Hypertension'], lastVisit: '2024-06-09', phone: '+917601223344' },
]

// ── ASHA Workers ──────────────────────────────────────────────────────────────
export const ASHA_WORKERS = [
  { id: 'asha-1', name: 'Savitaben Tadvi',   village: 'Vagad',           district: 'Tapi',           phcId: 'phc-1',  patients: 24, pendingFollowups: 3,  phone: '+917601334455' },
  { id: 'asha-2', name: 'Meenaben Vasava',   village: 'Songadh',         district: 'Tapi',           phcId: 'phc-4',  patients: 18, pendingFollowups: 1,  phone: '+917601445566' },
  { id: 'asha-3', name: 'Sunitaben Rathwa',  village: 'Rajpipla',        district: 'Narmada',        phcId: 'phc-7',  patients: 31, pendingFollowups: 5,  phone: '+917601556677' },
  { id: 'asha-4', name: 'Premilaben Baria',  village: 'Limkheda',        district: 'Dahod',          phcId: 'phc-9',  patients: 27, pendingFollowups: 4,  phone: '+917601667788' },
  { id: 'asha-5', name: 'Gitaben Chunara',   village: 'Chhota Udaipur',  district: 'Chhota Udaipur', phcId: 'phc-13', patients: 22, pendingFollowups: 2,  phone: '+917601778899' },
  { id: 'asha-6', name: 'Hansaben Gamit',    village: 'Vansda',          district: 'Navsari',        phcId: 'phc-15', patients: 19, pendingFollowups: 0,  phone: '+917601889900' },
]

// ── Triage Sessions ───────────────────────────────────────────────────────────
export const TRIAGE_SESSIONS = [
  { id: 'tri-1',  patientId: 'pt-1',  patientName: 'Ramilaben Bhuriya',  severity: 'red'    as Severity, symptoms: 'chest pain radiating to left arm, difficulty breathing, sweating', createdAt: '2024-06-20T08:23:00Z', escalated: true,  aiProvider: 'ibm_granite', confidence: 0.94, phcId: 'phc-1' },
  { id: 'tri-2',  patientId: 'pt-4',  patientName: 'Dhirubhai Tadvi',    severity: 'red'    as Severity, symptoms: 'severe cough with blood, rapid weight loss, night sweats', createdAt: '2024-06-20T07:45:00Z', escalated: true,  aiProvider: 'ibm_granite', confidence: 0.91, phcId: 'phc-6' },
  { id: 'tri-3',  patientId: 'pt-8',  patientName: 'Pravinbhai Baria',   severity: 'red'    as Severity, symptoms: 'sudden severe headache, face drooping on left side, slurred speech', createdAt: '2024-06-20T06:50:00Z', escalated: true,  aiProvider: 'ibm_granite', confidence: 0.96, phcId: 'phc-12' },
  { id: 'tri-4',  patientId: 'pt-2',  patientName: 'Manilal Gamit',      severity: 'yellow' as Severity, symptoms: 'high fever 3 days, body ache, no appetite', createdAt: '2024-06-20T09:10:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.82, phcId: 'phc-3' },
  { id: 'tri-5',  patientId: 'pt-5',  patientName: 'Kantaben Chunara',   severity: 'yellow' as Severity, symptoms: 'blood sugar high, excessive thirst, frequent urination', createdAt: '2024-06-20T09:45:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.79, phcId: 'phc-9' },
  { id: 'tri-6',  patientId: 'pt-12', patientName: 'Natubhai Dungri',    severity: 'red'    as Severity, symptoms: 'severe chest pressure, left arm pain, profuse sweating, nauseated', createdAt: '2024-06-20T10:02:00Z', escalated: true,  aiProvider: 'ibm_granite', confidence: 0.97, phcId: 'phc-7' },
  { id: 'tri-7',  patientId: 'pt-6',  patientName: 'Babubhai Rathwa',    severity: 'yellow' as Severity, symptoms: 'chills, fever, headache, joint pain — possible malaria', createdAt: '2024-06-20T10:30:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.85, phcId: 'phc-11' },
  { id: 'tri-8',  patientId: 'pt-9',  patientName: 'Ushaben Katara',     severity: 'yellow' as Severity, symptoms: 'persistent cough 2 weeks, mild fever, fatigue', createdAt: '2024-06-20T11:15:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.76, phcId: 'phc-10' },
  { id: 'tri-9',  patientId: 'pt-3',  patientName: 'Savitaben Vasava',   severity: 'green'  as Severity, symptoms: 'mild runny nose, sneezing, no fever', createdAt: '2024-06-20T11:40:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.88, phcId: 'phc-4' },
  { id: 'tri-10', patientId: 'pt-11', patientName: 'Lalitaben Pargi',    severity: 'yellow' as Severity, symptoms: 'extreme fatigue, dizziness on standing, pale appearance', createdAt: '2024-06-20T12:00:00Z', escalated: false, aiProvider: 'ibm_granite', confidence: 0.80, phcId: 'phc-15' },
]

// ── Teleconsultations ─────────────────────────────────────────────────────────
export const TELECONSULTS = [
  { id: 'tc-1',  patientId: 'pt-1',  patientName: 'Ramilaben Bhuriya',  triageId: 'tri-1', severity: 'red'    as Severity, reason: 'Chest pain, suspected cardiac event', doctorName: 'Dr. Mihir Shah',    scheduledAt: '2024-06-20T13:00:00Z', status: 'scheduled', phcId: 'phc-1',  waitMins: 8 },
  { id: 'tc-2',  patientId: 'pt-12', patientName: 'Natubhai Dungri',    triageId: 'tri-6', severity: 'red'    as Severity, reason: 'Cardiac emergency — immediate review', doctorName: 'Dr. Priya Patel',   scheduledAt: '2024-06-20T13:15:00Z', status: 'in_progress', phcId: 'phc-7', waitMins: 0 },
  { id: 'tc-3',  patientId: 'pt-8',  patientName: 'Pravinbhai Baria',   triageId: 'tri-3', severity: 'red'    as Severity, reason: 'Stroke symptoms — urgent neurological review', doctorName: 'Dr. Amit Desai',  scheduledAt: '2024-06-20T13:30:00Z', status: 'scheduled', phcId: 'phc-12', waitMins: 15 },
  { id: 'tc-4',  patientId: 'pt-2',  patientName: 'Manilal Gamit',      triageId: 'tri-4', severity: 'yellow' as Severity, reason: 'Persistent high fever, dengue screening', doctorName: 'Dr. Rekha Joshi',  scheduledAt: '2024-06-20T14:00:00Z', status: 'scheduled', phcId: 'phc-3',  waitMins: 35 },
  { id: 'tc-5',  patientId: 'pt-5',  patientName: 'Kantaben Chunara',   triageId: 'tri-5', severity: 'yellow' as Severity, reason: 'Uncontrolled diabetes, medication review',  doctorName: 'Dr. Mihir Shah',    scheduledAt: '2024-06-20T14:30:00Z', status: 'scheduled', phcId: 'phc-9',  waitMins: 55 },
]

// ── Medicine Inventory ────────────────────────────────────────────────────────
export type StockStatus = 'adequate' | 'low' | 'critical' | 'out_of_stock'
export const INVENTORY = [
  { id: 'inv-1',  phcId: 'phc-1',  medicineName: 'Paracetamol 500mg',        medicineNameGu: 'પૅરાસિટૅમૉલ ૫૦૦mg',      qty: 450, threshold: 100, unit: 'tablets',  status: 'adequate'    as StockStatus, category: 'Pain/Fever' },
  { id: 'inv-2',  phcId: 'phc-1',  medicineName: 'ORS Sachets',               medicineNameGu: 'ORS',                      qty: 38,  threshold: 150, unit: 'sachets',  status: 'critical'    as StockStatus, category: 'Hydration' },
  { id: 'inv-3',  phcId: 'phc-1',  medicineName: 'Amoxicillin 250mg',         medicineNameGu: 'ઍમૉક્સિસિલિન',           qty: 95,  threshold: 80,  unit: 'tablets',  status: 'adequate'    as StockStatus, category: 'Antibiotic' },
  { id: 'inv-4',  phcId: 'phc-1',  medicineName: 'Iron Folic Acid',           medicineNameGu: 'IFA ટૅબ્લૅટ',              qty: 12,  threshold: 200, unit: 'tablets',  status: 'critical'    as StockStatus, category: 'Maternal' },
  { id: 'inv-5',  phcId: 'phc-1',  medicineName: 'Metformin 500mg',           medicineNameGu: 'મૅટ્ફૉર્મિન',              qty: 0,   threshold: 60,  unit: 'tablets',  status: 'out_of_stock' as StockStatus, category: 'Diabetes' },
  { id: 'inv-6',  phcId: 'phc-1',  medicineName: 'Amlodipine 5mg',            medicineNameGu: 'ઍમ્લૉડિપિન',              qty: 45,  threshold: 50,  unit: 'tablets',  status: 'low'         as StockStatus, category: 'Cardiac' },
  { id: 'inv-7',  phcId: 'phc-3',  medicineName: 'Artesunate (Malaria)',      medicineNameGu: 'ઍર્ટૅસ્યૂનૅટ',            qty: 8,   threshold: 40,  unit: 'vials',    status: 'critical'    as StockStatus, category: 'Malaria' },
  { id: 'inv-8',  phcId: 'phc-3',  medicineName: 'Chloroquine 250mg',         medicineNameGu: 'ક્લોરોક્વિન',             qty: 0,   threshold: 50,  unit: 'tablets',  status: 'out_of_stock' as StockStatus, category: 'Malaria' },
  { id: 'inv-9',  phcId: 'phc-6',  medicineName: 'Anti-TB (DOTS)',            medicineNameGu: 'TB દવા',                  qty: 22,  threshold: 30,  unit: 'kits',     status: 'low'         as StockStatus, category: 'TB' },
  { id: 'inv-10', phcId: 'phc-9',  medicineName: 'Insulin (Regular)',         medicineNameGu: 'ઇન્સ્યૂલિન',              qty: 6,   threshold: 20,  unit: 'vials',    status: 'critical'    as StockStatus, category: 'Diabetes' },
  { id: 'inv-11', phcId: 'phc-11', medicineName: 'Rapid Malaria Test Kits',  medicineNameGu: 'RDT કિટ',                  qty: 3,   threshold: 25,  unit: 'kits',     status: 'critical'    as StockStatus, category: 'Diagnostics' },
  { id: 'inv-12', phcId: 'phc-12', medicineName: 'Aspirin 75mg',             medicineNameGu: 'ઍસ્પ્રિન',                qty: 0,   threshold: 50,  unit: 'tablets',  status: 'out_of_stock' as StockStatus, category: 'Cardiac' },
]

// ── Follow-up reminders ───────────────────────────────────────────────────────
export const FOLLOWUPS = [
  { id: 'fu-1',  patientId: 'pt-1',  patientName: 'Ramilaben Bhuriya',  condition: 'Diabetes review',     dueDate: '2024-06-21', status: 'pending', ashaId: 'asha-1', priority: 'high' },
  { id: 'fu-2',  patientId: 'pt-4',  patientName: 'Dhirubhai Tadvi',    condition: 'TB DOTS follow-up',   dueDate: '2024-06-21', status: 'pending', ashaId: 'asha-3', priority: 'high' },
  { id: 'fu-3',  patientId: 'pt-8',  patientName: 'Pravinbhai Baria',   condition: 'Cardiac check-up',    dueDate: '2024-06-21', status: 'pending', ashaId: 'asha-5', priority: 'high' },
  { id: 'fu-4',  patientId: 'pt-2',  patientName: 'Manilal Gamit',      condition: 'BP monitoring',       dueDate: '2024-06-22', status: 'pending', ashaId: 'asha-1', priority: 'medium' },
  { id: 'fu-5',  patientId: 'pt-5',  patientName: 'Kantaben Chunara',   condition: 'Blood sugar test',    dueDate: '2024-06-22', status: 'pending', ashaId: 'asha-4', priority: 'medium' },
  { id: 'fu-6',  patientId: 'pt-12', patientName: 'Natubhai Dungri',    condition: 'Post-cardiac review', dueDate: '2024-06-21', status: 'pending', ashaId: 'asha-3', priority: 'high' },
  { id: 'fu-7',  patientId: 'pt-11', patientName: 'Lalitaben Pargi',    condition: 'Anaemia follow-up',   dueDate: '2024-06-23', status: 'pending', ashaId: 'asha-6', priority: 'low' },
  { id: 'fu-8',  patientId: 'pt-6',  patientName: 'Babubhai Rathwa',    condition: 'Malaria RDT repeat',  dueDate: '2024-06-22', status: 'completed', ashaId: 'asha-4', priority: 'medium' },
]

// ── Alerts ────────────────────────────────────────────────────────────────────
export const ALERTS = [
  { id: 'al-1', type: 'cardiac',   title: 'Cardiac Emergency',      body: 'Natubhai Dungri — Rajpipla. Suspected MI. Ambulance dispatched.',  time: '10:02', phcId: 'phc-7',  severity: 'red'    as Severity, read: false },
  { id: 'al-2', type: 'stroke',    title: 'Stroke Symptoms',         body: 'Pravinbhai Baria — Devgadh Baria. FAST positive. Escalated.',      time: '06:50', phcId: 'phc-12', severity: 'red'    as Severity, read: false },
  { id: 'al-3', type: 'stock',     title: 'Critical Stock: Insulin', body: 'PHC Limkheda — Only 6 vials remaining. Reorder urgent.',          time: '08:00', phcId: 'phc-9',  severity: 'yellow' as Severity, read: false },
  { id: 'al-4', type: 'stock',     title: 'Out of Stock: Aspirin',   body: 'PHC Devgadh Baria — Aspirin 75mg fully depleted.',                time: '07:30', phcId: 'phc-12', severity: 'red'    as Severity, read: false },
  { id: 'al-5', type: 'tb',        title: 'TB DOTS Missed Dose',     body: 'Dhirubhai Tadvi — Missed 3 consecutive doses. Intervention needed.', time: '09:00', phcId: 'phc-6', severity: 'yellow' as Severity, read: true },
  { id: 'al-6', type: 'malaria',   title: 'Malaria Cluster Detected','body': 'Jhalod area — 4 RDT positives in 48h. Possible cluster.',       time: '11:20', phcId: 'phc-11', severity: 'yellow' as Severity, read: false },
]

// ── Analytics trend data ──────────────────────────────────────────────────────
export const DAILY_TRIAGE_TREND = [
  { date: 'Jun 14', green: 32, yellow: 18, red: 4  },
  { date: 'Jun 15', green: 28, yellow: 22, red: 6  },
  { date: 'Jun 16', green: 35, yellow: 15, red: 3  },
  { date: 'Jun 17', green: 41, yellow: 20, red: 5  },
  { date: 'Jun 18', green: 38, yellow: 17, red: 8  },
  { date: 'Jun 19', green: 30, yellow: 25, red: 7  },
  { date: 'Jun 20', green: 26, yellow: 14, red: 6  },
]

export const DISTRICT_STATS = [
  { district: 'Tapi',           cases: 48, red: 8,  yellow: 22, green: 18, phcs: 4 },
  { district: 'Narmada',        cases: 35, red: 6,  yellow: 16, green: 13, phcs: 2 },
  { district: 'Dahod',          cases: 62, red: 11, yellow: 28, green: 23, phcs: 4 },
  { district: 'Chhota Udaipur', cases: 44, red: 7,  yellow: 20, green: 17, phcs: 2 },
  { district: 'Navsari',        cases: 29, red: 4,  yellow: 13, green: 12, phcs: 1 },
  { district: 'Bharuch',        cases: 31, red: 5,  yellow: 14, green: 12, phcs: 1 },
]

// ── Sample triage result (for demo) ──────────────────────────────────────────
/** Legacy mock — kept for backward compat with non-triage pages */
export const SAMPLE_TRIAGE_RESULT = {
  session_id: 'tri-demo-1',
  risk_level: 'yellow' as const,
  symptoms: ['fever', 'body ache', 'loss of appetite', 'weakness'],
  duration: '3 days',
  warning_signs: [] as string[],
  recommended_action: 'Visit your nearest PHC or ASHA worker within 24 hours.',
  recommendations: [
    'Visit your nearest PHC or ASHA worker within 24 hours.',
    'Stay well hydrated — drink ORS solution and clean water.',
    'Monitor body temperature every 4 hours.',
    'Avoid self-medication. Do not take aspirin or ibuprofen if dengue is suspected.',
    'If symptoms worsen or you develop a rash, seek immediate care.',
  ],
  reasoning: [
    'Multiple moderate symptoms detected: fever, body ache, loss of appetite.',
    'Rule-based check: yellow (confidence 75%)',
    'AI classification: yellow (confidence 82%)',
    'Conservative merge: higher severity retained.',
  ],
  requires_human_review: true,
  disclaimer: '⚠️ This is a preliminary AI-assisted triage assessment, not a medical diagnosis. It does not replace evaluation by a qualified healthcare professional. Always consult a doctor or visit your nearest PHC for any health concerns.',
  escalation_required: false,
  confidence: 0.82,
  source: 'hybrid',
  ai_provider: 'ibm_granite',
  symptoms_structured: {
    primary: ['fever', 'body ache'],
    associated: ['loss of appetite', 'weakness'],
    duration: '3 days',
    severity_reported: 'moderate' as const,
    vital_concerns: [] as string[],
    warning_signs: [] as string[],
    history: [] as string[],
    age: null,
    sex: null,
    language_detected: 'gu',
  },
  agent_trace: [
    { step: 1, action: 'extract_symptoms', input: 'raw symptoms', observation: 'primary=[fever, body ache]', elapsed_ms: 320 },
    { step: 2, action: 'rule_based_classify', input: 'structured', observation: 'severity=yellow conf=0.75', elapsed_ms: 12 },
    { step: 3, action: 'llm_classify', input: 'context', observation: 'severity=yellow conf=0.82', elapsed_ms: 880 },
    { step: 4, action: 'build_output', input: '', observation: 'total_ms=1212', elapsed_ms: 1212 },
  ],
  created_at: '2024-06-20T09:00:00Z',
}

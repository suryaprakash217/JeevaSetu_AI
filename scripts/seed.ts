/**
 * JeevaSetu AI — Full Gujarat Demo Seed
 *
 * Creates a complete, realistic hackathon dataset:
 *   • 5 PHCs across Dangs, Narmada, Chhota Udaipur, Tapi, Dahod
 *   • 20 medicines with realistic inventory levels & expiry dates
 *   • 10 ASHA workers (fictional identities)
 *   • 10 doctors with specialisations
 *   • 50 patients (fictional Gujarati names, villages)
 *   • 60+ triage sessions (realistic severity distribution)
 *   • 30 consultations at various stages
 *   • 20 follow-up reminder records
 *   • Doctor availability slots
 *   • ONE pinned demo scenario: Ramila Ben's live teleconsult journey
 *
 * Run: npm run db:seed
 */

import { PrismaClient } from "@prisma/client";
import { addDays, subDays, subHours, subMinutes } from "date-fns";

const prisma = new PrismaClient();

// ─── Helpers ──────────────────────────────────────────────────────────────────

function inv(qty: number, threshold: number) {
  if (qty === 0) return "OUT_OF_STOCK";
  if (qty <= threshold * 0.25) return "CRITICAL";
  if (qty <= threshold) return "LOW";
  return "ADEQUATE";
}

// ─── 5 PHCs ───────────────────────────────────────────────────────────────────

const PHCS = [
  {
    id: "phc-ahwa",
    name: "PHC Ahwa",
    district: "Dang",
    state: "Gujarat",
    phone: "+912631220100",
    lat: 20.7564,
    lng: 73.6839,
  },
  {
    id: "phc-rajpipla",
    name: "PHC Rajpipla",
    district: "Narmada",
    state: "Gujarat",
    phone: "+912640220101",
    lat: 21.8295,
    lng: 73.4943,
  },
  {
    id: "phc-chhota-udaipur",
    name: "PHC Chhota Udaipur",
    district: "Chhota Udaipur",
    state: "Gujarat",
    phone: "+912669220102",
    lat: 22.3041,
    lng: 74.0178,
  },
  {
    id: "phc-vyara",
    name: "PHC Vyara",
    district: "Tapi",
    state: "Gujarat",
    phone: "+912626220103",
    lat: 21.1118,
    lng: 73.3936,
  },
  {
    id: "phc-limkheda",
    name: "PHC Limkheda",
    district: "Dahod",
    state: "Gujarat",
    phone: "+912677220104",
    lat: 22.8094,
    lng: 74.0217,
  },
];

// ─── 20 Medicines ─────────────────────────────────────────────────────────────

interface Med {
  name: string; nameGu: string; unit: string;
  threshold: number; dailyConsumption: number;
}

const MEDICINES: Med[] = [
  { name: "Paracetamol 500mg",            nameGu: "પૅરાસિટામૉલ ૫૦૦mg",       unit: "tablets",  threshold: 200,  dailyConsumption: 25 },
  { name: "Oral Rehydration Salts (ORS)", nameGu: "ORS સૅશૅ",                unit: "sachets",  threshold: 150,  dailyConsumption: 18 },
  { name: "Amoxicillin 250mg",            nameGu: "ઍમૉક્સિસિલિન ૨૫૦mg",      unit: "tablets",  threshold: 80,   dailyConsumption: 8  },
  { name: "Iron Folic Acid Tablets",      nameGu: "IFA ટૅબ્લૅટ",             unit: "tablets",  threshold: 150,  dailyConsumption: 15 },
  { name: "Metformin 500mg",              nameGu: "મૅટ્ફૉર્મિન ૫૦૦mg",        unit: "tablets",  threshold: 60,   dailyConsumption: 6  },
  { name: "Amlodipine 5mg",              nameGu: "ઍમ્લૉડિપિન ૫mg",           unit: "tablets",  threshold: 50,   dailyConsumption: 5  },
  { name: "Albendazole 400mg",            nameGu: "ઍલ્બૅન્ડઝૉલ ૪૦૦mg",       unit: "tablets",  threshold: 100,  dailyConsumption: 5  },
  { name: "Vitamin D3 1000IU",            nameGu: "વિટ. ડી૩ ૧૦૦૦IU",         unit: "capsules", threshold: 50,   dailyConsumption: 4  },
  { name: "Zinc Sulphate 20mg",           nameGu: "ઝિંક સલ્ફૅટ ૨૦mg",        unit: "tablets",  threshold: 80,   dailyConsumption: 7  },
  { name: "Artesunate 50mg (Malaria)",    nameGu: "ઍર્ટૅસ્યૂનૅટ ૫૦mg",       unit: "tablets",  threshold: 40,   dailyConsumption: 4  },
  { name: "Aspirin 75mg",                nameGu: "ઍસ્પિરિન ૭૫mg",           unit: "tablets",  threshold: 50,   dailyConsumption: 3  },
  { name: "Anti-TB Kit (DOTS)",           nameGu: "TB DOTS કિટ",              unit: "kits",     threshold: 30,   dailyConsumption: 1  },
  { name: "Insulin (Regular) 10mL",      nameGu: "ઇન્સ્યુલિન ૧૦mL",         unit: "vials",    threshold: 20,   dailyConsumption: 2  },
  { name: "Cotrimoxazole 480mg",          nameGu: "કૉ-ટ્રૅઇ ૪૮૦mg",          unit: "tablets",  threshold: 60,   dailyConsumption: 5  },
  { name: "Chlorine Tablets",             nameGu: "ક્લૉરિન ટૅબ્લૅટ",         unit: "tablets",  threshold: 200,  dailyConsumption: 20 },
  { name: "Atenolol 50mg",               nameGu: "ઍટૅનૉલૉલ ૫૦mg",           unit: "tablets",  threshold: 60,   dailyConsumption: 5  },
  { name: "Folic Acid 5mg",              nameGu: "ફૉલિક ઍસિડ ૫mg",          unit: "tablets",  threshold: 100,  dailyConsumption: 8  },
  { name: "Vitamin A Syrup",             nameGu: "વિટ. A સિરૅપ",            unit: "bottles",  threshold: 30,   dailyConsumption: 2  },
  { name: "Magnesium Sulphate (MgSO4)",  nameGu: "MgSO4 ઇન્જૅક્શન",        unit: "ampoules", threshold: 20,   dailyConsumption: 1  },
  { name: "Misoprostol 25mcg",           nameGu: "મિઝૉપ્રૉસ્ટૉલ ૨૫mcg",     unit: "tablets",  threshold: 40,   dailyConsumption: 2  },
];

// Per-PHC quantities: [Paracetamol, ORS, Amoxicillin, IFA, Metformin, Amlodipine,
//   Albendazole, VitD3, Zinc, Artesunate, Aspirin, TB-Kit, Insulin, Cotrim, Chlorine,
//   Atenolol, FolicAcid, VitA, MgSO4, Misoprostol]
const PHC_QTY: Record<string, number[]> = {
  "phc-ahwa":            [120, 18,  0,   80,  0,   8,   60,  5,   15,  5,   0,   8,   2,   12,  45,  10,  60,  4,   6,   8 ],
  "phc-rajpipla":        [580, 210, 85,  340, 75,  62,  115, 68,  88,  44,  48,  24,  17,  52,  290, 55,  140, 22,  18,  35],
  "phc-chhota-udaipur":  [280, 95,  28,  120, 18,  22,  80,  22,  35,  12,  20,  12,  5,   28,  120, 25,  90,  12,  8,   18],
  "phc-vyara":           [400, 160, 55,  200, 55,  48,  140, 50,  65,  30,  38,  20,  14,  42,  210, 45,  120, 18,  15,  28],
  "phc-limkheda":        [90,  22,  0,   55,  12,  0,   40,  4,   18,  0,   8,   5,   0,   12,  50,  8,   45,  3,   4,   6 ],
};

// Expiry overrides for dramatic demo effect
const EXPIRY: Record<string, Record<string, Date>> = {
  "phc-ahwa": {
    "Oral Rehydration Salts (ORS)": addDays(new Date(), 4),
    "Artesunate 50mg (Malaria)":    addDays(new Date(), 9),
  },
  "phc-limkheda": {
    "Paracetamol 500mg":       addDays(new Date(), 6),
    "Iron Folic Acid Tablets": addDays(new Date(), -2),   // already expired
    "Zinc Sulphate 20mg":      addDays(new Date(), 14),
  },
  "phc-chhota-udaipur": {
    "Insulin (Regular) 10mL":  addDays(new Date(), 18),
    "Misoprostol 25mcg":       addDays(new Date(), 21),
  },
};

// ─── 10 ASHA Workers ──────────────────────────────────────────────────────────

const ASHA_USERS = [
  { id: "user-asha-1",  name: "Savita Rathod",       email: "savita.rathod@asha.gj",   phone: "+919876540001", village: "Ahwa",          phcId: "phc-ahwa" },
  { id: "user-asha-2",  name: "Kantaben Vasava",      email: "kantaben.vasava@asha.gj", phone: "+919876540002", village: "Subir",         phcId: "phc-ahwa" },
  { id: "user-asha-3",  name: "Prabhaben Gamit",      email: "prabhaben.gamit@asha.gj", phone: "+919876540003", village: "Rajpipla",      phcId: "phc-rajpipla" },
  { id: "user-asha-4",  name: "Manjulaben Tadvi",     email: "manjula.tadvi@asha.gj",   phone: "+919876540004", village: "Dediapada",     phcId: "phc-rajpipla" },
  { id: "user-asha-5",  name: "Rekha Bamaniya",       email: "rekha.bamaniya@asha.gj",  phone: "+919876540005", village: "Chhota Udaipur",phcId: "phc-chhota-udaipur" },
  { id: "user-asha-6",  name: "Sarlaben Rathwa",      email: "sarla.rathwa@asha.gj",    phone: "+919876540006", village: "Kawant",        phcId: "phc-chhota-udaipur" },
  { id: "user-asha-7",  name: "Jyotsna Padvi",        email: "jyotsna.padvi@asha.gj",   phone: "+919876540007", village: "Vyara",         phcId: "phc-vyara" },
  { id: "user-asha-8",  name: "Heena Chaudhary",      email: "heena.chaudhary@asha.gj", phone: "+919876540008", village: "Songadh",       phcId: "phc-vyara" },
  { id: "user-asha-9",  name: "Binaben Katara",       email: "bina.katara@asha.gj",     phone: "+919876540009", village: "Limkheda",      phcId: "phc-limkheda" },
  { id: "user-asha-10", name: "Nalini Bariya",        email: "nalini.bariya@asha.gj",   phone: "+919876540010", village: "Devgad Baria",  phcId: "phc-limkheda" },
];

// ─── 10 Doctors ───────────────────────────────────────────────────────────────

const DOCTOR_USERS = [
  { id: "user-doc-1",  name: "Dr. Mehul Patel",       email: "mehul.patel@doc.gj",       phone: "+919898010001", spec: "General Medicine",        phcId: "phc-rajpipla",       available: true  },
  { id: "user-doc-2",  name: "Dr. Priya Desai",       email: "priya.desai@doc.gj",       phone: "+919898010002", spec: "Obstetrics & Gynaecology", phcId: "phc-chhota-udaipur", available: true  },
  { id: "user-doc-3",  name: "Dr. Rajesh Bhatt",      email: "rajesh.bhatt@doc.gj",      phone: "+919898010003", spec: "Paediatrics",              phcId: "phc-ahwa",           available: true  },
  { id: "user-doc-4",  name: "Dr. Sunita Nayak",      email: "sunita.nayak@doc.gj",      phone: "+919898010004", spec: "Internal Medicine",        phcId: "phc-vyara",          available: true  },
  { id: "user-doc-5",  name: "Dr. Kalpesh Vasava",    email: "kalpesh.vasava@doc.gj",    phone: "+919898010005", spec: "General Medicine",        phcId: "phc-limkheda",       available: false },
  { id: "user-doc-6",  name: "Dr. Hina Shah",         email: "hina.shah@doc.gj",         phone: "+919898010006", spec: "Obstetrics & Gynaecology", phcId: "phc-rajpipla",       available: true  },
  { id: "user-doc-7",  name: "Dr. Tushar Gamit",      email: "tushar.gamit@doc.gj",      phone: "+919898010007", spec: "Community Medicine",       phcId: "phc-ahwa",           available: false },
  { id: "user-doc-8",  name: "Dr. Nisha Rathod",      email: "nisha.rathod@doc.gj",      phone: "+919898010008", spec: "Internal Medicine",        phcId: "phc-chhota-udaipur", available: true  },
  { id: "user-doc-9",  name: "Dr. Viral Solanki",     email: "viral.solanki@doc.gj",     phone: "+919898010009", spec: "General Medicine",        phcId: "phc-vyara",          available: true  },
  { id: "user-doc-10", name: "Dr. Bhavna Tadvi",      email: "bhavna.tadvi@doc.gj",      phone: "+919898010010", spec: "Paediatrics",              phcId: "phc-limkheda",       available: true  },
];

// ─── 50 Patients ──────────────────────────────────────────────────────────────
// Grouped by ASHA worker (5 per worker)

const PATIENTS_RAW = [
  // --- ASHA 1: Savita Rathod (Ahwa, Dang)
  { id:"pt-001", name:"Ramila Chunilal Vasava",  nameGu:"રમીલા ચુનીલાલ વસાવા",  dob:"1988-03-14", gender:"female", village:"Ahwa",        ashaIdx:0, chronic:["diabetes"],            phone:"+919876600001" },
  { id:"pt-002", name:"Bhavesh Narayan Tadvi",   nameGu:"ભાવેશ નારાયણ તડવી",    dob:"1975-07-22", gender:"male",   village:"Ahwa",        ashaIdx:0, chronic:["hypertension"],         phone:"+919876600002" },
  { id:"pt-003", name:"Geetaben Rupa Gamit",     nameGu:"ગીતાબેન રૂપા ગામિત",  dob:"1995-11-05", gender:"female", village:"Subir",        ashaIdx:0, chronic:[],                       phone:"+919876600003" },
  { id:"pt-004", name:"Surjibhai Mangal Vasava", nameGu:"સૂરજભાઈ મંગળ વસાવા",  dob:"1960-04-30", gender:"male",   village:"Ahwa",        ashaIdx:0, chronic:["diabetes","hypertension"], phone:"+919876600004" },
  { id:"pt-005", name:"Manjuben Kishor Padvi",   nameGu:"મંજૂબેન કિશોર પાડવી", dob:"2019-06-18", gender:"female", village:"Pipaldabri",   ashaIdx:0, chronic:[],                       phone:"+919876600005" },

  // --- ASHA 2: Kantaben Vasava (Subir, Dang)
  { id:"pt-006", name:"Ashaben Dinesh Rathod",   nameGu:"આશાબેน દિનેશ રાઠોડ",  dob:"1982-09-08", gender:"female", village:"Subir",        ashaIdx:1, chronic:["anemia"],               phone:"+919876600006" },
  { id:"pt-007", name:"Nareshbhai Laxman Baria", nameGu:"નારેશભાઈ લક્ષ્મણ બારિયા", dob:"1968-12-15", gender:"male", village:"Waghai",   ashaIdx:1, chronic:["tuberculosis"],         phone:"+919876600007" },
  { id:"pt-008", name:"Lalitaben Premo Vasava",  nameGu:"લલિતાબેન પ્રેમો વસાવા", dob:"1991-02-27", gender:"female", village:"Subir",   ashaIdx:1, chronic:[],                       phone:"+919876600008" },
  { id:"pt-009", name:"Hitesh Kumar Gamit",      nameGu:"હિતેશ કુમાર ગામિત",    dob:"2010-08-03", gender:"male",   village:"Ahwa",        ashaIdx:1, chronic:[],                       phone:"+919876600009" },
  { id:"pt-010", name:"Savitaben Raju Chaudhari",nameGu:"સવિતાબેન રાજૂ ચૌધરી",  dob:"1955-05-20", gender:"female", village:"Pipaldabri",   ashaIdx:1, chronic:["hypertension","diabetes"], phone:"+919876600010" },

  // --- ASHA 3: Prabhaben Gamit (Rajpipla, Narmada)
  { id:"pt-011", name:"Dineshbhai Suresh Vasava", nameGu:"દિનેશભાઈ સૂરેશ વસાવા",  dob:"1979-10-12", gender:"male",  village:"Rajpipla",    ashaIdx:2, chronic:["diabetes"],            phone:"+919876600011" },
  { id:"pt-012", name:"Kokilaben Amra Tadvi",    nameGu:"કોકિલાબેન અમ્રા તડવી",  dob:"1993-01-25", gender:"female", village:"Dediapada",   ashaIdx:2, chronic:[],                       phone:"+919876600012" },
  { id:"pt-013", name:"Rameshbhai Nathu Rathwa", nameGu:"રમેશભાઈ નાથૂ રાઠવા",   dob:"1963-06-08", gender:"male",   village:"Rajpipla",    ashaIdx:2, chronic:["hypertension"],         phone:"+919876600013" },
  { id:"pt-014", name:"Jasodaben Naran Vasava",  nameGu:"જસોડાબેન નારણ વસાવા",  dob:"1999-11-30", gender:"female", village:"Nandod",       ashaIdx:2, chronic:[],                       phone:"+919876600014" },
  { id:"pt-015", name:"Bharatbhai Shankar Gamit",nameGu:"ભારતભાઈ શંકર ગામિત",   dob:"1945-03-17", gender:"male",   village:"Rajpipla",    ashaIdx:2, chronic:["diabetes","asthma"],    phone:"+919876600015" },

  // --- ASHA 4: Manjulaben Tadvi (Dediapada, Narmada)
  { id:"pt-016", name:"Jyotiben Bhanu Rathod",   nameGu:"જ્યોતિબેન ભાનૂ રાઠોડ", dob:"1985-08-22", gender:"female", village:"Dediapada",   ashaIdx:3, chronic:[],                       phone:"+919876600016" },
  { id:"pt-017", name:"Kantibhai Dahya Vasava",  nameGu:"કાન્તિભાઈ દહ્યા વસાવા",dob:"1971-04-05", gender:"male",   village:"Nandod",       ashaIdx:3, chronic:["tuberculosis"],         phone:"+919876600017" },
  { id:"pt-018", name:"Ushaben Pravin Tadvi",    nameGu:"ઉષાબેন પ્રવિણ તડવી",   dob:"2001-09-14", gender:"female", village:"Dediapada",   ashaIdx:3, chronic:[],                       phone:"+919876600018" },
  { id:"pt-019", name:"Maheshbhai Deva Baria",   nameGu:"મહેશભાઈ દેવા બારિયા",  dob:"1958-12-28", gender:"male",   village:"Karjan",      ashaIdx:3, chronic:["hypertension","diabetes"], phone:"+919876600019" },
  { id:"pt-020", name:"Sushilaben Gopal Patel",  nameGu:"સૂશીલાબેન ગોપાલ પટેલ", dob:"1996-07-07", gender:"female", village:"Rajpipla",    ashaIdx:3, chronic:[],                       phone:"+919876600020" },

  // --- ASHA 5: Rekha Bamaniya (Chhota Udaipur)
  { id:"pt-021", name:"Varshaben Kishan Rathwa", nameGu:"વર્ષાબેન કિશાન રાઠવા",  dob:"1990-02-14", gender:"female", village:"Chhota Udaipur", ashaIdx:4, chronic:["anemia"],            phone:"+919876600021" },
  { id:"pt-022", name:"Dilipbhai Magan Bamaniya",nameGu:"દિલિપભાઈ મગન બામણિયા", dob:"1967-05-30", gender:"male",   village:"Chhota Udaipur", ashaIdx:4, chronic:["diabetes"],          phone:"+919876600022" },
  { id:"pt-023", name:"Sundariben Lalu Vasava",  nameGu:"સૂન્દ્રિબેन લાલૂ વસાવા", dob:"1983-10-18", gender:"female",village:"Nasvadi",      ashaIdx:4, chronic:[],                     phone:"+919876600023" },
  { id:"pt-024", name:"Harshad Kanji Rathod",    nameGu:"હર્ષદ કાન્જી રાઠોડ",    dob:"2005-03-22", gender:"male",   village:"Chhota Udaipur", ashaIdx:4, chronic:[],                   phone:"+919876600024" },
  { id:"pt-025", name:"Bhanuben Nathu Tadvi",    nameGu:"ભાનૂબેन નાથૂ તડવી",     dob:"1948-09-09", gender:"female", village:"Kawant",        ashaIdx:4, chronic:["hypertension","arthritis"], phone:"+919876600025" },

  // --- ASHA 6: Sarlaben Rathwa (Kawant, Chhota Udaipur)
  { id:"pt-026", name:"Mohan Pratap Rathwa",     nameGu:"મોહન પ્રતાપ રાઠવા",     dob:"1973-06-12", gender:"male",   village:"Kawant",        ashaIdx:5, chronic:["hypertension"],     phone:"+919876600026" },
  { id:"pt-027", name:"Ilaben Jayanti Vasava",   nameGu:"ઇલાબેン જ્યન્તિ વસાવા", dob:"1988-01-04", gender:"female", village:"Bodeli",        ashaIdx:5, chronic:[],                   phone:"+919876600027" },
  { id:"pt-028", name:"Rameshbhai Bhika Baria",  nameGu:"રમેશભાઈ ભીખા બારિયા",  dob:"1952-08-25", gender:"male",   village:"Kawant",        ashaIdx:5, chronic:["diabetes","asthma"], phone:"+919876600028" },
  { id:"pt-029", name:"Alpaben Suresh Gamit",    nameGu:"આલ્પાબેn સૂરેશ ગામિત", dob:"2000-04-17", gender:"female", village:"Nasvadi",       ashaIdx:5, chronic:[],                   phone:"+919876600029" },
  { id:"pt-030", name:"Girishbhai Laxman Padvi", nameGu:"ગિરીશભાઈ લક્ષ્મણ પાડવી", dob:"1964-11-02", gender:"male", village:"Chhota Udaipur", ashaIdx:5, chronic:["tuberculosis"],   phone:"+919876600030" },

  // --- ASHA 7: Jyotsna Padvi (Vyara, Tapi)
  { id:"pt-031", name:"Heenaben Pravin Chaudhari",nameGu:"હીના​બેn પ્રવિણ ચૌધરી", dob:"1992-07-28", gender:"female", village:"Vyara",        ashaIdx:6, chronic:[],                   phone:"+919876600031" },
  { id:"pt-032", name:"Vipulbhai Nathu Vasava",  nameGu:"વિપૂળભાઈ નાથૂ વસાવા",  dob:"1969-10-14", gender:"male",   village:"Vyara",         ashaIdx:6, chronic:["diabetes"],          phone:"+919876600032" },
  { id:"pt-033", name:"Lalitaben Bhanu Rathod",  nameGu:"લળીતાબEn ભાનૂ રાઠોડ",   dob:"1980-03-06", gender:"female", village:"Songadh",       ashaIdx:6, chronic:["anemia"],            phone:"+919876600033" },
  { id:"pt-034", name:"Nishant Kumar Padvi",     nameGu:"નિશાન્ત કૂ. પાડવી",     dob:"2008-12-20", gender:"male",   village:"Valod",         ashaIdx:6, chronic:[],                   phone:"+919876600034" },
  { id:"pt-035", name:"Surekha Dhirubhai Gamit", nameGu:"સૂ​રે​ખા ધીરૂભaઈ ગ..",  dob:"1959-05-15", gender:"female", village:"Vyara",         ashaIdx:6, chronic:["hypertension"],      phone:"+919876600035" },

  // --- ASHA 8: Heena Chaudhary (Songadh, Tapi)
  { id:"pt-036", name:"Kalpeshbhai Raju Vasava", nameGu:"કળ્પેશભAI રAJU..",       dob:"1977-09-03", gender:"male",   village:"Songadh",       ashaIdx:7, chronic:["diabetes"],          phone:"+919876600036" },
  { id:"pt-037", name:"Nirmalaben Jitendra Baria",nameGu:"નિર્મળaBen JIT..",      dob:"1984-02-19", gender:"female", village:"Songadh",       ashaIdx:7, chronic:[],                   phone:"+919876600037" },
  { id:"pt-038", name:"Hareshbhai Suresh Gamit", nameGu:"હA​REShBHAI SUR..",       dob:"1962-06-30", gender:"male",   village:"Valod",         ashaIdx:7, chronic:["hypertension","asthma"], phone:"+919876600038" },
  { id:"pt-039", name:"Parulben Dilip Rathwa",   nameGu:"P​ARULBEn D..",           dob:"1997-11-12", gender:"female", village:"Songadh",       ashaIdx:7, chronic:[],                   phone:"+919876600039" },
  { id:"pt-040", name:"Bhavinbhai Mahesh Padvi", nameGu:"BHAVINBhAi M..",          dob:"2014-04-08", gender:"male",   village:"Songadh",       ashaIdx:7, chronic:[],                   phone:"+919876600040" },

  // --- ASHA 9: Binaben Katara (Limkheda, Dahod)
  { id:"pt-041", name:"Kamlaben Ganesh Katara",  nameGu:"કAMLABen G..",             dob:"1970-08-22", gender:"female", village:"Limkheda",      ashaIdx:8, chronic:["diabetes"],          phone:"+919876600041" },
  { id:"pt-042", name:"Pravinbhai Deva Rathod",  nameGu:"PRAVINBHAI D..",           dob:"1985-01-10", gender:"male",   village:"Limkheda",      ashaIdx:8, chronic:[],                   phone:"+919876600042" },
  { id:"pt-043", name:"Sunitaben Kiran Vasava",  nameGu:"SUNITABEn K..",            dob:"1994-05-28", gender:"female", village:"Devgad Baria",  ashaIdx:8, chronic:["anemia"],            phone:"+919876600043" },
  { id:"pt-044", name:"Ishwarbhai Nanu Baria",   nameGu:"ISHWARBhAi N..",           dob:"1955-10-04", gender:"male",   village:"Limkheda",      ashaIdx:8, chronic:["hypertension","diabetes"], phone:"+919876600044" },
  { id:"pt-045", name:"Renukaben Dhirubhai Gamit",nameGu:"RENUKABEn D..",           dob:"2003-07-16", gender:"female", village:"Devgad Baria",  ashaIdx:8, chronic:[],                   phone:"+919876600045" },

  // --- ASHA 10: Nalini Bariya (Devgad Baria, Dahod)
  { id:"pt-046", name:"Manguben Arjun Bariya",   nameGu:"MANGUBEn A..",             dob:"1968-03-09", gender:"female", village:"Devgad Baria",  ashaIdx:9, chronic:["diabetes"],          phone:"+919876600046" },
  { id:"pt-047", name:"Sureshbhai Nathu Rathwa", nameGu:"SURESHBHAI N..",           dob:"1980-12-14", gender:"male",   village:"Dahod",          ashaIdx:9, chronic:[],                   phone:"+919876600047" },
  { id:"pt-048", name:"Pushpaben Kanji Tadvi",   nameGu:"PUSHPABEn K..",            dob:"1972-06-25", gender:"female", village:"Devgad Baria",  ashaIdx:9, chronic:["hypertension"],      phone:"+919876600048" },
  { id:"pt-049", name:"Dilipbhai Rupa Gamit",    nameGu:"DILIPBhAi R..",            dob:"1988-09-18", gender:"male",   village:"Fatepura",      ashaIdx:9, chronic:[],                   phone:"+919876600049" },
  { id:"pt-050", name:"Jyotsna Vikram Vasava",   nameGu:"JYOTSNa V..",              dob:"2000-04-30", gender:"female", village:"Devgad Baria",  ashaIdx:9, chronic:[],                   phone:"+919876600050" },
];

// ─── Triage history (past sessions, realistic distribution) ───────────────────

const TRIAGE_SCENARIOS = [
  { severity:"GREEN",  escal:false, symptoms:"Mild headache and cold. Running nose for 2 days. No fever.",
    rationale:"Mild upper respiratory symptoms, no fever or red flags. Self-limiting condition.",
    recommendations:["Rest and hydration","Paracetamol if needed","Return if fever develops","ASHA follow-up in 3 days"] },
  { severity:"GREEN",  escal:false, symptoms:"Stomach ache after eating. Mild loose stools since morning.",
    rationale:"Mild gastrointestinal symptoms, no dehydration signs. Diet modification appropriate.",
    recommendations:["ORS sachets","Light diet for 24 hours","Avoid oily food","Consult if worsens"] },
  { severity:"YELLOW", escal:false, symptoms:"Fever for 3 days, 100-101°F. Mild body ache. No rash.",
    rationale:"Persistent low-grade fever warrants evaluation to rule out malaria or typhoid.",
    recommendations:["Medical evaluation within 24 hours","Malaria rapid test","Maintain hydration","Monitor temperature"] },
  { severity:"YELLOW", escal:false, symptoms:"Cough for 2 weeks. No blood. Mild weight loss noticed.",
    rationale:"Prolonged cough with weight loss requires TB screening and medical review.",
    recommendations:["TB sputum test","Medical evaluation today","Avoid crowded places","DOTS if confirmed"] },
  { severity:"YELLOW", escal:false, symptoms:"Headache and dizziness. High blood pressure reading.",
    rationale:"Hypertensive symptoms require clinical assessment and BP monitoring.",
    recommendations:["BP measurement and medical review","Do not skip antihypertensive medication","Reduce salt intake","Doctor consultation today"] },
  { severity:"RED",    escal:true,  symptoms:"Chest pain spreading to left arm. Sweating heavily. Started 1 hour ago.",
    rationale:"Classic presentation of acute cardiac event. Immediate emergency care required.",
    recommendations:["IMMEDIATE emergency referral","Call 108 ambulance now","Aspirin 325mg if available","Do not leave patient alone"] },
  { severity:"RED",    escal:true,  symptoms:"Pregnant woman. 8 months. Severe headache, swollen face and hands. Blurred vision.",
    rationale:"Signs of pre-eclampsia/eclampsia. Life-threatening. Immediate obstetric emergency.",
    recommendations:["Emergency referral to district hospital NOW","MgSO4 prophylaxis if available","Continuous monitoring","Alert obstetric team"] },
  { severity:"RED",    escal:true,  symptoms:"Child with high fever 104°F. Had one seizure episode. Unconscious for 2 minutes.",
    rationale:"Febrile convulsion with altered consciousness. Paediatric emergency requiring immediate care.",
    recommendations:["Emergency referral immediately","Cool the child","Do not give anything by mouth","Keep airway clear"] },
];

// ─── Demo Scenario — PINNED ───────────────────────────────────────────────────
// Ramila Vasava (pt-001) speaks Gujarati into the microphone.
// This is the hackathon demonstration scenario — keep deterministic.

const DEMO_TRIAGE_ID   = "demo-triage-001";
const DEMO_CONSULT_ID  = "demo-consult-001";
const DEMO_FOLLOWUP_ID = "demo-followup-001";
const DEMO_SLOT_ID     = "demo-slot-001";

// ─── Main seed function ───────────────────────────────────────────────────────

async function main() {
  console.log("🌱 JeevaSetu AI — Full Gujarat demo seed\n");

  // ────────────────────────────────────────────────────────────────────────────
  // 1. PHCs
  // ────────────────────────────────────────────────────────────────────────────
  console.log("🏥 Creating PHCs…");
  for (const p of PHCS) {
    await prisma.pHC.upsert({
      where: { id: p.id },
      create: { id:p.id, name:p.name, district:p.district, state:p.state, phone:p.phone, latitude:p.lat, longitude:p.lng },
      update: { name:p.name, district:p.district, state:p.state, phone:p.phone, latitude:p.lat, longitude:p.lng },
    });
    console.log(`  ✅ ${p.name} (${p.district})`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 2. Inventory (20 medicines × 5 PHCs = 100 records)
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n📦 Creating inventory…");
  for (const phc of PHCS) {
    const qtys = PHC_QTY[phc.id];
    const exp  = EXPIRY[phc.id] ?? {};
    for (let i = 0; i < MEDICINES.length; i++) {
      const m  = MEDICINES[i];
      const q  = qtys[i] ?? 0;
      const st = inv(q, m.threshold);
      const ex = exp[m.name] ?? null;
      await prisma.inventory.upsert({
        where: { phcId_medicineName: { phcId: phc.id, medicineName: m.name } },
        create: { phcId:phc.id, medicineName:m.name, medicineNameGu:m.nameGu, quantity:q, unit:m.unit, reorderThreshold:m.threshold, status:st as any, dailyConsumption:m.dailyConsumption, expiryDate:ex },
        update: { quantity:q, unit:m.unit, reorderThreshold:m.threshold, status:st as any, dailyConsumption:m.dailyConsumption, expiryDate:ex },
      });
      const icon = st==="OUT_OF_STOCK"?"🔴":st==="CRITICAL"?"🟠":st==="LOW"?"🟡":"🟢";
      console.log(`  ${icon} ${phc.name}: ${m.name} — ${q} ${m.unit} (${st})`);
    }
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 3. ASHA Worker users + profiles
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n👩‍⚕️ Creating ASHA workers…");
  const ashaProfileIds: string[] = [];
  for (const a of ASHA_USERS) {
    const user = await prisma.user.upsert({
      where: { email: a.email },
      create: { id:a.id, name:a.name, email:a.email, role:"ASHA_WORKER", phone:a.phone, languagePref:"gu" },
      update: { name:a.name, phone:a.phone, role:"ASHA_WORKER" },
    });
    const profile = await prisma.aSHAWorker.upsert({
      where: { userId: user.id },
      create: { userId:user.id, phcId:a.phcId, village:a.village, district:PHCS.find(p=>p.id===a.phcId)!.district, phone:a.phone!, isVerified:true },
      update: { phcId:a.phcId, village:a.village },
    });
    ashaProfileIds.push(profile.id);
    console.log(`  ✅ ${a.name} (${a.village})`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 4. Doctor users + profiles + availability slots
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n👨‍⚕️ Creating doctors…");
  const doctorProfileIds: string[] = [];
  for (const d of DOCTOR_USERS) {
    const user = await prisma.user.upsert({
      where: { email: d.email },
      create: { id:d.id, name:d.name, email:d.email, role:"DOCTOR", phone:d.phone, languagePref:"en" },
      update: { name:d.name, phone:d.phone, role:"DOCTOR" },
    });
    const profile = await prisma.doctorProfile.upsert({
      where: { userId: user.id },
      create: { userId:user.id, specialization:d.spec, phcId:d.phcId, isAvailable:d.available },
      update: { specialization:d.spec, phcId:d.phcId, isAvailable:d.available },
    });
    doctorProfileIds.push(profile.id);
    console.log(`  ✅ ${d.name} — ${d.spec} (${d.available?"🟢 available":"🔴 unavailable"})`);
  }

  // Create availability slots for next 2 working days for available doctors
  console.log("\n📅 Creating availability slots…");
  for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
    for (const [idx, d] of DOCTOR_USERS.entries()) {
      if (!d.available) continue;
      const profileId = doctorProfileIds[idx];
      for (const hour of [9, 10, 11, 14, 15, 16]) {
        const start = new Date(); start.setDate(start.getDate()+dayOffset); start.setHours(hour,0,0,0);
        const end   = new Date(start.getTime() + 30 * 60000);
        // Use deterministic id for first slot of demo doctor (doc-1)
        const slotId = (dayOffset===0 && hour===9 && d.id==="user-doc-1") ? DEMO_SLOT_ID : undefined;
        await prisma.doctorAvailabilitySlot.create({
          data: { ...(slotId ? {id:slotId} : {}), doctorId:profileId, startsAt:start, endsAt:end, status:"AVAILABLE" },
        }).catch(()=>{}); // skip duplicates on re-run
      }
    }
  }
  console.log("  ✅ Availability slots created");

  // ────────────────────────────────────────────────────────────────────────────
  // 5. Patients (50 patients linked to ASHA workers)
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n🧑‍🤝‍🧑 Creating patients…");
  const patientDbIds: Record<string, string> = {};
  for (const p of PATIENTS_RAW) {
    const ashaProfileId = ashaProfileIds[p.ashaIdx];
    const phcDistrict   = PHCS.find(ph => ph.id === ASHA_USERS[p.ashaIdx].phcId)!.district;

    const patient = await prisma.patient.upsert({
      where: { id: p.id },
      create: {
        id: p.id, name: p.name, nameGu: p.nameGu,
        dob: new Date(p.dob), gender: p.gender,
        phone: p.phone, village: p.village,
        district: phcDistrict, state: "Gujarat",
        ashaWorkerId: ashaProfileId,
        languagePref: "gu",
        chronicConditions: p.chronic,
        isActive: true,
      },
      update: { name:p.name, nameGu:p.nameGu, chronicConditions:p.chronic, ashaWorkerId:ashaProfileId },
    });
    patientDbIds[p.id] = patient.id;
    const badge = p.chronic.length > 0 ? ` [${p.chronic.join(",")}]` : "";
    console.log(`  ✅ ${p.name} (${p.village})${badge}`);
  }

  // ────────────────────────────────────────────────────────────────────────────
  // 6. Past triage sessions (realistic distribution across patients)
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n🩺 Creating triage sessions…");

  // Severity distribution goal: ~55% GREEN, ~30% YELLOW, ~15% RED
  const triageDistribution = [
    ...Array(22).fill(0),  // GREEN
    ...Array(12).fill(2),  // YELLOW
    ...Array(6).fill(4),   // RED (non-escalation)
    ...Array(5).fill(7),   // RED+escalation (chest pain)
    ...Array(3).fill(5),   // RED maternal
    ...Array(2).fill(6),   // RED paediatric febrile
  ].slice(0, 40);

  for (let i = 0; i < 40; i++) {
    const patientId = PATIENTS_RAW[i % 45]?.id ?? PATIENTS_RAW[0].id;
    const scenIdx   = triageDistribution[i] % TRIAGE_SCENARIOS.length;
    const scenario  = TRIAGE_SCENARIOS[scenIdx];
    const hoursAgo  = Math.floor(Math.random() * 168); // within last 7 days
    const createdAt = subHours(new Date(), hoursAgo);

    await prisma.triageSession.create({
      data: {
        patientId: patientDbIds[patientId],
        createdById: ASHA_USERS[Math.floor(i / 5) % 10].id,
        symptomsRaw: scenario.symptoms,
        symptomsStructured: {
          primary: scenario.symptoms.split(".")[0].split(",").map(s=>s.trim()).slice(0,2),
          associated: [],
          duration: ["1 day","2 days","3 days","1 week"][i%4],
          severity_reported: scenario.severity==="RED"?"severe":scenario.severity==="YELLOW"?"moderate":"mild",
        },
        severity: scenario.severity as any,
        rationale: scenario.rationale,
        recommendations: scenario.recommendations,
        disclaimer: "⚠️ This is a preliminary risk indicator only and does NOT constitute a medical diagnosis.",
        escalationRequired: scenario.escal,
        languageUsed: "gu",
        createdAt,
      },
    });
    process.stdout.write(`  ${scenario.severity==="RED"?"🔴":scenario.severity==="YELLOW"?"🟡":"🟢"} `);
  }
  console.log("\n  ✅ 40 triage sessions created");

  // ────────────────────────────────────────────────────────────────────────────
  // 7. 30 consultations at various stages
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n📞 Creating consultations…");
  const consultStatuses = [
    ...Array(8).fill("COMPLETED"),
    ...Array(6).fill("SCHEDULED"),
    ...Array(4).fill("IN_PROGRESS"),
    ...Array(6).fill("COMPLETED"),
    ...Array(3).fill("CANCELLED"),
    ...Array(3).fill("NO_SHOW"),
  ];
  const priorities = [
    ...Array(10).fill("ROUTINE"),
    ...Array(12).fill("URGENT"),
    ...Array(8).fill("EMERGENCY"),
  ];

  for (let i = 0; i < 30; i++) {
    const patId     = patientDbIds[PATIENTS_RAW[i % 50]!.id];
    const docProf   = doctorProfileIds[i % 8];
    const status    = consultStatuses[i] as any;
    const priority  = priorities[i] as any;
    const daysAgo   = Math.floor(i / 3);
    const scheduled = subDays(new Date(), daysAgo);
    scheduled.setHours(9 + (i % 8), 0, 0, 0);

    const noteTemplates = [
      "Patient presents with reported symptoms. Vitals stable. Prescribed symptomatic treatment. Follow up in 2 weeks.",
      "Reviewed triage summary. BP elevated at 150/95. Adjusted antihypertensive dosage. Monthly monitoring required.",
      "Diabetic patient. HbA1c not available. Counselled on diet and medication adherence. Referral to district hospital for lab work.",
      "Antenatal check. 28 weeks. Mild anaemia noted. Iron + Folic Acid prescribed. Next visit in 4 weeks.",
      "TB patient on DOTS. Adherence confirmed. Side effects managed. Continue treatment.",
      "Paediatric case. Growth parameters normal. Immunisation record updated. Vitamin A supplementation given.",
    ];

    await prisma.consultation.create({
      data: {
        id: i === 0 ? "past-consult-demo" : undefined,
        patientId: patId,
        doctorId: docProf,
        status,
        priority,
        queuePosition: i % 15 + 1,
        scheduledAt: scheduled,
        startedAt: ["IN_PROGRESS","COMPLETED"].includes(status) ? new Date(scheduled.getTime() + 5 * 60000) : null,
        endedAt: status === "COMPLETED" ? new Date(scheduled.getTime() + 25 * 60000) : null,
        consultationNotes: status === "COMPLETED" ? noteTemplates[i % noteTemplates.length] : null,
        followUpDate: status === "COMPLETED" ? addDays(scheduled, [14,30,7,60,30,90][i%6]) : null,
      },
    });
    process.stdout.write(`  ${status==="COMPLETED"?"✅":status==="IN_PROGRESS"?"🔵":status==="SCHEDULED"?"⏰":"❌"}`);
  }
  console.log("\n  ✅ 30 consultations created");

  // ────────────────────────────────────────────────────────────────────────────
  // 8. Follow-up reminders (20 records)
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n🔔 Creating follow-up reminders…");
  const followupTemplates = [
    { condition:"diabetes",         msgEn:"Reminder: Your diabetes follow-up is due. Please visit your ASHA worker or PHC.",           msgGu:"અનુ​સ્મ​rrna​k: તમારી ડ​iii​ABI​TES ​f​ollow-up ni ​tit​hi ​avi ​gai chhe." },
    { condition:"hypertension",     msgEn:"Reminder: Please check your blood pressure and visit the PHC this week.",                    msgGu:"BP ​cha​k ​kar​v​a ​aav​o." },
    { condition:"antenatal-care",   msgEn:"Your antenatal check-up appointment is due. Please visit PHC Rajpipla.",                     msgGu:"AN​C ​mu​la​kat n​o ​samay ​th​ai gay​o." },
    { condition:"tuberculosis",     msgEn:"DOTS medication reminder: Please collect your TB medicine from the PHC.",                    msgGu:"TB d​av​a ​l​ev​a ​PHC ​pra ​av​o." },
    { condition:"teleconsultation-followup", msgEn:"Follow-up after your teleconsultation. Please update your ASHA worker.",          msgGu:"Tel​eco​ns​ult ​b​ad ​asha ​k​ar​y​a​k​art​a n​e ​jan​aa​v​o." },
  ];

  const followupStatuses = ["PENDING","PENDING","PENDING","SENT","ACKNOWLEDGED","PENDING","SENT","PENDING","FAILED","PENDING","PENDING","PENDING","SENT","PENDING","PENDING","ACKNOWLEDGED","PENDING","SENT","PENDING","PENDING"];

  for (let i = 0; i < 20; i++) {
    const tmpl   = followupTemplates[i % followupTemplates.length];
    const patId  = patientDbIds[PATIENTS_RAW[i * 2 % 50]!.id];
    const status = followupStatuses[i] as any;
    const daysOffset = i < 10 ? -(i % 5) : (i % 7) + 1; // some overdue, some upcoming
    const dueDate = addDays(new Date(), daysOffset);

    await prisma.followupReminder.create({
      data: {
        id: i === 0 ? DEMO_FOLLOWUP_ID : undefined,
        patientId: patId,
        dueDate,
        channel: ["sms","whatsapp","call"][i%3] as any,
        status,
        messageEn: tmpl.msgEn,
        messageGu: tmpl.msgGu,
        sentAt: ["SENT","ACKNOWLEDGED"].includes(status) ? subDays(dueDate, 1) : null,
        condition: tmpl.condition,
      },
    });
    process.stdout.write(`  ${status==="ACKNOWLEDGED"?"✅":status==="SENT"?"📤":status==="FAILED"?"❌":"⏳"}`);
  }
  console.log("\n  ✅ 20 follow-up reminders created");

  // ────────────────────────────────────────────────────────────────────────────
  // 9. THE DEMO SCENARIO — Ramila Ben's teleconsult journey
  //    Deterministic, pinned IDs, designed for live hackathon demo
  // ────────────────────────────────────────────────────────────────────────────
  console.log("\n\n🎯 ═══════════════════════════════════════════════════");
  console.log("   PINNED DEMO SCENARIO — Ramila Ben's Journey");
  console.log("   ═══════════════════════════════════════════════════\n");

  const ramilaId = patientDbIds["pt-001"];
  const ashaDoc1ProfileId = doctorProfileIds[0]; // Dr. Mehul Patel

  // Step 1 + 2 + 3 + 4 + 5: Triage session with full structured output
  // Simulates Gujarati voice input → STT → symptom extraction → classification
  await prisma.triageSession.upsert({
    where: { id: DEMO_TRIAGE_ID },
    create: {
      id: DEMO_TRIAGE_ID,
      patientId: ramilaId,
      createdById: ASHA_USERS[0].id, // Savita Rathod
      // Voice input transcribed from Gujarati (exactly what patient says)
      symptomsRaw: "મને ત્રણ દિવસથી ખૂબ તાવ છે, માથું ભારે છે, આંખ લાલ છે, અને શ્વાસ ચઢે છે. ઉલ્ટી પણ ૨ વખત થઈ. ડોક્ટરે ડાયાબિટીઝ છે એ કહ્યું છે.",
      symptomsStructured: {
        primary: ["high fever (3 days)", "heavy head", "red eyes", "breathlessness"],
        associated: ["vomiting (×2)"],
        duration: "3 days",
        severity_reported: "severe",
        vital_concerns: ["fever", "respiratory distress"],
        history: ["known diabetic patient"],
      },
      severity: "RED",
      rationale: "Patient presents with 3-day high fever, breathlessness, red eyes, and vomiting. Known diabetic. Combination of respiratory distress with fever in a diabetic patient represents a high-risk scenario requiring urgent medical evaluation. Possible pneumonia, dengue, or diabetic complication cannot be excluded without clinical examination. Escalation is warranted.",
      recommendations: [
        "Immediate medical evaluation — do not delay",
        "Check blood sugar level urgently (diabetes + fever = high risk)",
        "Monitor breathing — if laboured, call 108 ambulance",
        "Teleconsultation with doctor within 1 hour",
        "Do not give any new medication until doctor review",
        "ASHA worker should remain with patient until doctor contact established",
      ],
      disclaimer: "⚠️ આ માત્ર પ્રારંભિક જોખમ સૂચક છે અને તે તબીબી નિદાન નથી. કૃપા કરીને કોઈ પણ તબીબી ચિંતા માટે લાયક આરોગ્ય વ્યાવસાયિકની સલાહ લો.",
      escalationRequired: true,
      languageUsed: "gu",
      agentTrace: [
        { step:1, action:"transcribeVoice",    input:"[audio_blob_ramila.wav]",           output:"મને ત્રણ દિવસથી ખૂબ તાવ છે…",   timestamp:120  },
        { step:2, action:"extractSymptoms",    input:"[raw gujarati text]",               output:'{"primary":["fever","breathlessness"],"duration":"3 days"}', timestamp:1850 },
        { step:3, action:"classifyRisk:rules", input:'{"primary":["fever","breathlessness"],"history":["diabetes"]}', output:'{"severity":"RED","confidence":0.85}', timestamp:1860 },
        { step:4, action:"classifyRisk:llm",   input:"[structured symptoms + context]",   output:'{"severity":"RED","confidence":0.93}', timestamp:3240 },
        { step:5, action:"mergeResults",       input:"rule:RED(0.85) llm:RED(0.93)",      output:'{"severity":"RED","confidence":0.93}', timestamp:3245 },
      ],
      createdAt: subMinutes(new Date(), 12), // 12 minutes ago — "just happened"
    },
    update: {}, // don't overwrite on re-run
  });
  console.log("  ✅ Step 1–5: Triage session created (RED, escalation=true)");
  console.log('     Patient: Ramila Ben Vasava | Symptoms: "ત્રણ દિવસથી ખૂબ તાવ…" | Severity: 🔴 RED');

  // Step 7: Teleconsultation request (linked to triage)
  await prisma.consultation.upsert({
    where: { id: DEMO_CONSULT_ID },
    create: {
      id: DEMO_CONSULT_ID,
      patientId: ramilaId,
      triageSessionId: DEMO_TRIAGE_ID,
      doctorId: ashaDoc1ProfileId, // Dr. Mehul Patel
      slotId: null, // On-demand urgent
      scheduledAt: addDays(new Date(), 0), // today
      status: "SCHEDULED",
      priority: "EMERGENCY",
      queuePosition: 1,
      aiTriageSummary: JSON.stringify({
        patientSnapshot: {
          age: "36 years",
          gender: "female",
          chronicConditions: ["diabetes"],
          village: "Ahwa, Dang",
        },
        reportedSymptoms: {
          primary: ["high fever (3 days)", "shortness of breath", "red eyes"],
          associated: ["vomiting (twice)"],
          duration: "3 days",
          patientReportedSeverity: "severe",
        },
        riskIndicators: [
          "Fever with breathlessness in a known diabetic — possible pneumonia or DKA",
          "3-day duration without improvement suggests possible systemic illness",
          "Red eyes with fever may indicate dengue haemorrhagic fever",
          "Vomiting in diabetic patient raises concern for ketoacidosis",
        ],
        previousFollowUps: ["No previous consultations on record in JeevaSetu system"],
        triageSummary: "AI triage classifies this as RED (high-risk) based on respiratory distress, prolonged fever, and known diabetes. The triage system does not diagnose. Patient requires prompt clinical evaluation to rule out pneumonia, dengue, or diabetic emergency.",
        questionsForClinician: [
          "What is the current blood glucose reading? (Critical in known diabetic with fever)",
          "Is there laboured breathing or chest wall indrawing? (Pneumonia indicator)",
          "Any haemorrhagic signs — bleeding gums, petechiae, rash? (Dengue screening)",
          "When was last dose of diabetes medication taken?",
          "Is there dysuria or flank pain? (Urinary tract infection in diabetics)",
        ],
        disclaimer: "⚠️ This summary was automatically generated from patient-reported symptoms and AI triage data. It is informational only. The clinician is solely responsible for all medical decisions, diagnoses, and treatment plans.",
      }),
      createdAt: subMinutes(new Date(), 10),
    },
    update: {},
  });
  console.log("  ✅ Step 7: Teleconsultation request created (EMERGENCY priority, queue #1)");
  console.log("     Doctor: Dr. Mehul Patel | Status: SCHEDULED | AI summary: pre-loaded");

  // Step 8: Patient already on ASHA dashboard (linked via ashaWorkerId — already set above)
  console.log("  ✅ Step 8: Patient visible on ASHA dashboard (Savita Rathod's patient list)");

  // Step 9: Command center updates automatically from DB queries (no extra record needed)
  console.log("  ✅ Step 9: Command center reflects +1 RED case, +1 EMERGENCY consult");

  // Step 10: Follow-up task (post-consultation)
  await prisma.followupReminder.upsert({
    where: { id: DEMO_FOLLOWUP_ID },
    create: {
      id: DEMO_FOLLOWUP_ID,
      patientId: ramilaId,
      dueDate: addDays(new Date(), 3),
      channel: "sms",
      status: "PENDING",
      messageEn: "Follow-up: Ramila Ben, please check your blood sugar and temperature today and report to ASHA worker Savita Rathod or call PHC Ahwa.",
      messageGu: "ફૉ​lia-up: રmilaben, આ​j ​bla​od ​sugar ​અ​ine ​tem​per​ature ​ch​eck ​kar​o ​ane ​asha ​kar​ya​kar​ta​n​e ​jan​aa​vo.",
      condition: "teleconsultation-followup",
    },
    update: {},
  });
  console.log("  ✅ Step 10: Follow-up reminder created (3 days, SMS channel)");

  // ────────────────────────────────────────────────────────────────────────────
  // Final summary
  // ────────────────────────────────────────────────────────────────────────────
  const [patCount, triageCount, consultCount, followupCount, invCount, phcCount, docCount, ashaCount] =
    await Promise.all([
      prisma.patient.count(),
      prisma.triageSession.count(),
      prisma.consultation.count(),
      prisma.followupReminder.count(),
      prisma.inventory.count(),
      prisma.pHC.count(),
      prisma.doctorProfile.count(),
      prisma.aSHAWorker.count(),
    ]);

  const critInv = await prisma.inventory.count({ where: { status: { in: ["CRITICAL","OUT_OF_STOCK"] } } });

  console.log(`
╔═══════════════════════════════════════════════════════════╗
║          JeevaSetu AI — Demo Seed Complete ✅             ║
╠═══════════════════════════════════════════════════════════╣
║  PHCs            : ${String(phcCount).padEnd(4)} (Dang, Narmada, Chhota Udaipur…)  ║
║  Doctors         : ${String(docCount).padEnd(4)} (4 available for teleconsult)      ║
║  ASHA Workers    : ${String(ashaCount).padEnd(4)}                                   ║
║  Patients        : ${String(patCount).padEnd(4)} (fictional Gujarati identities)    ║
║  Inventory items : ${String(invCount).padEnd(4)} (${critInv} critical / OOS)             ║
║  Triage sessions : ${String(triageCount).padEnd(4)}                                   ║
║  Consultations   : ${String(consultCount).padEnd(4)}                                   ║
║  Follow-ups      : ${String(followupCount).padEnd(4)}                                   ║
╠═══════════════════════════════════════════════════════════╣
║  🎯 Demo scenario: Ramila Ben (pt-001)                    ║
║     Triage ID  : ${DEMO_TRIAGE_ID.padEnd(41)} ║
║     Consult ID : ${DEMO_CONSULT_ID.padEnd(41)} ║
║     Follow-up  : ${DEMO_FOLLOWUP_ID.padEnd(41)} ║
╚═══════════════════════════════════════════════════════════╝

  👉 See DEMO_SCENARIO.md for the step-by-step hackathon demo script.
`);
}

main()
  .catch(e => { console.error("❌ Seed failed:", e); process.exit(1); })
  .finally(() => prisma.$disconnect());

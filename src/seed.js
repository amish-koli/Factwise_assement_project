// Demo data: 74 occupied beds plus ~100 closed cases, so every screen has something realistic to show.
import { addDays, BEDS } from './logic';

export const USERS = [
  { id: 'u-nurse', role: 'nurse', name: 'Anita Rao', title: 'Ward Nurse', blurb: 'Record daily temperatures' },
  { id: 'u-doctor', role: 'doctor', name: 'Dr. Vikram Shah', title: 'Doctor', blurb: 'Visit patients, treat and approve discharge' },
  { id: 'u-admin', role: 'admin', name: 'Rahul Verma', title: 'Admin Staff', blurb: 'Admit patients, manage beds and discharges' },
  { id: 'u-head', role: 'head', name: 'Dr. Meera Iyer', title: 'Head Doctor', blurb: 'Quality dashboard and doctor rounds' },
];

const FIRST = ['Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Vikram', 'Sara', 'Arjun', 'Isha', 'Nikhil', 'Priya', 'Dev', 'Kavya', 'Rahul', 'Neha', 'Aditya', 'Pooja', 'Sameer', 'Tara', 'Imran', 'Fatima', 'John', 'Maria', 'Karan', 'Riya', 'Yash', 'Leela', 'Omar', 'Zoya', 'Manoj', 'Sunita'];
const LAST = ['Sharma', 'Patel', 'Iyer', 'Khan', 'Reddy', 'Das', 'Singh', 'Nair', 'Gupta', 'Joshi', 'Mehta', 'Fernandes', 'Bose', 'Kapoor', 'Pillai', 'Shah', 'Menon', 'Ali', 'Kulkarni', 'Thomas'];
const NURSES = ['Anita Rao', 'Joseph Dsouza', 'Lakshmi Nair'];
const DOCTORS = ['Dr. Vikram Shah', 'Dr. Meera Iyer', 'Dr. Arun Kumar'];
const FEVER_NOTES = ['Persistent fever. Continue antipyretics and fluids.', 'Evening fever spikes. Monitor oxygen saturation.', 'High fever with mild dehydration. IV fluids started.'];
const OK_NOTES = ['Afebrile, eating well. Continue observation.', 'Improving, fever has settled.', 'Stable, no new complaints.'];
const TREATMENTS = ['Paracetamol 650 mg three times a day', 'IV fluids 1 L', 'Oral rehydration, rest', 'Antiviral course continued'];
const CAUSES = ['Respiratory failure', 'Multi-organ failure', 'Cardiac arrest'];

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Hand-picked beds that make each workflow easy to demonstrate.
const SPECIAL = {
  3: { los: 7, run: 2, today: 'normal' }, // becomes eligible today
  17: { los: 5, run: 2, today: 'normal' },
  28: { los: 9, run: 2, today: 'normal' },
  45: { los: 6, run: 2, today: 'normal' },
  9: { los: 10, run: 4, today: 'normal' }, // eligible 2 days ago, never discharged -> overdue
  22: { los: 8, run: 3, today: 'normal', approved: true }, // doctor approved yesterday, admin hasn't discharged
  33: { los: 9, run: 3, today: null, gap: 2 }, // a missing reading 2 days ago broke the streak
  50: { los: 6, run: 2, today: null }, // record a normal temp today -> becomes eligible live
  61: { los: 3, run: 0, today: 'high' }, // very high fever today
  12: { los: 1, run: 0, today: null }, // admitted yesterday
};

export function seed(today) {
  const r = rng(7);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const name = () => `${pick(FIRST)} ${pick(LAST)}`;
  const val = (fever) => Math.round((fever ? 38.1 + r() * 1.8 : 36.4 + r() * 1.2) * 10) / 10;
  const at = (date, h) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(Math.floor(r() * 59)).padStart(2, '0')}:00`).toISOString();
  const earlierToday = () => new Date(Date.now() - (20 + r() * 150) * 60000).toISOString();
  const yesterday = addDays(today, -1);

  const patients = [];
  const temps = {};
  const visits = {};

  for (let bed = 1; bed <= BEDS; bed++) {
    const sp = SPECIAL[bed];
    const los = sp ? sp.los : 1 + Math.floor(r() * 10);
    const run = Math.min(sp ? sp.run : pick([0, 0, 0, 1, 1, 2]), los);
    const id = `P-${1000 + bed}`;
    const p = { id, name: name(), age: 18 + Math.floor(r() * 65), sex: r() < 0.5 ? 'F' : 'M', bed, admittedOn: addDays(today, -los), status: 'active' };
    const t = {};
    const v = [];
    for (let i = los; i >= 1; i--) {
      const d = addDays(today, -i);
      if (sp?.gap === i) continue;
      const fever = i > run;
      t[d] = { value: val(fever), by: pick(NURSES), role: 'nurse', at: at(d, 8 + Math.floor(r() * 3)), edits: [] };
      if (i <= 2) v.push({ date: d, by: pick(DOCTORS), at: at(d, 12 + Math.floor(r() * 4)), notes: pick(fever ? FEVER_NOTES : OK_NOTES), treatment: pick(TREATMENTS), outcome: 'continue' });
    }
    const kind = sp ? sp.today : r() < 0.42 ? (run > 0 && r() < 0.85 ? 'normal' : 'fever') : null;
    if (kind) {
      t[today] = { value: kind === 'high' ? 40.2 : val(kind === 'fever'), by: 'Anita Rao', role: 'nurse', at: earlierToday(), edits: [] };
      if (!sp && r() < 0.5) v.push({ date: today, by: pick(DOCTORS), at: earlierToday(), notes: pick(kind === 'fever' ? FEVER_NOTES : OK_NOTES), treatment: pick(TREATMENTS), outcome: 'continue' });
    }
    if (sp?.approved) {
      Object.assign(p, { status: 'approved', approvedOn: yesterday, approvedBy: 'Dr. Vikram Shah', eligibleOn: yesterday });
      const last = v.find((x) => x.date === yesterday);
      if (last) Object.assign(last, { outcome: 'discharge', notes: '3 fever-free days. Approved for discharge.' });
    }
    patients.push(p);
    temps[id] = t;
    visits[id] = v;
  }

  // Closed cases from the paper era. Last 30 days: 50 closed, 7 deaths = 14% (just under the 15% benchmark).
  let n = 900;
  const closed = (daysAgo, dead) => {
    const closedOn = addDays(today, -daysAgo);
    const stay = 5 + Math.floor(r() * 8);
    return {
      id: `P-${n++}`, name: name(), age: 18 + Math.floor(r() * 65), sex: r() < 0.5 ? 'F' : 'M', bed: null, lastBed: 1 + Math.floor(r() * BEDS),
      admittedOn: addDays(closedOn, -stay), status: dead ? 'deceased' : 'discharged', closedOn,
      eligibleOn: dead ? null : addDays(closedOn, -(1 + Math.floor(r() * 3))), cause: dead ? pick(CAUSES) : null, viaApp: false,
    };
  };
  for (let i = 0; i < 50; i++) patients.push(closed(1 + Math.floor(r() * 29), i < 7));
  for (let i = 0; i < 52; i++) patients.push(closed(30 + Math.floor(r() * 30), i < 7));

  // Give every patient a unique name (demo beds keep theirs) so nobody is confused by two people with the same name.
  const used = new Set(patients.filter((x) => SPECIAL[x.bed]).map((x) => x.name));
  patients.forEach((x, i) => {
    if (SPECIAL[x.bed]) return;
    const [first] = x.name.split(' ');
    for (let k = 0; used.has(x.name) && k < LAST.length * FIRST.length; k++) {
      x.name = `${k < LAST.length ? first : FIRST[(i + k) % FIRST.length]} ${LAST[(i + k) % LAST.length]}`;
    }
    used.add(x.name);
  });

  return {
    version: 1,
    today,
    user: null,
    settings: { feverThreshold: 38.0 },
    nextId: 1100,
    patients,
    temps,
    visits,
    audit: [{ at: new Date().toISOString(), date: today, by: 'System', role: 'system', action: 'Demo data loaded: 74 patients in care, 102 past cases.' }],
  };
}

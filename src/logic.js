// Business rules for FeverTrack. Each rule ID (T1, D2, ...) matches the Q3 section of the assessment document.

export const BEDS = 74;
export const TEMP_MIN = 34.0; // T2: lowest valid reading
export const TEMP_MAX = 43.0; // T2: highest valid reading
export const TEMP_CONFIRM = 41.0; // T2: readings this high need a second check
export const DAYS_TO_CURE = 3; // D1: fever-free days needed for discharge
export const BENCHMARK = 15; // Expected mortality %
export const MIN_CASES = 20; // Q2: closed cases needed before the mortality alert is shown
export const SESSION_MINUTES = 15; // A3: auto sign-out after inactivity

export const ROLES = {
  nurse: { label: 'Nurse' },
  doctor: { label: 'Doctor' },
  admin: { label: 'Admin Staff' },
  head: { label: 'Head Doctor' },
};

// ---------- dates (simple YYYY-MM-DD strings, so "a day" is always a calendar day: A4)
export function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(date, n) {
  const x = new Date(date + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
export function diffDays(a, b) {
  return Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 86400000);
}
export function fmtDate(date, opts = { day: 'numeric', month: 'short' }) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}
export function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ---------- patients
export const isOpen = (p) => p.status === 'active' || p.status === 'approved';

export function validateTemp(raw) {
  if (raw === '' || raw === null || raw === undefined) return { error: 'Enter a temperature.' };
  const v = Number(raw);
  if (Number.isNaN(v)) return { error: 'Enter a number, for example 37.4.' };
  if (v < TEMP_MIN || v > TEMP_MAX) return { error: `Must be between ${TEMP_MIN.toFixed(1)} and ${TEMP_MAX.toFixed(1)} °C. Please re-check the reading.` };
  return { value: Math.round(v * 10) / 10, needsConfirm: v >= TEMP_CONFIRM };
}

// D1 + D2: count consecutive fever-free days, walking back from today (or yesterday if today isn't recorded yet).
// A fever resets the count. A day with no reading also ends the count: unknown is not the same as healthy.
export function streakInfo(p, temps, today, threshold) {
  const t = temps[p.id] || {};
  const todayRec = t[today] || null;
  if (todayRec && todayRec.value >= threshold) {
    return { streak: 0, eligible: false, eligibleOn: null, todayRec, gapBroke: false };
  }
  let d = todayRec ? today : addDays(today, -1);
  let n = 0;
  while (diffDays(d, p.admittedOn) >= 0 && t[d] && t[d].value < threshold) {
    n++;
    d = addDays(d, -1);
  }
  // Was the run stopped by a missing day (not by a fever)?
  const gapBroke = diffDays(d, p.admittedOn) >= 0 && !t[d];
  const runStart = addDays(d, 1);
  const eligible = n >= DAYS_TO_CURE;
  return { streak: n, eligible, eligibleOn: eligible ? addDays(runStart, DAYS_TO_CURE - 1) : null, todayRec, gapBroke };
}

export function patientView(p, s) {
  const thr = s.settings.feverThreshold;
  const info = streakInfo(p, s.temps, s.today, thr);
  const visits = s.visits[p.id] || [];
  const visitToday = visits.find((v) => v.date === s.today) || null;
  const fever = !!(info.todayRec && info.todayRec.value >= thr);
  let lastTemp = null;
  const t = s.temps[p.id] || {};
  for (let i = 0; i < 30 && !lastTemp; i++) {
    const d = addDays(s.today, -i);
    if (t[d]) lastTemp = { date: d, ...t[d] };
  }
  const eligibleOn = p.status === 'approved' ? p.eligibleOn : info.eligibleOn;
  const waitingDischarge = (p.status === 'active' && info.eligible) || p.status === 'approved';
  // D6: flag eligible patients still in a bed a day or more later
  const overdue = waitingDischarge && eligibleOn ? diffDays(s.today, eligibleOn) >= 1 : false;
  const stage = !isOpen(p) ? 'closed' : !info.todayRec ? 'temp' : !visitToday ? 'visit' : 'done';
  return { ...info, visitToday, visits, fever, lastTemp, overdue, stage, eligibleOn, waitingDischarge, dayOfStay: diffDays(s.today, p.admittedOn) + 1 };
}

// ---------- head-doctor statistics (Q1-Q3 of the rules)
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

function rate(list) {
  const deaths = list.filter((p) => p.status === 'deceased').length;
  return {
    n: list.length,
    deaths,
    cured: list.length - deaths,
    pct: list.length ? (deaths / list.length) * 100 : null,
    enough: list.length >= MIN_CASES,
  };
}

export function stats(s) {
  const closed = s.patients.filter((p) => !isOpen(p));
  const last30 = closed.filter((p) => diffDays(s.today, p.closedOn) < 30);
  const cured = closed.filter((p) => p.status === 'discharged');
  const delay = (p) => Math.max(0, diffDays(p.closedOn, p.eligibleOn));
  const open = s.patients.filter(isOpen);
  const tempsToday = open.filter((p) => s.temps[p.id]?.[s.today]).length;
  const visitsToday = open.filter((p) => (s.visits[p.id] || []).some((v) => v.date === s.today)).length;
  const weeks = [];
  for (let w = 5; w >= 0; w--) {
    const end = addDays(s.today, -7 * w);
    const start = addDays(end, -6);
    const inWeek = closed.filter((p) => diffDays(p.closedOn, start) >= 0 && diffDays(end, p.closedOn) >= 0);
    weeks.push({ label: fmtDate(start), ...rate(inWeek) });
  }
  return {
    all: rate(closed),
    last30: rate(last30),
    avgStay: mean(cured.map((p) => diffDays(p.closedOn, p.admittedOn))),
    delayPaper: mean(cured.filter((p) => !p.viaApp && p.eligibleOn).map(delay)),
    delayApp: mean(cured.filter((p) => p.viaApp && p.eligibleOn).map(delay)),
    appDischarges: cured.filter((p) => p.viaApp).length,
    open: open.length,
    tempsToday,
    visitsToday,
    weeks,
  };
}

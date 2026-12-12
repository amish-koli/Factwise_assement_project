// App state. In a real product this logic runs on a server; here it runs in the browser and saves to localStorage.
// Every action checks the user's role first (rule A1), so a hidden button is never the only protection.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { seed } from './seed';
import { addDays, isOpen, localToday, streakInfo, validateTemp, BEDS, fmtDate } from './logic';

const KEY = 'fevertrack-v1';
const Ctx = createContext(null);

const PERMISSIONS = {
  recordTemp: ['nurse', 'doctor', 'head'],
  undoTemp: ['nurse', 'doctor', 'head'],
  saveVisit: ['doctor', 'head'],
  completeDischarge: ['admin'],
  admit: ['admin'],
  setThreshold: ['head'],
};

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.version === 1) return s;
  } catch {
    /* fall through to fresh demo data */
  }
  return seed(localToday());
}

const clone = (s) => ({ ...s, patients: [...s.patients], temps: { ...s.temps }, visits: { ...s.visits }, audit: [...s.audit] });
const nowIso = () => new Date().toISOString();

function reduce(s, type, p = {}) {
  const u = s.user;
  const fail = (error) => ({ state: s, error });
  if (PERMISSIONS[type] && !PERMISSIONS[type].includes(u?.role)) return fail("Your role isn't allowed to do this.");
  const ns = clone(s);
  const log = (action, actor = u) => {
    ns.audit.unshift({ at: nowIso(), date: s.today, by: actor?.name || 'System', role: actor?.role || 'system', action });
    ns.audit = ns.audit.slice(0, 400);
  };
  const find = (id) => ns.patients.find((x) => x.id === id);
  const replace = (patient) => {
    ns.patients = ns.patients.map((x) => (x.id === patient.id ? patient : x));
  };
  const thr = s.settings.feverThreshold;

  switch (type) {
    case 'login':
      ns.user = p.user;
      log('Signed in', p.user);
      return { state: ns };
    case 'logout':
      log(p.reason || 'Signed out');
      ns.user = null;
      return { state: ns };

    case 'recordTemp': {
      const pt = find(p.id);
      if (!pt || !isOpen(pt)) return fail("This patient is discharged or deceased. Temperatures can't be recorded."); // T6
      const v = validateTemp(p.value); // T2
      if (v.error) return fail(v.error);
      const prev = s.temps[p.id]?.[s.today] || null;
      const rec = {
        value: v.value, by: u.name, role: u.role, at: nowIso(), note: p.note || '',
        edits: prev ? [...prev.edits, { value: prev.value, by: prev.by, at: prev.at }] : [], // T1 + T4: one per day, old values kept
      };
      ns.temps[p.id] = { ...s.temps[p.id], [s.today]: rec };
      log(`${prev ? 'Changed' : 'Recorded'} temperature for Bed ${pt.bed} (${pt.name}): ${v.value.toFixed(1)} °C${prev ? ` (was ${prev.value.toFixed(1)})` : ''}${u.role !== 'nurse' ? ' [recorded by doctor]' : ''}`);
      return { state: ns, prev, value: v.value, fever: v.value >= thr };
    }
    case 'undoTemp': {
      const t = { ...s.temps[p.id] };
      if (p.prev) t[s.today] = p.prev;
      else delete t[s.today];
      ns.temps[p.id] = t;
      log(`Undid temperature entry for patient ${p.id}`);
      return { state: ns };
    }

    case 'saveVisit': {
      const pt = find(p.id);
      if (!pt || !isOpen(pt)) return fail('This patient is no longer in care.');
      if (!s.temps[p.id]?.[s.today]) return fail("Record today's temperature before the visit."); // V1
      const info = streakInfo(pt, s.temps, s.today, thr);
      const visit = { date: s.today, by: u.name, at: nowIso(), notes: (p.notes || '').trim(), treatment: (p.treatment || '').trim(), outcome: p.outcome || 'continue' };
      if (p.outcome === 'discharge') {
        if (pt.status === 'approved') return fail('Discharge is already approved.');
        if (!info.eligible && !(p.reason || '').trim()) return fail('Not yet 3 fever-free days. Add a reason to approve early.'); // D4
        replace({ ...pt, status: 'approved', approvedOn: s.today, approvedBy: u.name, earlyReason: info.eligible ? null : p.reason.trim(), eligibleOn: info.eligibleOn || s.today });
        visit.reason = info.eligible ? null : p.reason.trim();
        log(`Approved discharge for Bed ${pt.bed} (${pt.name})${info.eligible ? '' : ` EARLY: ${p.reason.trim()}`}`);
      } else if (p.outcome === 'death') {
        if (!(p.cause || '').trim()) return fail('Enter the cause of death.'); // S2
        replace({ ...pt, status: 'deceased', closedOn: s.today, cause: p.cause.trim(), lastBed: pt.bed, bed: null, viaApp: true });
        visit.cause = p.cause.trim();
        log(`Recorded death: ${pt.name} (Bed ${pt.bed}). Cause: ${p.cause.trim()}`);
      } else {
        log(`Visit notes saved for Bed ${pt.bed} (${pt.name})`);
      }
      ns.visits[p.id] = [...(s.visits[p.id] || []), visit];
      return { state: ns };
    }

    case 'completeDischarge': {
      const pt = find(p.id);
      if (!pt || pt.status !== 'approved') return fail('A doctor must approve the discharge first.'); // D5
      const today = s.temps[p.id]?.[s.today];
      if (today && today.value >= thr) return fail('A fever was recorded today after approval. Ask the doctor to review before discharge.');
      replace({ ...pt, status: 'discharged', closedOn: s.today, lastBed: pt.bed, bed: null, viaApp: true });
      log(`Discharged ${pt.name}. Bed ${pt.bed} is now free.`); // B3
      return { state: ns };
    }

    case 'admit': {
      const used = new Set(s.patients.filter(isOpen).map((x) => x.bed));
      if (used.size >= BEDS) return fail('All 74 beds are full.'); // B1
      const nm = (p.name || '').trim().replace(/\s+/g, ' ');
      const age = Number(p.age);
      if (nm.length < 2) return fail('Enter the patient’s full name.');
      if (!Number.isInteger(age) || age < 0 || age > 120) return fail('Age must be a whole number from 0 to 120.');
      if (!p.sex) return fail('Select sex.');
      if (used.has(Number(p.bed))) return fail(`Bed ${p.bed} is already occupied.`); // B2
      if (s.patients.some((x) => isOpen(x) && x.name.toLowerCase() === nm.toLowerCase() && x.age === age)) return fail(`${nm} (${age}) is already admitted.`); // B2
      const id = `P-${s.nextId}`;
      ns.nextId = s.nextId + 1;
      ns.patients.push({ id, name: nm, age, sex: p.sex, bed: Number(p.bed), admittedOn: s.today, status: 'active' });
      ns.temps[id] = {};
      ns.visits[id] = [];
      log(`Admitted ${nm} (${age}) to Bed ${p.bed}`);
      return { state: ns, id };
    }

    case 'setThreshold': {
      const v = Math.round(Number(p.value) * 10) / 10;
      if (!(v >= 37.5 && v <= 39.5)) return fail('Fever threshold must be between 37.5 and 39.5 °C.');
      ns.settings = { ...s.settings, feverThreshold: v };
      log(`Changed fever threshold to ${v.toFixed(1)} °C`);
      return { state: ns };
    }

    // ---- demo tools (not part of the real product)
    case 'advanceDay':
      ns.today = addDays(s.today, 1);
      log(`Demo: moved to next day (${fmtDate(ns.today, { weekday: 'short', day: 'numeric', month: 'short' })})`);
      return { state: ns };
    case 'fillTemps': {
      let n = 0;
      for (const pt of s.patients.filter(isOpen)) {
        if (s.temps[pt.id]?.[s.today]) continue;
        const info = streakInfo(pt, s.temps, s.today, thr);
        const fever = info.streak > 0 ? Math.random() < 0.15 : Math.random() < 0.6;
        const value = Math.round((fever ? 38.1 + Math.random() * 1.6 : 36.5 + Math.random() * 1.0) * 10) / 10;
        ns.temps[pt.id] = { ...s.temps[pt.id], [s.today]: { value, by: 'Demo auto-fill', role: 'nurse', at: nowIso(), edits: [] } };
        n++;
      }
      log(`Demo: auto-filled ${n} temperatures`);
      return { state: ns, count: n };
    }
    case 'reset': {
      const fresh = seed(localToday());
      fresh.user = s.user;
      return { state: fresh };
    }
    default:
      return fail(`Unknown action ${type}`);
  }
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(load);
  const ref = useRef(state);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);
  const act = useCallback((type, payload) => {
    const r = reduce(ref.current, type, payload);
    if (!r.error) {
      ref.current = r.state;
      setState(r.state);
    }
    return r;
  }, []);
  return <Ctx.Provider value={{ state, act }}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);

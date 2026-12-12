// Patient-level screens shared by nurse, doctor and head doctor: list row, temperature form, visit form, detail page, patient list.
import { useMemo, useState } from 'react';
import { ArrowLeft, Thermometer, Stethoscope, Minus, Plus, Search, CheckCircle2, Clock, AlertTriangle, Users, History, Flame } from 'lucide-react';
import { useStore } from '../store';
import { Badge, Banner, Button, Card, Confirm, Empty, Segmented, Sheet, StreakDots, TempChart, useToast } from '../ui';
import { DAYS_TO_CURE, TEMP_CONFIRM, addDays, diffDays, fmtDate, fmtTime, isOpen, patientView, validateTemp } from '../logic';

export function TempBadge({ value, threshold }) {
  if (value === undefined || value === null) return <Badge tone="warning" icon={Clock}>Pending</Badge>;
  return value >= threshold ? <Badge tone="danger" icon={Flame}>{value.toFixed(1)} °C fever</Badge> : <Badge tone="success">{value.toFixed(1)} °C</Badge>;
}

export function StatusBadge({ p, v }) {
  if (p.status === 'discharged') return <Badge tone="neutral">Discharged (cured)</Badge>;
  if (p.status === 'deceased') return <Badge tone="dark">Deceased</Badge>;
  if (p.status === 'approved') return <Badge tone="success" icon={CheckCircle2}>Discharge approved</Badge>;
  if (v.eligible) return <Badge tone="info" icon={CheckCircle2}>Eligible for discharge</Badge>;
  return <Badge tone="neutral">Under treatment</Badge>;
}

export function PatientRow({ p, v, threshold, onClick, sub, right, muted }) {
  return (
    <li>
      <button className={`row ${muted ? 'row-muted' : ''}`} onClick={onClick}>
        <span className="bed-chip" aria-label={`Bed ${p.bed ?? p.lastBed}`}>{p.bed ?? p.lastBed}</span>
        <span className="row-main">
          <span className="row-title">{p.name}</span>
          <span className="row-sub">{sub ?? `${p.age} ${p.sex} · Day ${v.dayOfStay}`}</span>
        </span>
        <span className="row-right">{right ?? <TempBadge value={v.todayRec?.value} threshold={threshold} />}</span>
      </button>
    </li>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search name or bed number' }) {
  return (
    <label className="search">
      <Search size={18} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export const matches = (p, q) => {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return p.name.toLowerCase().includes(t) || String(p.bed ?? p.lastBed) === t.replace(/^b(ed)?\s*/, '') || p.id.toLowerCase().includes(t);
};

// ---------- Record temperature
export function TempSheet({ patient, open, onClose, onSaved }) {
  const { state, act } = useStore();
  const toast = useToast();
  const thr = state.settings.feverThreshold;
  const v = patientView(patient, state);
  const existing = v.todayRec;
  const start = existing?.value ?? (v.lastTemp?.value ?? 37.0);
  const [raw, setRaw] = useState(start.toFixed(1));
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [touched, setTouched] = useState(false);
  const check = validateTemp(raw);
  const step = (d) => {
    const n = Number(raw);
    const base = Number.isNaN(n) ? 37 : n;
    setRaw((Math.round((base + d) * 10) / 10).toFixed(1));
    setTouched(true);
    setConfirmed(false);
  };
  const blocked = !!check.error || (check.needsConfirm && !confirmed);
  const save = () => {
    setTouched(true);
    if (blocked) return;
    const r = act('recordTemp', { id: patient.id, value: check.value, note });
    if (r.error) return toast({ tone: 'error', message: r.error });
    const after = patientView(patient, r.state);
    toast({
      tone: r.fever ? 'warning' : 'success',
      message: `Saved ${r.value.toFixed(1)} °C for Bed ${patient.bed}${r.fever ? ' · Fever' : ''}${after.eligible && !v.eligible ? ' · Now eligible for discharge' : ''}`,
      action: { label: 'Undo', onClick: () => act('undoTemp', { id: patient.id, prev: r.prev }) },
    });
    onSaved?.();
    onClose();
  };
  const isDoctor = state.user.role !== 'nurse';
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Record temperature · Bed ${patient.bed}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={touched && blocked} size="lg">
            {existing ? 'Update reading' : 'Save reading'}
          </Button>
        </>
      }
    >
      <p className="sheet-patient">
        <strong>{patient.name}</strong> · {patient.age} {patient.sex} · Day {v.dayOfStay} of stay
      </p>
      {existing && (
        <Banner tone="warning" title="Already recorded today">
          {existing.value.toFixed(1)} °C by {existing.by} at {fmtTime(existing.at)}. Saving replaces it; the old value is kept in history.
        </Banner>
      )}
      {isDoctor && !existing && <Banner tone="info">You're recording this as a doctor. It will be marked "recorded by doctor".</Banner>}
      <label className="field-label" htmlFor="temp-input">Temperature (°C)</label>
      <div className="temp-input">
        <button className="step-btn" onClick={() => step(-0.1)} aria-label="Decrease by 0.1">
          <Minus size={24} />
        </button>
        <input
          id="temp-input"
          data-autofocus
          inputMode="decimal"
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value.replace(',', '.'));
            setTouched(true);
            setConfirmed(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          aria-invalid={touched && !!check.error}
          aria-describedby="temp-help"
        />
        <button className="step-btn" onClick={() => step(0.1)} aria-label="Increase by 0.1">
          <Plus size={24} />
        </button>
      </div>
      <div id="temp-help" className="temp-help">
        {touched && check.error ? (
          <span className="err">{check.error}</span>
        ) : check.value !== undefined ? (
          check.value >= thr ? <Badge tone="danger" icon={Flame}>Fever (≥ {thr.toFixed(1)} °C)</Badge> : <Badge tone="success">Normal</Badge>
        ) : null}
        {v.lastTemp && v.lastTemp.date !== state.today && <span className="muted">Last reading: {v.lastTemp.value.toFixed(1)} °C on {fmtDate(v.lastTemp.date)}</span>}
      </div>
      {check.needsConfirm && !check.error && (
        <label className="confirm-check">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>
            <strong>{check.value.toFixed(1)} °C is very high (≥ {TEMP_CONFIRM} °C).</strong> I re-checked this reading.
          </span>
        </label>
      )}
      <label className="field-label" htmlFor="temp-note">Note (optional)</label>
      <input id="temp-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. patient shivering" />
    </Sheet>
  );
}

// ---------- Doctor visit
export function VisitSheet({ patient, open, onClose }) {
  const { state, act } = useStore();
  const toast = useToast();
  const v = patientView(patient, state);
  const thr = state.settings.feverThreshold;
  const [notes, setNotes] = useState('');
  const [treatment, setTreatment] = useState('');
  const [outcome, setOutcome] = useState('continue');
  const [reason, setReason] = useState('');
  const [cause, setCause] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [tempOpen, setTempOpen] = useState(false);
  const [error, setError] = useState('');
  const approved = patient.status === 'approved';

  const validate = () => {
    if (outcome === 'discharge' && !v.eligible && reason.trim().length < 5) return 'Not yet 3 fever-free days. Write a reason to approve early.';
    if (outcome === 'death' && cause.trim().length < 3) return 'Enter the cause of death.';
    if (outcome === 'continue' && !notes.trim() && !treatment.trim()) return 'Add a note or treatment.';
    return '';
  };
  const submit = () => {
    const e = validate();
    setError(e);
    if (e) return;
    if (outcome === 'continue') return finish();
    setConfirm(true);
  };
  const finish = () => {
    const r = act('saveVisit', { id: patient.id, notes, treatment, outcome, reason, cause });
    setConfirm(false);
    if (r.error) return setError(r.error);
    toast({
      tone: outcome === 'death' ? 'info' : 'success',
      message: outcome === 'discharge' ? `Discharge approved for ${patient.name}. Admin has been notified.` : outcome === 'death' ? `Death recorded for ${patient.name}. Bed ${patient.bed} released.` : `Visit saved for Bed ${patient.bed}.`,
    });
    onClose(outcome === 'death');
  };

  const noTemp = !v.todayRec;
  return (
    <>
      <Sheet
        open={open && !tempOpen}
        onClose={() => onClose(false)}
        title={`${v.visitToday ? 'Add note' : 'Doctor visit'} · Bed ${patient.bed}`}
        footer={
          noTemp ? (
            <Button variant="secondary" onClick={() => onClose(false)}>Close</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => onClose(false)}>Cancel</Button>
              <Button variant={outcome === 'death' ? 'danger' : 'primary'} onClick={submit} size="lg">
                {outcome === 'discharge' ? 'Approve discharge' : outcome === 'death' ? 'Record death' : 'Save visit'}
              </Button>
            </>
          )
        }
      >
        <p className="sheet-patient">
          <strong>{patient.name}</strong> · {patient.age} {patient.sex} · Day {v.dayOfStay} of stay
        </p>
        {noTemp ? (
          <>
            <Banner tone="warning" title="Temperature not recorded yet">
              The nurse records the temperature before the doctor visit. You can record it now; it will be marked as recorded by a doctor.
            </Banner>
            <Button icon={Thermometer} onClick={() => setTempOpen(true)}>Record temperature now</Button>
          </>
        ) : (
          <>
            <div className="visit-summary">
              <div>
                <span className="muted">Today</span>
                <TempBadge value={v.todayRec.value} threshold={thr} />
              </div>
              <div>
                <span className="muted">Fever-free days</span>
                <span className="inline">
                  <StreakDots streak={v.streak} /> {Math.min(v.streak, DAYS_TO_CURE)}/{DAYS_TO_CURE}
                </span>
              </div>
            </div>
            {v.visitToday && <Banner tone="info">Already visited today at {fmtTime(v.visitToday.at)} by {v.visitToday.by}. This will be added as an extra note.</Banner>}
            <label className="field-label" htmlFor="v-notes">Notes</label>
            <textarea id="v-notes" className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Condition, symptoms, observations" />
            <label className="field-label" htmlFor="v-treat">Treatment</label>
            <input id="v-treat" className="input" value={treatment} onChange={(e) => setTreatment(e.target.value)} placeholder="e.g. Paracetamol 650 mg three times a day" />
            <fieldset className="outcomes">
              <legend className="field-label">Outcome</legend>
              <label className={`outcome ${outcome === 'continue' ? 'sel' : ''}`}>
                <input type="radio" name="outcome" value="continue" checked={outcome === 'continue'} onChange={() => setOutcome('continue')} />
                <span><strong>Continue treatment</strong><small>Patient stays in care</small></span>
              </label>
              <label className={`outcome ${outcome === 'discharge' ? 'sel' : ''} ${approved ? 'disabled' : ''}`}>
                <input type="radio" name="outcome" checked={outcome === 'discharge'} disabled={approved} onChange={() => setOutcome('discharge')} />
                <span>
                  <strong>Approve discharge</strong>
                  <small>{approved ? 'Already approved' : v.eligible ? `Eligible: ${DAYS_TO_CURE} fever-free days reached` : 'Not eligible yet. A reason is required'}</small>
                </span>
                {v.eligible && !approved && <Badge tone="info">Eligible</Badge>}
              </label>
              <label className={`outcome ${outcome === 'death' ? 'sel sel-danger' : ''}`}>
                <input type="radio" name="outcome" checked={outcome === 'death'} onChange={() => setOutcome('death')} />
                <span><strong>Record death</strong><small>Final. Releases the bed</small></span>
              </label>
            </fieldset>
            {outcome === 'discharge' && !v.eligible && (
              <>
                <label className="field-label" htmlFor="v-reason">Reason for early discharge (required)</label>
                <input id="v-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why approve before 3 fever-free days?" />
              </>
            )}
            {outcome === 'death' && (
              <>
                <label className="field-label" htmlFor="v-cause">Cause of death (required)</label>
                <input id="v-cause" className="input" value={cause} onChange={(e) => setCause(e.target.value)} placeholder="e.g. Respiratory failure" />
              </>
            )}
            {error && <p className="err" role="alert">{error}</p>}
          </>
        )}
      </Sheet>
      {tempOpen && <TempSheet patient={patient} open onClose={() => setTempOpen(false)} />}
      <Confirm
        open={confirm}
        title={outcome === 'death' ? 'Record death?' : 'Approve discharge?'}
        confirmLabel={outcome === 'death' ? 'Yes, record death' : 'Yes, approve'}
        tone={outcome === 'death' ? 'danger' : 'primary'}
        onConfirm={finish}
        onCancel={() => setConfirm(false)}
      >
        {outcome === 'death' ? (
          <p>
            This marks <strong>{patient.name}</strong> as deceased and frees Bed {patient.bed}. <strong>This can't be undone</strong> (only the Head Doctor can correct it).
          </p>
        ) : (
          <p>
            Admin staff will be notified to discharge <strong>{patient.name}</strong> from Bed {patient.bed}.
            {!v.eligible && ' This is an early discharge and will be logged with your reason.'}
          </p>
        )}
      </Confirm>
    </>
  );
}

// ---------- Patient detail
export function PatientDetail({ id, onBack }) {
  const { state } = useStore();
  const p = state.patients.find((x) => x.id === id);
  const [tempOpen, setTempOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  if (!p) return <Empty title="Patient not found" />;
  const v = patientView(p, state);
  const role = state.user.role;
  const thr = state.settings.feverThreshold;
  const open = isOpen(p);
  const t = state.temps[p.id] || {};
  const readings = Object.entries(t).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const yesterday = addDays(state.today, -1);
  const canTemp = open && ['nurse', 'doctor', 'head'].includes(role);
  const canVisit = open && ['doctor', 'head'].includes(role);

  let recovery;
  if (p.status === 'approved') recovery = `Discharge approved by ${p.approvedBy} on ${fmtDate(p.approvedOn)}. Waiting for admin to discharge.`;
  else if (v.eligible) recovery = `Eligible for discharge since ${fmtDate(v.eligibleOn)}${v.overdue ? '. Overdue: please review today.' : '.'}`;
  else if (v.fever) recovery = 'Fever today. The fever-free count restarts from 0.';
  else if (v.streak === DAYS_TO_CURE - 1 && !v.todayRec) recovery = `${v.streak} fever-free days so far. A normal reading today makes the patient eligible.`;
  else recovery = `${v.streak} of ${DAYS_TO_CURE} fever-free days.${!v.todayRec ? " Today's reading is pending." : ''}`;

  return (
    <div className="page">
      <div className="page-bar">
        <button className="round-btn" onClick={onBack} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <h1 className="page-bar-title">Patient details</h1>
      </div>
      <div className="detail-head">
        <span className="bed-chip bed-chip-lg">{p.bed ?? p.lastBed}</span>
        <div>
          <h1>{p.name}</h1>
          <p className="muted">
            {p.id} · {p.age} {p.sex} · Admitted {fmtDate(p.admittedOn)}
            {open ? ` · Day ${v.dayOfStay}` : ` · Closed ${fmtDate(p.closedOn)}`}
          </p>
        </div>
        <StatusBadge p={p} v={v} />
      </div>

      {p.status === 'deceased' && <Banner tone="danger" title="Deceased">Cause: {p.cause}</Banner>}
      {p.status === 'discharged' && <Banner tone="success" title="Discharged, cured">Stay of {diffDays(p.closedOn, p.admittedOn)} days.</Banner>}

      {open && (
        <div className="grid-2">
          <Card title="Today">
            <ul className="checklist">
              <li className={v.todayRec ? 'done' : ''}>
                {v.todayRec ? <CheckCircle2 size={22} /> : <Clock size={22} />}
                <span>
                  <strong>Temperature</strong>
                  <small>{v.todayRec ? `${v.todayRec.value.toFixed(1)} °C at ${fmtTime(v.todayRec.at)} by ${v.todayRec.by}${v.todayRec.role !== 'nurse' ? ' (doctor)' : ''}` : 'Not recorded yet'}</small>
                </span>
              </li>
              <li className={v.visitToday ? 'done' : ''}>
                {v.visitToday ? <CheckCircle2 size={22} /> : <Clock size={22} />}
                <span>
                  <strong>Doctor visit</strong>
                  <small>{v.visitToday ? `${fmtTime(v.visitToday.at)} by ${v.visitToday.by}` : v.todayRec ? 'Ready for visit' : 'Waiting for temperature'}</small>
                </span>
              </li>
            </ul>
          </Card>
          <Card title="Recovery">
            <div className="recovery">
              <StreakDots streak={v.streak} />
              <strong>
                {Math.min(v.streak, DAYS_TO_CURE)}/{DAYS_TO_CURE}
              </strong>
            </div>
            <p className="muted">{recovery}</p>
            {v.gapBroke && !t[yesterday] && diffDays(yesterday, p.admittedOn) >= 0 && <Banner tone="warning">No temperature was recorded yesterday, so the fever-free count restarted.</Banner>}
            {v.gapBroke && t[yesterday] && <Banner tone="warning">A missing reading on an earlier day ended the previous fever-free run.</Banner>}
          </Card>
        </div>
      )}

      {role !== 'admin' && readings.length > 0 && (
        <Card title="Temperature (last 10 days)">
          <TempChart patient={p} temps={t} today={open ? state.today : p.closedOn} threshold={thr} />
        </Card>
      )}

      <div className="grid-2">
        <Card title="Readings">
          {readings.length ? (
            <ul className="mini-list">
              {readings.slice(0, 10).map(([d, r]) => (
                <li key={d}>
                  <span>{d === state.today ? 'Today' : fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span className="muted">{r.by}{r.edits?.length ? ` · edited (was ${r.edits[r.edits.length - 1].value.toFixed(1)})` : ''}</span>
                  <TempBadge value={r.value} threshold={thr} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No readings yet" />
          )}
        </Card>
        <Card title="Doctor notes">
          {v.visits.length ? (
            <ul className="notes">
              {[...v.visits].reverse().slice(0, 6).map((x, i) => (
                <li key={i}>
                  <div className="note-head">
                    <strong>{x.date === state.today ? 'Today' : fmtDate(x.date)}</strong> · {x.by}
                    {x.outcome === 'discharge' && <Badge tone="success">Discharge approved</Badge>}
                    {x.outcome === 'death' && <Badge tone="dark">Death recorded</Badge>}
                  </div>
                  {x.notes && <p>{x.notes}</p>}
                  {x.treatment && <p className="muted">Treatment: {x.treatment}</p>}
                  {x.reason && <p className="muted">Early discharge reason: {x.reason}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No visits yet" />
          )}
        </Card>
      </div>

      {(canTemp || canVisit) && (
        <div className="action-bar">
          {canTemp && (
            <Button variant={role === 'nurse' ? 'primary' : 'secondary'} icon={Thermometer} size="lg" onClick={() => setTempOpen(true)}>
              {v.todayRec ? 'Edit temperature' : 'Record temperature'}
            </Button>
          )}
          {canVisit && (
            <Button icon={Stethoscope} size="lg" onClick={() => setVisitOpen(true)}>
              {v.visitToday ? 'Add note' : 'Start visit'}
            </Button>
          )}
        </div>
      )}
      {tempOpen && <TempSheet patient={p} open onClose={() => setTempOpen(false)} />}
      {visitOpen && (
        <VisitSheet
          patient={p}
          open
          onClose={() => {
            setVisitOpen(false);
          }}
        />
      )}
    </div>
  );
}

// ---------- All patients (search + filter)
export function PatientList({ openPatient }) {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [f, setF] = useState('care');
  const thr = state.settings.feverThreshold;
  const all = useMemo(() => state.patients.map((p) => ({ p, v: patientView(p, state) })), [state]);
  const groups = {
    care: all.filter((x) => isOpen(x.p)).sort((a, b) => a.p.bed - b.p.bed),
    fever: all.filter((x) => isOpen(x.p) && x.v.fever).sort((a, b) => b.v.todayRec.value - a.v.todayRec.value),
    eligible: all.filter((x) => x.v.waitingDischarge && isOpen(x.p)),
    past: all.filter((x) => !isOpen(x.p)).sort((a, b) => (a.p.closedOn < b.p.closedOn ? 1 : -1)),
  };
  const list = groups[f].filter((x) => matches(x.p, q));
  return (
    <div className="page">
      <h1 className="page-title">Patients</h1>
      <SearchBox value={q} onChange={setQ} />
      <Segmented
        label="Patient filter"
        value={f}
        onChange={setF}
        options={[
          { value: 'care', label: 'In care', count: groups.care.length },
          { value: 'fever', label: 'Fever today', count: groups.fever.length },
          { value: 'eligible', label: 'Discharge', count: groups.eligible.length },
          { value: 'past', label: 'Past', count: groups.past.length },
        ]}
      />
      {list.length ? (
        <ul className="list">
          {list.slice(0, 120).map(({ p, v }) => (
            <PatientRow
              key={p.id}
              p={p}
              v={v}
              threshold={thr}
              onClick={() => openPatient(p.id)}
              sub={isOpen(p) ? undefined : `${p.status === 'deceased' ? 'Deceased' : 'Discharged'} ${fmtDate(p.closedOn)} · Bed ${p.lastBed}`}
              right={isOpen(p) ? (v.waitingDischarge ? <StatusBadge p={p} v={v} /> : undefined) : <StatusBadge p={p} v={v} />}
            />
          ))}
        </ul>
      ) : (
        <Empty icon={q ? Search : Users} title={q ? `No patients match "${q}"` : 'Nobody here'}>
          {q ? 'Try a bed number or part of the name.' : null}
        </Empty>
      )}
    </div>
  );
}

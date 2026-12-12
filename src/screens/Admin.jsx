// Admin staff: bed board, discharge queue, admission form. Admin sees no medical data (temperatures, notes).
import { useMemo, useState } from 'react';
import { BedDouble, DoorOpen, UserPlus, CheckCircle2 } from 'lucide-react';
import { useStore } from '../store';
import { Badge, Banner, Button, Card, Confirm, Empty, Segmented, Sheet, useToast } from '../ui';
import { BEDS, fmtDate, isOpen, patientView } from '../logic';

function bedState(x) {
  if (!x) return 'free';
  if (x.p.status === 'approved') return x.v.overdue ? 'approved overdue' : 'approved';
  if (x.v.eligible) return x.v.overdue ? 'eligible overdue' : 'eligible';
  return 'occupied';
}
const LABEL = { free: 'Free', occupied: 'In treatment', eligible: 'Eligible, awaiting doctor', approved: 'Approved, ready to discharge' };

function useBeds() {
  const { state } = useStore();
  return useMemo(() => {
    const byBed = {};
    state.patients.filter(isOpen).forEach((p) => (byBed[p.bed] = { p, v: patientView(p, state) }));
    return byBed;
  }, [state]);
}

function DischargeButton({ p, onDone }) {
  const { act } = useStore();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <Button size="sm" icon={DoorOpen} onClick={() => setAsk(true)}>Discharge</Button>
      <Confirm
        open={ask}
        title="Complete discharge?"
        confirmLabel="Yes, discharge"
        onCancel={() => setAsk(false)}
        onConfirm={() => {
          const r = act('completeDischarge', { id: p.id });
          setAsk(false);
          if (r.error) return toast({ tone: 'error', message: r.error });
          toast({ message: `${p.name} discharged. Bed ${p.bed} is now free.` });
          onDone?.();
        }}
      >
        <p>
          <strong>{p.name}</strong> leaves Bed {p.bed}. The bed becomes available for a new admission.
        </p>
      </Confirm>
    </>
  );
}

export function BedBoard({ go }) {
  const byBed = useBeds();
  const [sel, setSel] = useState(null);
  const occupied = Object.keys(byBed).length;
  const ready = Object.values(byBed).filter((x) => x.p.status === 'approved').length;
  const eligible = Object.values(byBed).filter((x) => x.p.status === 'active' && x.v.eligible).length;
  const s = sel && byBed[sel];
  return (
    <div className="page">
      <h1 className="page-title">Beds</h1>
      <div className="stat-row">
        <div className="stat"><span>Occupied</span><strong>{occupied}<small>/{BEDS}</small></strong></div>
        <div className="stat"><span>Free</span><strong>{BEDS - occupied}</strong></div>
        <div className="stat stat-success"><span>Ready to discharge</span><strong>{ready}</strong></div>
        <div className="stat stat-info"><span>Awaiting doctor</span><strong>{eligible}</strong></div>
      </div>
      {ready > 0 && (
        <Banner tone="success" title={`${ready} discharge${ready > 1 ? 's' : ''} approved by doctors`} action={<Button size="sm" variant="secondary" onClick={() => go('discharges')}>Open queue</Button>}>
          Complete them to free beds for new patients.
        </Banner>
      )}
      <Card>
        <div className="legend">
          {['free', 'occupied', 'eligible', 'approved'].map((k) => (
            <span key={k}><i className={`bed-key ${k}`} />{LABEL[k]}</span>
          ))}
          <span><i className="bed-key overdue" />Overdue (over 1 day)</span>
        </div>
        <div className="bed-grid">
          {Array.from({ length: BEDS }, (_, i) => i + 1).map((b) => {
            const x = byBed[b];
            const st = bedState(x);
            return (
              <button key={b} className={`bed ${st}`} onClick={() => setSel(b)} aria-label={`Bed ${b}: ${x ? `${x.p.name}, ${LABEL[st.split(' ')[0]]}` : 'free'}`}>
                <span>{b}</span>
              </button>
            );
          })}
        </div>
      </Card>
      <Sheet open={!!sel} onClose={() => setSel(null)} title={`Bed ${sel}`} size="sm" footer={s?.p.status === 'approved' ? <DischargeButton p={s.p} onDone={() => setSel(null)} /> : !s ? <Button icon={UserPlus} onClick={() => go('admit', { bed: sel })}>Admit to this bed</Button> : null}>
        {s ? (
          <dl className="facts">
            <dt>Patient</dt><dd>{s.p.name} ({s.p.age} {s.p.sex})</dd>
            <dt>ID</dt><dd>{s.p.id}</dd>
            <dt>Admitted</dt><dd>{fmtDate(s.p.admittedOn)} · day {s.v.dayOfStay}</dd>
            <dt>Status</dt><dd>{LABEL[bedState(s).split(' ')[0]]}{s.v.overdue && <> <Badge tone="danger">Overdue</Badge></>}</dd>
          </dl>
        ) : (
          <p>This bed is free.</p>
        )}
      </Sheet>
    </div>
  );
}

export function DischargeQueue() {
  const { state } = useStore();
  const byBed = useBeds();
  const [f, setF] = useState('approved');
  const all = Object.values(byBed);
  const approved = all.filter((x) => x.p.status === 'approved').sort((a, b) => (a.p.eligibleOn < b.p.eligibleOn ? -1 : 1));
  const waiting = all.filter((x) => x.p.status === 'active' && x.v.eligible).sort((a, b) => (a.v.eligibleOn < b.v.eligibleOn ? -1 : 1));
  const today = state.patients.filter((p) => !isOpen(p) && p.closedOn === state.today);
  return (
    <div className="page">
      <h1 className="page-title">Discharges</h1>
      <Segmented
        label="Discharge filter"
        value={f}
        onChange={setF}
        options={[
          { value: 'approved', label: 'Ready', count: approved.length },
          { value: 'waiting', label: 'Awaiting doctor', count: waiting.length },
          { value: 'today', label: 'Done today', count: today.length },
        ]}
      />
      {f === 'approved' &&
        (approved.length ? (
          <ul className="list">
            {approved.map(({ p, v }) => (
              <li key={p.id} className="row static">
                <span className="bed-chip">{p.bed}</span>
                <span className="row-main">
                  <span className="row-title">{p.name}</span>
                  <span className="row-sub">{fmtDate(p.approvedOn)} · {p.approvedBy}</span>
                  {v.overdue && <span><Badge tone="danger">Overdue</Badge></span>}
                </span>
                <span className="row-right">
                  <DischargeButton p={p} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={CheckCircle2} title="No discharges waiting">Approved discharges from doctors appear here automatically.</Empty>
        ))}
      {f === 'waiting' && (
        <>
          <p className="hint">These patients reached 3 fever-free days. The doctor has been alerted; you can discharge once they approve.</p>
          {waiting.length ? (
            <ul className="list">
              {waiting.map(({ p, v }) => (
                <li key={p.id} className="row static">
                  <span className="bed-chip">{p.bed}</span>
                  <span className="row-main">
                    <span className="row-title">{p.name}</span>
                    <span className="row-sub">Eligible since {fmtDate(v.eligibleOn)}</span>
                  </span>
                  <span className="row-right">{v.overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone="info">Awaiting doctor</Badge>}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No one waiting on a doctor" />
          )}
        </>
      )}
      {f === 'today' &&
        (today.length ? (
          <ul className="list">
            {today.map((p) => (
              <li key={p.id} className="row static">
                <span className="bed-chip">{p.lastBed}</span>
                <span className="row-main">
                  <span className="row-title">{p.name}</span>
                  <span className="row-sub">Bed {p.lastBed} freed</span>
                </span>
                <span className="row-right">{p.status === 'deceased' ? <Badge tone="dark">Deceased</Badge> : <Badge tone="success">Discharged</Badge>}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No discharges yet today" />
        ))}
    </div>
  );
}

export function AdmitForm({ go, presetBed }) {
  const { state, act } = useStore();
  const toast = useToast();
  const byBed = useBeds();
  const free = Array.from({ length: BEDS }, (_, i) => i + 1).filter((b) => !byBed[b]);
  const approved = Object.values(byBed).filter((x) => x.p.status === 'approved').length;
  const eligible = Object.values(byBed).filter((x) => x.v.eligible && x.p.status === 'active').length;
  const [form, setForm] = useState({ name: '', age: '', sex: '', bed: presetBed && free.includes(presetBed) ? presetBed : free[0] });
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target ? e.target.value : e });

  if (!free.length) {
    return (
      <div className="page">
        <h1 className="page-title">Admit patient</h1>
        <Banner tone="danger" title={`All ${BEDS} beds are full`}>
          New admissions are paused. {approved ? `${approved} patient${approved > 1 ? 's are' : ' is'} approved for discharge. Complete those to free beds.` : eligible ? `${eligible} patient${eligible > 1 ? 's are' : ' is'} eligible and waiting for a doctor's approval.` : 'No discharges are pending right now.'}
        </Banner>
        {approved > 0 && <Button icon={DoorOpen} onClick={() => go('discharges')}>Go to discharges</Button>}
      </div>
    );
  }
  const submit = (e) => {
    e.preventDefault();
    const r = act('admit', { ...form, age: form.age === '' ? NaN : Number(form.age) });
    if (r.error) return setError(r.error);
    toast({ message: `${form.name.trim()} admitted to Bed ${form.bed}.` });
    go('beds');
  };
  return (
    <div className="page narrow">
      <h1 className="page-title">Admit patient</h1>
      <Card>
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="a-name">Full name</label>
          <input id="a-name" className="input" autoComplete="off" value={form.name} onChange={set('name')} placeholder="e.g. Asha Kulkarni" />
          <div className="grid-2 tight">
            <div>
              <label className="field-label" htmlFor="a-age">Age</label>
              <input id="a-age" className="input" inputMode="numeric" value={form.age} onChange={set('age')} placeholder="Years" />
            </div>
            <div>
              <span className="field-label" id="a-sex">Sex</span>
              <div className="choice" role="radiogroup" aria-labelledby="a-sex">
                {[['F', 'Female'], ['M', 'Male'], ['O', 'Other']].map(([v, l]) => (
                  <button type="button" key={v} role="radio" aria-checked={form.sex === v} className={form.sex === v ? 'active' : ''} onClick={() => setForm({ ...form, sex: v })}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className="field-label" htmlFor="a-bed">Bed ({free.length} free)</label>
          <select id="a-bed" className="input" value={form.bed} onChange={(e) => setForm({ ...form, bed: Number(e.target.value) })}>
            {free.map((b) => (
              <option key={b} value={b}>Bed {b}</option>
            ))}
          </select>
          {error && <p className="err" role="alert">{error}</p>}
          <div className="form-actions">
            <Button type="button" variant="secondary" onClick={() => go('beds')}>Cancel</Button>
            <Button type="submit" icon={UserPlus} size="lg">Admit patient</Button>
          </div>
        </form>
      </Card>
      <p className="hint">Admission date is set to today ({fmtDate(state.today)}). The patient appears in the nurse's temperature round immediately.</p>
    </div>
  );
}

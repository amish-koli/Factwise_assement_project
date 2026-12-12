// Daily rounds: nurse temperature round and doctor visit queue.
import { useMemo, useState } from 'react';
import { CheckCircle2, Thermometer, Stethoscope, PartyPopper, DoorOpen } from 'lucide-react';
import { useStore } from '../store';
import { Badge, Banner, Button, Card, Empty, Progress, Segmented, StreakDots } from '../ui';
import { fmtDate, fmtTime, isOpen, patientView } from '../logic';
import { PatientRow, SearchBox, StatusBadge, TempBadge, TempSheet, matches } from './Patient';

export function NurseRounds({ openPatient }) {
  const { state } = useStore();
  const [f, setF] = useState('pending');
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(null);
  const thr = state.settings.feverThreshold;
  const rows = useMemo(() => state.patients.filter(isOpen).map((p) => ({ p, v: patientView(p, state) })).sort((a, b) => a.p.bed - b.p.bed), [state]);
  const pending = rows.filter((x) => !x.v.todayRec);
  const done = rows.filter((x) => x.v.todayRec);
  const list = (f === 'pending' ? pending : f === 'done' ? done : rows).filter((x) => matches(x.p, q));
  const sheetPatient = sheet && state.patients.find((p) => p.id === sheet);
  return (
    <div className="page">
      <h1 className="page-title">Temperature round</h1>
      <Card>
        <Progress value={done.length} max={rows.length} label={`Recorded today · ${fmtDate(state.today, { weekday: 'long', day: 'numeric', month: 'short' })}`} />
        {pending.length === 0 && <p className="success-text"><CheckCircle2 size={18} /> All temperatures recorded for today.</p>}
      </Card>
      <SearchBox value={q} onChange={setQ} />
      <Segmented
        label="Round filter"
        value={f}
        onChange={setF}
        options={[
          { value: 'pending', label: 'To do', count: pending.length },
          { value: 'done', label: 'Recorded', count: done.length },
          { value: 'all', label: 'All', count: rows.length },
        ]}
      />
      {list.length ? (
        <ul className="list">
          {list.map(({ p, v }) => (
            <PatientRow
              key={p.id}
              p={p}
              v={v}
              threshold={thr}
              onClick={() => (v.todayRec ? openPatient(p.id) : setSheet(p.id))}
              sub={v.todayRec ? `Recorded ${fmtTime(v.todayRec.at)} by ${v.todayRec.by}` : v.lastTemp ? `Last: ${v.lastTemp.value.toFixed(1)} °C on ${fmtDate(v.lastTemp.date)}` : 'New patient, no readings yet'}
              right={
                v.todayRec ? (
                  <TempBadge value={v.todayRec.value} threshold={thr} />
                ) : (
                  <span className="row-cta">
                    <Thermometer size={16} /> Record
                  </span>
                )
              }
            />
          ))}
        </ul>
      ) : (
        <Empty icon={f === 'pending' ? PartyPopper : Thermometer} title={f === 'pending' && !q ? 'Round complete' : 'No patients match'}>
          {f === 'pending' && !q ? 'Every patient has a temperature for today.' : null}
        </Empty>
      )}
      {sheetPatient && <TempSheet patient={sheetPatient} open onClose={() => setSheet(null)} />}
    </div>
  );
}

export function DoctorRounds({ openPatient }) {
  const { state } = useStore();
  const [f, setF] = useState('ready');
  const [q, setQ] = useState('');
  const thr = state.settings.feverThreshold;
  const rows = useMemo(() => state.patients.filter(isOpen).map((p) => ({ p, v: patientView(p, state) })), [state]);
  // V2: patients with a temperature come first; within them, highest fever first.
  const ready = rows.filter((x) => x.v.stage === 'visit').sort((a, b) => b.v.todayRec.value - a.v.todayRec.value);
  const waiting = rows.filter((x) => x.v.stage === 'temp').sort((a, b) => a.p.bed - b.p.bed);
  const visited = rows.filter((x) => x.v.stage === 'done').sort((a, b) => a.p.bed - b.p.bed);
  const discharge = rows.filter((x) => x.p.status === 'active' && x.v.eligible).sort((a, b) => (a.v.eligibleOn < b.v.eligibleOn ? -1 : 1));
  const lists = { ready, waiting, visited, discharge };
  const list = lists[f].filter((x) => matches(x.p, q));
  const overdue = discharge.filter((x) => x.v.overdue).length;
  return (
    <div className="page">
      <h1 className="page-title">Doctor rounds</h1>
      {discharge.length > 0 && f !== 'discharge' && (
        <Banner
          tone={overdue ? 'danger' : 'info'}
          title={`${discharge.length} patient${discharge.length > 1 ? 's' : ''} ready for discharge`}
          action={<Button size="sm" variant="secondary" onClick={() => setF('discharge')}>Review</Button>}
        >
          {overdue ? `${overdue} waiting more than a day. Approve them to free beds.` : 'They reached 3 fever-free days. Approve to notify admin.'}
        </Banner>
      )}
      <Card>
        <Progress value={visited.length} max={rows.length} label="Visited today" tone="success" />
      </Card>
      <SearchBox value={q} onChange={setQ} />
      <Segmented
        label="Rounds filter"
        value={f}
        onChange={setF}
        options={[
          { value: 'ready', label: 'Ready to visit', count: ready.length },
          { value: 'waiting', label: 'Waiting for temp', count: waiting.length },
          { value: 'visited', label: 'Visited', count: visited.length },
          { value: 'discharge', label: 'Discharge', count: discharge.length },
        ]}
      />
      {f === 'waiting' && <p className="hint">These patients don't have today's temperature yet. Visit them after the nurse records it.</p>}
      {list.length ? (
        <ul className="list">
          {list.map(({ p, v }) => (
            <PatientRow
              key={p.id}
              p={p}
              v={v}
              threshold={thr}
              muted={f === 'waiting'}
              onClick={() => openPatient(p.id)}
              sub={
                f === 'discharge'
                  ? `Eligible since ${fmtDate(v.eligibleOn)} · Day ${v.dayOfStay}`
                  : f === 'waiting'
                  ? 'Temperature not taken yet'
                  : `Day ${v.dayOfStay} · ${Math.min(v.streak, 3)}/3 fever-free`
              }
              right={
                f === 'discharge' ? (
                  v.overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone="info">Eligible</Badge>
                ) : f === 'visited' ? (
                  <span className="inline"><StreakDots streak={v.streak} compact /><Badge tone="success" icon={CheckCircle2}>Seen</Badge></span>
                ) : undefined
              }
            />
          ))}
        </ul>
      ) : (
        <Empty icon={f === 'discharge' ? DoorOpen : Stethoscope} title={f === 'ready' ? 'No one is waiting for a visit' : 'Nothing here'}>
          {f === 'ready' && waiting.length ? `${waiting.length} patients still need their temperature taken.` : null}
        </Empty>
      )}
    </div>
  );
}

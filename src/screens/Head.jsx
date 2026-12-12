// Head doctor: quality dashboard (mortality vs 15% benchmark), settings and activity log.
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useStore } from '../store';
import { Badge, Banner, Button, Card, Empty, Progress, useToast } from '../ui';
import { BEDS, BENCHMARK, MIN_CASES, fmtDate, fmtTime, stats } from '../logic';

const pct = (x) => (x === null ? '–' : `${x.toFixed(1)}%`);
const days = (x) => (x === null ? '–' : `${x.toFixed(1)} days`);

function MortalityGauge({ r }) {
  const max = 30;
  const w = r.pct === null ? 0 : Math.min(100, (r.pct / max) * 100);
  const over = r.enough && r.pct > BENCHMARK;
  return (
    <div className="gauge" aria-hidden="true">
      <div className={`gauge-fill ${over ? 'over' : ''}`} style={{ width: `${w}%` }} />
      <div className="gauge-mark" style={{ left: `${(BENCHMARK / max) * 100}%` }}>
        <span>{BENCHMARK}%</span>
      </div>
    </div>
  );
}

function RateCard({ title, r }) {
  const over = r.enough && r.pct > BENCHMARK;
  return (
    <Card className={`kpi ${over ? 'kpi-danger' : ''}`}>
      <span className="kpi-label">{title}</span>
      <strong className="kpi-value">{r.enough ? pct(r.pct) : '–'}</strong>
      {r.enough ? (
        <Badge tone={over ? 'danger' : 'success'}>{over ? `Above ${BENCHMARK}% benchmark` : `Within ${BENCHMARK}% benchmark`}</Badge>
      ) : (
        <Badge tone="neutral">Not enough data ({r.n}/{MIN_CASES} cases)</Badge>
      )}
      <MortalityGauge r={r} />
      <span className="kpi-sub">
        {r.deaths} deaths · {r.cured} cured · {r.n} closed cases · success {r.pct === null ? '–' : pct(100 - r.pct)}
      </span>
    </Card>
  );
}

function WeeklyChart({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.n));
  const W = 340, H = 150, B = 24, T = 20;
  const bw = (W - 20) / weeks.length;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={weeks.map((w) => `Week of ${w.label}: ${w.cured} cured, ${w.deaths} deaths`).join('; ')}>
        {weeks.map((w, i) => {
          const hc = (w.cured / max) * (H - B - T);
          const hd = (w.deaths / max) * (H - B - T);
          const x = 10 + i * bw + bw * 0.2;
          return (
            <g key={i}>
              <rect x={x} y={H - B - hc} width={bw * 0.6} height={hc} className="bar-cured" rx="2" />
              <rect x={x} y={H - B - hc - hd} width={bw * 0.6} height={hd} className="bar-dead" rx="2" />
              <text x={x + bw * 0.3} y={H - 8} className="axis" textAnchor="middle">{w.label}</text>
              {w.n > 0 && <text x={x + bw * 0.3} y={H - B - hc - hd - 4} className="axis" textAnchor="middle">{w.pct.toFixed(0)}%</text>}
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span className="key key-ok" /> Cured <span className="key key-dead" /> Deceased · label = weekly mortality
      </figcaption>
    </figure>
  );
}

export function Dashboard() {
  const { state, act } = useStore();
  const toast = useToast();
  const s = stats(state);
  const [thr, setThr] = useState(state.settings.feverThreshold);
  const alert = s.last30.enough && s.last30.pct > BENCHMARK;
  const saveThr = () => {
    const r = act('setThreshold', { value: thr });
    toast(r.error ? { tone: 'error', message: r.error } : { message: `Fever threshold set to ${thr.toFixed(1)} °C` });
  };
  return (
    <div className="page">
      <h1 className="page-title">Quality dashboard</h1>
      {alert ? (
        <Banner tone="danger" title={`Mortality is ${pct(s.last30.pct)} over the last 30 days, above the ${BENCHMARK}% benchmark`}>
          Review recent deaths and treatment protocols. {s.last30.deaths} of {s.last30.n} closed cases.
        </Banner>
      ) : (
        <Banner tone="success" title={`Success rate ${s.last30.enough ? pct(100 - s.last30.pct) : '–'} (benchmark 85%)`}>
          Last 30 days, based on closed cases only. Patients still in treatment are not counted.
        </Banner>
      )}
      <div className="grid-2">
        <RateCard title="Mortality · last 30 days" r={s.last30} />
        <RateCard title="Mortality · all time" r={s.all} />
      </div>
      <div className="stat-row">
        <div className="stat"><span>Patients in care</span><strong>{s.open}<small>/{BEDS}</small></strong></div>
        <div className="stat"><span>Average stay (cured)</span><strong>{days(s.avgStay)}</strong></div>
        <div className="stat stat-warning"><span>Discharge delay · paper</span><strong>{days(s.delayPaper)}</strong></div>
        <div className="stat stat-success"><span>Discharge delay · app</span><strong>{s.appDischarges ? days(s.delayApp) : '–'}</strong><small className="stat-note">{s.appDischarges} app discharges</small></div>
      </div>
      <div className="grid-2">
        <Card title="Today's process">
          <Progress value={s.tempsToday} max={s.open} label="Temperatures recorded" />
          <Progress value={s.visitsToday} max={s.open} label="Doctor visits done" tone="success" />
        </Card>
        <Card title="Outcomes by week">
          <WeeklyChart weeks={s.weeks} />
        </Card>
      </div>
      <Card title="Settings">
        <label className="field-label" htmlFor="thr">Fever threshold (°C)</label>
        <div className="inline gap">
          <div className="temp-input small">
            <button className="step-btn" onClick={() => setThr(Math.round((thr - 0.1) * 10) / 10)} aria-label="Decrease threshold"><Minus size={18} /></button>
            <input id="thr" value={thr.toFixed(1)} readOnly />
            <button className="step-btn" onClick={() => setThr(Math.round((thr + 0.1) * 10) / 10)} aria-label="Increase threshold"><Plus size={18} /></button>
          </div>
          <Button variant="secondary" onClick={saveThr} disabled={thr === state.settings.feverThreshold}>Save</Button>
        </div>
        <p className="hint">Readings at or above this value count as fever and reset the 3-day count. Allowed: 37.5 to 39.5 °C.</p>
      </Card>
    </div>
  );
}

export function ActivityLog() {
  const { state } = useStore();
  return (
    <div className="page">
      <h1 className="page-title">Activity log</h1>
      <p className="hint">Every change records who did it and when.</p>
      {state.audit.length ? (
        <Card>
          <ul className="audit">
            {state.audit.slice(0, 150).map((a, i) => (
              <li key={i}>
                <span className="audit-time">{fmtDate(a.date)} {fmtTime(a.at)}</span>
                <span>
                  <strong>{a.by}</strong> <span className="muted">({a.role})</span> {a.action}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Empty title="No activity yet" />
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Thermometer, Stethoscope, Users, BedDouble, DoorOpen, UserPlus, BarChart3, History, LogOut, CalendarClock, RotateCcw, Wand2, Download, ShieldCheck, Bell, HeartPulse, Activity, CheckCircle2, ChevronRight } from 'lucide-react';
import { StoreProvider, useStore } from './store';
import { Button, Confirm, Empty, Sheet, ToastProvider, useToast } from './ui';
import { USERS } from './seed';
import { BENCHMARK, ROLES, SESSION_MINUTES, fmtDate, isOpen, patientView, stats } from './logic';
import { NurseRounds, DoctorRounds } from './screens/Rounds';
import { PatientDetail, PatientList } from './screens/Patient';
import { BedBoard, DischargeQueue, AdmitForm } from './screens/Admin';
import { Dashboard, ActivityLog } from './screens/Head';

const ROLE_ICON = { nurse: Thermometer, doctor: Stethoscope, admin: BedDouble, head: BarChart3 };

// Hick's law: 2-4 destinations per role, nothing a role doesn't need.
const NAV = {
  nurse: [
    { key: 'rounds', label: 'Round', icon: Thermometer },
    { key: 'patients', label: 'Patients', icon: Users },
  ],
  doctor: [
    { key: 'rounds', label: 'Rounds', icon: Stethoscope },
    { key: 'patients', label: 'Patients', icon: Users },
  ],
  admin: [
    { key: 'beds', label: 'Beds', icon: BedDouble },
    { key: 'discharges', label: 'Discharges', icon: DoorOpen },
    { key: 'admit', label: 'Admit', icon: UserPlus },
  ],
  head: [
    { key: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { key: 'rounds', label: 'Rounds', icon: Stethoscope },
    { key: 'patients', label: 'Patients', icon: Users },
    { key: 'activity', label: 'Activity', icon: History },
  ],
};

const initialsOf = (name) => name.replace('Dr. ', '').split(' ').map((x) => x[0]).join('').slice(0, 2);

// Illustration for the welcome screen (no stock photos: drawn with shapes and icons).
function HeroArt() {
  return (
    <div className="hero-art" aria-hidden="true">
      <div className="hero-ring">
        <div className="hero-core">
          <Thermometer size={64} strokeWidth={1.6} />
        </div>
      </div>
      <div className="hero-bubble b1"><HeartPulse size={18} /> 36.9 °C</div>
      <div className="hero-bubble b2"><CheckCircle2 size={18} /> 3/3 days</div>
      <div className="hero-bubble b3"><Activity size={18} /> 74 beds</div>
    </div>
  );
}

function Login() {
  const { act } = useStore();
  const [sel, setSel] = useState(null);
  const user = USERS.find((u) => u.id === sel);
  return (
    <main className="welcome">
      <section className="welcome-hero">
        <HeroArt />
      </section>
      <section className="welcome-panel">
        <h1>Hello Care</h1>
        <p className="welcome-sub">FeverTrack keeps every temperature, doctor visit and discharge on time for the quarantine facility.</p>
        <div className="section-head">
          <h2>Choose your role</h2>
          <span className="muted small">Demo sign-in</span>
        </div>
        <div className="role-grid" role="radiogroup" aria-label="Role">
          {USERS.map((u) => {
            const Icon = ROLE_ICON[u.role];
            return (
              <button key={u.id} role="radio" aria-label={`${u.title}, ${u.name}`} aria-checked={sel === u.id} className={`role-tile ${sel === u.id ? 'active' : ''}`} onClick={() => setSel(u.id)} onDoubleClick={() => act('login', { user: u })}>
                <span className="role-tile-icon"><Icon size={22} /></span>
                <strong>{u.title}</strong>
                <small>{u.name}</small>
              </button>
            );
          })}
        </div>
        <p className="role-blurb" aria-live="polite">{user ? user.blurb : 'Pick a role to see that person’s screens.'}</p>
        <Button size="lg" className="full" disabled={!user} onClick={() => act('login', { user })}>
          {user ? `Get Started as ${user.title}` : 'Get Started'}
        </Button>
        <p className="fine"><ShieldCheck size={14} /> Prototype. No password needed; demo data stays on this device.</p>
      </section>
    </main>
  );
}

function useInstallPrompt() {
  const [evt, setEvt] = useState(null);
  useEffect(() => {
    const h = (e) => {
      e.preventDefault();
      setEvt(e);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);
  return evt;
}

// Role-specific to-dos for the bell icon.
function useAlerts(state) {
  return useMemo(() => {
    const role = state.user.role;
    const open = state.patients.filter(isOpen).map((p) => ({ p, v: patientView(p, state) }));
    const list = [];
    const n = (c, one, many) => `${c} ${c === 1 ? one : many}`;
    const needTemp = open.filter((x) => !x.v.todayRec).length;
    const fever = open.filter((x) => x.v.fever).length;
    const eligible = open.filter((x) => x.p.status === 'active' && x.v.eligible);
    const approved = open.filter((x) => x.p.status === 'approved');
    const ready = open.filter((x) => x.v.stage === 'visit').length;
    if (role === 'nurse') {
      if (needTemp) list.push({ tone: 'warning', title: `${n(needTemp, 'temperature', 'temperatures')} still to record`, text: 'Open the round to see who is left.', tab: 'rounds' });
      if (fever) list.push({ tone: 'danger', title: `${n(fever, 'patient has', 'patients have')} a fever today`, text: 'Doctors see them first.', tab: 'patients' });
    }
    if (role === 'doctor' || role === 'head') {
      if (eligible.length) list.push({ tone: eligible.some((x) => x.v.overdue) ? 'danger' : 'info', title: `${n(eligible.length, 'patient', 'patients')} ready for discharge`, text: 'Approve them so admin can free the beds.', tab: 'rounds' });
      if (ready) list.push({ tone: 'warning', title: `${n(ready, 'patient', 'patients')} ready to visit`, text: 'Their temperature is already taken.', tab: 'rounds' });
    }
    if (role === 'admin') {
      if (approved.length) list.push({ tone: approved.some((x) => x.v.overdue) ? 'danger' : 'success', title: `${n(approved.length, 'discharge', 'discharges')} approved`, text: 'Complete them to free beds.', tab: 'discharges' });
      if (open.length >= 74) list.push({ tone: 'warning', title: 'All 74 beds are full', text: 'New admissions are paused.', tab: 'beds' });
    }
    if (role === 'head') {
      const s = stats(state);
      if (s.last30.enough && s.last30.pct > BENCHMARK) list.unshift({ tone: 'danger', title: `Mortality ${s.last30.pct.toFixed(1)}% is above ${BENCHMARK}%`, text: 'Last 30 days. Review on the dashboard.', tab: 'dashboard' });
    }
    return list;
  }, [state]);
}

function Shell() {
  const { state, act } = useStore();
  const toast = useToast();
  const role = state.user.role;
  const nav = NAV[role];
  const [view, setView] = useState({ tab: nav[0].key, patient: null, params: {} });
  const [menu, setMenu] = useState(false);
  const [bell, setBell] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const install = useInstallPrompt();
  const alerts = useAlerts(state);
  const go = (tab, params = {}) => {
    setView({ tab, patient: null, params });
    window.scrollTo(0, 0);
  };
  const openPatient = (id) => {
    setView((v) => ({ ...v, patient: id }));
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // A3: sign out after 15 minutes without activity (shared ward devices).
  useEffect(() => {
    let last = Date.now();
    const bump = () => (last = Date.now());
    const evts = ['pointerdown', 'keydown', 'scroll'];
    evts.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - last > SESSION_MINUTES * 60000) {
        act('logout', { reason: `Signed out after ${SESSION_MINUTES} minutes of inactivity` });
        toast({ tone: 'info', message: `Signed out after ${SESSION_MINUTES} minutes of inactivity.` });
      }
    }, 20000);
    return () => {
      evts.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(timer);
    };
  }, [act, toast]);

  const demo = (type, msg) => {
    const r = act(type);
    setMenu(false);
    toast({ tone: 'info', message: typeof msg === 'function' ? msg(r) : msg });
  };

  let page;
  if (view.patient) page = <PatientDetail id={view.patient} onBack={() => setView((v) => ({ ...v, patient: null }))} />;
  else if (view.tab === 'rounds') page = role === 'nurse' ? <NurseRounds openPatient={openPatient} /> : <DoctorRounds openPatient={openPatient} />;
  else if (view.tab === 'patients') page = <PatientList openPatient={openPatient} />;
  else if (view.tab === 'beds') page = <BedBoard go={go} />;
  else if (view.tab === 'discharges') page = <DischargeQueue />;
  else if (view.tab === 'admit') page = <AdmitForm go={go} presetBed={view.params.bed} key={view.params.bed || 'admit'} />;
  else if (view.tab === 'dashboard') page = <Dashboard />;
  else if (view.tab === 'activity') page = <ActivityLog />;

  const initials = initialsOf(state.user.name);
  const first = state.user.name.split(' ').slice(0, 2).join(' ');
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <aside className="sidebar">
        <div className="brand">
          <img src="/icon.svg" alt="" width="36" height="36" />
          <div>
            <strong>FeverTrack</strong>
            <span>{ROLES[role].label}</span>
          </div>
        </div>
        <nav aria-label="Main">
          {nav.map((n) => (
            <button key={n.key} className={`nav-item ${view.tab === n.key ? 'active' : ''}`} aria-current={view.tab === n.key ? 'page' : undefined} onClick={() => go(n.key)}>
              <n.icon size={20} aria-hidden="true" />
              {n.label}
            </button>
          ))}
        </nav>
        <button className="nav-item nav-bottom" onClick={() => setMenu(true)}>
          <LogOut size={20} aria-hidden="true" /> Account
        </button>
      </aside>
      <div className="main-col">
        <header className="topbar">
          <button className="greet" onClick={() => setMenu(true)} aria-label={`Account menu for ${state.user.name}`}>
            <span className={`avatar avatar-${role}`}>{initials}</span>
            <span className="greet-text">
              <small>Hi,</small>
              <strong>{first}</strong>
            </span>
          </button>
          <span className="date-chip" title="Current day in the demo">
            <CalendarClock size={16} aria-hidden="true" />
            <span>{fmtDate(state.today, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          </span>
          <button className="round-btn bell" onClick={() => setBell(true)} aria-label={`Notifications: ${alerts.length}`}>
            <Bell size={20} />
            {alerts.length > 0 && <span className="bell-dot">{alerts.length}</span>}
          </button>
        </header>
        <main id="main" className="content">{page}</main>
      </div>
      <nav className="bottom-nav" aria-label="Main">
        {nav.map((n) => (
          <button key={n.key} className={view.tab === n.key && !view.patient ? 'active' : ''} aria-current={view.tab === n.key ? 'page' : undefined} onClick={() => go(n.key)}>
            <n.icon size={21} aria-hidden="true" />
            <span>{n.label}</span>
          </button>
        ))}
      </nav>

      <Sheet open={bell} onClose={() => setBell(false)} title="Notifications" size="sm">
        {alerts.length ? (
          <ul className="alert-list">
            {alerts.map((a, i) => (
              <li key={i}>
                <button className={`alert-item tone-${a.tone}`} onClick={() => { setBell(false); go(a.tab); }}>
                  <span className="alert-dot" />
                  <span className="row-main">
                    <span className="row-title">{a.title}</span>
                    <span className="row-sub wrap">{a.text}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty icon={CheckCircle2} title="You're all caught up" />
        )}
      </Sheet>

      <Sheet open={menu} onClose={() => setMenu(false)} title="Account" size="sm">
        <div className="menu-user">
          <span className={`avatar avatar-lg avatar-${role}`}>{initials}</span>
          <div>
            <strong>{state.user.name}</strong>
            <span className="muted">{ROLES[role].label}</span>
          </div>
        </div>
        <h3 className="menu-h">Demo tools</h3>
        <p className="hint">Not part of the real product. They let you simulate days passing.</p>
        <div className="menu-list">
          <button onClick={() => demo('advanceDay', 'Moved to the next day. All patients need a new temperature.')}><CalendarClock size={20} /> Go to next day</button>
          <button onClick={() => demo('fillTemps', (r) => `Auto-filled ${r.count} remaining temperatures for today.`)}><Wand2 size={20} /> Fill remaining temperatures</button>
          <button onClick={() => setAskReset(true)}><RotateCcw size={20} /> Reset demo data</button>
          {install && <button onClick={() => install.prompt()}><Download size={20} /> Install app on this device</button>}
        </div>
        <Button variant="secondary" icon={LogOut} className="full" onClick={() => { setMenu(false); act('logout'); }}>Sign out / switch role</Button>
      </Sheet>
      <Confirm
        open={askReset}
        title="Reset demo data?"
        confirmLabel="Reset"
        tone="danger"
        onCancel={() => setAskReset(false)}
        onConfirm={() => {
          act('reset');
          setAskReset(false);
          setMenu(false);
          go(nav[0].key);
          toast({ tone: 'info', message: 'Demo data reset to the starting state.' });
        }}
      >
        <p>All changes you made (temperatures, visits, admissions, discharges) will be lost.</p>
      </Confirm>
    </div>
  );
}

function Root() {
  const { state } = useStore();
  return state.user ? <Shell key={state.user.id} /> : <Login />;
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <Root />
      </ToastProvider>
    </StoreProvider>
  );
}

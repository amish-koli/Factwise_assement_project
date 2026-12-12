// Shared building blocks: buttons, badges, dialogs, toasts, chart.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Info, XCircle } from 'lucide-react';
import { addDays, diffDays, fmtDate, DAYS_TO_CURE } from './logic';

export function Button({ variant = 'primary', size, icon: Icon, children, className = '', ...rest }) {
  return (
    <button className={`btn btn-${variant} ${size === 'lg' ? 'btn-lg' : ''} ${size === 'sm' ? 'btn-sm' : ''} ${className}`} {...rest}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Badge({ tone = 'neutral', children, icon: Icon }) {
  return (
    <span className={`badge badge-${tone}`}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Banner({ tone = 'info', title, children, action }) {
  const Icon = { info: Info, warning: AlertTriangle, danger: XCircle, success: CheckCircle2 }[tone];
  return (
    <div className={`banner banner-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={20} aria-hidden="true" className="banner-icon" />
      <div className="banner-body">
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Progress({ value, max, label, tone = 'accent' }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="progress-wrap">
      <div className="progress-label">
        <span>{label}</span>
        <strong>
          {value} / {max}
        </strong>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <div className={`progress-fill fill-${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Segmented({ options, value, onChange, label }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <div className="segmented" role="tablist" aria-label={label} ref={ref}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span className="seg-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function StreakDots({ streak, compact }) {
  const n = Math.min(streak, DAYS_TO_CURE);
  return (
    <span className={`streak ${compact ? 'streak-compact' : ''}`} aria-label={`${n} of ${DAYS_TO_CURE} fever-free days`} title={`${n} of ${DAYS_TO_CURE} fever-free days`}>
      {Array.from({ length: DAYS_TO_CURE }, (_, i) => (
        <span key={i} className={`dot ${i < n ? 'on' : ''}`} />
      ))}
    </span>
  );
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      {Icon && <Icon size={32} aria-hidden="true" />}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

// ---------- Dialog (bottom sheet on phones, centred on larger screens)
export function Sheet({ open, onClose, title, children, footer, size }) {
  const id = useId();
  const ref = useRef(null);
  // Callers pass a new onClose on every render. Keep the latest in a ref so typing doesn't re-run
  // the effect below, which would move focus back to the first field after each keystroke.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const el = ref.current;
    const first = el?.querySelector('[data-autofocus]') || el?.querySelector('input, textarea, select, button:not(.sheet-close)');
    first?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll('button, input, textarea, select, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      before?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${size === 'sm' ? 'sheet-sm' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} ref={ref}>
        <header className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn sheet-close" onClick={onClose} aria-label="Close">
            <X size={22} />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Confirm({ open, title, children, confirmLabel, tone = 'primary', onConfirm, onCancel }) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} data-autofocus>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Sheet>
  );
}

// ---------- Toasts (feedback for every action, with Undo where it makes sense)
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const dismiss = useCallback((id) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (t) => {
      const id = Math.random().toString(36).slice(2);
      setItems((x) => [...x.slice(-2), { id, tone: 'success', ...t }]);
      setTimeout(() => dismiss(id), t.action ? 7000 : 4000);
    },
    [dismiss]
  );
  const icons = { success: CheckCircle2, error: XCircle, warning: AlertTriangle, info: Info };
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => {
          const Icon = icons[t.tone];
          return (
            <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
              <Icon size={20} aria-hidden="true" />
              <span>{t.message}</span>
              {t.action && (
                <button
                  className="toast-action"
                  onClick={() => {
                    t.action.onClick();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
              <button className="icon-btn toast-x" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------- Temperature chart (last 10 days, fever line, missing days marked)
export function TempChart({ patient, temps, today, threshold }) {
  const days = [];
  const start = diffDays(today, patient.admittedOn) > 9 ? addDays(today, -9) : patient.admittedOn;
  for (let d = start; diffDays(today, d) >= 0; d = addDays(d, 1)) days.push(d);
  const W = 340, H = 170, L = 34, R = 22, T = 12, B = 30;
  const lo = 35.5, hi = 41;
  const x = (i) => L + (days.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (days.length - 1));
  const y = (v) => T + ((hi - Math.min(hi, Math.max(lo, v))) * (H - T - B)) / (hi - lo);
  const pts = days.map((d, i) => ({ d, i, rec: temps[d] }));
  const segs = [];
  let cur = [];
  pts.forEach((p) => {
    if (p.rec) cur.push(p);
    else {
      if (cur.length) segs.push(cur);
      cur = [];
    }
  });
  if (cur.length) segs.push(cur);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Temperature chart: ${pts.filter((p) => p.rec).map((p) => `${fmtDate(p.d)} ${p.rec.value} degrees`).join(', ')}`}>
        {[36, 37, 38, 39, 40].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 6} y={y(v) + 4} className="axis" textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(threshold)} y2={y(threshold)} className="fever-line" />
        <text x={W - R} y={y(threshold) - 5} className="fever-label" textAnchor="end">
          Fever {threshold.toFixed(1)}°
        </text>
        {segs.map((s, k) => (
          <polyline key={k} points={s.map((p) => `${x(p.i)},${y(p.rec.value)}`).join(' ')} className="line" />
        ))}
        {pts.map((p) =>
          p.rec ? (
            <circle key={p.d} cx={x(p.i)} cy={y(p.rec.value)} r={4.5} className={p.rec.value >= threshold ? 'pt-fever' : 'pt-ok'} />
          ) : (
            <text key={p.d} x={x(p.i)} y={H - B - 6} className="pt-missing" textAnchor="middle">
              ✕
            </text>
          )
        )}
        {pts.map((p) =>
          days.length <= 6 || p.i % 2 === (days.length - 1) % 2 ? (
            <text key={'l' + p.d} x={x(p.i)} y={H - 10} className="axis" textAnchor="middle">
              {p.d === today ? 'Today' : fmtDate(p.d, { day: 'numeric' })}
            </text>
          ) : null
        )}
      </svg>
      <figcaption>
        <span className="key key-ok" /> Normal <span className="key key-fever" /> Fever <span className="key-x">✕</span> Not recorded
      </figcaption>
    </figure>
  );
}

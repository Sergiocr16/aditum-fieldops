/* © 2026 Aditum — Aditum FieldOps — piezas del estándar de Aditum App (DESIGN.md de aditum-jh):
   tarjeta con barra, datos clave/valor, selector segmentado y lista de barras.
   Estilos en styles/aditum-std.css. */
import type { KeyboardEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, Icon } from './ui';
import { fiscalTone } from '../lib/fiscal';

/** Tarjeta con barra de título, contador opcional y acciones a la derecha.
    `flush`: el contenido va pegado a los bordes (tablas, acordeones, `Facts`). */
export function Section({ title, count, sub, actions, flush, children }: {
  title: ReactNode; count?: number; sub?: ReactNode; actions?: ReactNode; flush?: boolean; children: ReactNode;
}) {
  return (
    <section className="ad-sec">
      <div className="ad-sec-bar">
        <div className="ad-sec-titles">
          <h2>{title}{count !== undefined && <span className="ad-count">{count}</span>}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {actions && <div className="ad-sec-actions">{actions}</div>}
      </div>
      {flush ? children : <div className="ad-sec-body">{children}</div>}
    </section>
  );
}

/** Rejilla de datos de solo lectura. Va dentro de una `Section flush`. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="ad-facts">{children}</dl>;
}
/** `wide`: ocupa la fila entera; `long`: solo en teléfono (correos, enlaces). */
export function Fact({ label, value, wide, long }: { label: string; value?: ReactNode; wide?: boolean; long?: boolean }) {
  const empty = value === undefined || value === null || value === '';
  return (
    <div className={'ad-fact' + (wide ? ' ad-fact--wide' : '') + (long ? ' ad-fact--long' : '')}>
      <dt>{label}</dt>
      <dd className={empty ? 'is-empty' : undefined}>{empty ? '—' : value}</dd>
    </div>
  );
}

/** Selector segmentado (filtro de una sola opción). */
export function Segmented<K extends string>({ options, value, onChange, label }: {
  options: { key: NoInfer<K>; label: string; count?: number }[]; value: K; onChange: (k: NoInfer<K>) => void; label: string;
}) {
  return (
    <div className="ad-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.key} type="button" aria-pressed={o.key === value} className={o.key === value ? 'on' : ''} onClick={() => onChange(o.key)}>
          {o.label}
          {!!o.count && <span className="ad-seg-n">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Barras horizontales por categoría, con el valor siempre a la vista. */
export function BarList({ rows, share }: { rows: { key?: string; label: string; value: number; color?: string }[]; share?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  return (
    <ul className="ad-bars">
      {rows.map((r, i) => (
        <li key={r.key || i}>
          <span className="ad-bars-top">
            <span className="truncate">{r.label}</span>
            <b>{r.value}{share && <i> · {Math.round((r.value / total) * 100)}%</i>}</b>
          </span>
          <span className="ad-bars-track"><span style={{ width: `${(r.value / max) * 100}%`, background: r.color || 'var(--navy-800)' }} /></span>
        </li>
      ))}
    </ul>
  );
}

/** Filas de carga con la forma de una lista. */
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return <div className="ad-skel-list" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="ad-skel" />)}</div>;
}

/** Vacío de «ningún resultado con estos filtros», distinto de «todavía no hay nada». */
export function NoMatches({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation();
  return <EmptyState icon="search" title={t('common.noMatches')} action={<Button onClick={onClear}>{t('common.clearFilters')}</Button>} />;
}

/** Props de una fila que abre algo: clic en la fila o Enter con la fila enfocada. */
export const rowOpen = (open: () => void) => ({
  className: 'is-open',
  tabIndex: 0,
  onClick: open,
  onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); },
});

/** Celda principal: azulejo (o avatar) + nombre + dato secundario. */
export function MainCell({ icon, lead, name, meta }: { icon?: string; lead?: ReactNode; name: ReactNode; meta?: ReactNode }) {
  return (
    <td className="ad-td-main">
      <div className="ad-main">
        {lead || <span className="ad-tile" aria-hidden="true"><Icon name={icon || 'file'} size={18} /></span>}
        <span style={{ minWidth: 0 }}>
          <span className="ad-name">{name}</span>
          {meta && <span className="ad-meta">{meta}</span>}
        </span>
      </div>
    </td>
  );
}

/** Celda de acciones de una fila (no dispara el clic de la fila). */
export function RowActs({ children }: { children: ReactNode }) {
  return <td className="ad-td-acts" onClick={(e) => e.stopPropagation()}><div className="ad-acts">{children}</div></td>;
}
export function RowAct({ icon, label, onClick, danger, disabled }: { icon: string; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={'icon-btn ad-act' + (danger ? ' ad-act--danger' : '')} title={label} aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={16} />
    </button>
  );
}

/** Píldora activo / inactivo. */
export function ActivePill({ on, label }: { on: boolean; label: string }) {
  return <span className={'badge sm ' + (on ? 'bg-apro' : 'bg-cerr')}><span className="dot" />{label}</span>;
}
/** Estado electrónico de una factura ante Hacienda. */
export function FiscalPill({ status }: { status?: string }) {
  const { t } = useTranslation();
  const cls = { ok: 'apro', err: 'rech', pending: 'proc', none: 'cerr' }[fiscalTone(status) as string] || 'cerr';
  const label = status ? t('gti.st.' + status, { defaultValue: status }) : t('gti.st.PENDING');
  return <span className={'badge sm bg-' + cls}><span className="dot" />{label}</span>;
}
/** Estado de una conexión configurable (correo saliente, GTI). */
export function ConnPill({ status, label }: { status: string; label: string }) {
  return <span className={'badge sm bg-' + (status === 'verified' ? 'apro' : status === 'error' ? 'rech' : 'cerr')}><span className="dot" />{label}</span>;
}

/** Fila de ajuste: azulejo + texto + control a la derecha. Va dentro de `ul.ad-set`. */
export function SetRow({ icon, lead, title, sub, children }: { icon?: string; lead?: ReactNode; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <li>
      {lead || (icon && <span className="ad-tile" aria-hidden="true"><Icon name={icon} size={18} /></span>)}
      <div className="ad-set-text"><span className="ad-name">{title}</span>{sub && <span className="ad-meta">{sub}</span>}</div>
      {children}
    </li>
  );
}

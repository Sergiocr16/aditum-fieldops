/* © 2026 Aditum — Aditum FieldOps — Reporte de horas trabajadas (fichaje por demanda) */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDocs } from 'firebase/firestore';
import { useTenant } from '../../lib/tenant';
import { PageHeader } from './AdminShell';
import { Input, Select, EmptyState } from '../../components/ui';
import { ListSkeleton, MainCell, Section, Segmented, rowOpen } from '../../components/std';
import { today, minutesBetween, fmtDuration } from '../../lib/time';
import { addDays, fmtDay } from '../../lib/dates';
import type { AppCtx } from '../../lib/ctx';

interface Session { orderId: string; num: string; techId: string; techName: string; date: string; start: string; end: string; min: number; }

export default function HoursReport({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { tcol } = useTenant();
  const [from, setFrom] = useState(addDays(today(), -30));
  const [to, setTo] = useState(today());
  const [fTech, setFTech] = useState('');
  const [groupBy, setGroupBy] = useState<'tech' | 'order'>('tech');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getDocs(tcol('serviceOrders'))
      .then((s) => setOrders(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))))
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  const techName = (id?: string | null) => ctx.db.technicians.find((x) => x.id === id)?.name || '—';

  // Lista plana de sesiones (tramos cerrados) de órdenes por demanda en el rango
  const sessions = useMemo<Session[]>(() => {
    const out: Session[] = [];
    for (const o of orders) {
      if ((o.mode || 'periodico') !== 'demanda') continue;
      for (const v of o.visits || []) {
        if (!v.date || v.date < from || v.date > to) continue;
        const tId = v.techId || o.techId || '—';
        if (fTech && tId !== fTech) continue;
        for (const s of v.segments || []) {
          if (!s.end) continue;
          const min = minutesBetween(s.start, s.end);
          if (!min) continue;
          out.push({ orderId: o.id, num: o.num, techId: tId, techName: v.techName || techName(tId), date: v.date, start: s.start, end: s.end, min });
        }
      }
    }
    return out.sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  }, [orders, from, to, fTech]);

  const totalMin = sessions.reduce((a, s) => a + s.min, 0);

  // Agregación para el gráfico + tarjetas (por técnico o por orden)
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; min: number; children: Map<string, number> }>();
    for (const s of sessions) {
      const key = groupBy === 'tech' ? s.techId : s.orderId;
      const label = groupBy === 'tech' ? s.techName : s.num;
      const childKey = groupBy === 'tech' ? s.num : s.techName;
      const cur = map.get(key) || { key, label, min: 0, children: new Map() };
      cur.min += s.min;
      cur.children.set(childKey, (cur.children.get(childKey) || 0) + s.min);
      map.set(key, cur);
    }
    return [...map.values()].map((g) => ({ ...g, children: [...g.children.entries()].map(([k, m]) => ({ k, m })).sort((a, b) => b.m - a.m) })).sort((a, b) => b.min - a.min);
  }, [sessions, groupBy]);

  const maxMin = Math.max(1, ...groups.map((g) => g.min));

  return (
    <div className="fade-in">
      <PageHeader title={t('hoursReport.title')} />

      <div className="ad-stack">
        <Section
          flush
          title={<>{t('hoursReport.listTitle')}{!loading && sessions.length > 0 && <span className="ad-count">{fmtDuration(totalMin)}</span>}</>}
          sub={t('hoursReport.sub')}
        >
          <div className="ad-toolbar">
            <Segmented
              label={t('hoursReport.groupBy')}
              value={groupBy}
              onChange={setGroupBy}
              options={[{ key: 'tech', label: t('hoursReport.byTech') }, { key: 'order', label: t('hoursReport.byOrder') }]}
            />
            <div className="ad-pick">
              <Select aria-label={t('hoursReport.colTech')} value={fTech} onChange={(e: any) => setFTech(e.target.value)}>
                <option value="">{t('hoursReport.allTechs')}</option>
                {ctx.db.technicians.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </div>
            <div className="ad-range">
              <Input type="date" aria-label={t('serviceOrders.from')} value={from} onChange={(e: any) => setFrom(e.target.value)} />
              <span aria-hidden="true">–</span>
              <Input type="date" aria-label={t('serviceOrders.to')} value={to} onChange={(e: any) => setTo(e.target.value)} />
            </div>
          </div>

          {loading ? (
            <ListSkeleton />
          ) : sessions.length === 0 ? (
            <EmptyState icon="clock" title={t('hoursReport.empty')} sub={t('hoursReport.emptySub')} />
          ) : (
            <div className="ad-sec-body">
              <ul className="ad-hours">
                {groups.map((g) => (
                  <li key={g.key}>
                    <span className="ad-bars-top">
                      {groupBy === 'order'
                        ? <button type="button" className="ad-link" onClick={() => ctx.go('soDetail', { id: g.key })}>{g.label}</button>
                        : <span className="ad-name">{g.label}</span>}
                      <b>{fmtDuration(g.min)}</b>
                    </span>
                    <span className="ad-bars-track"><span style={{ width: `${(g.min / maxMin) * 100}%`, background: 'var(--navy-800)' }} /></span>
                    <div className="ad-pills">
                      {g.children.map((c) => <span key={c.k} className="badge sm ad-pill">{c.k} · {fmtDuration(c.m)}</span>)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>

        {/* Cada tramo lleva a su orden */}
        {!loading && sessions.length > 0 && (
          <Section flush title={t('hoursReport.sessions')} count={sessions.length}>
            <div className="ad-list">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t('hoursReport.colOrder')}</th>
                    <th>{t('hoursReport.colDate')}</th>
                    <th>{t('hoursReport.colTech')}</th>
                    <th>{t('hoursReport.colSpan')}</th>
                    <th className="ad-right">{t('hoursReport.colDuration')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s, i) => (
                    <tr key={i} {...rowOpen(() => ctx.go('soDetail', { id: s.orderId }))}>
                      <MainCell icon="clock" name={<span className="ad-nowrap">{s.num}</span>} />
                      <td className="ad-nowrap" data-label={t('hoursReport.colDate')}>{fmtDay(s.date)}</td>
                      <td data-label={t('hoursReport.colTech')}>{s.techName}</td>
                      <td className="ad-nowrap" data-label={t('hoursReport.colSpan')}>{s.start.slice(11)} → {s.end.slice(11)}</td>
                      <td className="ad-nowrap ad-right" data-label={t('hoursReport.colDuration')}><span className="ad-name">{fmtDuration(s.min)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

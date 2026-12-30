/* © 2026 Aditum — Aditum FieldOps — Service-orders calendar (month view, per technician) */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Select, SOStatusBadge } from '../../components/ui';
import { Fact, Facts, RowAct, Section } from '../../components/std';
import { PageHeader } from './AdminShell';
import { soEquipments, useServiceOrdersRange } from '../../lib/serviceOrders';
import { SO_STATUS } from '../../lib/config';
import { monthMatrix, monthOf, addMonths, monthLabel, weekdayShort, fmtDay } from '../../lib/dates';
import { today } from '../../lib/time';
import type { AppCtx } from '../../lib/ctx';
import type { ServiceOrder } from '../../lib/types';

const DOT: Record<string, string> = {
  pend: 'var(--st-pend-dot)',
  asig: 'var(--st-asig-dot)',
  proc: 'var(--st-proc-dot)',
  revi: 'var(--st-revi-dot)',
  apro: 'var(--st-apro-dot)',
  rech: 'var(--st-rech-dot)',
  cerr: 'var(--st-cerr-dot)',
};

export default function ServiceCalendar({ ctx }: { ctx: AppCtx }) {
  const { t, i18n } = useTranslation();
  const [month, setMonth] = useState(monthOf(today()));
  const [fTech, setFTech] = useState('');
  const weeks = useMemo(() => monthMatrix(month), [month]);
  const from = weeks[0][0];
  const to = weeks[weeks.length - 1][6];
  const { orders } = useServiceOrdersRange(from, to, fTech || undefined);
  const [selected, setSelected] = useState<ServiceOrder | null>(null);
  const [expanded, setExpanded] = useState('');
  const detailRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (selected) detailRef.current?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  const workOf = (o: ServiceOrder) => soEquipments(o)[0]?.equipmentSnapshot?.typeName || o.title || o.num;

  const byDate = useMemo(() => {
    const m = new Map<string, ServiceOrder[]>();
    orders.forEach((o) => {
      if (o.status === 'CANCELADA') return;
      m.set(o.scheduledDate, [...(m.get(o.scheduledDate) || []), o]);
    });
    return m;
  }, [orders]);

  const dows = weekdayShort(i18n.language);

  return (
    <div className="fade-in">
      <PageHeader title={t('calendar.title')} />

      <div className="ad-stack">
        <Section
          flush
          title={monthLabel(month, i18n.language)}
          actions={
            <div className="ad-acts">
              <RowAct icon="chevronLeft" label={t('calendar.prev')} onClick={() => setMonth(addMonths(month, -1))} />
              <Button size="sm" onClick={() => setMonth(monthOf(today()))}>{t('calendar.today')}</Button>
              <RowAct icon="chevronRight" label={t('calendar.next')} onClick={() => setMonth(addMonths(month, 1))} />
            </div>
          }
        >
          <div className="ad-toolbar">
            <div className="ad-pick">
              <Select aria-label={t('serviceOrders.thTech')} value={fTech} onChange={(e: any) => setFTech(e.target.value)}>
                <option value="">{t('serviceOrders.allTechs')}</option>
                {ctx.db.technicians.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </div>
            <div className="ad-cal-legend">
              {(['PROGRAMADA', 'CONFIRMADA', 'EN_PROGRESO', 'PENDIENTE_FACTURAR'] as const).map((s) => (
                <span key={s}><i className="ad-dot" style={{ background: DOT[SO_STATUS[s].cls] }} />{t('soStatus.' + s)}</span>
              ))}
            </div>
          </div>

          <div className="ad-cal">
            {dows.map((d) => <div key={d} className="cal-dow">{d}</div>)}
            {weeks.flat().map((date) => {
              const list = byDate.get(date) || [];
              const open = expanded === date;
              return (
                <div key={date} className={'cal-cell' + (monthOf(date) === month ? '' : ' is-out') + (date === today() ? ' is-today' : '')}>
                  <span className="ad-cal-n">{Number(date.slice(8))}</span>
                  {(open ? list : list.slice(0, 3)).map((o) => (
                    <button key={o.id} type="button" className="cal-ev" aria-pressed={selected?.id === o.id} onClick={() => setSelected(o)} title={`${o.num} · ${o.client?.name} · ${t('soStatus.' + o.status)}`}>
                      <i className="ad-dot" style={{ background: DOT[SO_STATUS[o.status]?.cls || 'pend'] }} />
                      <span className="cal-ev-time">{o.scheduledTime}</span>
                      <span className="cal-ev-label">{workOf(o)}</span>
                    </button>
                  ))}
                  {list.length > 3 && (
                    <button type="button" className="ad-cal-more" onClick={() => setExpanded(open ? '' : date)}>{open ? t('calendar.less') : t('calendar.more', { n: list.length - 3 })}</button>
                  )}
                </div>
              );
            })}
          </div>
        </Section>

        {selected && (
          <div ref={detailRef}>
            <Section
              flush
              title={<>{selected.num}<SOStatusBadge status={selected.status} /></>}
              actions={
                <>
                  <Button onClick={() => setSelected(null)}>{t('common.close')}</Button>
                  <Button variant="primary" icon="external" onClick={() => ctx.go('soDetail', { id: selected.id })}>{t('calendar.openOrder')}</Button>
                </>
              }
            >
              <Facts>
                <Fact label={t('serviceOrders.thWork')} value={workOf(selected)} />
                <Fact label={t('serviceOrders.thClient')} value={selected.client?.name} />
                <Fact label={t('serviceOrders.thDate')} value={`${fmtDay(selected.scheduledDate)} ${selected.scheduledTime || ''}`.trim()} />
                <Fact label={t('serviceOrders.thTech')} value={ctx.db.technicians.find((x) => x.id === selected.techId)?.name || t('common.unassigned')} />
              </Facts>
            </Section>
          </div>
        )}
      </div>
    </div>
  );
}

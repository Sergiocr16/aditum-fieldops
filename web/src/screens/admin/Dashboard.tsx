/* © 2026 Aditum — Aditum FieldOps — Admin dashboard */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Button, EmptyState, SOStatusBadge } from '../../components/ui';
import { Section, Segmented, BarList } from '../../components/std';
import { PageHeader } from './AdminShell';
import { SO_ACTIVE_STATUSES } from '../../lib/config';
import { useServiceOrdersRange, useBillingOrders } from '../../lib/serviceOrders';
import { useContracts } from '../../lib/contracts';
import { useInventory } from '../../lib/inventory';
import { addDays, fmtDay, monthOf } from '../../lib/dates';
import { today } from '../../lib/time';
import { CorrectiveModal } from './ServiceOrders';
import { canSeeModule } from '../../lib/modules';
import { useAuth } from '../../lib/auth';
import { useTenant } from '../../lib/tenant';
import { ChartCard, ChartEmpty, StackedBars, TrendChart, Sparkline } from '../../components/charts';
import * as A from '../../lib/analytics';
import { PERIODS, type PeriodKey } from '../../lib/analytics';
import { formatDate } from '../../lib/time';
import type { AppCtx } from '../../lib/ctx';
import type { ServiceOrder } from '../../lib/types';

/** Azul de marca + ocre: se distinguen también con daltonismo. */
const DATA = '#002A42', COMPARE = '#b8862e';

/** Indicador. `tone`: verde si cumple la meta, rojo si pide atención. */
function Kpi({ label, value, tone, spark, onClick }: {
  label: string; value: string | number; tone?: 'good' | 'alert'; spark?: { value: number }[]; onClick?: () => void;
}) {
  const body = (
    <>
      <span className="ad-kpi-label">{label}</span>
      <span className="ad-kpi-row">
        <span className={'ad-kpi-val' + (tone ? ' ad-kpi-val--' + tone : '')}>{value}</span>
        {spark && spark.length > 1 && <span style={{ width: 84 }}><Sparkline data={spark} color={DATA} height={30} /></span>}
        {onClick && <Icon name="chevronRight" size={18} />}
      </span>
    </>
  );
  return onClick ? <button type="button" className="ad-kpi" onClick={onClick}>{body}</button> : <div className="ad-kpi">{body}</div>;
}

export default function AdminDashboard({ ctx }: { ctx: AppCtx }) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { tenant } = useTenant();
  // El dashboard refleja módulos de la empresa (features) + lo visible del usuario.
  const sees = (m: string) => canSeeModule(m, user?.roles, user?.modules, tenant?.features);
  const showMaintenance = sees('serviceOrders') || sees('contracts') || sees('equipment') || sees('calendar');
  const showBilling = sees('billing');

  /* ---- mantenimiento: un solo rango cubre KPIs, próximas visitas y alertas ---- */
  const d = today();
  const range = useMemo(() => ({ from: addDays(d, -30), to: addDays(d, 7) }), [d]);
  const { orders } = useServiceOrdersRange(range.from, range.to);
  const { items: pendingBilling } = useBillingOrders('pendiente');
  const { items: invoicedBilling } = useBillingOrders('facturado');
  const { contracts } = useContracts();
  const inv = useInventory();

  /* ---- analítica: ventana más amplia para tendencias (según período) ---- */
  const lang = i18n.language;
  const [period, setPeriod] = useState<PeriodKey>('90d');
  const P = PERIODS.find((p) => p.key === period)!;
  const analyticsRange = useMemo(() => ({ from: addDays(d, -P.days), to: addDays(d, 7) }), [d, P.days]);
  const { orders: anOrders } = useServiceOrdersRange(analyticsRange.from, analyticsRange.to);
  // gráficos de mantenimiento
  const chSoStatus = useMemo(() => A.soByStatus(anOrders), [anOrders]);
  const chPrevCorr = useMemo(() => A.preventiveVsCorrectiveByMonth(anOrders, P.months, d, lang), [anOrders, P.months, d, lang]);
  const chCompliance = useMemo(() => A.complianceByMonth(anOrders, P.months, d, lang), [anOrders, P.months, d, lang]);
  const chSoType = useMemo(() => A.soByEquipmentType(anOrders), [anOrders]);
  const chSoTech = useMemo(() => A.soByTech(anOrders, ctx.db.technicians), [anOrders, ctx.db.technicians]);
  const kPrevRate = useMemo(() => A.preventiveRate(anOrders), [anOrders]);
  const sparkSoDone = useMemo(() => A.soDoneByWeek(anOrders, P.weeks, d), [anOrders, P.weeks, d]);

  // facturación
  const chBilling = useMemo(() => A.billingByMonth(pendingBilling, invoicedBilling, P.months, d, lang), [pendingBilling, invoicedBilling, P.months, d, lang]);
  const facturadoMes = useMemo(() => invoicedBilling.filter((i) => monthOf(i.invoicedAt || i.serviceDate) === monthOf(d)).length, [invoicedBilling, d]);
  const [correctiveOpen, setCorrectiveOpen] = useState(false);

  const isActive = (o: ServiceOrder) => SO_ACTIVE_STATUSES.includes(o.status);
  const kpi = useMemo(() => {
    const week = addDays(d, 7);
    const month = monthOf(d);
    const monthOrders = orders.filter((o) => monthOf(o.scheduledDate) === month && o.status !== 'CANCELADA');
    const monthDone = monthOrders.filter((o) => ['SERVICIO_TERMINADO', 'PENDIENTE_FACTURAR', 'FACTURADA'].includes(o.status));
    return {
      hoy: orders.filter((o) => isActive(o) && o.scheduledDate === d).length,
      semana: orders.filter((o) => isActive(o) && o.scheduledDate > d && o.scheduledDate <= week).length,
      vencidas: orders.filter((o) => isActive(o) && o.status !== 'EN_PROGRESO' && o.scheduledDate < d).length,
      sinConfirmar: orders.filter((o) => o.status === 'NOTIFICADA' && o.scheduledDate <= addDays(d, 3)).length,
      cumplimiento: monthOrders.length ? Math.round((monthDone.length / monthOrders.length) * 100) : null,
    };
  }, [orders, d]);

  const upcoming = useMemo(
    () => orders.filter((o) => isActive(o) && o.scheduledDate >= d).slice(0, 6),
    [orders, d]
  );

  const alerts = useMemo(() => {
    const out: { icon: string; text: string; sub: string; tone: 'rech' | 'proc'; go: () => void }[] = [];
    // mediciones fuera de rango en servicios recientes
    orders
      .filter((o) => ['SERVICIO_TERMINADO', 'PENDIENTE_FACTURAR', 'FACTURADA'].includes(o.status))
      .forEach((o) => {
        ((o.checklist || []) as any[]).filter((it) => it.alert).forEach((it: any) => {
          out.push({
            icon: 'alert',
            text: `${it.label}: ${it.answer ?? '—'} ${it.unit || ''}`.trim(),
            sub: `${o.equipmentSnapshot?.typeName || ''} · ${o.equipmentSnapshot?.serial || ''} · ${o.num}`,
            tone: 'rech',
            go: () => ctx.go('soDetail', { id: o.id }),
          });
        });
      });
    // inventario bajo mínimo
    inv.items
      .filter((i) => (i.minQty || 0) > 0 && (i.quantity || 0) <= i.minQty)
      .forEach((i) => {
        out.push({ icon: 'box', text: t('dashboard.lowStock', { name: i.name }), sub: t('dashboard.lowStockSub', { q: i.quantity, min: i.minQty }), tone: 'proc', go: () => ctx.go('inventory') });
      });
    // contratos por vencer (< 60 días)
    contracts
      .filter((x) => x.active && x.endDate && x.endDate >= d && x.endDate <= addDays(d, 60))
      .forEach((x) => {
        out.push({ icon: 'file', text: t('dashboard.contractExpiring', { num: x.num, client: x.clientName }), sub: t('dashboard.contractExpiringSub', { date: fmtDay(x.endDate) }), tone: 'proc', go: () => ctx.go('contractDetail', { id: x.id }) });
      });
    return out.slice(0, 8);
  }, [orders, inv.items, contracts, d]);

  const techName = (id: string | null) => ctx.db.technicians.find((x) => x.id === id)?.name?.split(' ')[0] || '—';

  const greeting = ctx.admin.name?.split(' ')[0] || '';

  return (
    <div className="ad-dash fade-in">
      <PageHeader
        title={t('dashboard.greeting') + (greeting ? ', ' + greeting : '')}
        sub={formatDate(d, lang)}
        action={(showMaintenance || showBilling) && (
          <>
            <Segmented<PeriodKey> label={t('dashboard.charts.period')} value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ key: p.key, label: t('dashboard.charts.period_' + p.key) }))} />
            {showMaintenance && <Button variant="primary" icon="wrench" onClick={() => setCorrectiveOpen(true)}>{t('serviceOrders.newCorrective')}</Button>}
          </>
        )}
      />

      {/* ---------- mantenimiento ---------- */}
      {showMaintenance && (
        <section className="ad-dash-sec">
          <div className="ad-group-head">
            <h2>{t('dashboard.maintenanceTitle')}</h2>
            <span>{t('dashboard.charts.preventiveRate')}: <b>{kPrevRate === null ? '—' : kPrevRate + '%'}</b></span>
          </div>
          <div className="ad-kpis">
            <Kpi label={t('dashboard.monthCompliance')} value={kpi.cumplimiento === null ? '—' : kpi.cumplimiento + '%'} tone={kpi.cumplimiento !== null && kpi.cumplimiento >= 80 ? 'good' : undefined} spark={sparkSoDone} />
            <Kpi label={t('dashboard.visitsToday')} value={kpi.hoy} />
            <Kpi label={t('dashboard.visitsWeek')} value={kpi.semana} />
            <Kpi label={t('dashboard.overdue')} value={kpi.vencidas} tone={kpi.vencidas ? 'alert' : undefined} />
            <Kpi label={t('dashboard.unconfirmed')} value={kpi.sinConfirmar} tone={kpi.sinConfirmar ? 'alert' : undefined} />
          </div>

          <div className="bento">
            <div className={alerts.length ? 'col-8' : 'col-12'}>
              <Section flush title={t('dashboard.upcomingVisits')} actions={<Button size="sm" iconRight="chevronRight" onClick={() => ctx.go('calendar')}>{t('dashboard.viewCalendar')}</Button>}>
                {upcoming.length === 0 ? (
                  <EmptyState icon="calendar" title={t('dashboard.noUpcoming')} />
                ) : (
                  <ul className="ad-rows">
                    {upcoming.map((o) => (
                      <li key={o.id}>
                        <button type="button" onClick={() => ctx.go('soDetail', { id: o.id })}>
                          <span className="ad-day">
                            <b>{o.scheduledDate === d ? t('dashboard.todayShort') : fmtDay(o.scheduledDate).slice(0, 5)}</b>
                            <span className="ad-meta">{o.scheduledTime}</span>
                          </span>
                          <span className="ad-rows-text">
                            <span className="ad-name truncate">{o.equipmentSnapshot?.typeName || o.title || o.num}</span>
                            <span className="ad-meta truncate">{[o.client?.name, techName(o.techId)].filter(Boolean).join(' · ')}</span>
                          </span>
                          <SOStatusBadge status={o.status} size="sm" />
                          <Icon name="chevronRight" size={16} className="ad-hide-phone" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>

            {alerts.length > 0 && (
              <div className="col-4">
                <Section flush title={t('dashboard.alerts')} count={alerts.length}>
                  <ul className="ad-rows">
                    {alerts.map((a, i) => (
                      <li key={i}>
                        <button type="button" onClick={a.go}>
                          <span className={'ad-tile ' + (a.tone === 'rech' ? 'ad-tile--alert' : 'ad-tile--warn')} aria-hidden="true"><Icon name={a.icon} size={17} /></span>
                          <span className="ad-rows-text">
                            <span className="ad-name">{a.text}</span>
                            <span className="ad-meta">{a.sub}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Section>
              </div>
            )}
          </div>

          <div className="bento">
            <div className="col-4">
              <ChartCard title={t('dashboard.charts.soStatus')} height="auto">
                {chSoStatus.length ? <BarList share rows={chSoStatus.map((x) => ({ ...x, label: t('soStatus.' + x.key) }))} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
            <div className="col-8">
              <ChartCard title={t('dashboard.charts.compliance')} sub={t('dashboard.charts.byMonth')} height={250}>
                {anOrders.length ? <TrendChart data={chCompliance} kind="line" suffix="%" series={[{ key: 'cumplimiento', label: t('dashboard.monthCompliance'), color: DATA }]} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
            <div className="col-4">
              <ChartCard title={t('dashboard.charts.prevCorr')} sub={t('dashboard.charts.byMonth')} height={210}>
                {anOrders.length ? <StackedBars data={chPrevCorr} series={[{ key: 'preventivo', label: t('serviceOrders.type_preventivo'), color: DATA }, { key: 'correctivo', label: t('serviceOrders.type_correctivo'), color: COMPARE }]} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
            <div className="col-4">
              <ChartCard title={t('dashboard.charts.soByType')} height="auto">
                {chSoType.length ? <BarList rows={chSoType.map((x) => ({ label: x.label, value: x.value }))} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
            <div className="col-4">
              <ChartCard title={t('dashboard.charts.soByTech')} height="auto">
                {chSoTech.length ? <BarList rows={chSoTech.map((x) => ({ label: x.label, value: x.value }))} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
          </div>
        </section>
      )}

      {/* ---------- facturación (sección propia: facturación-only la ve) ---------- */}
      {showBilling && (
        <section className="ad-dash-sec">
          <div className="ad-group-head"><h2>{t('billing.nav')}</h2></div>
          <div className="bento">
            <div className="col-4">
              <div className="ad-stack">
                <Kpi label={t('dashboard.pendingBilling')} value={pendingBilling.length} onClick={() => ctx.go('billing')} />
                <Kpi label={t('dashboard.charts.invoicedMonth')} value={facturadoMes} />
              </div>
            </div>
            <div className="col-8">
              <ChartCard title={t('dashboard.charts.billing')} sub={chBilling.useAmount ? t('dashboard.charts.amount') : t('dashboard.charts.count')} height={220}>
                {(pendingBilling.length || invoicedBilling.length) ? <StackedBars data={chBilling.data} series={[{ key: 'facturado', label: t('billing.facturado'), color: DATA }, { key: 'pendiente', label: t('billing.pendiente'), color: COMPARE }]} /> : <ChartEmpty label={t('dashboard.charts.empty')} />}
              </ChartCard>
            </div>
          </div>
        </section>
      )}

      <CorrectiveModal open={correctiveOpen} onClose={() => setCorrectiveOpen(false)} ctx={ctx} onCreated={(id) => ctx.go('soDetail', { id })} />
    </div>
  );
}

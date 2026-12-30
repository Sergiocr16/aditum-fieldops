/* © 2026 Aditum — Aditum FieldOps — Hub de configuración de facturación electrónica (mini-dashboard) */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onSnapshot } from 'firebase/firestore';
import { useTenant } from '../../lib/tenant';
import { useClients } from '../../lib/clients';
import { useChargeTypes } from '../../lib/chargeTypes';
import { Icon, Button } from '../../components/ui';
import { Section } from '../../components/std';
import { PageHeader } from './AdminShell';
import type { AppCtx } from '../../lib/ctx';

type Conn = 'unset' | 'disabled' | 'verified' | 'error';

function Kpi({ label, value, sub, onClick }: { label: string; value: number; sub?: string; onClick: () => void }) {
  return (
    <button type="button" className="ad-kpi" onClick={onClick}>
      <span className="ad-kpi-label">{label}</span>
      <span className="ad-kpi-row"><span className="ad-kpi-val">{value}</span>{sub && <span>{sub}</span>}</span>
    </button>
  );
}

export default function FiscalHub({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { tdoc } = useTenant();
  const clients = useClients();
  const chargeTypes = useChargeTypes();
  const [status, setStatus] = useState<'unset' | 'verified' | 'error'>('unset');
  const [enabled, setEnabled] = useState(false);
  const [hasCreds, setHasCreds] = useState(false);

  useEffect(() => {
    return onSnapshot(tdoc('settings', 'gti'), (snap) => {
      const d = snap.exists() ? (snap.data() as any) : null;
      setStatus(d?.status || 'unset');
      setEnabled(!!d?.enabled);
      setHasCreds(!!(d && d.accountNumber && d.passCiphertext));
    }, () => {});
  }, []);

  const conn: Conn = !hasCreds ? 'unset' : !enabled ? 'disabled' : status === 'verified' ? 'verified' : status === 'error' ? 'error' : 'disabled';
  const look = {
    unset: { icon: 'settings', bg: undefined, fg: undefined },
    disabled: { icon: 'clock', bg: 'var(--st-proc-bg)', fg: 'var(--st-proc-fg)' },
    verified: { icon: 'checkCircle', bg: 'var(--st-apro-bg)', fg: 'var(--st-apro-fg)' },
    error: { icon: 'xCircle', bg: 'var(--st-rech-bg)', fg: 'var(--st-rech-fg)' },
  }[conn];
  const bannerTitle = { unset: t('gti.hubUnsetTitle'), disabled: t('gti.hubDisabledTitle'), verified: t('gti.hubConfiguredTitle'), error: t('gti.hubErrorTitle') }[conn];
  const bannerSub = { unset: t('gti.hubUnsetSub'), disabled: t('gti.hubDisabledSub'), verified: t('gti.hubConfiguredSub'), error: t('gti.hubErrorSub') }[conn];
  const connWord = { unset: t('gti.connUnset'), disabled: t('gti.connDisabled'), verified: t('gti.connVerified'), error: t('gti.connError') }[conn];
  const ctaLabel = conn === 'unset' ? t('gti.configure') : conn === 'error' ? t('gti.review') : t('gti.editConn');

  const gravados = chargeTypes.items.filter((c) => c.emitIva !== false).length;

  const ready = conn === 'verified';

  return (
    <div className="fade-in">
      <PageHeader title={t('gti.nav')} />

      <div className="ad-stack">
        <Section
          flush
          title={t('gti.hubState')}
          actions={
            <>
              <Button icon="receipt" onClick={() => ctx.go('billing')}>{t('billing.nav')}</Button>
              {ready && <Button icon="settings" onClick={() => ctx.go('gtiSettings')}>{ctaLabel}</Button>}
              <Button variant={ready ? 'primary' : 'ghost'} icon="plus" onClick={() => ctx.go('invoiceNew')}>{t('billing.newInvoice')}</Button>
              {!ready && <Button variant="primary" icon="settings" onClick={() => ctx.go('gtiSettings')}>{ctaLabel}</Button>}
            </>
          }
        >
          <div className="ad-profile">
            <span className="ad-profile-ico" aria-hidden="true" style={{ background: look.bg, color: look.fg }}><Icon name={look.icon} size={32} /></span>
            <div style={{ minWidth: 0 }}>
              <h3>{bannerTitle}</h3>
              <div className="ad-profile-meta">{bannerSub}</div>
              <div className="ad-pills"><span className="badge ad-pill">{t('gti.kpiConnection')}: {connWord}</span></div>
            </div>
          </div>
        </Section>

        <div className="ad-kpis">
          <Kpi label={t('gti.kpiChargeTypes')} value={chargeTypes.items.length} sub={t('gti.kpiGravados', { n: gravados })} onClick={() => ctx.go('chargeTypes')} />
          <Kpi label={t('gti.kpiClients')} value={clients.items.length} onClick={() => ctx.go('clients')} />
        </div>
      </div>
    </div>
  );
}

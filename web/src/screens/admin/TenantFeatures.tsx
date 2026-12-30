/* © 2026 Aditum — Aditum FieldOps — Módulos que usa la empresa (features del tenant) */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useTenant } from '../../lib/tenant';
import { TENANT_FEATURES, type TenantFeature } from '../../lib/modules';
import { Toggle, toast } from '../../components/ui';
import { Section, SetRow } from '../../components/std';

const FEATURE_ICON: Record<TenantFeature, string> = { maintenance: 'wrench', inventory: 'box', wiki: 'book', fiscal: 'receipt' };

export default function TenantFeatures() {
  const { t } = useTranslation();
  const { tenant, tid } = useTenant();
  const [busy, setBusy] = useState<string | null>(null);

  // Ausente = todas activas (legacy).
  const enabled = (f: TenantFeature) => !tenant?.features || tenant.features.includes(f);

  const toggle = async (f: TenantFeature) => {
    if (!tid) return;
    const current = tenant?.features ? [...tenant.features] : [...TENANT_FEATURES];
    const next = current.includes(f) ? current.filter((x) => x !== f) : [...current, f];
    if (next.length === 0) {
      toast(t('tenantFeatures.atLeastOne'), 'error');
      return;
    }
    setBusy(f);
    try {
      await httpsCallable(functions, 'updateTenant')({ tenantId: tid, features: next });
      toast(t('common.saved'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(null);
    }
  };

  const toggleAvail = async () => {
    if (!tid) return;
    setBusy('avail');
    try {
      await httpsCallable(functions, 'updateTenant')({ tenantId: tid, techEditAvailability: !(tenant?.techEditAvailability === true) });
      toast(t('common.saved'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title={t('tenantFeatures.title')}>
      <p className="ad-intro">{t('tenantFeatures.intro')}</p>
      <ul className="ad-set">
        {TENANT_FEATURES.map((f) => (
          <SetRow key={f} icon={FEATURE_ICON[f]} title={t('tenantFeatures.f_' + f)} sub={t('tenantFeatures.f_' + f + '_sub')}>
            <Toggle label={t('tenantFeatures.f_' + f)} on={enabled(f)} onClick={() => busy ? null : toggle(f)} />
          </SetRow>
        ))}
        {/* Permiso: ¿el técnico edita su propia disponibilidad? */}
        {enabled('maintenance') && (
          <SetRow icon="clock" title={t('tenantFeatures.techAvail')} sub={t('tenantFeatures.techAvailSub')}>
            <Toggle label={t('tenantFeatures.techAvail')} on={tenant?.techEditAvailability === true} onClick={() => busy ? null : toggleAvail()} />
          </SetRow>
        )}
      </ul>
      <p className="ad-foot-note">{t('tenantFeatures.note')}</p>
    </Section>
  );
}

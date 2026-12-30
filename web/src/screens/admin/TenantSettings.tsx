/* © 2026 Aditum — Aditum FieldOps — Tenant settings (SMTP + branding) for the tenant admin */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useTenant } from '../../lib/tenant';
import { Button, Field, Input, toast } from '../../components/ui';
import { ConnPill, Section, Segmented } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import AdminModules from './AdminModules';
import TenantFeatures from './TenantFeatures';
import BrandingSettings from './BrandingSettings';
import type { AppCtx } from '../../lib/ctx';

interface SmtpMeta {
  user?: string;
  fromName?: string;
  fromAddr?: string;
  passCiphertext?: string;
  lastTestAt?: string | null;
  lastError?: string | null;
}

export default function TenantSettings({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { tenant, tid, tdoc } = useTenant();
  const [meta, setMeta] = useState<SmtpMeta | null>(null);
  const [langBusy, setLangBusy] = useState(false);
  const curLang = tenant?.language || 'es';

  const setTenantLang = async (lang: 'es' | 'en') => {
    if (!tid || lang === curLang) return;
    setLangBusy(true);
    try {
      await httpsCallable(functions, 'updateTenant')({ tenantId: tid, language: lang });
      toast(t('common.saved'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setLangBusy(false);
    }
  };
  const [user, setUser] = useState('');
  const [fromName, setFromName] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testTo, setTestTo] = useState('');

  useEffect(() => {
    return onSnapshot(tdoc('settings', 'smtp'), (snap) => {
      const d = snap.exists() ? (snap.data() as SmtpMeta) : null;
      setMeta(d);
      if (d) {
        setUser((u) => u || d.user || '');
        setFromName((f) => f || d.fromName || '');
      }
    }, () => {});
  }, []);

  const hasPass = !!meta?.passCiphertext;

  const save = async () => {
    if (!user.trim()) {
      toast(t('tenantSettings.userRequired'), 'error');
      return;
    }
    if (!hasPass && !password.trim()) {
      toast(t('tenantSettings.passRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      await httpsCallable(functions, 'saveSmtpConfig')({ user: user.trim(), fromName: fromName.trim(), password: password.trim() || undefined });
      setPassword('');
      toast(t('common.saved'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      await httpsCallable(functions, 'testSmtpConfig')({ to: testTo.trim() || undefined });
      toast(t('tenantSettings.testOk'), 'success');
    } catch (e: any) {
      toast(e?.message || t('tenantSettings.testErr'), 'error');
    } finally {
      setTesting(false);
    }
  };

  const status = tenant?.smtpStatus || 'unset';

  return (
    <div className="fade-in">
      <PageHeader title={t('tenantSettings.title')} />

      <div className="ad-stack">
        <Section title={t('tenantSettings.langSection')}>
          <p className="ad-intro">{t('tenantSettings.langIntro')}</p>
          <Segmented
            label={t('tenantSettings.langSection')}
            value={curLang}
            onChange={(l) => { if (!langBusy) setTenantLang(l); }}
            options={[{ key: 'es', label: 'Español' }, { key: 'en', label: 'English' }]}
          />
        </Section>

        {tenant?.whiteLabel === true && <BrandingSettings />}

        <TenantFeatures />

        <Section title={t('tenantSettings.smtpSection')} actions={<ConnPill status={status} label={t('tenantSettings.status_' + status)} />}>
          <p className="ad-intro">{t('tenantSettings.smtpIntro')}</p>
          <div className="form-grid">
            <Field label={t('tenantSettings.fUser')} required hint={t('tenantSettings.fUserHint')}>
              <Input type="email" placeholder="service@cliente.com" value={user} onChange={(e: any) => setUser(e.target.value)} />
            </Field>
            <Field label={t('tenantSettings.fFromName')} hint={t('tenantSettings.fFromNameHint')}>
              <Input placeholder={tenant?.branding?.appName || 'Aditum Service'} value={fromName} onChange={(e: any) => setFromName(e.target.value)} />
            </Field>
            <div className="ad-form-wide">
              <Field label={t('tenantSettings.fPass')} required={!hasPass} hint={hasPass ? t('tenantSettings.fPassKeep') : t('tenantSettings.fPassHint')}>
                <Input type="password" placeholder={hasPass ? '••••••••••••••••' : 'abcd efgh ijkl mnop'} value={password} onChange={(e: any) => setPassword(e.target.value)} autoComplete="new-password" />
              </Field>
            </div>
          </div>
          {meta?.lastError && <div className="ad-alert">{t('tenantSettings.lastError')}: {meta.lastError}</div>}
          <div className="ad-foot">
            <Button variant="primary" onClick={save} disabled={saving}>{saving ? '…' : t('common.save')}</Button>
          </div>
        </Section>

        <Section title={t('tenantSettings.testSection')}>
          <p className="ad-intro">{t('tenantSettings.testIntro')}</p>
          <div className="ad-inline">
            <div className="ad-grow">
              <Input type="email" aria-label={t('tenantSettings.testSection')} placeholder={ctx.admin.email} value={testTo} onChange={(e: any) => setTestTo(e.target.value)} />
            </div>
            <Button className="btn btn-ghost ad-soft" icon="send" onClick={test} disabled={testing}>{testing ? '…' : t('tenantSettings.sendTest')}</Button>
          </div>
          {meta?.lastTestAt && <p className="ad-foot-note">{t('tenantSettings.lastTest')}: {fmtDay(meta.lastTestAt)}</p>}
        </Section>

        <AdminModules />
      </div>
    </div>
  );
}

/* © 2026 Aditum — Aditum FieldOps — Configuración de facturación electrónica (GTI) */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onSnapshot } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useTenant } from '../../lib/tenant';
import { Button, Field, Input, Select, Toggle, SearchSelect, toast } from '../../components/ui';
import { ConnPill, Section, SetRow } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { FISCAL_CURRENCIES } from '../../lib/fiscal';
import { useActivity } from '../../lib/fiscalCatalogs';
import type { AppCtx } from '../../lib/ctx';

interface GtiMeta {
  accountNumber?: string;
  username?: string;
  activityCode?: string;
  terminal?: number;
  defaultCurrency?: 'CRC' | 'USD';
  environment?: 'sandbox' | 'production';
  enabled?: boolean;
  passCiphertext?: string;
  status?: 'unset' | 'verified' | 'error';
  lastTestAt?: string | null;
  lastError?: string | null;
}

// La clave viaja en query string: GTI no admite estos caracteres.
const PASS_BAD = /[#?&%/]/;

export default function GtiSettings({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { tdoc } = useTenant();
  const activity = useActivity();
  const [meta, setMeta] = useState<GtiMeta | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [username, setUsername] = useState('');
  const [activityCode, setActivityCode] = useState('');
  const [terminal, setTerminal] = useState('1');
  const [defaultCurrency, setDefaultCurrency] = useState<'CRC' | 'USD'>('CRC');
  const [environment, setEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [enabled, setEnabled] = useState(false);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    return onSnapshot(tdoc('settings', 'gti'), (snap) => {
      const d = snap.exists() ? (snap.data() as GtiMeta) : null;
      setMeta(d);
      if (d) {
        setAccountNumber((v) => v || d.accountNumber || '');
        setUsername((v) => v || d.username || '');
        setActivityCode((v) => v || d.activityCode || '');
        setTerminal((v) => (v && v !== '1' ? v : String(d.terminal || 1)));
        setDefaultCurrency(d.defaultCurrency || 'CRC');
        setEnvironment(d.environment || 'sandbox');
        setEnabled(!!d.enabled);
      }
    }, () => {});
  }, []);

  const hasPass = !!meta?.passCiphertext;
  const status = meta?.status || 'unset';

  const save = async () => {
    if (!accountNumber.trim()) return toast(t('gti.requiredAccount'), 'error');
    if (!username.trim()) return toast(t('gti.requiredUser'), 'error');
    if (!hasPass && !password.trim()) return toast(t('gti.requiredPass'), 'error');
    if (password && PASS_BAD.test(password)) return toast(t('gti.passBadChars'), 'error');
    setSaving(true);
    try {
      await httpsCallable(functions, 'saveGtiConfig')({
        accountNumber: accountNumber.trim(),
        username: username.trim(),
        activityCode: activityCode.trim(),
        terminal: Number(terminal) || 1,
        defaultCurrency,
        environment,
        enabled,
        password: password.trim() || undefined,
      });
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
      await httpsCallable(functions, 'testGtiConfig')({});
      toast(t('gti.testOk'), 'success');
    } catch (e: any) {
      toast(e?.message || t('gti.testErr'), 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fade-in">
      <PageHeader title={t('gti.title')} />

      <Section title={t('gti.credsSection')} actions={<ConnPill status={status} label={t('gti.status_' + status)} />}>
        <p className="ad-intro">{t('gti.intro')}</p>
        <div className="form-grid">
          <Field label={t('gti.accountNumber')} required>
            <Input value={accountNumber} onChange={(e: any) => setAccountNumber(e.target.value)} />
          </Field>
          <Field label={t('gti.username')} required>
            <Input value={username} onChange={(e: any) => setUsername(e.target.value)} autoComplete="off" />
          </Field>
          <div className="ad-form-wide">
            <Field label={t('gti.password')} required={!hasPass} hint={hasPass ? t('gti.passKeep') : t('gti.passHint')} error={password && PASS_BAD.test(password) ? t('gti.passBadChars') : undefined}>
              <Input type="password" placeholder={hasPass ? '••••••••••••' : ''} value={password} onChange={(e: any) => setPassword(e.target.value)} autoComplete="new-password" />
            </Field>
          </div>
          <Field label={t('gti.activityCode')} hint={t('gti.activityCodeHint')}>
            <SearchSelect
              value={activityCode}
              items={activity.rows}
              search={(q: string) => activity.search(q)}
              toCode={(it: any) => it.c}
              toLabel={(it: any) => it.n}
              placeholder={t('gti.activitySearch')}
              loadingHint={t('common.loading')}
              onPick={(it: any) => setActivityCode(it ? it.c : '')}
            />
          </Field>
          <Field label={t('gti.terminal')}>
            <Input type="number" value={terminal} onChange={(e: any) => setTerminal(e.target.value)} />
          </Field>
          <Field label={t('gti.defaultCurrency')}>
            <Select value={defaultCurrency} onChange={(e: any) => setDefaultCurrency(e.target.value)}>
              {FISCAL_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label={t('gti.environment')} hint={t('gti.environmentHint')}>
            <Select value={environment} onChange={(e: any) => setEnvironment(e.target.value)}>
              <option value="sandbox">{t('gti.envSandbox')}</option>
              <option value="production">{t('gti.envProduction')}</option>
            </Select>
          </Field>
        </div>

        <ul className="ad-set" style={{ marginTop: 20 }}>
          <SetRow icon="zap" title={t('gti.enabled')} sub={t('gti.enabledHint')}>
            <Toggle label={t('gti.enabled')} on={enabled} onClick={() => setEnabled((v) => !v)} />
          </SetRow>
        </ul>

        {meta?.lastError && <div className="ad-alert">{t('gti.lastError')}: {meta.lastError}</div>}
        {meta?.lastTestAt && <p className="ad-foot-note">{t('gti.lastTest')}: {fmtDay(meta.lastTestAt)}</p>}

        <div className="ad-foot">
          <Button className="btn btn-ghost ad-soft" icon="zap" onClick={test} disabled={testing}>{testing ? '…' : t('gti.testBtn')}</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? '…' : t('common.save')}</Button>
        </div>
      </Section>
    </div>
  );
}

/* © 2026 Aditum — Aditum FieldOps — Admins del tenant + configuración de módulos visibles */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../lib/firebase';
import { useAuth } from '../../lib/auth';
import { useTenant } from '../../lib/tenant';
import { CONFIGURABLE_MODULES } from '../../lib/modules';
import { Icon, Avatar, Button, Modal, Toggle, EmptyState, toast } from '../../components/ui';
import { Section, SetRow } from '../../components/std';
import type { AppUser } from '../../lib/types';

export default function AdminModules() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { tid } = useTenant();
  const [admins, setAdmins] = useState<AppUser[]>([]);
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [allOn, setAllOn] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!tid) return;
    const q = query(collection(db, 'users'), where('tenantId', '==', tid), where('role', '==', 'admin'));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AppUser[];
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setAdmins(list);
    }, () => {});
  }, [tid]);

  const open = (a: AppUser) => {
    const hasCustom = Array.isArray(a.modules) && a.modules.length > 0;
    setAllOn(!hasCustom);
    setSel(new Set(hasCustom ? a.modules : CONFIGURABLE_MODULES.map((m) => m.key)));
    setEditing(a);
  };

  const toggle = (key: string) =>
    setSel((s) => {
      const n = new Set(s);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      // allOn => lista vacía (ve todos); si no, la selección concreta
      const modules = allOn ? [] : [...sel];
      await httpsCallable(functions, 'setAdminModules')({ adminId: editing.id, modules });
      toast(t('adminModules.saved'), 'success');
      setEditing(null);
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const summary = (a: AppUser) => {
    if (!Array.isArray(a.modules) || a.modules.length === 0) return t('adminModules.allModules');
    return t('adminModules.someModules', { n: a.modules.length, total: CONFIGURABLE_MODULES.length });
  };

  const effectiveSel = useMemo(() => (allOn ? new Set(CONFIGURABLE_MODULES.map((m) => m.key)) : sel), [allOn, sel]);

  return (
    <Section title={t('adminModules.title')}>
      <p className="ad-intro">{t('adminModules.intro')}</p>

      {admins.length === 0 ? (
        <EmptyState icon="users" title={t('adminModules.none')} sub="" />
      ) : (
        <ul className="ad-set">
          {admins.map((a) => (
            <SetRow key={a.id} lead={<Avatar initials={a.initials} size={36} gold />} title={a.name + (a.id === user?.uid ? ` · ${t('adminModules.you')}` : '')} sub={summary(a)}>
              <Button size="sm" icon="settings" onClick={() => open(a)}>{t('adminModules.configure')}</Button>
            </SetRow>
          ))}
        </ul>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={t('adminModules.modalTitle')} sub={editing?.name} width={520}
        footer={<>
          <Button variant="ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={save} disabled={busy}>{busy ? '…' : t('common.save')}</Button>
        </>}>
        <ul className="ad-set" style={{ marginBottom: 18 }}>
          <SetRow title={t('adminModules.allToggle')} sub={t('adminModules.allToggleHint')}>
            <Toggle label={t('adminModules.allToggle')} on={allOn} onClick={() => setAllOn((v) => !v)} />
          </SetRow>
        </ul>

        <div className="ad-chips" style={{ opacity: allOn ? 0.5 : 1 }}>
          {CONFIGURABLE_MODULES.map((m) => (
            <button key={m.key} type="button" className="ad-chip" style={{ paddingLeft: 13 }} aria-pressed={effectiveSel.has(m.key)} disabled={allOn} onClick={() => toggle(m.key)}>
              <Icon name={effectiveSel.has(m.key) ? 'check' : m.icon} size={16} />
              {t(m.labelKey)}
            </button>
          ))}
        </div>
        <p className="ad-foot-note">{t('adminModules.lockedNote')}</p>
      </Modal>
    </Section>
  );
}

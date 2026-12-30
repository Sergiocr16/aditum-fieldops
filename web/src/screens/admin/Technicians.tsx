/* © 2026 Aditum — Aditum FieldOps — Technicians management */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Icon, Avatar, Button, EmptyState, Modal, Field, Input, Toggle, toast, CredentialsCard, confirmDialog } from '../../components/ui';
import { ActivePill, MainCell, RowAct, RowActs, Section } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { useTenant } from '../../lib/tenant';
import { tenantHasFeature } from '../../lib/modules';
import AvailabilityEditor from '../../components/AvailabilityEditor';
import type { AppCtx } from '../../lib/ctx';
import type { AppUser } from '../../lib/types';


export function genPassword() {
  const a = 'ABCDEFGHJKMNPQRSTUVWXYZ',
    b = 'abcdefghijkmnpqrstuvwxyz',
    n = '23456789';
  const r = new Uint32Array(8);
  crypto.getRandomValues(r);
  const pick = (s: string, i: number) => s[r[i] % s.length];
  return pick(a, 0) + pick(b, 1) + pick(b, 2) + pick(b, 3) + pick(n, 4) + pick(n, 5) + pick('@#$%', 6) + pick(n, 7);
}

function TechFormModal({ open, tech, onClose, onSave }: any) {
  const { t } = useTranslation();
  const editing = !!tech;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [roles, setRoles] = useState<string[]>(['tech']);
  const [pass, setPass] = useState('');
  const [err, setErr] = useState<any>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setName(tech?.name || '');
      setEmail(tech?.email || '');
      setPhone(tech?.phone || '');
      setRoles(tech?.roles?.length ? tech.roles : tech?.role ? [tech.role] : ['tech']);
      setPass(editing ? '' : genPassword());
      setErr({});
      setSaving(false);
    }
  }, [open, tech]);

  const isTech = roles.includes('tech');
  const curIsDesk = !!tech && (tech.role === 'coordinador' || tech.role === 'facturacion' || (tech.roles || []).some((r: string) => r === 'coordinador' || r === 'facturacion'));
  const showRoleEditor = !editing || curIsDesk;
  const toggleDesk = (r: string) => setRoles((prev) => {
    const base = prev.filter((x) => x !== 'tech');
    const next = base.includes(r) ? base.filter((x) => x !== r) : [...base, r];
    return next.length ? next : prev; // al menos un rol de escritorio
  });

  const save = async () => {
    const e: any = {};
    if (!name.trim()) e.name = t('technicians.errName');
    if (!email.trim()) e.email = t('technicians.errEmail');
    else if (!/.+@.+\..+/.test(email)) e.email = t('technicians.errEmailInvalid');
    if (!editing && !pass.trim()) e.pass = t('technicians.errPass');
    setErr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await onSave({ id: tech?.id, name: name.trim(), email: email.trim(), phone: phone.trim(), password: pass, roles });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={460}
      title={editing ? t('technicians.edit') : t('technicians.create')}
      sub={editing ? t('technicians.editSub') : t('technicians.createSub')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" icon={editing ? 'check' : 'plus'} onClick={save} disabled={saving}>
            {editing ? t('common.saveChanges') : t('technicians.create')}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
        <Field label={t('technicians.fullName')} required error={err.name}>
          <Input icon="users" placeholder={t('technicians.namePlaceholder')} value={name} onChange={(e: any) => setName(e.target.value)} error={!!err.name} />
        </Field>
        <Field label={t('auth.email')} required error={err.email}>
          <Input icon="mail" type="email" placeholder="jose.perez@aditum.cr" value={email} onChange={(e: any) => setEmail(e.target.value)} error={!!err.email} />
        </Field>
        <Field label={t('technicians.phone')} hint={t('common.optional')}>
          <Input icon="phone" placeholder="8888-8888" value={phone} onChange={(e: any) => setPhone(e.target.value)} />
        </Field>
        {showRoleEditor && (
          <Field label={t('technicians.fRole')} hint={isTech ? t('technicians.fRoleHint') : t('technicians.fRolesHint')}>
            {!editing && (
              <div style={{ display: 'flex', gap: 6, background: 'var(--bg)', borderRadius: 11, padding: 4, marginBottom: roles.includes('tech') ? 0 : 10 }}>
                {[{ k: 'tech', label: t('technicians.kindTech') }, { k: 'desk', label: t('technicians.kindDesk') }].map((opt) => {
                  const on = opt.k === 'tech' ? isTech : !isTech;
                  return (
                    <button key={opt.k} type="button" onClick={() => setRoles(opt.k === 'tech' ? ['tech'] : ['coordinador'])}
                      style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 700, background: on ? '#fff' : 'transparent', color: on ? 'var(--navy-900)' : 'var(--text-2)', boxShadow: on ? 'var(--sh-sm)' : 'none' }}>
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            {!isTech && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {['coordinador', 'facturacion'].map((r) => (
                  <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px', border: '1px solid var(--border)', borderRadius: 10, cursor: 'pointer', background: roles.includes(r) ? 'var(--gold-50)' : '#fff' }}>
                    <input type="checkbox" checked={roles.includes(r)} onChange={() => toggleDesk(r)} />
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{t('roles.' + r)}</span>
                  </label>
                ))}
              </div>
            )}
          </Field>
        )}
        {/* La contraseña se genera automáticamente y se muestra en la tarjeta de credenciales al crear. */}
      </div>
    </Modal>
  );
}

export default function TechniciansScreen({ ctx, openCreate }: { ctx: AppCtx; openCreate?: boolean }) {
  const { t } = useTranslation();
  const [modal, setModal] = useState<any>(null);
  const [creds, setCreds] = useState<any>(null);
  const [availTech, setAvailTech] = useState<any>(null);
  useEffect(() => {
    if (openCreate) setModal({ tech: null });
  }, [openCreate]);

  const { tid, tenant } = useTenant();
  const showAvail = tenantHasFeature('maintenance', tenant?.features);
  const techs = ctx.db.technicians;
  // Personal de escritorio del tenant (coordinador/facturación) — query local.
  const [staff, setStaff] = useState<AppUser[]>([]);
  useEffect(() => {
    if (!tid) return;
    const q = query(collection(db, 'users'), where('tenantId', '==', tid), where('role', 'in', ['coordinador', 'facturacion']));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AppUser[];
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setStaff(list);
    }, () => {});
  }, [tid]);

  const onSave = async (data: any) => {
    if (data.id) {
      try {
        await ctx.updateTechnician(data.id, { name: data.name, phone: data.phone, email: data.email, roles: data.roles } as any);
        toast(t('technicians.updated'), 'success');
        setModal(null);
      } catch (e: any) {
        toast(e?.message || 'Error', 'error');
      }
    } else {
      try {
        await ctx.addTechnician({ name: data.name, email: data.email, phone: data.phone, password: data.password, roles: data.roles });
        setModal(null);
        setCreds({ name: data.name, email: data.email, password: data.password, title: t('technicians.created'), sub: t('technicians.createdSub') });
      } catch (e: any) {
        toast(e?.message || 'Error', 'error');
      }
    }
  };

  const onResetPassword = async (tech: any) => {
    const ok = await confirmDialog({ title: t('technicians.resetPassword'), message: t('technicians.resetPasswordConfirm', { name: tech.name }), confirmLabel: t('technicians.resetPassword'), confirmIcon: 'refresh' });
    if (!ok) return;
    try {
      const { password } = await ctx.resetTechnicianPassword(tech.id);
      setCreds({ name: tech.name, email: tech.email, password, title: t('technicians.resetPasswordTitle'), sub: t('technicians.resetPasswordSub') });
      toast(t('technicians.passwordReset'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    }
  };

  const setActive = async (u: { id: string; active: boolean }) => {
    await ctx.updateTechnician(u.id, { active: !u.active });
    toast(u.active ? t('technicians.deactivated') : t('technicians.activated'));
  };
  const statusPill = (on: boolean) => <ActivePill on={on} label={on ? t('technicians.active') : t('technicians.inactive')} />;
  const toggleOf = (u: { id: string; active: boolean; name: string }) => (
    <Toggle on={u.active} label={`${u.active ? t('contracts.deactivate') : t('contracts.activate')} · ${u.name}`} onClick={() => setActive(u)} />
  );

  return (
    <div className="fade-in">
      <PageHeader title={t('technicians.title')} />

      <div className="ad-stack">
        <Section
          flush
          title={t('technicians.fieldStaff')}
          count={techs.length}
          actions={<Button variant="primary" icon="plus" onClick={() => setModal({ tech: null })}>{t('technicians.create')}</Button>}
        >
          {techs.length === 0 ? (
            <EmptyState icon="users" title={t('technicians.emptyTitle')} sub={t('technicians.emptySub')} />
          ) : (
            <div className="ad-list">
              <table className="ad-table ad-table--static">
                <thead>
                  <tr>
                    <th>{t('technicians.colName')}</th>
                    <th>{t('technicians.colPhone')}</th>
                    <th>{t('technicians.colCreated')}</th>
                    <th>{t('technicians.colStatus')}</th>
                    <th className="ad-right">{t('technicians.colActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {techs.map((tech) => (
                    <tr key={tech.id}>
                      <MainCell lead={<Avatar initials={tech.initials} size={36} />} name={tech.name} meta={tech.email} />
                      <td className="ad-nowrap" data-label={t('technicians.colPhone')}>{tech.phone || '—'}</td>
                      <td className="ad-nowrap" data-label={t('technicians.colCreated')}>{fmtDay((tech.createdAt || '').split(' ')[0]) || '—'}</td>
                      <td className="ad-td-status">{statusPill(tech.active)}</td>
                      <RowActs>
                        <RowAct icon="edit" label={t('common.edit')} onClick={() => setModal({ tech })} />
                        {showAvail && <RowAct icon="clock" label={t('availability.manageTitle')} onClick={() => setAvailTech(tech)} />}
                        <RowAct icon="lock" label={t('technicians.resetPassword')} onClick={() => onResetPassword(tech)} />
                        {toggleOf(tech)}
                      </RowActs>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {staff.length > 0 && (
          <Section flush title={t('technicians.deskStaff')} count={staff.length}>
            <div className="ad-list">
              <table className="ad-table ad-table--static">
                <thead>
                  <tr>
                    <th>{t('technicians.colName')}</th>
                    <th>{t('technicians.colRole')}</th>
                    <th>{t('technicians.colStatus')}</th>
                    <th className="ad-right">{t('technicians.colActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((u) => (
                    <tr key={u.id}>
                      <MainCell lead={<Avatar initials={u.initials} size={36} gold />} name={u.name} meta={u.email} />
                      <td data-label={t('technicians.colRole')}>{(u.roles && u.roles.length ? u.roles : [u.role]).map((r) => t('roles.' + r)).join(', ')}</td>
                      <td className="ad-td-status">{statusPill(u.active)}</td>
                      <RowActs>
                        <RowAct icon="edit" label={t('common.edit')} onClick={() => setModal({ tech: u })} />
                        <RowAct icon="lock" label={t('technicians.resetPassword')} onClick={() => onResetPassword(u)} />
                        {toggleOf(u)}
                      </RowActs>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        )}
      </div>

      <TechFormModal open={!!modal} tech={modal?.tech} onClose={() => setModal(null)} onSave={onSave} />

      <Modal open={!!creds} onClose={() => setCreds(null)} width={420} title={t('technicians.created')} sub={t('technicians.createdSub')} tone="success" footer={<Button variant="primary" block onClick={() => setCreds(null)}>{t('common.understood')}</Button>}>
        {creds && <CredentialsCard name={creds.name} email={creds.email} password={creds.password} />}
      </Modal>

      <Modal open={!!availTech} onClose={() => setAvailTech(null)} width={520} title={t('availability.manageTitle')} sub={availTech ? t('availability.manageSub', { name: availTech.name }) : ''} footer={<Button variant="ghost" block onClick={() => setAvailTech(null)}>{t('common.close')}</Button>}>
        {availTech && <AvailabilityEditor techId={availTech.id} canEdit={true} />}
      </Modal>
    </div>
  );
}

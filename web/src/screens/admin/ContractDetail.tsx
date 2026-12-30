/* © 2026 Aditum — Aditum FieldOps — Contract detail: info, equipment, activity (admin) */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Button, EmptyState, EquipmentConditionBadge, SOStatusBadge, toast, confirmDialog } from '../../components/ui';
import { ActivePill, Fact, Facts, ListSkeleton, MainCell, RowAct, RowActs, Section, Segmented, rowOpen } from '../../components/std';
import CsvImport from '../../components/CsvImport';
import { PageHeader } from './AdminShell';
import { useContracts } from '../../lib/contracts';
import { useEquipment } from '../../lib/equipment';
import { soEquipments, useContractServiceOrders } from '../../lib/serviceOrders';
import { perLabel } from './Contracts';
import { EquipmentFormModal, EQUIPMENT_CSV_COLUMNS } from './Equipment';
import { fmtDay } from '../../lib/dates';
import type { AppCtx } from '../../lib/ctx';
import type { Equipment } from '../../lib/types';

export default function ContractDetail({ ctx, id }: { ctx: AppCtx; id: string }) {
  const { t } = useTranslation();
  const { contracts, loading, updateContract } = useContracts();
  const eq = useEquipment(id);
  const contract = contracts.find((c) => c.id === id);
  const serviceOrders = useContractServiceOrders(id);
  const [tab, setTab] = useState<'equipment' | 'orders' | 'activity'>('equipment');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  if (!contract) return loading ? <ListSkeleton /> : <EmptyState icon="file" title={t('contracts.notFound')} sub="" />;

  const techName = (tid: string | null) => ctx.db.technicians.find((x) => x.id === tid)?.name || '—';

  const toggleActive = async () => {
    const ok = await confirmDialog({
      title: contract.active ? t('contracts.deactivateTitle') : t('contracts.activateTitle'),
      message: contract.active ? t('contracts.deactivateMsg') : t('contracts.activateMsg'),
      tone: contract.active ? 'danger' : 'info',
      confirmLabel: contract.active ? t('contracts.deactivate') : t('contracts.activate'),
    });
    if (!ok) return;
    await updateContract(contract.id, { active: !contract.active }, contract.active ? t('contracts.histDeactivated') : t('contracts.histActivated'));
    toast(t('common.saved'), 'success');
  };

  const removeEquipment = async (e: Equipment) => {
    const ok = await confirmDialog({ title: t('equipment.deleteTitle'), message: t('equipment.deleteMsg'), tone: 'danger', confirmLabel: t('common.delete') });
    if (ok) {
      await eq.deleteEquipment(e.id);
      toast(t('equipment.deleted'), 'success');
    }
  };

  const team = contract.techIds?.length ? contract.techIds : contract.defaultTechId ? [contract.defaultTechId] : [];
  const history = [...(contract.history || [])].reverse();
  const isDemand = contract.modality === 'demanda';

  return (
    <div className="fade-in">
      <PageHeader title={contract.num} back={() => ctx.back()} />

      <div className="ad-stack">
        <Section
          flush
          title={t('contracts.thContract')}
          actions={
            <>
              {contract.active
                ? <Button variant="danger" onClick={toggleActive}>{t('contracts.deactivate')}</Button>
                : <Button icon="check" onClick={toggleActive}>{t('contracts.activate')}</Button>}
              <Button variant="primary" icon="edit" onClick={() => ctx.go('contractForm', { mode: 'edit', id: contract.id })}>{t('common.edit')}</Button>
            </>
          }
        >
          <div className="ad-profile">
            <span className="ad-profile-ico" aria-hidden="true"><Icon name="file" size={32} /></span>
            <div style={{ minWidth: 0 }}>
              <h3>{contract.clientName}</h3>
              <div className="ad-profile-meta">{contract.licitacionNum}</div>
              <div className="ad-pills">
                <ActivePill on={contract.active} label={contract.active ? t('contracts.active') : t('contracts.inactive')} />
                <span className="badge ad-pill">{isDemand ? t('contracts.modality_demanda') : perLabel(t, contract.defaultPeriodicityMonths)}</span>
              </div>
            </div>
          </div>
        </Section>

        <div className="ad-cols">
          <Section flush title={t('contracts.secContract')}>
            <Facts>
              <Fact label={t('contracts.fStart')} value={fmtDay(contract.startDate)} />
              <Fact label={t('contracts.fEnd')} value={fmtDay(contract.endDate)} />
              <Fact label={t('contracts.fTeam')} value={team.map((x) => techName(x)).join(', ')} />
              <Fact label={t('contracts.fNotice')} value={contract.noticeDaysBefore != null ? `${contract.noticeDaysBefore} ${t('contracts.days')}` : t('contracts.noticeDefault')} />
            </Facts>
          </Section>
          <Section flush title={t('contracts.secClient')}>
            <Facts>
              <Fact label={t('contracts.fClient')} value={contract.clientName} />
              <Fact label={t('contracts.fClientPhone')} value={contract.clientPhone} />
              <Fact long label={t('contracts.fClientEmail')} value={contract.clientEmail} />
              {contract.notes && <Fact wide label={t('contracts.fNotes')} value={contract.notes} />}
            </Facts>
          </Section>
        </div>

        <Section
          flush
          title={tab === 'equipment' ? t('equipment.title') : tab === 'orders' ? t('nav.orders') : t('contracts.tabActivity')}
          count={tab === 'equipment' ? eq.equipment.length : tab === 'orders' ? serviceOrders.length : undefined}
          actions={tab === 'equipment' && (
            <>
              <Button icon="upload" onClick={() => setImportOpen(true)}>{t('equipment.importBtn')}</Button>
              <Button icon="plus" onClick={() => { setEditing(null); setFormOpen(true); }}>{t('equipment.new')}</Button>
            </>
          )}
        >
          <div className="ad-toolbar">
            <Segmented
              label={t('contracts.thContract')}
              value={tab}
              onChange={setTab}
              options={[
                { key: 'equipment', label: t('equipment.title'), count: eq.equipment.length },
                { key: 'orders', label: t('nav.orders'), count: serviceOrders.length },
                { key: 'activity', label: t('contracts.tabActivity') },
              ]}
            />
          </div>

          {tab === 'equipment' && (eq.loading ? <ListSkeleton rows={3} /> : eq.equipment.length === 0 ? (
            <EmptyState icon="cpu" title={t('equipment.empty')} sub={t('contracts.equipmentEmptySub')} />
          ) : (
            <div className="ad-list">
              <table className="ad-table ad-table--static">
                <thead>
                  <tr>
                    <th>{t('equipment.thType')}</th>
                    <th>{t('equipment.thBrandModel')}</th>
                    <th>{t('equipment.thLocation')}</th>
                    <th>{t('equipment.thTech')}</th>
                    <th>{t('equipment.thPeriodicity')}</th>
                    <th>{t('equipment.thNext')}</th>
                    <th>{t('equipment.thState')}</th>
                    <th className="ad-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {eq.equipment.map((e) => (
                    <tr key={e.id}>
                      <MainCell icon="cpu" name={eq.typeName(e.typeId)} meta={e.serial} />
                      <td data-label={t('equipment.thBrandModel')}>{[e.brand, e.model].filter(Boolean).join(' ') || '—'}</td>
                      <td data-label={t('equipment.thLocation')}>{e.location || '—'}</td>
                      <td data-label={t('equipment.thTech')}>{techName(e.assignedTechId || contract.defaultTechId)}</td>
                      <td data-label={t('equipment.thPeriodicity')}>{perLabel(t, e.periodicityMonths ?? contract.defaultPeriodicityMonths)}</td>
                      <td className="ad-nowrap" data-label={t('equipment.thNext')}>{fmtDay(e.nextScheduledDate) || '—'}</td>
                      <td className="ad-td-status"><EquipmentConditionBadge condition={e.condition} size="sm" /></td>
                      <RowActs>
                        <RowAct icon="edit" label={t('common.edit')} onClick={() => { setEditing(e); setFormOpen(true); }} />
                        <RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeEquipment(e)} />
                      </RowActs>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {tab === 'orders' && (serviceOrders.length === 0 ? (
            <EmptyState icon="calendar" title={t('serviceOrders.empty')} sub={t('serviceOrders.contractEmptySub')} />
          ) : (
            <div className="ad-list">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t('serviceOrders.thNum')}</th>
                    <th>{t('serviceOrders.thDate')}</th>
                    <th>{t('serviceOrders.thWork')}</th>
                    <th>{t('serviceOrders.thStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {serviceOrders.map((o) => {
                    const eqs = soEquipments(o);
                    const first = eqs[0]?.equipmentSnapshot;
                    return (
                      <tr key={o.id} {...rowOpen(() => ctx.go('soDetail', { id: o.id }))}>
                        <MainCell icon="clipboard" name={<span className="ad-nowrap">{o.num}</span>} meta={t('serviceOrders.type_' + o.type)} />
                        <td className="ad-nowrap" data-label={t('serviceOrders.thDate')}>
                          {fmtDay(o.scheduledDate) || '—'}
                          {o.scheduledTime && <span className="ad-meta">{o.scheduledTime}</span>}
                        </td>
                        <td data-label={t('serviceOrders.thWork')}>
                          <span className="ad-name">{eqs.length ? (first?.typeName || '—') + (eqs.length > 1 ? ` +${eqs.length - 1}` : '') : o.title || '—'}</span>
                          {eqs.length > 1 ? <span className="ad-meta">{t('serviceOrders.nEquipment', { count: eqs.length })}</span> : first?.serial && <span className="ad-meta">{first.serial}</span>}
                        </td>
                        <td className="ad-td-status"><SOStatusBadge status={o.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

          {tab === 'activity' && (history.length === 0 ? (
            <EmptyState icon="clock" title={t('contracts.noActivity')} sub="" />
          ) : (
            <div className="ad-sec-body">
              <ul className="ad-tl">
                {history.map((h, i) => (
                  <li key={i}>
                    <span className="ad-name">{h.note || '—'}</span>
                    <div className="ad-tl-at">{fmtDay(h.at)} · {h.by}</div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      </div>

      <EquipmentFormModal open={formOpen} onClose={() => { setFormOpen(false); setEditing(null); }} ctx={ctx} contractIdFixed={contract.id} editing={editing} />

      <CsvImport
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={t('equipment.importTitle', { contract: contract.num })}
        columns={EQUIPMENT_CSV_COLUMNS}
        templateName="plantilla-equipos"
        onImport={(rows) => eq.importRows(contract.id, rows as any)}
      />
    </div>
  );
}

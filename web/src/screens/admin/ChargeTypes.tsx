/* © 2026 Aditum — Aditum FieldOps — Tipos de cargo facturables (CABYS / IVA) */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Field, Modal, Toggle, SearchSelect, EmptyState, toast, confirmDialog } from '../../components/ui';
import { ListSkeleton, MainCell, RowAct, RowActs, Section, SetRow, rowOpen } from '../../components/std';
import { PageHeader } from './AdminShell';
import { useChargeTypes } from '../../lib/chargeTypes';
import { useCabys } from '../../lib/fiscalCatalogs';
import type { AppCtx } from '../../lib/ctx';
import type { ChargeType } from '../../lib/types';

export default function ChargeTypes({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const ct = useChargeTypes();
  const cabys = useCabys();
  const [edit, setEdit] = useState<Partial<ChargeType> | null>(null);

  const save = async () => {
    if (!edit?.name?.trim()) {
      toast(t('chargeTypes.requiredName'), 'error');
      return;
    }
    if (edit.id) await ct.update(edit.id, edit);
    else await ct.create(edit);
    toast(edit.id ? t('common.saved') : t('chargeTypes.created'), 'success');
    setEdit(null);
  };

  const removeType = async (c: ChargeType) => {
    if (await confirmDialog({ title: t('common.delete'), message: t('chargeTypes.deleteConfirm'), tone: 'danger', confirmLabel: t('common.delete'), confirmIcon: 'trash' })) {
      ct.remove(c.id);
      toast(t('common.deleted'));
    }
  };

  return (
    <div className="fade-in">
      <PageHeader title={t('chargeTypes.title')} />

      <Section
        flush
        title={t('chargeTypes.listTitle')}
        count={ct.loading ? undefined : ct.items.length}
        actions={<Button variant="primary" icon="plus" onClick={() => setEdit({ emitIva: true, issuesDocument: true })}>{t('chargeTypes.add')}</Button>}
      >
        {ct.loading ? (
          <ListSkeleton />
        ) : ct.items.length === 0 ? (
          <EmptyState icon="receipt" title={t('chargeTypes.emptyTitle')} sub={t('chargeTypes.emptySub')} />
        ) : (
          <div className="ad-list">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t('chargeTypes.name')}</th>
                  <th>{t('chargeTypes.cabys')}</th>
                  <th>IVA</th>
                  <th>{t('chargeTypes.issues')}</th>
                  <th className="ad-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {ct.items.map((c) => (
                  <tr key={c.id} {...rowOpen(() => setEdit({ ...c }))}>
                    <MainCell icon="receipt" name={c.name} meta={c.code} />
                    <td className="ad-nowrap" data-label={t('chargeTypes.cabys')}>{c.cabysCode || '—'}</td>
                    <td data-label="IVA">{c.emitIva ? t('chargeTypes.ivaTaxed') : t('chargeTypes.ivaExempt')}</td>
                    <td data-label={t('chargeTypes.issues')}>{c.issuesDocument ? t('common.yes') : t('common.no')}</td>
                    <RowActs>
                      <RowAct icon="edit" label={t('common.edit')} onClick={() => setEdit({ ...c })} />
                      <RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeType(c)} />
                    </RowActs>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        width={460}
        title={edit?.id ? t('chargeTypes.edit') : t('chargeTypes.create')}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>{t('common.cancel')}</Button><Button variant="primary" icon="check" onClick={save}>{t('common.save')}</Button></>}
      >
        {edit && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label={t('chargeTypes.name')} required>
              <Input placeholder={t('chargeTypes.namePh')} value={edit.name || ''} onChange={(e: any) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <div className="form-grid">
              <Field label={t('chargeTypes.code')} hint={t('chargeTypes.codeHint')}>
                <Input value={edit.code || ''} onChange={(e: any) => setEdit({ ...edit, code: e.target.value })} />
              </Field>
              <Field label={t('chargeTypes.cabys')} hint={t('chargeTypes.cabysHint')}>
                <SearchSelect
                  value={edit.cabysCode || ''}
                  items={cabys.rows}
                  search={(q: string) => cabys.search(q)}
                  toCode={(it: any) => it.c}
                  toLabel={(it: any) => it.d}
                  placeholder={t('chargeTypes.cabysSearch')}
                  loadingHint={t('common.loading')}
                  onPick={(it: any) => setEdit((cur) => (it ? { ...cur, cabysCode: it.c, emitIva: (it.t ?? 0) > 0 } : { ...cur, cabysCode: '' }))}
                />
              </Field>
            </div>
            <ul className="ad-set">
              <SetRow title={t('chargeTypes.iva')} sub={t('chargeTypes.ivaHint')}>
                <Toggle label={t('chargeTypes.iva')} on={edit.emitIva !== false} onClick={() => setEdit({ ...edit, emitIva: !(edit.emitIva !== false) })} />
              </SetRow>
              <SetRow title={t('chargeTypes.issues')} sub={t('chargeTypes.issuesHint')}>
                <Toggle label={t('chargeTypes.issues')} on={edit.issuesDocument !== false} onClick={() => setEdit({ ...edit, issuesDocument: !(edit.issuesDocument !== false) })} />
              </SetRow>
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}

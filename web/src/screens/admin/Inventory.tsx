/* © 2026 Aditum — Aditum Service — Admin inventory */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import { Icon, Button, Input, Field, Modal, Select, EmptyState, toast, confirmDialog } from '../../components/ui';
import { ListSkeleton, MainCell, NoMatches, RowAct, RowActs, Section, Segmented, SetRow, rowOpen } from '../../components/std';
import { PageHeader } from './AdminShell';
import { useInventory } from '../../lib/inventory';
import { fmtDay } from '../../lib/dates';
import type { AppCtx } from '../../lib/ctx';
import type { InventoryItem } from '../../lib/types';

const COL = (row: any, ...keys: string[]) => {
  for (const k of Object.keys(row)) {
    const norm = k.trim().toLowerCase();
    if (keys.some((x) => norm.includes(x))) return row[k];
  }
  return undefined;
};

export default function Inventory({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const inv = useInventory();
  const [tab, setTab] = useState<'products' | 'history'>('products');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<InventoryItem> | null>(null);
  const [importRows, setImportRows] = useState<Partial<InventoryItem>[] | null>(null);
  const [histProduct, setHistProduct] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const low = inv.items.filter((i) => i.minQty > 0 && i.quantity <= i.minQty).sort((a, b) => a.quantity - b.quantity);
  const rows = inv.items.filter((i) => !q || i.name.toLowerCase().includes(q.toLowerCase()));
  const movements = inv.movements.filter((m) => !histProduct || m.productId === histProduct);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const wb = XLSX.read(ev.target?.result, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json: any[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        const parsed = json
          .map((r) => ({
            name: String(COL(r, 'nombre', 'name', 'producto') ?? '').trim(),
            quantity: Number(COL(r, 'cantidad', 'quantity', 'stock') ?? 0) || 0,
            purchaseLink: String(COL(r, 'link', 'compra', 'url') ?? '').trim(),
            description: String(COL(r, 'descrip', 'observ', 'notas', 'description') ?? '').trim(),
            minQty: Number(COL(r, 'mínimo', 'minimo', 'min', 'recomend') ?? 0) || 0,
          }))
          .filter((r) => r.name);
        if (!parsed.length) {
          toast(t('inventory.noRows'), 'error');
          return;
        }
        setImportRows(parsed);
      } catch {
        toast(t('inventory.importErr'), 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([{ Nombre: '', Cantidad: 0, 'Link de compra': '', 'Descripción': '', 'Mínimo recomendado': 0 }]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    XLSX.writeFile(wb, 'plantilla-inventario.xlsx');
  };

  const confirmImport = async () => {
    if (!importRows) return;
    const res = await inv.bulkUpsert(importRows);
    setImportRows(null);
    toast(t('inventory.imported', res), 'success');
  };

  const saveItem = async () => {
    if (!edit?.name?.trim()) {
      toast(t('inventory.requiredName'), 'error');
      return;
    }
    if (edit.id) await inv.updateItem(edit.id, edit);
    else await inv.upsertItem(edit);
    toast(edit.id ? t('inventory.updated') : t('inventory.created'), 'success');
    setEdit(null);
  };

  const removeItem = async (i: InventoryItem) => {
    if (await confirmDialog({ title: t('common.delete'), message: t('inventory.deleteConfirm'), tone: 'danger', confirmLabel: t('common.delete'), confirmIcon: 'trash' })) {
      inv.deleteItem(i.id);
      toast(t('inventory.deleted'));
    }
  };

  return (
    <div className="fade-in">
      <PageHeader title={t('inventory.title')} />
      <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={onFile} />

      <div className="ad-stack">
        {/* Recomendación de compra */}
        {!inv.loading && inv.items.length > 0 && (
          <Section title={t('inventory.restockTitle')} count={low.length || undefined}>
            {low.length === 0 ? (
              <div className="ad-inline"><Icon name="checkCircle" size={18} style={{ color: 'var(--st-apro-fg)' }} /><span>{t('inventory.restockOk')}</span></div>
            ) : (
              <ul className="ad-set">
                {low.map((i) => (
                  <SetRow
                    key={i.id}
                    lead={<span className={'ad-tile ' + (i.quantity <= 0 ? 'ad-tile--alert' : 'ad-tile--warn')} aria-hidden="true"><Icon name="alert" size={18} /></span>}
                    title={i.name}
                    sub={`${i.quantity <= 0 ? t('inventory.outOfStock') : `${t('inventory.available')}: ${i.quantity}`} · ${t('inventory.min')}: ${i.minQty} · ${t('inventory.needed')}: ${Math.max(0, i.minQty - i.quantity)}`}
                  >
                    {i.purchaseLink && <a href={i.purchaseLink} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}><Icon name="external" size={15} />{t('inventory.buy')}</a>}
                  </SetRow>
                ))}
              </ul>
            )}
          </Section>
        )}

        <Section
          flush
          title={tab === 'products' ? t('inventory.tabProducts') : t('inventory.tabHistory')}
          count={inv.loading ? undefined : tab === 'products' ? rows.length : movements.length}
          actions={tab === 'products' && (
            <>
              <Button icon="download" onClick={downloadTemplate}>{t('inventory.downloadTemplate')}</Button>
              <Button icon="upload" onClick={() => fileRef.current?.click()}>{t('inventory.import')}</Button>
              <Button variant="primary" icon="plus" onClick={() => setEdit({ quantity: 0, minQty: 0 })}>{t('inventory.addProduct')}</Button>
            </>
          )}
        >
          <div className="ad-toolbar">
            <Segmented
              label={t('inventory.title')}
              value={tab}
              onChange={setTab}
              options={[{ key: 'products', label: t('inventory.tabProducts') }, { key: 'history', label: t('inventory.tabHistory') }]}
            />
            {tab === 'products' ? (
              <div className="ad-grow">
                <Input icon="search" aria-label={t('inventory.search')} placeholder={t('inventory.search')} value={q} onChange={(e: any) => setQ(e.target.value)} />
              </div>
            ) : (
              <div className="ad-pick">
                <Select aria-label={t('inventory.histProduct')} value={histProduct} onChange={(e: any) => setHistProduct(e.target.value)}>
                  <option value="">{t('inventory.filterAllProducts')}</option>
                  {inv.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                </Select>
              </div>
            )}
          </div>

          {inv.loading ? (
            <ListSkeleton />
          ) : tab === 'products' ? (
            inv.items.length === 0 ? (
              <EmptyState icon="box" title={t('inventory.emptyTitle')} sub={t('inventory.emptySub')} />
            ) : rows.length === 0 ? (
              <NoMatches onClear={() => setQ('')} />
            ) : (
              <div className="ad-list">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>{t('inventory.name')}</th>
                      <th>{t('inventory.quantity')}</th>
                      <th>{t('inventory.minQty')}</th>
                      <th className="ad-right">{t('inventory.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((i) => {
                      const lowItem = i.minQty > 0 && i.quantity <= i.minQty;
                      return (
                        <tr key={i.id} {...rowOpen(() => setEdit({ ...i }))}>
                          <MainCell icon="box" name={i.name} meta={i.description} />
                          <td className="ad-nowrap" data-label={t('inventory.quantity')}>
                            {lowItem ? <span className={'badge sm ' + (i.quantity <= 0 ? 'bg-rech' : 'bg-proc')}><span className="dot" />{i.quantity}</span> : i.quantity}
                          </td>
                          <td className="ad-nowrap" data-label={t('inventory.minQty')}>{i.minQty || '—'}</td>
                          <RowActs>
                            {i.purchaseLink && <RowAct icon="external" label={t('inventory.link')} onClick={() => window.open(i.purchaseLink, '_blank', 'noopener,noreferrer')} />}
                            <RowAct icon="edit" label={t('common.edit')} onClick={() => setEdit({ ...i })} />
                            <RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeItem(i)} />
                          </RowActs>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : movements.length === 0 ? (
            histProduct && inv.movements.length > 0
              ? <NoMatches onClear={() => setHistProduct('')} />
              : <EmptyState icon="clock" title={t('inventory.tabHistory')} sub={t('inventory.histEmpty')} />
          ) : (
            <div className="ad-list">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t('inventory.histProduct')}</th>
                    <th>{t('inventory.histQty')}</th>
                    <th>{t('inventory.histDate')}</th>
                    <th>{t('inventory.histTicket')}</th>
                    <th>{t('inventory.histLocation')}</th>
                    <th>{t('inventory.histTech')}</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id} {...rowOpen(() => ctx.go('soDetail', { id: m.ticketId }))}>
                      <MainCell icon="box" name={m.productName} />
                      <td className="ad-nowrap" data-label={t('inventory.histQty')}>-{m.qty}</td>
                      <td className="ad-nowrap" data-label={t('inventory.histDate')}>{fmtDay(m.at) || '—'}</td>
                      <td className="ad-nowrap" data-label={t('inventory.histTicket')}><span className="ad-name">{m.ticketNum}</span></td>
                      <td data-label={t('inventory.histLocation')}>{[m.client, m.site].filter(Boolean).join(' · ') || '—'}</td>
                      <td data-label={t('inventory.histTech')}>{m.techName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      {/* Modal crear/editar */}
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        width={460}
        title={edit?.id ? t('inventory.edit') : t('inventory.create')}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>{t('common.cancel')}</Button><Button variant="primary" icon="check" onClick={saveItem}>{t('inventory.save')}</Button></>}
      >
        {edit && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label={t('inventory.name')} required>
              <Input placeholder={t('inventory.namePh')} value={edit.name || ''} onChange={(e: any) => setEdit({ ...edit, name: e.target.value })} />
            </Field>
            <div className="form-grid">
              <Field label={t('inventory.quantity')}>
                <Input type="number" value={edit.quantity ?? 0} onChange={(e: any) => setEdit({ ...edit, quantity: Number(e.target.value) })} />
              </Field>
              <Field label={t('inventory.minQty')}>
                <Input type="number" value={edit.minQty ?? 0} onChange={(e: any) => setEdit({ ...edit, minQty: Number(e.target.value) })} />
              </Field>
            </div>
            <Field label={t('inventory.link')}>
              <Input icon="link" placeholder={t('inventory.linkPh')} value={edit.purchaseLink || ''} onChange={(e: any) => setEdit({ ...edit, purchaseLink: e.target.value })} />
            </Field>
            <Field label={t('inventory.description')}>
              <Input placeholder={t('inventory.descPh')} value={edit.description || ''} onChange={(e: any) => setEdit({ ...edit, description: e.target.value })} />
            </Field>
            {edit.id && (
              <div>
                <div className="section-label" style={{ marginBottom: 8 }}>{t('inventory.productHistory')}</div>
                {inv.movements.filter((m) => m.productId === edit.id).slice(0, 6).map((m) => (
                  <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ color: 'var(--text-2)' }}>
                      <button type="button" className="ad-link" onClick={() => { setEdit(null); ctx.go('soDetail', { id: m.ticketId }); }}>{m.ticketNum}</button>
                      {' · '}{[m.client, m.site].filter(Boolean).join(' · ')}
                    </span>
                    <span><b>-{m.qty}</b> {fmtDay((m.at || '').split(' ')[0])}</span>
                  </div>
                ))}
                {inv.movements.filter((m) => m.productId === edit.id).length === 0 && <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>—</div>}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal importar */}
      <Modal
        open={!!importRows}
        onClose={() => setImportRows(null)}
        width={620}
        title={t('inventory.importTitle')}
        sub={t('inventory.importHint')}
        footer={<><Button variant="ghost" onClick={() => setImportRows(null)}>{t('common.cancel')}</Button><Button variant="primary" icon="upload" onClick={confirmImport}>{t('inventory.confirmImport', { count: importRows?.length || 0 })}</Button></>}
      >
        {importRows && (
          <div>
            <div style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: 8 }}>{t('inventory.rowsDetected', { count: importRows.length })}</div>
            <div style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
              <table className="data-table">
                <thead><tr><th>{t('inventory.name')}</th><th>{t('inventory.quantity')}</th><th>{t('inventory.minQty')}</th><th>{t('inventory.link')}</th></tr></thead>
                <tbody>
                  {importRows.slice(0, 100).map((r, i) => (
                    <tr key={i}><td style={{ fontWeight: 600 }}>{r.name}</td><td>{r.quantity}</td><td>{r.minQty}</td><td className="truncate" style={{ maxWidth: 180, color: 'var(--text-2)' }}>{r.purchaseLink || '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

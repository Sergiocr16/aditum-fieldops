/* © 2026 Aditum — Aditum FieldOps — Billing inbox: órdenes pendientes + facturas electrónicas (GTI) */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as XLSX from 'xlsx';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { Button, Modal, Field, Input, Select, EmptyState, toast } from '../../components/ui';
import { FiscalPill, ListSkeleton, MainCell, NoMatches, RowAct, RowActs, Section, Segmented, rowOpen } from '../../components/std';
import { PageHeader } from './AdminShell';
import { useBillingOrders } from '../../lib/serviceOrders';
import { useContracts } from '../../lib/contracts';
import { useInvoices } from '../../lib/invoices';
import { useClients } from '../../lib/clients';
import { formatMoney, fiscalTone } from '../../lib/fiscal';
import { fmtDay } from '../../lib/dates';
import type { AppCtx } from '../../lib/ctx';
import type { Invoice } from '../../lib/types';

export default function BillingInbox({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'pendiente' | 'facturas' | 'facturado'>('pendiente');
  const { items, loading } = useBillingOrders(tab === 'facturas' ? 'pendiente' : tab);
  const { contracts } = useContracts();
  const invoices = useInvoices();
  const clients = useClients();
  const [fContract, setFContract] = useState('');
  const [fKind, setFKind] = useState<'all' | 'demanda' | 'periodico'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [acting, setActing] = useState('');
  const [ncFor, setNcFor] = useState<Invoice | null>(null);
  const [ncAmount, setNcAmount] = useState('');
  const [ncReason, setNcReason] = useState('');

  const clientName = (id?: string | null) => clients.items.find((c) => c.id === id)?.name || '—';
  // Modalidad del ítem: los de tickets viejos (kind 'ticket') son trabajo por demanda.
  const itemMode = (i: any): 'demanda' | 'periodico' => (i.kind === 'ticket' || i.mode === 'demanda' ? 'demanda' : 'periodico');
  const matching = useMemo(() => items.filter((i) => !fContract || i.contractId === fContract), [items, fContract]);
  const byKind = (k: 'demanda' | 'periodico') => matching.filter((i) => itemMode(i) === k);
  const filtered = fKind === 'all' ? matching : byKind(fKind);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const allSelected = filtered.length > 0 && filtered.every((i) => selected.has(i.id));

  // Abre el compositor de factura con la(s) orden(es) precargada(s) como líneas.
  const billItems = (ids: string[]) => ctx.go('invoiceNew', { itemIds: ids });

  const emit = async (inv: Invoice) => {
    setActing(inv.id);
    try {
      await httpsCallable(functions, 'emitElectronicInvoice')({ invoiceId: inv.id });
      toast(t('billing.emitOk'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setActing('');
    }
  };
  const checkStatus = async (inv: Invoice) => {
    setActing(inv.id);
    try {
      await httpsCallable(functions, 'queryFiscalStatus')({ kind: 'invoice', id: inv.id });
      toast(t('billing.statusChecked'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setActing('');
    }
  };
  const resend = async (inv: Invoice) => {
    setActing(inv.id);
    try {
      await httpsCallable(functions, 'resendFiscalEmail')({ kind: 'invoice', id: inv.id });
      toast(t('billing.resendOk'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setActing('');
    }
  };
  const submitNc = async () => {
    if (!ncFor) return;
    const amount = Number(ncAmount);
    if (!amount || amount <= 0) return toast(t('billing.ncAmountErr'), 'error');
    if (!ncReason.trim()) return toast(t('billing.ncReasonErr'), 'error');
    setBusy(true);
    try {
      await httpsCallable(functions, 'emitCreditNote')({ invoiceId: ncFor.id, amount, reason: ncReason.trim() });
      toast(t('billing.ncOk'), 'success');
      setNcFor(null);
      setNcAmount('');
      setNcReason('');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportXlsx = () => {
    const rows = filtered.map((i) => ({
      Orden: i.soNum,
      Tipo: t('serviceOrders.type_' + i.type),
      Modalidad: t('serviceOrders.mode_' + itemMode(i)),
      Contrato: contracts.find((c) => c.id === i.contractId)?.num || '',
      'Licitación': i.licitacionNum,
      Cliente: i.clientName,
      Equipo: i.equipmentSummary,
      'Fecha servicio': i.serviceDate,
      Estado: t('billing.' + i.status),
      ...(i.invoicedAt ? { Facturado: i.invoicedAt, Nota: i.invoiceNote || '' } : {}),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Facturación');
    XLSX.writeFile(wb, `facturacion-${tab}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const newInvoice = <Button variant="primary" icon="plus" onClick={() => ctx.go('invoiceNew')}>{t('billing.newInvoice')}</Button>;

  return (
    <div className="fade-in">
      <PageHeader title={t('billing.title')} />

      <Section
        flush
        title={t('billing.tab_' + tab)}
        count={tab === 'facturas' ? (invoices.loading ? undefined : invoices.items.length) : loading ? undefined : filtered.length}
        actions={tab === 'facturas' ? newInvoice : (
          <>
            <Button icon="download" onClick={exportXlsx} disabled={!filtered.length}>{t('billing.export')}</Button>
            {tab === 'pendiente' && selected.size > 0 && (
              <Button variant="primary" icon="receipt" onClick={() => billItems([...selected])}>{t('billing.billBtn', { n: selected.size })}</Button>
            )}
          </>
        )}
      >
        <div className="ad-toolbar">
          <Segmented
            label={t('billing.title')}
            value={tab}
            onChange={(k) => { setTab(k); setSelected(new Set()); }}
            options={(['pendiente', 'facturas', 'facturado'] as const).map((k) => ({ key: k, label: t('billing.tab_' + k) }))}
          />
          {tab !== 'facturas' && (
            <>
              <Segmented
                label={t('serviceOrders.modeFilter')}
                value={fKind}
                onChange={(k) => { setFKind(k); setSelected(new Set()); }}
                options={[
                  { key: 'all', label: t('billing.kind_all'), count: matching.length },
                  { key: 'demanda', label: t('serviceOrders.mode_demanda'), count: byKind('demanda').length },
                  { key: 'periodico', label: t('serviceOrders.mode_periodico'), count: byKind('periodico').length },
                ]}
              />
              <div className="ad-pick">
                <Select aria-label={t('billing.thContract')} value={fContract} onChange={(e: any) => setFContract(e.target.value)}>
                  <option value="">{t('equipment.allContracts')}</option>
                  {contracts.map((c) => <option key={c.id} value={c.id}>{c.num} · {c.clientName}</option>)}
                </Select>
              </div>
            </>
          )}
          {tab === 'pendiente' && filtered.length > 0 && (
            <label className="ad-check">
              <input type="checkbox" checked={allSelected} onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((i) => i.id)))} />
              {t('billing.selectAll')}
            </label>
          )}
        </div>

        {/* ---------- Facturas (FC) con emisión electrónica ---------- */}
        {tab === 'facturas' ? (
          invoices.loading ? (
            <ListSkeleton />
          ) : invoices.items.length === 0 ? (
            <EmptyState icon="receipt" title={t('billing.invEmpty')} sub={t('billing.invEmptySub')} />
          ) : (
            <div className="ad-list">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t('billing.thInvoice')}</th>
                    <th>{t('billing.thReceptor')}</th>
                    <th>{t('billing.thConsecutive')}</th>
                    <th className="ad-right">{t('billing.thTotal')}</th>
                    <th>{t('billing.thEStatus')}</th>
                    <th className="ad-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.items.map((inv) => {
                    const sent = !!inv.isElectronicBillSend;
                    const failed = !sent && fiscalTone(inv.electronicBillStatus) === 'err';
                    const emitible = !sent && !!inv.receptorId && !failed;
                    const open = () => ctx.go('invoiceDetail', { id: inv.id });
                    return (
                      <tr key={inv.id} {...rowOpen(open)}>
                        <MainCell icon="receipt" name={<span className="ad-nowrap">{inv.num}</span>} meta={t('billing.nItems', { count: inv.itemCount || 0 })} />
                        <td data-label={t('billing.thReceptor')}>{inv.receptorId ? clientName(inv.receptorId) : <span style={{ color: 'var(--st-rech-fg)' }}>{t('billing.noReceptor')}</span>}</td>
                        <td data-label={t('billing.thConsecutive')} style={{ overflowWrap: 'anywhere' }}>{inv.referenceNumber || '—'}</td>
                        <td className="ad-nowrap ad-right" data-label={t('billing.thTotal')}><span className="ad-name">{formatMoney(inv.total, inv.currency)}</span></td>
                        <td className="ad-td-status"><FiscalPill status={inv.electronicBillStatus} /></td>
                        <RowActs>
                          {emitible && <Button size="sm" icon="send" disabled={acting === inv.id} onClick={() => emit(inv)}>{t('billing.emit')}</Button>}
                          {failed && <Button size="sm" icon="refresh" disabled={acting === inv.id} onClick={() => emit(inv)}>{t('billing.retry')}</Button>}
                          <RowAct icon="eye" label={t('invoice.viewDetail')} onClick={open} />
                          {sent && <RowAct icon="refresh" label={t('billing.checkStatus')} disabled={acting === inv.id} onClick={() => checkStatus(inv)} />}
                          {sent && <RowAct icon="mail" label={t('billing.resend')} disabled={acting === inv.id} onClick={() => resend(inv)} />}
                          {sent && !inv.creditNoteId && <RowAct danger icon="x" label={t('billing.creditNote')} onClick={() => { setNcFor(inv); setNcAmount(String(inv.total ?? '')); }} />}
                        </RowActs>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : loading ? (
          <ListSkeleton />
        ) : filtered.length === 0 ? (
          items.length > 0
            ? <NoMatches onClear={() => { setFContract(''); setFKind('all'); }} />
            : <EmptyState icon="checkCircle" title={t('billing.empty')} sub={t('billing.emptySub')} />
        ) : (
          <div className="ad-list">
            <table className="ad-table ad-table--static">
              <thead>
                <tr>
                  <th>{t('serviceOrders.thNum')}</th>
                  <th>{t('serviceOrders.thClient')}</th>
                  <th>{t('serviceOrders.thWork')}</th>
                  <th>{t('billing.thServiceDate')}</th>
                  {tab === 'facturado' && <th>{t('billing.thInvoiced')}</th>}
                  <th className="ad-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((i) => (
                  <tr key={i.id}>
                    <MainCell
                      icon="clipboard"
                      lead={tab === 'pendiente' ? <input type="checkbox" aria-label={t('billing.selectOne', { num: i.soNum })} checked={selected.has(i.id)} onChange={() => toggle(i.id)} /> : undefined}
                      name={<span className="ad-nowrap">{i.soNum}</span>}
                      meta={t('serviceOrders.mode_' + itemMode(i))}
                    />
                    <td data-label={t('serviceOrders.thClient')}>{i.clientName || '—'}</td>
                    <td data-label={t('serviceOrders.thWork')}>{i.equipmentSummary || '—'}</td>
                    <td className="ad-nowrap" data-label={t('billing.thServiceDate')}>{fmtDay(i.serviceDate) || '—'}</td>
                    {tab === 'facturado' && <td className="ad-nowrap" data-label={t('billing.thInvoiced')}>{fmtDay(i.invoicedAt) || '—'}</td>}
                    <RowActs>
                      {tab === 'pendiente' && <Button size="sm" icon="receipt" onClick={() => billItems([i.id])}>{t('billing.bill')}</Button>}
                      {i.serviceOrderId && <RowAct icon="external" label={t('calendar.openOrder')} onClick={() => ctx.go('soDetail', { id: i.serviceOrderId })} />}
                    </RowActs>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Modal open={!!ncFor} onClose={() => setNcFor(null)} title={t('billing.ncTitle', { num: ncFor?.num || '' })} sub={t('billing.ncSub')}
        footer={<>
          <Button variant="ghost" onClick={() => setNcFor(null)}>{t('common.cancel')}</Button>
          <Button variant="primary" icon="send" onClick={submitNc} disabled={busy}>{busy ? '…' : t('billing.ncEmit')}</Button>
        </>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label={t('billing.ncAmount')} hint={t('billing.ncAmountHint')}>
            <Input type="number" value={ncAmount} onChange={(e: any) => setNcAmount(e.target.value)} />
          </Field>
          <Field label={t('billing.ncReason')} required>
            <Input value={ncReason} onChange={(e: any) => setNcReason(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

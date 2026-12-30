/* © 2026 Aditum — Aditum FieldOps — Detalle de factura (estilo factura) + acciones GTI */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onSnapshot, getDoc, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useTenant } from '../../lib/tenant';
import { useClients } from '../../lib/clients';
import { useChargeTypes } from '../../lib/chargeTypes';
import { Icon, Button, EmptyState, Field, Input, Select, Modal, toast } from '../../components/ui';
import { Fact, Facts, FiscalPill, ListSkeleton, Section } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { identLabel } from './Clients';
import { formatMoney, lineCalc, fiscalTone, FISCAL_CURRENCIES } from '../../lib/fiscal';
import type { AppCtx } from '../../lib/ctx';
import type { Invoice } from '../../lib/types';

interface DispLine { description: string; emitIva: boolean; amount: number; ivaIncluded: boolean }

export default function InvoiceDetail({ ctx, id }: { ctx: AppCtx; id: string }) {
  const { t } = useTranslation();
  const { tenant, tdoc } = useTenant();
  const clients = useClients();
  const chargeTypes = useChargeTypes();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [dispLines, setDispLines] = useState<DispLine[]>([]);
  const [acting, setActing] = useState(false);
  const [ncOpen, setNcOpen] = useState(false);
  const [ncAmount, setNcAmount] = useState('');
  const [ncReason, setNcReason] = useState('');

  useEffect(() => {
    return onSnapshot(tdoc('invoices', id), (snap) => {
      setInv(snap.exists() ? ({ id: snap.id, ...(snap.data() as any) } as Invoice) : null);
      setLoading(false);
    }, () => setLoading(false));
  }, [id]);

  // Líneas para mostrar: manual (inv.lines) o consolidada (invoiceItems por itemIds).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!inv) return setDispLines([]);
      if (Array.isArray(inv.lines) && inv.lines.length) {
        setDispLines(inv.lines.map((l) => ({ description: l.description, emitIva: l.emitIva !== false, amount: Number(l.amount), ivaIncluded: l.ivaIncluded === true })));
        return;
      }
      const ids: string[] = Array.isArray(inv.itemIds) ? inv.itemIds : [];
      const snaps = await Promise.all(ids.map((iid) => getDoc(tdoc('invoiceItems', iid))));
      if (cancelled) return;
      const ctMap = new Map(chargeTypes.items.map((c) => [c.id, c]));
      setDispLines(
        snaps.filter((s) => s.exists()).map((s) => {
          const d = s.data() as any;
          const ct = d.chargeTypeId ? ctMap.get(d.chargeTypeId) : null;
          return { description: d.description || d.equipmentSummary || d.soNum || 'Servicio', emitIva: ct ? ct.emitIva !== false : true, amount: Number(d.amount) || 0, ivaIncluded: true };
        })
      );
    })();
    return () => { cancelled = true; };
  }, [inv?.id, inv?.lines, chargeTypes.items.length]);

  const totals = useMemo(() => {
    let subtotal = 0, iva = 0, total = 0;
    const per = dispLines.map((l) => { const r = lineCalc(l.amount, l.emitIva, l.ivaIncluded); subtotal += r.subtotal; iva += r.iva; total += r.total; return r; });
    return { per, subtotal, iva, total };
  }, [dispLines]);

  if (loading) return <ListSkeleton />;
  if (!inv) return <EmptyState icon="receipt" title={t('invoice.notFound')} sub="" />;

  const receptor = clients.items.find((c) => c.id === inv.receptorId);
  const emisor = tenant?.branding?.appName || 'Aditum';
  const currency = inv.currency || 'CRC';
  const sent = !!inv.isElectronicBillSend;

  const run = async (fn: () => Promise<any>, okMsg: string) => {
    setActing(true);
    try { await fn(); toast(okMsg, 'success'); } catch (e: any) { toast(e?.message || 'Error', 'error'); } finally { setActing(false); }
  };
  const emit = () => run(() => httpsCallable(functions, 'emitElectronicInvoice')({ invoiceId: inv.id }), t('billing.emitOk'));
  const checkStatus = () => run(() => httpsCallable(functions, 'queryFiscalStatus')({ kind: 'invoice', id: inv.id }), t('billing.statusChecked'));
  const resend = () => run(() => httpsCallable(functions, 'resendFiscalEmail')({ kind: 'invoice', id: inv.id }), t('billing.resendOk'));
  const submitNc = async () => {
    const amount = Number(ncAmount);
    if (!amount || amount <= 0) return toast(t('billing.ncAmountErr'), 'error');
    if (!ncReason.trim()) return toast(t('billing.ncReasonErr'), 'error');
    await run(() => httpsCallable(functions, 'emitCreditNote')({ invoiceId: inv.id, amount, reason: ncReason.trim() }), t('billing.ncOk'));
    setNcOpen(false); setNcAmount(''); setNcReason('');
  };

  const total = inv.total ?? totals.total;

  const failed = fiscalTone(inv.electronicBillStatus) === 'err';

  return (
    <div className="fade-in">
      <PageHeader title={inv.num} back={() => ctx.go('billing')} />

      <div className="ad-stack">
        <Section
          flush
          title={t('invoice.summary')}
          actions={
            <>
              {!sent && (
                <div style={{ width: 104 }}>
                  <Select aria-label={t('invoice.currency')} value={currency} onChange={(e: any) => updateDoc(tdoc('invoices', inv.id), { currency: e.target.value }).catch(() => {})}>
                    {FISCAL_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </div>
              )}
              {sent && !inv.creditNoteId && <Button variant="danger" icon="x" disabled={acting} onClick={() => { setNcOpen(true); setNcAmount(String(total ?? '')); }}>{t('billing.creditNote')}</Button>}
              {sent && <Button icon="mail" disabled={acting} onClick={resend}>{t('billing.resend')}</Button>}
              {sent && <Button icon="refresh" disabled={acting} onClick={checkStatus}>{t('billing.checkStatus')}</Button>}
              {!sent && inv.receptorId && <Button variant="primary" icon="send" disabled={acting} onClick={emit}>{failed ? t('billing.retry') : t('billing.emit')}</Button>}
            </>
          }
        >
          <div className="ad-profile">
            <span className="ad-profile-ico" aria-hidden="true"><Icon name="receipt" size={32} /></span>
            <div style={{ minWidth: 0 }}>
              <h3>{formatMoney(total, currency)}</h3>
              <div className="ad-profile-meta">{receptor?.name || t('billing.noReceptor')}</div>
              <div className="ad-pills">
                <FiscalPill status={inv.electronicBillStatus} />
                {inv.creditNoteId && <span className="badge ad-pill">{t('invoice.credited', { amount: formatMoney(inv.creditedAmount, currency) })}</span>}
              </div>
              {inv.electronicBillResponse && failed && <div className="ad-alert">{inv.electronicBillResponse}</div>}
            </div>
          </div>
        </Section>

        <div className="ad-cols">
          <Section flush title={t('invoice.document')}>
            <Facts>
              <Fact label={t('invoice.issuer')} value={emisor} />
              <Fact label={t('invoice.emittedAt')} value={fmtDay(inv.emittedAt)} />
              <Fact label={t('invoice.currency')} value={currency} />
              <Fact wide label={t('billing.thConsecutive')} value={inv.referenceNumber} />
              <Fact wide label={t('invoice.numericKey')} value={inv.numericKey} />
              {inv.note && <Fact wide label={t('invoice.note')} value={inv.note} />}
            </Facts>
          </Section>
          <Section flush title={t('invoice.billTo')}>
            {receptor ? (
              <Facts>
                <Fact wide label={t('clients.name')} value={receptor.name} />
                {receptor.comercialName && <Fact label={t('clients.comercialName')} value={receptor.comercialName} />}
                <Fact label={identLabel(t, receptor.identType)} value={receptor.identNumber} />
                <Fact long label={t('clients.email')} value={receptor.email} />
                {receptor.direction && <Fact wide label={t('clients.direction')} value={receptor.direction} />}
              </Facts>
            ) : (
              <EmptyState icon="building" title={t('billing.noReceptor')} />
            )}
          </Section>
        </div>

        <Section flush title={t('invoice.lines')} count={dispLines.length}>
          <div className="ad-list">
            <table className="ad-table ad-table--static">
              <thead>
                <tr>
                  <th>{t('invoice.description')}</th>
                  <th className="ad-right">{t('invoice.subtotal')}</th>
                  <th className="ad-right">{t('invoice.iva')}</th>
                  <th className="ad-right">{t('invoice.lineTotal')}</th>
                </tr>
              </thead>
              <tbody>
                {dispLines.map((l, i) => (
                  <tr key={i}>
                    <td className="ad-td-main ad-td-wide"><span className="ad-name">{l.description}</span>{!l.emitIva && <span className="ad-meta">{t('chargeTypes.ivaExempt')}</span>}</td>
                    <td className="ad-nowrap ad-right" data-label={t('invoice.subtotal')}>{formatMoney(totals.per[i]?.subtotal, currency)}</td>
                    <td className="ad-nowrap ad-right" data-label={t('invoice.iva')}>{formatMoney(totals.per[i]?.iva, currency)}</td>
                    <td className="ad-nowrap ad-right" data-label={t('invoice.lineTotal')}><span className="ad-name">{formatMoney(totals.per[i]?.total, currency)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="ad-cols">
          <div className="ad-hide-phone" />
          <Section flush title={t('invoice.totals')}>
            <dl className="ad-totals">
              <div><dt>{t('invoice.subtotal')}</dt><dd>{formatMoney(inv.subtotal ?? totals.subtotal, currency)}</dd></div>
              <div><dt>{t('invoice.ivaTotal')}</dt><dd>{formatMoney(inv.tax ?? totals.iva, currency)}</dd></div>
              <div><dt>{t('invoice.total')}</dt><dd>{formatMoney(total, currency)}</dd></div>
            </dl>
          </Section>
        </div>
      </div>

      <Modal open={ncOpen} onClose={() => setNcOpen(false)} title={t('billing.ncTitle', { num: inv.num })} sub={t('billing.ncSub')}
        footer={<><Button variant="ghost" onClick={() => setNcOpen(false)}>{t('common.cancel')}</Button><Button variant="primary" icon="send" onClick={submitNc} disabled={acting}>{t('billing.ncEmit')}</Button></>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Field label={t('billing.ncAmount')} hint={t('billing.ncAmountHint')}><Input type="number" value={ncAmount} onChange={(e: any) => setNcAmount(e.target.value)} /></Field>
          <Field label={t('billing.ncReason')} required><Input value={ncReason} onChange={(e: any) => setNcReason(e.target.value)} /></Field>
        </div>
      </Modal>
    </div>
  );
}

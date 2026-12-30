/* © 2026 Aditum — Aditum FieldOps — Compositor de factura por líneas (estilo factura) */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { useTenant } from '../../lib/tenant';
import { useClients } from '../../lib/clients';
import { useChargeTypes } from '../../lib/chargeTypes';
import { Button, Field, Input, Select, EmptyState, toast } from '../../components/ui';
import { Fact, Facts, RowAct, RowActs, Section } from '../../components/std';
import { PageHeader } from './AdminShell';
import { identLabel } from './Clients';
import { currencySymbol, formatMoney, lineCalc, FISCAL_CURRENCIES } from '../../lib/fiscal';
import type { AppCtx } from '../../lib/ctx';

interface LineDraft { description: string; chargeTypeId: string; amount: string }

const emptyLine = (): LineDraft => ({ description: '', chargeTypeId: '', amount: '' });

export default function InvoiceComposer({ ctx, itemIds }: { ctx: AppCtx; itemIds?: string[] }) {
  const { t } = useTranslation();
  const { tenant, tdoc } = useTenant();
  const clients = useClients();
  const chargeTypes = useChargeTypes();
  const [receptorId, setReceptorId] = useState('');
  const [currency, setCurrency] = useState<'CRC' | 'USD'>('CRC');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sourceItemIds, setSourceItemIds] = useState<string[]>([]);

  // Precarga desde órdenes pendientes seleccionadas en la bandeja.
  useEffect(() => {
    const ids = (itemIds || []).filter(Boolean);
    if (!ids.length) return;
    setSourceItemIds(ids);
    (async () => {
      const snaps = await Promise.all(ids.map((id) => getDoc(tdoc('invoiceItems', id))));
      const items = snaps.filter((s) => s.exists()).map((s) => ({ id: s.id, ...(s.data() as any) }));
      if (!items.length) return;
      setLines(items.map((it) => ({ description: it.description || it.equipmentSummary || it.soNum || '', chargeTypeId: it.chargeTypeId || '', amount: it.amount != null ? String(it.amount) : '' })));
      const recs = [...new Set(items.map((it) => it.clientId).filter(Boolean))];
      if (recs.length === 1) setReceptorId(recs[0] as string);
      const curs = [...new Set(items.map((it) => it.currency).filter(Boolean))];
      if (curs.length === 1) setCurrency(curs[0] === 'USD' ? 'USD' : 'CRC');
    })();
  }, []);

  const emisor = tenant?.branding?.appName || 'Aditum';
  const receptor = clients.items.find((c) => c.id === receptorId);
  const ctById = (id: string) => chargeTypes.items.find((c) => c.id === id);
  const emitIvaOf = (id: string) => { const c = ctById(id); return c ? c.emitIva !== false : true; };

  const calc = useMemo(() => {
    let subtotal = 0, iva = 0, total = 0;
    const per = lines.map((l) => {
      const r = lineCalc(Number(l.amount) || 0, emitIvaOf(l.chargeTypeId), false);
      subtotal += r.subtotal; iva += r.iva; total += r.total;
      return r;
    });
    return { per, subtotal, iva, total };
  }, [lines, chargeTypes.items]);

  const setLine = (i: number, patch: Partial<LineDraft>) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const addLine = () => setLines((ls) => [...ls, emptyLine()]);
  const removeLine = (i: number) => setLines((ls) => (ls.length > 1 ? ls.filter((_, idx) => idx !== i) : ls));

  const isStarted = (l: LineDraft) => !!(l.description.trim() || Number(l.amount) > 0 || l.chargeTypeId);
  const isComplete = (l: LineDraft) => !!(l.description.trim() && Number(l.amount) > 0 && l.chargeTypeId);
  const valid = !!receptorId && lines.some(isComplete) && lines.filter(isStarted).every(isComplete);

  const submit = async () => {
    if (!receptorId) return toast(t('invoice.needReceptor'), 'error');
    if (lines.filter(isStarted).some((l) => !l.chargeTypeId)) return toast(t('invoice.needChargeType'), 'error');
    const payloadLines = lines
      .filter(isComplete)
      .map((l) => ({ description: l.description.trim(), chargeTypeId: l.chargeTypeId, amount: Number(l.amount) }));
    if (!payloadLines.length) return toast(t('invoice.needLine'), 'error');
    setBusy(true);
    try {
      const res: any = await httpsCallable(functions, 'createManualInvoice')({ receptorId, currency, note: note.trim(), lines: payloadLines, sourceItemIds });
      const d = res.data || {};
      if (d.ok) {
        toast(t('invoice.emitted', { num: d.num }), 'success');
      } else {
        toast(t('invoice.createdButError', { error: d.error || '' }), 'error');
      }
      if (d.invoiceId) ctx.go('invoiceDetail', { id: d.invoiceId });
      else ctx.go('billing');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sym = currencySymbol(currency);

  return (
    <div className="fade-in">
      <PageHeader title={t('invoice.newTitle')} back={() => ctx.go('billing')} />

      <div className="ad-stack">
        <Section flush title={t('invoice.billTo')}>
          {clients.items.length === 0 && !clients.loading ? (
            <EmptyState icon="building" title={t('invoice.noClients')} sub={t('invoice.noClientsSub')} action={<Button icon="plus" onClick={() => ctx.go('clients')}>{t('clients.add')}</Button>} />
          ) : (
            <>
              <div className="ad-sec-body">
                <div className="form-grid">
                  <Field label={t('billing.thReceptor')} required>
                    <Select value={receptorId} onChange={(e: any) => setReceptorId(e.target.value)}>
                      <option value="">{t('invoice.selectReceptor')}</option>
                      {clients.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </Field>
                  <Field label={t('invoice.currency')}>
                    <Select value={currency} onChange={(e: any) => setCurrency(e.target.value)}>
                      {FISCAL_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </Select>
                  </Field>
                </div>
              </div>
              {receptor && (
                <Facts>
                  <Fact label={identLabel(t, receptor.identType)} value={receptor.identNumber} />
                  {receptor.comercialName && <Fact label={t('clients.comercialName')} value={receptor.comercialName} />}
                  <Fact long label={t('clients.email')} value={receptor.email} />
                  {receptor.direction && <Fact long label={t('clients.direction')} value={receptor.direction} />}
                  <Fact label={t('invoice.issuer')} value={emisor} />
                </Facts>
              )}
            </>
          )}
        </Section>

        <Section flush title={t('invoice.lines')} count={lines.length} sub={t('invoice.chargeTypeHint')} actions={<Button icon="plus" onClick={addLine}>{t('invoice.addLine')}</Button>}>
          <div className="ad-list">
            <table className="ad-table ad-table--static">
              <thead>
                <tr>
                  <th>{t('invoice.description')}</th>
                  <th style={{ width: 190 }}>{t('invoice.chargeType')}</th>
                  <th style={{ width: 160 }} className="ad-right">{t('invoice.amount')}</th>
                  <th className="ad-right">{t('invoice.iva')}</th>
                  <th className="ad-right">{t('invoice.lineTotal')}</th>
                  <th aria-label={t('common.actions')} />
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="ad-td-main ad-td-wide" data-label={t('invoice.description')}><Input aria-label={t('invoice.description')} placeholder={t('invoice.descriptionPh')} value={l.description} onChange={(e: any) => setLine(i, { description: e.target.value })} /></td>
                    <td data-label={t('invoice.chargeType')}>
                      <Select aria-label={t('invoice.chargeType')} value={l.chargeTypeId} onChange={(e: any) => setLine(i, { chargeTypeId: e.target.value })}>
                        <option value="">{t('invoice.selectChargeType')}</option>
                        {chargeTypes.items.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </Select>
                    </td>
                    <td data-label={t('invoice.amount')}>
                      <div className="ad-money">
                        <span aria-hidden="true">{sym}</span>
                        <input className="input" type="number" aria-label={t('invoice.amount')} value={l.amount} onChange={(e) => setLine(i, { amount: e.target.value })} />
                      </div>
                    </td>
                    <td className="ad-nowrap ad-right" data-label={t('invoice.iva')}>{calc.per[i].iva ? formatMoney(calc.per[i].iva, currency) : (emitIvaOf(l.chargeTypeId) ? formatMoney(0, currency) : t('invoice.noIva'))}</td>
                    <td className="ad-nowrap ad-right" data-label={t('invoice.lineTotal')}><span className="ad-name">{formatMoney(calc.per[i].total, currency)}</span></td>
                    <RowActs><RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeLine(i)} disabled={lines.length <= 1} /></RowActs>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="ad-cols">
          <Section title={t('invoice.note')}>
            <Field hint={t('invoice.noteHint')}>
              <Input aria-label={t('invoice.note')} value={note} onChange={(e: any) => setNote(e.target.value)} />
            </Field>
          </Section>
          <Section flush title={t('invoice.totals')}>
            <dl className="ad-totals">
              <div><dt>{t('invoice.subtotal')}</dt><dd>{formatMoney(calc.subtotal, currency)}</dd></div>
              <div><dt>{t('invoice.ivaTotal')}</dt><dd>{formatMoney(calc.iva, currency)}</dd></div>
              <div><dt>{t('invoice.total')}</dt><dd>{formatMoney(calc.total, currency)}</dd></div>
            </dl>
          </Section>
        </div>

        <div className="ad-foot ad-foot--page">
          <Button onClick={() => ctx.go('billing')}>{t('common.cancel')}</Button>
          <Button variant="primary" icon="send" onClick={submit} disabled={busy || !valid}>{busy ? '…' : t('invoice.emitBtn')}</Button>
        </div>
      </div>
    </div>
  );
}

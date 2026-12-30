/* © 2026 Aditum — Aditum FieldOps — Service-order detail (admin) */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon, Button, Modal, Field, Input, Select, Textarea, EmptyState, SOStatusBadge, MediaGallery, EquipmentConditionBadge, CONDITIONS, toast, confirmDialog } from '../../components/ui';
import { Section, Facts, Fact, ListSkeleton } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { useServiceOrder, useServiceOrderActions, soEquipments } from '../../lib/serviceOrders';
import { useAuth } from '../../lib/auth';
import DynamicChecklist from '../../components/DynamicChecklist';
import { VisitBar } from '../../components/visits';
import { visitWorkedMinutes, fmtDuration } from '../../lib/time';
import type { AppCtx } from '../../lib/ctx';

function VisitsTimeline({ so }: { so: any }) {
  const { t } = useTranslation();
  const visits = so.visits || [];
  const lastId = visits.length ? visits[visits.length - 1].id : '';
  const [over, setOver] = useState<Record<string, boolean>>({});
  if (!visits.length) return null;
  const isOpen = (vid: string) => (vid in over ? over[vid] : vid === lastId);
  const toggle = (vid: string) => setOver((p) => ({ ...p, [vid]: !isOpen(vid) }));
  const totalMin = visits.reduce((a: number, v: any) => a + visitWorkedMinutes(v), 0);
  return (
    <Section flush title={t('ticketDetail.visitsTitle', { count: visits.length })} sub={totalMin > 0 ? `${t('serviceOrders.totalHours')}: ${fmtDuration(totalMin)}` : undefined}>
      <div style={{ paddingBottom: 8 }}>
        {visits.map((v: any, idx: number) => {
          const photos = (so.evidence || []).filter((e: any) => e.visitId === v.id).map((e: any) => ({ id: e.id, file: e.file, type: e.type, desc: e.desc || '', date: e.date || '', name: e.name }));
          const open = isOpen(v.id);
          const dayMin = visitWorkedMinutes(v);
          const closed = (v.segments || []).filter((s: any) => s.end);
          return (
            <div key={v.id}>
              <VisitBar index={idx} dateStr={v.date} meta={v.techName} preview={dayMin > 0 ? fmtDuration(dayMin) + (v.note ? ' · ' + v.note : '') : v.note} count={photos.length} open={open} onToggle={() => toggle(v.id)} />
              {open && (
                <div className="fade-in" style={{ padding: '0 16px 16px 73px' }}>
                  {dayMin > 0 && (
                    <div style={{ marginBottom: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>{fmtDuration(dayMin)}</span>
                      {closed.map((s: any, i: number) => (
                        <span key={i} className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)', marginLeft: 8 }}>{s.start.slice(11)}–{(s.end || '').slice(11)}</span>
                      ))}
                    </div>
                  )}
                  {v.note ? <p style={{ margin: '0 0 10px', fontSize: 13.5, lineHeight: 1.55 }}>{v.note}</p> : null}
                  {photos.length > 0 && <MediaGallery items={photos} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export default function ServiceOrderDetail({ ctx, id }: { ctx: AppCtx; id: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { order: so, loading } = useServiceOrder(id);
  const actions = useServiceOrderActions();
  const [reschedOpen, setReschedOpen] = useState(false);
  const [resched, setResched] = useState({ date: '', time: '08:00', techId: '', durationMin: 60, notes: '' });
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectComment, setRejectComment] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <Section title={t('serviceOrders.orderCard')} flush><ListSkeleton rows={4} /></Section>;
  if (!so) return <EmptyState icon="calendar" title={t('serviceOrders.notFound')} sub="" />;

  const techName = (tid: string | null) => ctx.db.technicians.find((x) => x.id === tid)?.name || '—';
  const eq = so.equipmentSnapshot || ({} as any);
  const isDemand = (so.mode || 'periodico') === 'demanda';
  const isAdmin = user?.role === 'admin';
  const inReview = so.status === 'EN_REVISION';
  const canCancel = ['PROGRAMADA', 'NOTIFICADA', 'CONFIRMADA', 'REAGENDADA'].includes(so.status);
  const canResched = canCancel;
  const hasActions = canCancel || !!so.reportShare?.url || (inReview && isAdmin);
  const equipments = soEquipments(so);
  const checklist = (so.checklist || []) as any[];
  const looseEvidence = (so.evidence || []).filter((e) => !e.visitId);

  const setEqCondition = async (equipmentId: string, condition: string) => {
    const equipments = ((so as any).equipments || []).map((e: any) => (e.equipmentId === equipmentId ? { ...e, condition } : e));
    try { await actions.update(so.id, { equipments } as any); } catch (e: any) { toast(e?.message || 'Error', 'error'); }
  };

  const approve = async () => {
    setBusy(true);
    try {
      await actions.approve(so.id);
      toast(t('serviceOrders.approved'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const doReject = async () => {
    if (!rejectComment.trim()) { toast(t('serviceOrders.rejectReasonErr'), 'error'); return; }
    setBusy(true);
    try {
      await actions.reject(so.id, rejectComment.trim());
      setRejectOpen(false);
      setRejectComment('');
      toast(t('serviceOrders.rejected'), 'success');
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const ok = await confirmDialog({ title: t('serviceOrders.cancelTitle'), message: t('serviceOrders.cancelMsg'), tone: 'danger', confirmLabel: t('serviceOrders.cancelBtn') });
    if (!ok) return;
    await actions.cancel(so, t('serviceOrders.cancelledByAdmin'));
    toast(t('serviceOrders.cancelled'), 'success');
  };

  const doResched = async () => {
    if (!resched.date) return;
    await actions.reschedule(so, resched.date, resched.time, resched.techId || null, undefined, {
      durationMin: Number(resched.durationMin) || 60,
      notes: resched.notes,
    });
    setReschedOpen(false);
    toast(t('serviceOrders.edited'), 'success');
  };

  const lightboxItems = (so.photos || []).map((p) => ({ id: p.id, file: p.url, type: 'image' as const, desc: p.desc || '', date: p.at || '' }));

  return (
    <div className="fade-in">
      <PageHeader title={so.num} back={() => ctx.back()} />

      <div className="ad-stack">
        <Section
          flush
          title={t('serviceOrders.orderCard')}
          actions={hasActions && (
            <>
              {so.reportShare?.url && (
                <Button icon="external" onClick={() => window.open(so.reportShare.url!, '_blank')}>{t('serviceOrders.viewReport')}</Button>
              )}
              {canCancel && <Button variant="danger" icon="x" onClick={cancel}>{t('serviceOrders.cancelBtn')}</Button>}
              {inReview && isAdmin && <Button variant="danger" icon="x" onClick={() => setRejectOpen(true)} disabled={busy}>{t('serviceOrders.rejectBtn')}</Button>}
              {inReview && isAdmin && <Button variant="primary" icon="check" onClick={approve} disabled={busy}>{busy ? '…' : t('serviceOrders.approveBtn')}</Button>}
              {canResched && <Button variant="primary" icon="edit" onClick={() => { setResched({ date: so.scheduledDate, time: so.scheduledTime, techId: so.techId || '', durationMin: so.durationMin || 60, notes: so.notes || '' }); setReschedOpen(true); }}>{t('serviceOrders.editBtn')}</Button>}
            </>
          )}
        >
          <div className="ad-profile">
            <span className="ad-profile-ico" aria-hidden="true"><Icon name={isDemand ? 'wrench' : 'cpu'} size={32} /></span>
            <div style={{ minWidth: 0 }}>
              <h3>{(equipments.length > 1 ? t('serviceOrders.nEquipment', { count: equipments.length }) : eq.typeName || so.title) || so.num}</h3>
              {so.client?.name && <div className="ad-profile-meta">{so.client.name}</div>}
              <div className="ad-pills">
                <SOStatusBadge status={so.status} />
                <span className="badge ad-pill">{t('serviceOrders.mode_' + (so.mode || 'periodico'))}</span>
                <span className="badge ad-pill">{t('serviceOrders.type_' + so.type)}</span>
                {so.notify?.confirmedAt && (
                  <span className="badge ad-pill ad-pill--ok">
                    <Icon name="checkCircle" size={13} />
                    {t('serviceOrders.confirmedBy_' + (so.notify.confirmedVia || 'cliente'))}
                  </span>
                )}
              </div>
            </div>
          </div>
        </Section>

        <div className="ad-cols">
          <Section flush title={t('serviceOrders.visit')}>
            <Facts>
              <Fact label={t('serviceOrders.fDate')} value={fmtDay(so.scheduledDate)} />
              <Fact label={t('serviceOrders.fTime')} value={so.scheduledTime} />
              <Fact label={t('serviceOrders.fTech')} value={techName(so.techId)} />
              <Fact label={t('serviceOrders.noticeDate')} value={so.skipNotice ? t('serviceOrders.noNotice') : fmtDay(so.notify?.noticeDate)} />
              <Fact label={t('serviceOrders.noticeSent')} value={fmtDay(so.notify?.noticeSentAt)} />
              <Fact label={t('serviceOrders.started')} value={fmtDay(so.startedAt)} />
              <Fact label={t('serviceOrders.finished')} value={fmtDay(so.finishedAt)} />
            </Facts>
          </Section>

          <Section flush title={t('contracts.secClient')}>
            <Facts>
              <Fact label={t('contracts.fClient')} value={so.client?.name} />
              <Fact label={t('contracts.fClientPhone')} value={so.client?.phone} />
              <Fact long label={t('contracts.fClientEmail')} value={so.client?.email} />
              {isDemand && <Fact label={t('serviceOrders.fSite')} value={so.site} />}
              {isDemand && <Fact wide label={t('serviceOrders.fAddress')} value={so.address} />}
              {so.notes && <Fact wide label={t('serviceOrders.fNotes')} value={so.notes} />}
            </Facts>
          </Section>
        </div>

        <div className="ad-cols ad-cols--side">
          <div className="ad-stack">
            {isDemand && (so.description || so.instructions || so.expected || so.doneConditions || so.evidenceReq) && (
              <Section flush title={t('serviceOrders.briefing')}>
                <Facts>
                  {so.description && <Fact wide label={t('serviceOrders.fDescription')} value={so.description} />}
                  {so.instructions && <Fact wide label={t('ticketDetail.instructions')} value={so.instructions} />}
                  {so.expected && <Fact wide label={t('ticketDetail.expected')} value={so.expected} />}
                  {so.doneConditions && <Fact wide label={t('ticketDetail.doneConditions')} value={so.doneConditions} />}
                  {so.evidenceReq && <Fact wide label={t('ticketDetail.evidenceReq')} value={so.evidenceReq} />}
                </Facts>
              </Section>
            )}

            {/* Demanda: checklist ad-hoc a nivel orden */}
            {isDemand && checklist.length > 0 && (
              <Section title={<>{t('serviceOrders.checklist')}<span className="ad-count">{checklist.filter((it) => it.done).length}/{checklist.length}</span></>}>
                <ul className="ad-lines">
                  {checklist.map((it) => (
                    <li key={it.id}>
                      <Icon name={it.done ? 'checkCircle' : 'circle'} size={18} className={it.done ? 'done' : ''} />
                      <span>{it.text}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {/* Periódico/correctivo: una sección de checklist por equipo */}
            {!isDemand && equipments.map((e, i) => (
              <Section
                key={e.equipmentId || i}
                title={(e.equipmentSnapshot?.typeName || t('serviceOrders.equipmentCard')) + (e.checklistTemplateVersion ? ` · v${e.checklistTemplateVersion}` : '')}
                sub={[[e.equipmentSnapshot?.brand, e.equipmentSnapshot?.model].filter(Boolean).join(' '), e.equipmentSnapshot?.serial && `S/N ${e.equipmentSnapshot.serial}`, e.equipmentSnapshot?.location].filter(Boolean).join(' · ')}
              >
                <div className="ad-equip-cond">
                  <span>{t('equipment.condition')}</span>
                  {isAdmin ? (
                    <Select aria-label={t('equipment.condition')} value={e.condition || 'operativo'} onChange={(ev: any) => setEqCondition(e.equipmentId, ev.target.value)}>
                      {CONDITIONS.map((c) => <option key={c} value={c}>{t('equipment.cond_' + c)}</option>)}
                    </Select>
                  ) : (
                    <EquipmentConditionBadge condition={e.condition} size="sm" />
                  )}
                </div>
                {(e.checklist?.length || 0) > 0
                  ? <DynamicChecklist items={e.checklist as any} mode="readonly" />
                  : <p className="ad-text">{t('serviceOrders.checklistPending')}</p>}
              </Section>
            ))}

            {isDemand && (so.visits || []).length > 0 && <VisitsTimeline so={so} />}

            {/* Evidencia libre sin visita (la de cada día se muestra en el acordeón de visitas). */}
            {looseEvidence.length > 0 && (
              <Section title={t('serviceOrders.evidence')} count={looseEvidence.length}>
                <MediaGallery items={looseEvidence.map((e) => ({ id: e.id, file: e.file, type: e.type, desc: e.desc || '', date: e.date || '', name: e.name }))} captions />
              </Section>
            )}

            {lightboxItems.length > 0 && (
              <Section title={t('serviceOrders.photos')} count={lightboxItems.length}>
                <MediaGallery items={lightboxItems} />
              </Section>
            )}

            {so.observations && <Section title={t('serviceOrders.observations')}><p className="ad-text">{so.observations}</p></Section>}
            {so.techObs && <Section title={t('ticketDetail.techObs')}><p className="ad-text">{so.techObs}</p></Section>}

            {((so.materials && so.materials.length > 0) || so.materialsNote) && (
              <Section title={t('materials.reported')}>
                {so.materials && so.materials.length > 0 && (
                  <ul className="ad-lines">
                    {so.materials.map((mt, i) => (
                      <li key={i}>
                        <b style={{ minWidth: 34 }}>{mt.qty}×</b>
                        <span><b>{mt.name}</b>{mt.comment ? ` · ${mt.comment}` : ''}{!mt.productId && <span className="tag" style={{ marginLeft: 6 }}>extra</span>}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {so.materialsNote && <p className="ad-text" style={{ marginTop: so.materials?.length ? 14 : 0 }}>{so.materialsNote}</p>}
              </Section>
            )}

            {so.signature && (
              <Section title={t('serviceOrders.signature')}>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <img src={so.signature.url} alt={t('serviceOrders.signature')} style={{ height: 90, maxWidth: '100%', background: '#fff', border: '1px solid #eef0f3', borderRadius: 12, padding: 6 }} />
                  <div>
                    <span className="ad-name">{so.signature.name}</span>
                    <span className="ad-meta">{so.signature.idNumber}</span>
                    <span className="ad-meta">{fmtDay(so.signature.at)}</span>
                  </div>
                </div>
              </Section>
            )}

            {/* Comentarios internos + aprobación (incluye los de órdenes migradas desde OT). No van al reporte público. */}
            {((so.comments || []).length > 0 || so.approval) && (
              <Section title={t('ticketDetail.comments')}>
                <ul className="ad-lines">
                  {so.approval && (
                    <li>
                      <Icon name="checkCircle" size={18} className="done" />
                      <span>
                        <b>{t('ticketDetail.approved')}</b>{so.approval.comment ? ` · ${so.approval.comment}` : ''}
                        <span className="ad-meta">{fmtDay(so.approval.at)} · {so.approval.by}</span>
                      </span>
                    </li>
                  )}
                  {[...(so.comments || [])].reverse().map((c: any, i: number) => (
                    <li key={i}>
                      <span style={{ whiteSpace: 'pre-wrap', minWidth: 0, overflowWrap: 'anywhere' }}>
                        {c.text}
                        <span className="ad-meta">{c.type ? t('comments.' + c.type, { defaultValue: c.type }) + ' · ' : ''}{fmtDay(c.at)} · {c.by}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>

          <Section title={t('serviceOrders.history')}>
            <ol className="ad-tl">
              {[...(so.history || [])].reverse().map((h, i) => (
                <li key={i}>
                  <SOStatusBadge status={h.status as any} size="sm" />
                  {h.note && <div className="ad-tl-note">{h.note}</div>}
                  <div className="ad-tl-at">{fmtDay(h.at)} · {h.by}</div>
                </li>
              ))}
            </ol>
          </Section>
        </div>
      </div>

      <Modal open={reschedOpen} onClose={() => setReschedOpen(false)} title={t('serviceOrders.editTitle')} sub={so.num} width={620}
        footer={<>
          <Button variant="ghost" onClick={() => setReschedOpen(false)}>{t('common.cancel')}</Button>
          <Button onClick={doResched}>{t('common.save')}</Button>
        </>}>
        <div className="form-grid">
          <Field label={t('serviceOrders.fDate')} required>
            <Input type="date" value={resched.date} onChange={(e: any) => setResched((p) => ({ ...p, date: e.target.value }))} />
          </Field>
          <Field label={t('serviceOrders.fTime')}>
            <Input type="time" value={resched.time} onChange={(e: any) => setResched((p) => ({ ...p, time: e.target.value }))} />
          </Field>
          <Field label={t('serviceOrders.fTech')}>
            <Select value={resched.techId} onChange={(e: any) => setResched((p) => ({ ...p, techId: e.target.value }))}>
              <option value="">{t('common.unassigned')}</option>
              {ctx.db.technicians.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
          </Field>
          <Field label={t('serviceOrders.fDuration')} hint={t('serviceOrders.fDurationHint')}>
            <Input type="number" min={15} max={480} step={15} value={resched.durationMin} onChange={(e: any) => setResched((p) => ({ ...p, durationMin: e.target.value }))} />
          </Field>
        </div>
        <Field label={t('serviceOrders.fNotes')}>
          <Textarea rows={3} value={resched.notes} onChange={(e: any) => setResched((p) => ({ ...p, notes: e.target.value }))} />
        </Field>
        <p style={{ fontSize: 12.5, color: 'var(--text-3)', margin: '6px 0 0' }}>{t('serviceOrders.reschedHint')}</p>
      </Modal>

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title={t('serviceOrders.rejectTitle')} sub={so.num} width={520}
        footer={<>
          <Button variant="ghost" onClick={() => setRejectOpen(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" onClick={doReject} disabled={busy}>{busy ? '…' : t('serviceOrders.rejectBtn')}</Button>
        </>}>
        <Field label={t('serviceOrders.rejectReason')} required>
          <Textarea rows={4} value={rejectComment} onChange={(e: any) => setRejectComment(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}

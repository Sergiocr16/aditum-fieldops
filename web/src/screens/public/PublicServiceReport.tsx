/* © 2026 Aditum — Aditum FieldOps — Public read-only service report (/r/:token) */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../lib/firebase';
import { BrandLogo, Icon, SOStatusBadge, MediaGallery, LangSwitcher, EquipmentConditionBadge } from '../../components/ui';
import { brandVars } from '../../lib/branding';
import DynamicChecklist from '../../components/DynamicChecklist';
import { Fact, Facts, Section } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { VisitBar } from '../../components/visits';
import { fmtDuration } from '../../lib/time';
import { PublicError } from './PublicView';

function PublicVisits({ visits, evidence }: { visits: any[]; evidence: any[] }) {
  const { t } = useTranslation();
  const lastId = visits.length ? visits[visits.length - 1].id : '';
  const [over, setOver] = useState<Record<string, boolean>>({});
  const isOpen = (vid: string) => (vid in over ? over[vid] : vid === lastId);
  const toggle = (vid: string) => setOver((p) => ({ ...p, [vid]: !isOpen(vid) }));
  const totalMin = visits.reduce((a, v) => a + (v.minutes || 0), 0);
  return (
    <Section flush title={t('public.visitsLabel')} count={visits.length}
      actions={totalMin > 0 && <span className="badge ad-pill">{t('serviceOrders.totalHours')}: {fmtDuration(totalMin)}</span>}>
      {visits.map((v: any, idx: number) => {
        const photos = evidence.filter((e) => e.visitId === v.id).map((e: any, i: number) => ({ id: 'v' + idx + '-' + i, file: e.file, type: e.type, desc: e.desc || '', date: e.date || '', name: e.name }));
        const open = isOpen(v.id);
        return (
          <div key={v.id} className="pub-visit">
            <VisitBar index={idx} dateStr={v.date} meta={[v.minutes ? fmtDuration(v.minutes) : '', v.techName].filter(Boolean).join(' · ')} preview={v.note} count={photos.length} open={open} onToggle={() => toggle(v.id)} />
            {open && (v.note || photos.length > 0) && (
              <div className="fade-in pub-visit-body">
                {v.note && <p className="ad-text">{v.note}</p>}
                {photos.length > 0 && <MediaGallery items={photos} />}
              </div>
            )}
          </div>
        );
      })}
    </Section>
  );
}

export default function PublicServiceReport() {
  const { t } = useTranslation();
  const { token } = useParams();
  const [report, setReport] = useState<any>(null);
  const [branding, setBranding] = useState<any>(null);
  const [err, setErr] = useState<'desactivado' | 'expirado' | '404' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const fn = httpsCallable(functions, 'getPublicServiceReport');
        const res: any = await fn({ token });
        if (!cancelled) { setReport(res.data.report); setBranding(res.data.branding || null); }
      } catch (e: any) {
        if (cancelled) return;
        const code = e?.details?.reason || '404';
        setErr(code === 'disabled' || code === 'used' ? 'desactivado' : code === 'expired' ? 'expirado' : '404');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  if (loading)
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-2)' }}>
        <span className="spin" style={{ marginRight: 10 }}><Icon name="refresh" size={18} /></span>
        {t('public.loading')}
      </div>
    );
  if (err || !report) return <PublicError type={err || '404'} />;

  const eq = report.equipment || {};
  const isDemand = (report.mode || 'periodico') === 'demanda';
  const equipments = report.equipments || [];
  const visits = report.visits || [];
  const photos = (report.photos || []).map((p: any, i: number) => ({ id: 'p' + i, file: p.url, type: 'image' as const, desc: p.desc || '', date: p.at || '' }));
  // Evidencia suelta (sin día): la de cada visita se muestra en el acordeón de visitas.
  const looseEvidence = (report.evidence || []).filter((e: any) => !e.visitId);
  const evidence = looseEvidence.map((e: any, i: number) => ({ id: 'e' + i, file: e.file, type: e.type, desc: e.desc || '', date: e.date || '', name: e.name }));

  const checklist = report.checklist || [];
  const single = equipments.length === 1 ? equipments[0].equipmentSnapshot || eq : eq;
  const heading = isDemand
    ? report.title || t('publicReport.title')
    : equipments.length > 1 ? t('serviceOrders.nEquipment', { count: equipments.length }) : single.typeName || t('publicReport.title');

  return (
    <div className="pub-page" style={brandVars(branding?.primaryColor, branding?.accentColor) as React.CSSProperties}>
      <div className="pub-wrap">
        <header className="pub-top">
          <div className={'an-brand' + (branding?.logoUrl ? ' an-brand--tenant' : '')}>
            <BrandLogo logoUrl={branding?.logoUrl} height={28} />
          </div>
          <LangSwitcher />
        </header>

        <main className="ad-stack">
          <div className="ad-hero">
            <span className="ad-hero-badge" aria-hidden="true"><Icon name={isDemand ? 'wrench' : 'cpu'} size={20} /></span>
            <div className="ad-hero-text">
              {heading !== t('publicReport.title') && <span className="ad-hero-eyebrow">{t('publicReport.title')}</span>}
              <h1>{heading}</h1>
              {!isDemand && <p>{t('publicReport.sub', { type: t('serviceOrders.type_' + report.type) })}</p>}
            </div>
            <div className="pub-hero-pills">
              <span className="badge ad-pill">{report.num}</span>
              <SOStatusBadge status={report.status} />
            </div>
          </div>

          <Section flush title={t('publicReport.summary')}>
            <Facts>
              <Fact label={t('publicReport.client')} value={report.clientName} />
              {isDemand ? (
                <Fact label={t('serviceOrders.fSite')} value={report.site || report.address} />
              ) : equipments.length > 1 ? (
                <Fact label={t('publicReport.equipment')} value={t('serviceOrders.nEquipment', { count: equipments.length })} />
              ) : (
                <>
                  <Fact label={t('publicReport.equipment')} value={[eq.typeName, eq.brand, eq.model].filter(Boolean).join(' ')} />
                  <Fact label={t('publicReport.serial')} value={eq.serial} />
                  <Fact label={t('publicReport.location')} value={eq.location} />
                </>
              )}
              <Fact label={t('publicReport.tech')} value={report.techName} />
              <Fact label={t('publicReport.date')} value={fmtDay(report.finishedAt || report.scheduledDate)} />
            </Facts>
          </Section>

          {isDemand && (report.description || report.instructions || report.expected) && (
            <Section flush title={t('public.requested')}>
              <Facts>
                {report.description && <Fact wide label={t('public.description')} value={report.description} />}
                {report.instructions && <Fact wide label={t('public.instructions')} value={report.instructions} />}
                {report.expected && <Fact wide label={t('public.expected')} value={report.expected} />}
              </Facts>
            </Section>
          )}

          {/* Demanda: lo que hizo el técnico (igual que el link público viejo de las OT) */}
          {isDemand && (report.techNote || report.techObs) && (
            <Section flush title={t('public.workDone')} sub={report.readyAt ? `${t('public.markedReady')}: ${fmtDay(report.readyAt)}` : undefined}>
              <Facts>
                {report.techNote && <Fact wide label={t('public.techDesc')} value={report.techNote} />}
                {report.techObs && <Fact wide label={t('public.techObs')} value={report.techObs} />}
              </Facts>
            </Section>
          )}

          {/* Demanda: checklist ad-hoc */}
          {isDemand && checklist.length > 0 && (
            <Section title={<>{t('publicReport.checklist')}<span className="ad-count">{checklist.filter((it: any) => it.done).length}/{checklist.length}</span></>}>
              <ul className="ad-lines">
                {checklist.map((it: any, i: number) => (
                  <li key={i}>
                    <Icon name={it.done ? 'checkCircle' : 'circle'} size={18} className={it.done ? 'done' : ''} />
                    <span>{it.label}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Periódico/correctivo: una sección de checklist por equipo */}
          {!isDemand && equipments.map((e: any, i: number) => {
            const snap = e.equipmentSnapshot || {};
            return (e.checklist || []).length > 0 && (
              <Section key={i} title={snap.typeName || t('publicReport.equipment')}
                sub={[[snap.brand, snap.model].filter(Boolean).join(' '), snap.serial ? `S/N ${snap.serial}` : '', snap.location].filter(Boolean).join(' · ')}
                actions={e.condition && <EquipmentConditionBadge condition={e.condition} size="sm" />}>
                <DynamicChecklist items={e.checklist} mode="readonly" />
              </Section>
            );
          })}

          {isDemand && visits.length > 0 && <PublicVisits visits={visits} evidence={report.evidence || []} />}

          {evidence.length > 0 && (
            <Section title={t(isDemand && visits.length > 0 ? 'public.otherEvidence' : 'serviceOrders.evidence')} count={evidence.length}><MediaGallery items={evidence} /></Section>
          )}

          {photos.length > 0 && (
            <Section title={t('publicReport.photos')} count={photos.length}><MediaGallery items={photos} /></Section>
          )}

          {report.observations && (
            <Section title={t('publicReport.observations')}><p className="ad-text">{report.observations}</p></Section>
          )}

          {isDemand && report.approval && (
            <Section title={t('public.approval')} sub={[fmtDay(report.approval.at), report.approval.by].filter(Boolean).join(' · ')}
              actions={<span className="badge ad-pill ad-pill--ok"><Icon name="checkCircle" size={13} />{t('public.approvedTitle')}</span>}>
              {report.approval.comment && <p className="ad-text">{report.approval.comment}</p>}
            </Section>
          )}

          {report.signature && (
            <Section title={t('publicReport.signature')}
              actions={<span className="badge ad-pill ad-pill--ok"><Icon name="checkCircle" size={13} />{t('publicReport.accepted')}</span>}>
              <div className="pub-sign">
                <img src={report.signature.url} alt={t('publicReport.signature')} />
                <div>
                  <span className="ad-name">{report.signature.name}</span>
                  <span className="ad-meta">{report.signature.idNumber}</span>
                  <span className="ad-meta">{fmtDay(report.signature.at)}</span>
                </div>
              </div>
            </Section>
          )}
        </main>

        <p className="pub-foot">{t('brand.developedBy')}</p>
      </div>
    </div>
  );
}

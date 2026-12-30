/* © 2026 Aditum — Aditum FieldOps — Contracts list (admin) */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, EmptyState } from '../../components/ui';
import { ActivePill, ListSkeleton, MainCell, NoMatches, Section, Segmented, rowOpen } from '../../components/std';
import { PageHeader } from './AdminShell';
import { useContracts } from '../../lib/contracts';
import { useEquipment } from '../../lib/equipment';
import { fmtDay } from '../../lib/dates';
import type { AppCtx } from '../../lib/ctx';

export function perLabel(t: any, months: number | null | undefined): string {
  if (!months) return '—';
  if (months < 1) return t('contracts.per_quincenal'); // 0.5 = quincenal ('per_0.5' chocaría con el separador '.' de i18next)
  return t('contracts.per_' + months);
}

export default function Contracts({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { contracts, loading } = useContracts();
  const { equipment } = useEquipment();
  const [search, setSearch] = useState('');
  const [fActive, setFActive] = useState<'all' | 'on' | 'off'>('all');

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    equipment.forEach((e) => m.set(e.contractId, (m.get(e.contractId) || 0) + 1));
    return m;
  }, [equipment]);

  const matching = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contracts;
    return contracts.filter((c) => [c.num, c.licitacionNum, c.clientName].some((x) => (x || '').toLowerCase().includes(q)));
  }, [contracts, search]);

  const active = matching.filter((c) => c.active);
  const inactive = matching.filter((c) => !c.active);
  const filtered = fActive === 'on' ? active : fActive === 'off' ? inactive : matching;

  const techName = (id: string | null) => ctx.db.technicians.find((x) => x.id === id)?.name || '—';
  const newBtn = <Button icon="plus" variant="primary" onClick={() => ctx.go('contractForm', { mode: 'new' })}>{t('contracts.new')}</Button>;

  return (
    <div className="fade-in">
      <PageHeader title={t('contracts.title')} />

      <Section flush title={t('contracts.listTitle')} count={loading ? undefined : filtered.length} actions={newBtn}>
        <div className="ad-toolbar">
          <Segmented
            label={t('contracts.thStatus')}
            value={fActive}
            onChange={setFActive}
            options={[
              { key: 'all', label: t('common.all'), count: matching.length },
              { key: 'on', label: t('contracts.activePl'), count: active.length },
              { key: 'off', label: t('contracts.inactivePl'), count: inactive.length },
            ]}
          />
          <div className="ad-grow">
            <Input icon="search" aria-label={t('contracts.searchPh')} placeholder={t('contracts.searchPh')} value={search} onChange={(e: any) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <ListSkeleton />
        ) : contracts.length === 0 ? (
          <EmptyState icon="file" title={t('contracts.empty')} sub={t('contracts.emptySub')} />
        ) : filtered.length === 0 ? (
          <NoMatches onClear={() => { setSearch(''); setFActive('all'); }} />
        ) : (
          <div className="ad-list">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t('contracts.thContract')}</th>
                  <th>{t('contracts.thClient')}</th>
                  <th>{t('contracts.thValidity')}</th>
                  <th>{t('contracts.thPeriodicity')}</th>
                  <th>{t('contracts.thTech')}</th>
                  <th>{t('contracts.thEquipment')}</th>
                  <th>{t('contracts.thStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => {
                  const team = c.techIds?.length ? c.techIds : c.defaultTechId ? [c.defaultTechId] : [];
                  return (
                    <tr key={c.id} {...rowOpen(() => ctx.go('contractDetail', { id: c.id }))}>
                      <MainCell icon="file" name={<span className="ad-nowrap">{c.num}</span>} meta={c.licitacionNum} />
                      <td data-label={t('contracts.thClient')}>{c.clientName}</td>
                      <td data-label={t('contracts.thValidity')}>
                        <span className="ad-nowrap">{fmtDay(c.startDate) || '—'} –</span>
                        <span className="ad-meta ad-nowrap">{fmtDay(c.endDate) || '—'}</span>
                      </td>
                      <td data-label={t('contracts.thPeriodicity')}>{c.modality === 'demanda' ? t('contracts.modality_demanda') : perLabel(t, c.defaultPeriodicityMonths)}</td>
                      <td data-label={t('contracts.thTech')}>{team.map((id) => techName(id).split(' ')[0]).join(', ') || '—'}</td>
                      <td className="ad-nowrap" data-label={t('contracts.thEquipment')}>{counts.get(c.id) || 0}</td>
                      <td className="ad-td-status"><ActivePill on={c.active} label={c.active ? t('contracts.active') : t('contracts.inactive')} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

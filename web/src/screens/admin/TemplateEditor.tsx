/* © 2026 Aditum — Aditum FieldOps — Checklist template builder (per equipment type, versioned) */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, Select, Toggle, EmptyState, toast } from '../../components/ui';
import DynamicChecklist from '../../components/DynamicChecklist';
import { ListSkeleton, RowAct, Section, SetRow } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { useEquipment } from '../../lib/equipment';
import { useTemplates } from '../../lib/templates';
import type { AppCtx } from '../../lib/ctx';
import type { TemplateItem, TemplateItemKind, TemplateSection, SOChecklistEntry } from '../../lib/types';

const KINDS: TemplateItemKind[] = ['si_no', 'numero', 'texto', 'seleccion', 'foto'];
const rid = () => Math.random().toString(36).slice(2, 9);

export default function TemplateEditor({ ctx, typeId }: { ctx: AppCtx; typeId: string }) {
  const { t } = useTranslation();
  const eq = useEquipment();
  const { templates, loading, publishVersion } = useTemplates(typeId);
  const type = eq.types.find((x) => x.id === typeId);
  const latest = templates[0];

  const [sections, setSections] = useState<TemplateSection[]>([]);
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [seeded, setSeeded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || seeded) return;
    if (latest) {
      setSections(latest.sections || []);
      setItems((latest.items || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0)));
    } else {
      const sid = rid();
      setSections([{ id: sid, title: t('templates.defaultSection'), order: 0 }]);
      setItems([]);
    }
    setSeeded(true);
  }, [loading, latest?.id, seeded]);

  const set = <T,>(arr: T[], idx: number, patch: Partial<T>): T[] => arr.map((x, i) => (i === idx ? { ...x, ...patch } : x));

  const addSection = () => setSections((s) => [...s, { id: rid(), title: '', order: s.length }]);
  const removeSection = (sid: string) => {
    setSections((s) => s.filter((x) => x.id !== sid));
    setItems((it) => it.filter((x) => x.sectionId !== sid));
  };
  const addItem = (sid: string) =>
    setItems((it) => [...it, { id: rid(), sectionId: sid, order: it.length, label: '', type: 'si_no', required: true, config: {} }]);
  const removeItem = (iid: string) => setItems((it) => it.filter((x) => x.id !== iid));
  const moveItem = (iid: string, dir: -1 | 1) => {
    setItems((it) => {
      const idx = it.findIndex((x) => x.id === iid);
      if (idx < 0) return it;
      const sid = it[idx].sectionId;
      const sibling = it.map((x, i) => ({ x, i })).filter((p) => p.x.sectionId === sid);
      const pos = sibling.findIndex((p) => p.i === idx);
      const swapWith = sibling[pos + dir];
      if (!swapWith) return it;
      const next = it.slice();
      [next[idx], next[swapWith.i]] = [next[swapWith.i], next[idx]];
      return next;
    });
  };

  const previewItems: SOChecklistEntry[] = useMemo(() => {
    const stitle = new Map(sections.map((s) => [s.id, s.title]));
    return items
      .filter((it) => it.label.trim())
      .map((it) => ({
        id: it.id,
        sectionId: it.sectionId,
        sectionTitle: it.sectionId ? stitle.get(it.sectionId) || null : null,
        label: it.label,
        type: it.type,
        required: it.required,
        config: it.config || {},
        unit: it.config?.unit || null,
        answer: null,
        alert: false,
        photoPath: null,
        photoUrl: null,
        at: null,
        by: null,
      }));
  }, [items, sections]);

  const publish = async () => {
    const valid = items.filter((it) => it.label.trim());
    if (!valid.length) {
      toast(t('templates.emptyErr'), 'error');
      return;
    }
    const badSelect = valid.find((it) => it.type === 'seleccion' && !(it.config?.options || []).length);
    if (badSelect) {
      toast(t('templates.optionsErr', { label: badSelect.label }), 'error');
      return;
    }
    setBusy(true);
    try {
      // re-secuenciar order global respetando secciones
      const ordered: TemplateItem[] = [];
      sections.forEach((s) => {
        items.filter((it) => it.sectionId === s.id && it.label.trim()).forEach((it) => ordered.push({ ...it, order: ordered.length }));
      });
      const v = await publishVersion(typeId, sections.filter((s) => s.title.trim() || items.some((it) => it.sectionId === s.id)), ordered);
      toast(t('templates.published', { v }), 'success');
      ctx.back();
    } catch (e: any) {
      toast(e?.message || 'Error', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!type) return eq.loading ? <ListSkeleton /> : <EmptyState icon="wrench" title={t('templates.typeNotFound')} sub="" />;

  const num = (it: TemplateItem, idx: number, key: 'min' | 'max' | 'alertMin' | 'alertMax', label: string) => (
    <Input
      type="number"
      aria-label={label}
      placeholder={key.toLowerCase().includes('min') ? 'min' : 'max'}
      value={it.config?.[key] ?? ''}
      onChange={(e: any) => setItems((arr) => set(arr, idx, { config: { ...it.config, [key]: e.target.value === '' ? null : Number(e.target.value) } }))}
    />
  );

  return (
    <div className="fade-in">
      <PageHeader
        title={t('templates.title', { type: type.name })}
        sub={latest ? t('templates.currentVersion', { v: latest.version }) : t('templates.noVersion')}
        back={() => ctx.back()}
        action={<Button variant="primary" icon="check" onClick={publish} disabled={busy}>{busy ? '…' : t('templates.publish')}</Button>}
      />

      <div className="ad-cols ad-cols--side">
        <div className="ad-stack">
          {sections.map((s, si) => {
            const own = items.filter((it) => it.sectionId === s.id);
            return (
              <Section
                key={s.id}
                title={s.title.trim() || `${t('templates.section')} ${si + 1}`}
                count={own.length}
                actions={
                  <div className="ad-acts">
                    <Button icon="plus" onClick={() => addItem(s.id)}>{t('templates.addItem')}</Button>
                    <RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeSection(s.id)} />
                  </div>
                }
              >
                <div className="ad-form" style={{ gap: 10 }}>
                  <Input aria-label={t('templates.sectionPh')} placeholder={t('templates.sectionPh')} value={s.title} onChange={(e: any) => setSections((arr) => set(arr, si, { title: e.target.value }))} />

                  {own.map((it, pos) => {
                    const idx = items.findIndex((x) => x.id === it.id);
                    return (
                      <div key={it.id} className="ad-item">
                        <div className="ad-inline">
                          <div className="ad-grow">
                            <Input aria-label={t('templates.itemPh')} placeholder={t('templates.itemPh')} value={it.label} onChange={(e: any) => setItems((arr) => set(arr, idx, { label: e.target.value }))} />
                          </div>
                          <div style={{ width: 150 }}>
                            <Select aria-label={t('templates.kind')} value={it.type} onChange={(e: any) => setItems((arr) => set(arr, idx, { type: e.target.value as TemplateItemKind, config: {} }))}>
                              {KINDS.map((k) => <option key={k} value={k}>{t('templates.kind_' + k)}</option>)}
                            </Select>
                          </div>
                        </div>
                        <div className="ad-item-extra">
                          <Toggle label={t('templates.required')} on={it.required} onClick={() => setItems((arr) => set(arr, idx, { required: !it.required }))} />
                          <span>{t('templates.required')}</span>
                          <div className="ad-acts" style={{ marginLeft: 'auto' }}>
                            <RowAct icon="chevronUp" label={t('templates.moveUp')} disabled={pos === 0} onClick={() => moveItem(it.id, -1)} />
                            <RowAct icon="chevronDown" label={t('templates.moveDown')} disabled={pos === own.length - 1} onClick={() => moveItem(it.id, 1)} />
                            <RowAct danger icon="trash" label={t('common.delete')} onClick={() => removeItem(it.id)} />
                          </div>
                        </div>

                        {it.type === 'numero' && (
                          <div className="ad-item-extra">
                            <span>{t('templates.range')}</span>
                            {num(it, idx, 'min', t('templates.range') + ' min')}
                            {num(it, idx, 'max', t('templates.range') + ' max')}
                            <span>{t('templates.alertRange')}</span>
                            {num(it, idx, 'alertMin', t('templates.alertRange') + ' min')}
                            {num(it, idx, 'alertMax', t('templates.alertRange') + ' max')}
                            <Input aria-label={t('templates.unit')} placeholder={t('templates.unit')} value={it.config?.unit ?? ''} onChange={(e: any) => setItems((arr) => set(arr, idx, { config: { ...it.config, unit: e.target.value } }))} />
                          </div>
                        )}
                        {it.type === 'seleccion' && (
                          <div className="ad-item-extra">
                            <div className="ad-grow">
                              <Input
                                aria-label={t('templates.optionsPh')}
                                placeholder={t('templates.optionsPh')}
                                value={(it.config?.options || []).join(', ')}
                                onChange={(e: any) => setItems((arr) => set(arr, idx, { config: { ...it.config, options: e.target.value.split(',').map((x: string) => x.trim()).filter(Boolean) } }))}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Section>
            );
          })}

          <div><Button className="btn btn-ghost ad-soft" icon="plus" onClick={addSection}>{t('templates.addSection')}</Button></div>

          {templates.length > 0 && (
            <Section title={t('templates.versions')} count={templates.length}>
              <ul className="ad-set">
                {templates.map((v) => (
                  <SetRow key={v.id} title={`v${v.version} · ${t('templates.nItems', { count: (v.items || []).length })}`} sub={`${fmtDay(v.createdAt)} · ${v.createdBy}`}>
                    <span className={'badge sm ' + (v.status === 'active' ? 'bg-apro' : 'bg-cerr')}><span className="dot" />{t('templates.status_' + v.status)}</span>
                  </SetRow>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <div className="ad-sticky">
          <Section title={t('templates.preview')}>
            {previewItems.length === 0 ? (
              <EmptyState icon="file" title={t('templates.previewEmpty')} sub={t('templates.previewEmptySub')} />
            ) : (
              <DynamicChecklist items={previewItems} mode="preview" />
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

/* © 2026 Aditum — Aditum FieldOps — Admin wiki list */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, EmptyState, Modal, Select, toast, confirmDialog } from '../../components/ui';
import { ListSkeleton, MainCell, NoMatches, RowAct, RowActs, Section, rowOpen } from '../../components/std';
import { fmtDay } from '../../lib/dates';
import { PageHeader } from './AdminShell';
import { useWiki } from '../../lib/wiki';
import type { AppCtx } from '../../lib/ctx';
import type { WikiStatus } from '../../lib/types';

const STATUS_CLS: Record<WikiStatus, string> = { DRAFT: 'bg-proc', PUBLISHED: 'bg-apro', INACTIVE: 'bg-cerr' };

export default function WikiListAdmin({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const wiki = useWiki();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [catModal, setCatModal] = useState(false);
  const [catName, setCatName] = useState('');

  const statusLabel = (s: WikiStatus) => (s === 'DRAFT' ? t('wiki.statusDraft') : s === 'PUBLISHED' ? t('wiki.statusPublished') : t('wiki.statusInactive'));
  const catName_ = (id: string | null) => wiki.categories.find((c) => c.id === id)?.name || t('wiki.uncategorized');

  const rows = wiki.pages.filter((p) => {
    if (q && !p.title.toLowerCase().includes(q.toLowerCase()) && !(p.contentMarkdown || '').toLowerCase().includes(q.toLowerCase())) return false;
    if (cat && p.categoryId !== cat) return false;
    return true;
  });

  const removePage = async (id: string) => {
    if (await confirmDialog({ title: t('wiki.delete'), message: t('wiki.deleteConfirm'), tone: 'danger', confirmLabel: t('wiki.delete'), confirmIcon: 'trash' })) {
      wiki.deletePage(id);
      toast(t('wiki.deleted'));
    }
  };

  return (
    <div className="fade-in">
      <PageHeader title={t('wiki.title')} />

      <Section
        flush
        title={t('wiki.listTitle')}
        count={wiki.loading ? undefined : rows.length}
        actions={
          <>
            <Button icon="settings" onClick={() => setCatModal(true)}>{t('wiki.manageCategories')}</Button>
            <Button variant="primary" icon="plus" onClick={() => ctx.go('wikiForm', { mode: 'new' })}>{t('wiki.create')}</Button>
          </>
        }
      >
        <div className="ad-toolbar">
          <div className="ad-grow">
            <Input icon="search" aria-label={t('wiki.search')} placeholder={t('wiki.search')} value={q} onChange={(e: any) => setQ(e.target.value)} />
          </div>
          <div className="ad-pick">
            <Select aria-label={t('wiki.colCategory')} value={cat} onChange={(e: any) => setCat(e.target.value)}>
              <option value="">{t('wiki.allCategories')}</option>
              {wiki.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
        </div>

        {wiki.loading ? (
          <ListSkeleton />
        ) : wiki.pages.length === 0 ? (
          <EmptyState icon="book" title={t('wiki.emptyTitle')} sub={t('wiki.emptySub')} />
        ) : rows.length === 0 ? (
          <NoMatches onClear={() => { setQ(''); setCat(''); }} />
        ) : (
          <div className="ad-list">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t('wiki.colTitle')}</th>
                  <th>{t('wiki.colCategory')}</th>
                  <th>{t('wiki.colUpdated')}</th>
                  <th>{t('wiki.colStatus')}</th>
                  <th className="ad-right">{t('wiki.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const open = () => ctx.go('wikiForm', { mode: 'edit', id: p.id });
                  return (
                    <tr key={p.id} {...rowOpen(open)}>
                      <MainCell icon="book" name={p.title || '—'} />
                      <td data-label={t('wiki.colCategory')}>{catName_(p.categoryId)}</td>
                      <td className="ad-nowrap" data-label={t('wiki.colUpdated')}>{fmtDay((p.updatedAt || '').split(' ')[0]) || '—'}</td>
                      <td className="ad-td-status"><span className={'badge sm ' + STATUS_CLS[p.status]}><span className="dot" />{statusLabel(p.status)}</span></td>
                      <RowActs>
                        <RowAct icon="edit" label={t('common.edit')} onClick={open} />
                        {p.status !== 'PUBLISHED'
                          ? <RowAct icon="checkCircle" label={t('wiki.publish')} onClick={() => { wiki.setPageStatus(p.id, 'PUBLISHED'); toast(t('wiki.published'), 'success'); }} />
                          : <RowAct icon="xCircle" label={t('wiki.deactivate')} onClick={() => { wiki.setPageStatus(p.id, 'INACTIVE'); toast(t('wiki.deactivated')); }} />}
                        <RowAct danger icon="trash" label={t('wiki.delete')} onClick={() => removePage(p.id)} />
                      </RowActs>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Modal
        open={catModal}
        onClose={() => setCatModal(false)}
        width={460}
        title={t('wiki.manageCategories')}
        footer={<Button variant="ghost" onClick={() => setCatModal(false)}>{t('common.close')}</Button>}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <div style={{ flex: 1 }}>
              <Input placeholder={t('wiki.categoryName')} value={catName} onChange={(e: any) => setCatName(e.target.value)} />
            </div>
            <Button
              variant="primary"
              icon="plus"
              onClick={() => {
                if (catName.trim()) {
                  wiki.createCategory(catName.trim());
                  setCatName('');
                }
              }}
            >
              {t('common.create')}
            </Button>
          </div>
          <div className="divider" />
          {wiki.categories.length === 0 ? (
            <div>—</div>
          ) : (
            wiki.categories.map((c) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</span>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}

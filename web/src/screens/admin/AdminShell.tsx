/* © 2026 Aditum — Aditum FieldOps — Admin shell (menú de Aditum App + header) */
import { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandLogo, Icon, confirmDialog } from '../../components/ui';
import AdminNav, { NavSvg } from '../../components/AdminNav';
import { buildNav, navItemOf } from '../../lib/adminNav';
import { useAuth } from '../../lib/auth';
import { useTenant } from '../../lib/tenant';
import { readCachedBranding } from '../../lib/branding';
import type { AppCtx } from '../../lib/ctx';

/** Sección y opción del menú de la pantalla actual: las usa `PageHeader`. */
const ScreenCtx = createContext<{ section: string; label: string; icon: string } | null>(null);

/** Encabezado de pantalla (molde `page-hero` de Aditum App): insignia, sección y título.
    Con `back`, la sección se reemplaza por la ruta de vuelta a la lista. */
export function PageHeader({ title, sub, action, back }: any) {
  const { t } = useTranslation();
  const screen = useContext(ScreenCtx);
  return (
    <header className={'ad-hero' + (back ? '' : ' ad-hero--top')}>
      {screen && <span className="ad-hero-badge" aria-hidden="true"><NavSvg d={screen.icon} size={21} /></span>}
      <div className="ad-hero-text">
        {back ? (
          <button type="button" className="ad-hero-eyebrow" onClick={back}><Icon name="arrowLeft" size={13} stroke={2.2} />{screen?.label || t('common.back')}</button>
        ) : (
          screen && <span className="ad-hero-eyebrow">{screen.section}</span>
        )}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action && <div className="page-head-actions">{action}</div>}
    </header>
  );
}

/** Avatar del header con su menú: quién soy + cerrar sesión. */
function UserMenu({ ctx }: { ctx: AppCtx }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const confirmLogout = async () => {
    setOpen(false);
    const ok = await confirmDialog({ title: t('common.logout'), message: t('common.logoutConfirm'), tone: 'danger', confirmLabel: t('common.logout'), confirmIcon: 'logout' });
    if (ok) ctx.logout();
  };
  return (
    <div className="an-user" ref={ref}>
      <button type="button" className="an-avatar" title={t('nav.account')} aria-label={t('nav.account')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {ctx.admin.initials}
      </button>
      {open && (
        <div className="an-user-pop">
          <div className="an-user-id">
            <b>{ctx.admin.name}</b>
            <span>{ctx.admin.email}</span>
            <span>{t('roles.' + (user?.role || 'admin'))}</span>
          </div>
          <button type="button" className="an-opt" onClick={confirmLogout}>
            <NavSvg className="an-ic" d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" size={18} />
            <span className="an-lb">{t('common.logout')}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminShell({ ctx, route, children }: { ctx: AppCtx; route: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { tenant } = useTenant();
  // Menú = módulos que usa la empresa (features) ∩ rol ∩ (admin) su lista `modules`.
  const sections = useMemo(() => buildNav(t, user?.roles, user?.modules, tenant?.features), [t, user?.roles, user?.modules, tenant?.features]);
  const titles: any = { dashboard: t('nav.dashboard'), technicians: t('nav.technicians'), inventory: t('inventory.title'), wiki: t('wiki.title'), wikiForm: t('wiki.title'), tenantSettings: t('tenantSettings.title'), contracts: t('contracts.title'), contractForm: t('contracts.title'), contractDetail: t('contracts.title'), equipment: t('equipment.title'), equipmentTypes: t('equipment.typesTitle'), serviceOrders: t('nav.orders'), soDetail: t('nav.orders'), templateEditor: t('templates.navTitle'), billing: t('billing.title'), invoiceNew: t('invoice.newTitle'), invoiceDetail: t('invoice.detailTitle'), fiscalHub: t('gti.nav'), clients: t('clients.title'), gtiSettings: t('gti.title'), chargeTypes: t('chargeTypes.title'), notifySettings: t('notifySettings.title'), calendar: t('calendar.title'), hoursReport: t('hoursReport.title') };
  const logoUrl = tenant ? tenant.branding?.logoUrl : readCachedBranding()?.logoUrl;

  const screen = useMemo(() => {
    const id = navItemOf(route);
    for (const s of sections) for (const i of s.items) if (i.route === id) return { section: s.title, label: i.label, icon: i.icon };
    return null;
  }, [sections, route]);

  // El título de la pestaña refleja la pantalla actual.
  useEffect(() => {
    document.title = titles[route] || 'Aditum';
  }, [route, titles]);

  return (
    <AdminNav sections={sections} active={navItemOf(route)} onNavigate={(r) => ctx.go(r)}>
      <div className="an-main">
        <header className="an-topbar">
          <div className={'an-brand' + (logoUrl ? ' an-brand--tenant' : '')}>
            <BrandLogo logoUrl={logoUrl} height={28} />
          </div>
          <span className="an-top-title">{titles[route] || 'Aditum Service'}</span>
          <div className="an-top-actions"><UserMenu ctx={ctx} /></div>
        </header>
        <div className="content">
          <div className="content-inner"><ScreenCtx.Provider value={screen}>{children}</ScreenCtx.Provider></div>
        </div>
      </div>
    </AdminNav>
  );
}

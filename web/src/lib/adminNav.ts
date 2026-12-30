/* © 2026 Aditum — Aditum FieldOps — secciones del menú admin (riel + menú secundario).
   `modules.ts` sigue decidiendo QUÉ ve cada usuario; acá solo se define CÓMO se acomoda.
   Un módulo nuevo en MODULES debe agregarse también a una sección de este archivo. */
import { visibleModules } from './modules';

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  route: string;
}

export interface NavSection {
  id: string;
  title: string;
  /** Etiqueta corta del riel y la barra inferior. */
  short: string;
  icon: string;
  items: NavItem[];
  /** Una sola opción visible: entra de una vez, sin menú secundario. */
  direct: boolean;
  /** Va al fondo del riel. */
  bottom: boolean;
}

/* Trazos (path 24x24) tomados de aditum-nav-icons.constant.js de Aditum App. */
const IC = {
  dashboard: 'M5 3h4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15 3h4a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM15 12h4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM5 16h4a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2z',
  progress: 'M9.5 2h5a1.5 1.5 0 0 1 1.5 1.5v1A1.5 1.5 0 0 1 14.5 6h-5A1.5 1.5 0 0 1 8 4.5v-1A1.5 1.5 0 0 1 9.5 2zM16 4h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1M9 14l2 2 4-4.5',
  briefcase: 'M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M6.5 6h11A3.5 3.5 0 0 1 21 9.5v7a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 3 16.5v-7A3.5 3.5 0 0 1 6.5 6zM3 12.5h18M12 11.5v2',
  billing: 'M6.5 2.5h11A1.5 1.5 0 0 1 19 4v17l-2.3-1.5-2.4 1.5-2.3-1.5-2.3 1.5-2.4-1.5L5 21V4a1.5 1.5 0 0 1 1.5-1.5zM9 8h6M9 12h6M9 16h3.5',
  people: 'M18 21a8 8 0 0 0-16 0M10 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM22 20c0-3.4-2-6.5-4-8a5 5 0 0 0-.5-8.3',
  openBook: 'M12 6.5c-1.8-1.3-4.3-2-7.5-2v13c3.2 0 5.7.7 7.5 2 1.8-1.3 4.3-2 7.5-2v-13c-3.2 0-5.7.7-7.5 2zM12 6.5v13',
  gear: 'M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  contract: 'M6 3h9l4 4v14H6zM14 3v5h5M9 14h6M9 17h4',
  equipment: 'M6 21h8M10 21v-6l-3-7M7 8l6-3M13 5l2 2-3 3M17 4l3 3',
  checklist: 'M4 5h16v14H4zM8 10h3M8 14h3M14 13l1.5 1.5L18 11',
  inventory: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  doc: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  client: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  tag: 'M6 3h12v18l-6-4-6 4z',
  link: 'M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5',
  sliders: 'M4 7h7M15 7h5M13 5v4M4 12h11M19 12h1M17 10v4M4 17h3M11 17h9M9 15v4',
};

interface ItemDef {
  /** Módulo de MODULES que habilita la opción. */
  module: string;
  labelKey: string;
  icon: string;
  route: string;
  /** Otras rutas (detalle, formulario) que dejan marcada esta opción. */
  also?: string[];
}
interface SectionDef {
  id: string;
  titleKey: string;
  shortKey?: string;
  icon: string;
  bottom?: boolean;
  /** Si queda una sola opción visible, la sección toma su nombre. */
  nameFromOnlyItem?: boolean;
  items: ItemDef[];
}

const SECTIONS: SectionDef[] = [
  { id: 'dashboard', titleKey: 'nav.dashboard', icon: IC.dashboard, items: [{ module: 'dashboard', labelKey: 'nav.dashboard', icon: IC.dashboard, route: 'dashboard' }] },
  {
    id: 'services', titleKey: 'nav.secServices', icon: IC.progress,
    items: [
      { module: 'serviceOrders', labelKey: 'nav.orders', icon: IC.list, route: 'serviceOrders', also: ['soDetail'] },
      { module: 'calendar', labelKey: 'calendar.nav', icon: IC.calendar, route: 'calendar' },
      { module: 'hoursReport', labelKey: 'nav.hoursReport', icon: IC.clock, route: 'hoursReport' },
    ],
  },
  {
    id: 'maintenance', titleKey: 'nav.secMaintenance', shortKey: 'nav.secMaintenanceShort', icon: IC.briefcase, nameFromOnlyItem: true,
    items: [
      { module: 'contracts', labelKey: 'contracts.nav', icon: IC.contract, route: 'contracts', also: ['contractForm', 'contractDetail'] },
      { module: 'equipment', labelKey: 'equipment.nav', icon: IC.equipment, route: 'equipment' },
      { module: 'equipment', labelKey: 'equipment.typesTitle', icon: IC.checklist, route: 'equipmentTypes', also: ['templateEditor'] },
      { module: 'inventory', labelKey: 'inventory.nav', icon: IC.inventory, route: 'inventory' },
    ],
  },
  {
    id: 'billing', titleKey: 'billing.nav', icon: IC.billing,
    items: [
      { module: 'billing', labelKey: 'nav.itemBilling', icon: IC.receipt, route: 'billing', also: ['invoiceNew', 'invoiceDetail'] },
      { module: 'fiscalSettings', labelKey: 'gti.nav', icon: IC.doc, route: 'fiscalHub' },
      { module: 'fiscalSettings', labelKey: 'clients.nav', icon: IC.client, route: 'clients' },
      { module: 'fiscalSettings', labelKey: 'chargeTypes.title', icon: IC.tag, route: 'chargeTypes' },
      { module: 'fiscalSettings', labelKey: 'nav.itemGti', icon: IC.link, route: 'gtiSettings' },
    ],
  },
  { id: 'people', titleKey: 'nav.technicians', icon: IC.people, items: [{ module: 'technicians', labelKey: 'nav.technicians', icon: IC.people, route: 'technicians' }] },
  { id: 'wiki', titleKey: 'wiki.nav', icon: IC.openBook, items: [{ module: 'wiki', labelKey: 'wiki.nav', icon: IC.openBook, route: 'wiki', also: ['wikiForm'] }] },
  {
    id: 'settings', titleKey: 'tenantSettings.nav', shortKey: 'nav.secSettingsShort', icon: IC.gear, bottom: true,
    items: [
      { module: 'notifySettings', labelKey: 'notifySettings.nav', icon: IC.sliders, route: 'notifySettings' },
      { module: 'tenantSettings', labelKey: 'nav.itemCompany', icon: IC.briefcase, route: 'tenantSettings' },
    ],
  },
];

/** Secciones del menú con solo lo que el usuario puede ver. */
export function buildNav(t: (k: string) => string, roles?: string[], modules?: string[] | null, features?: string[] | null): NavSection[] {
  const visible = new Set(visibleModules(roles, modules, features).map((m) => m.key));
  return SECTIONS.map((s) => {
    const items = s.items.filter((i) => visible.has(i.module)).map((i) => ({ id: i.route, label: t(i.labelKey), icon: i.icon, route: i.route }));
    const direct = items.length === 1;
    const own = direct && s.nameFromOnlyItem ? items[0].label : null;
    return { id: s.id, title: own ?? t(s.titleKey), short: own ?? t(s.shortKey || s.titleKey), icon: s.icon, items, direct, bottom: !!s.bottom };
  }).filter((s) => s.items.length > 0);
}

/** Opción del menú que corresponde a una ruta (incluye pantallas de detalle y formularios). */
export function navItemOf(route: string): string {
  for (const s of SECTIONS) for (const i of s.items) if (i.route === route || i.also?.includes(route)) return i.route;
  return '';
}

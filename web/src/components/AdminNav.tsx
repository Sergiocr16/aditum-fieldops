/* © 2026 Aditum — Aditum FieldOps — Menú admin, igual al de Aditum App.
   Mismo marcado, clases, tiempos y comportamiento que `aditum-nav` de aditum-jh:
     - escritorio (> 1180px): riel + menú secundario fijo/contraído + burbuja al pasar el mouse
     - tablet (701–1180px): riel + menú secundario flotando sobre el contenido
     - celular (<= 700px): barra inferior + menú pequeño + hoja «Más»
   Estilos: styles/aditum-nav.css. Secciones: lib/adminNav.ts. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as RKeyboardEvent, MouseEvent as RMouseEvent, PointerEvent as RPointerEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { NavItem, NavSection } from '../lib/adminNav';

const PIN_KEY = 'aditum-menu-fijo';
const WIDTH_KEY = 'aditum-menu-ancho';
const W_MIN = 220;
const W_MAX = 420;
const W_DEF = 272;
const TABBAR_SIZE = 4;
const MORE = 'M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01';
const SEARCH = 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4';

export function NavSvg({ d, size, sw = 1.6, className }: { d: string; size: number; sw?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setOn(mq.matches);
    fn();
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return on;
}

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key: string, v: string) => { try { localStorage.setItem(key, v); } catch { /* sin almacenamiento */ } };
const cx = (...c: (string | false)[]) => c.filter(Boolean).join(' ');

/* ---------- Búsqueda (sin importar tildes ni mayúsculas) ---------- */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function searchNav(sections: NavSection[], q: string) {
  const nq = norm(q.trim());
  if (!nq) return [];
  return sections
    .map((sec) => ({ sec, items: norm(sec.title).includes(nq) ? sec.items : sec.items.filter((it) => norm(it.label).includes(nq)) }))
    .filter((g) => g.items.length > 0);
}

function Highlight({ text, q }: { text: string; q: string }) {
  const query = q.trim();
  const i = norm(text).indexOf(norm(query));
  if (!query || i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + query.length)}</mark>{text.slice(i + query.length)}</>;
}

function Option({ item, active, kbd = false, q = '', onPick }: { item: NavItem; active: string; kbd?: boolean; q?: string; onPick: (it: NavItem) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (kbd) ref.current?.scrollIntoView({ block: 'nearest' }); }, [kbd]);
  const on = active === item.id;
  return (
    <button ref={ref} type="button" className={cx('an-opt', on && 'an-sel', kbd && 'an-kbd-on')} aria-current={on ? 'page' : undefined} onClick={() => onPick(item)}>
      <NavSvg d={item.icon} size={18} className="an-ic" />
      <span className="an-lb"><Highlight text={item.label} q={q} /></span>
    </button>
  );
}

function Results({ sections, q, active, kbdIdx = -1, onPick }: { sections: NavSection[]; q: string; active: string; kbdIdx?: number; onPick: (it: NavItem) => void }) {
  const { t } = useTranslation();
  const groups = searchNav(sections, q);
  if (!groups.length) return <div className="an-no-res">{t('nav.noResults')}<br /><b>“{q.trim()}”</b></div>;
  let n = -1;
  return (
    <>
      {groups.map((g) => (
        <div key={g.sec.id}>
          <div className="an-res-group"><NavSvg d={g.sec.icon} size={13} sw={2} /><span><Highlight text={g.sec.title} q={q} /></span></div>
          {g.items.map((it) => { n += 1; return <Option key={it.id} item={it} active={active} q={q} kbd={n === kbdIdx} onPick={onPick} />; })}
        </div>
      ))}
    </>
  );
}

interface Props {
  sections: NavSection[];
  /** Opción activa (id de NavItem) o '' si la pantalla no está en el menú. */
  active: string;
  onNavigate: (route: string) => void;
  /** Header + contenido. */
  children: ReactNode;
}

export default function AdminNav({ sections, active, onNavigate, children }: Props) {
  const { t } = useTranslation();
  const phone = useMedia('(max-width:700px)');
  const narrow = useMedia('(max-width:1180px)');
  const mouse = useMedia('(hover:hover) and (pointer:fine)');
  const compact = narrow && !phone;

  const find = (id: string | null) => sections.find((s) => s.id === id);
  const activeSec = sections.find((s) => s.items.some((i) => i.id === active));
  const firstWithItems = sections.find((s) => !s.direct) || sections[0];

  const [pinned, setPinnedState] = useState(() => read(PIN_KEY) !== '0');
  const [secId, setSecId] = useState<string>(activeSec?.id || firstWithItems?.id || '');
  const [shownId, setShownId] = useState(secId); // va detrás de secId mientras dura el fundido
  const [overlay, setOverlay] = useState(false);
  const [q, setQ] = useState('');
  const [kbdIdx, setKbdIdx] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ open: boolean; sec: string | null }>({ open: false, sec: null });
  const [sheetQ, setSheetQ] = useState('');
  const [tbMenu, setTbMenu] = useState<string | null>(null);
  const [width, setWidth] = useState(() => {
    const w = parseInt(read(WIDTH_KEY) || '', 10);
    return w >= W_MIN && w <= W_MAX ? w : W_DEF;
  });
  const [resizing, setResizing] = useState(false);

  const railRef = useRef<HTMLElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const tabbarRef = useRef<HTMLElement>(null);
  const tbMenuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const showT = useRef(0);
  const hideT = useRef(0);
  const swapT = useRef(0);
  const focusT = useRef(0);
  const openedAt = useRef(0);
  /** Tras un clic el riel puede correrse bajo el cursor quieto: eso no cuenta como pasar el mouse. */
  const still = useRef<string | null>(null);

  const sec = find(secId) || firstWithItems;
  const shown = find(shownId) || sec;
  const fixed = pinned && !sec?.direct; // una sección directa no tiene nada que listar: el panel se contrae
  const collapsed = compact ? !overlay : !fixed;
  const searching = !!q.trim();

  const setPinned = (v: boolean) => { setPinnedState(v); save(PIN_KEY, v ? '1' : '0'); };
  const jump = (id: string) => { window.clearTimeout(swapT.current); setSecId(id); setShownId(id); };
  const swap = (id: string) => {
    window.clearTimeout(swapT.current);
    setSecId(id);
    swapT.current = window.setTimeout(() => setShownId(id), 150);
  };

  const closeBubble = useCallback(() => {
    window.clearTimeout(showT.current);
    window.clearTimeout(hideT.current);
    setBubble(null);
  }, []);
  const closeSheet = useCallback(() => setSheet((s) => ({ ...s, open: false })), []);

  // La pantalla cambió (desde el menú o desde la app): el menú muestra su sección.
  const activeSecId = activeSec?.id;
  useEffect(() => { if (activeSecId) jump(activeSecId); }, [active, activeSecId]);
  // Cambio de tamaño de ventana entre modos: se cierra todo lo flotante.
  useEffect(() => { setOverlay(false); closeSheet(); setTbMenu(null); closeBubble(); }, [phone, narrow, closeBubble, closeSheet]);
  useEffect(() => () => { [showT, hideT, swapT, focusT].forEach((r) => window.clearTimeout(r.current)); }, []);

  const pick = (it: NavItem) => {
    const owner = sections.find((s) => s.items.some((i) => i.id === it.id));
    closeBubble(); closeSheet(); setTbMenu(null); setOverlay(false); setQ('');
    if (owner) jump(owner.id);
    onNavigate(it.route);
  };

  /* ---------- Riel y burbuja ---------- */
  const openBubble = (id: string) => {
    const s = find(id);
    if (!s || s.direct || phone || (narrow && !mouse) || (compact && overlay) || (fixed && !narrow && id === secId)) { closeBubble(); return; }
    setBubble(id);
  };
  const scheduleHide = () => { window.clearTimeout(hideT.current); hideT.current = window.setTimeout(closeBubble, 240); };
  const onRailEnter = (id: string) => {
    if (still.current) return;
    window.clearTimeout(hideT.current); window.clearTimeout(showT.current);
    showT.current = window.setTimeout(() => { openBubble(id); openedAt.current = Date.now(); }, bubble ? 0 : 90);
  };
  const onRailMove = (e: RMouseEvent) => {
    const clicked = still.current;
    if (!clicked || !(e.movementX || e.movementY)) return;
    still.current = null;
    const id = (e.target as Element).closest<HTMLElement>('[data-sec]')?.dataset.sec;
    if (id && id !== clicked) onRailEnter(id);
  };
  const onRailLeave = () => { window.clearTimeout(showT.current); scheduleHide(); };
  const onRailClick = (s: NavSection) => {
    still.current = s.id;
    window.clearTimeout(showT.current);
    if (s.direct) { pick(s.items[0]); return; }
    if (compact) {
      closeBubble();
      if (overlay && secId === s.id) setOverlay(false);
      else { jump(s.id); setOverlay(true); }
      return;
    }
    if (pinned) { closeBubble(); if (s.id !== secId) { if (fixed) swap(s.id); else jump(s.id); } return; }
    // contraído: el clic abre o cierra la burbuja (útil en pantallas táctiles)
    if (bubble === s.id && Date.now() - openedAt.current > 400) closeBubble();
    else { openBubble(s.id); openedAt.current = Date.now(); }
  };

  useLayoutEffect(() => {
    if (!bubble) return;
    const place = () => {
      const btn = railRef.current?.querySelector(`[data-sec="${bubble}"]`);
      const el = bubbleRef.current;
      if (!btn || !el) return;
      const r = btn.getBoundingClientRect();
      el.style.left = r.right + 10 + 'px';
      el.style.top = Math.max(12, Math.min(r.top - 10, window.innerHeight - el.offsetHeight - 12)) + 'px';
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [bubble]);

  // El contenido de la burbuja se conserva mientras se desvanece.
  const lastBubble = useRef<string | null>(null);
  if (bubble) lastBubble.current = bubble;
  const bubbleSec = find(bubble || lastBubble.current);

  const panelSec = () => (activeSec && !activeSec.direct ? activeSec.id : sec && !sec.direct ? sec.id : firstWithItems?.id || '');
  const expand = () => {
    closeBubble(); jump(panelSec());
    if (compact) setOverlay(true); else setPinned(true);
  };
  const pinBubble = () => {
    const id = bubble;
    closeBubble();
    if (id) jump(id);
    if (compact) setOverlay(true); else setPinned(true);
  };

  /* ---------- Teclado y clics fuera ---------- */
  const focusSearch = () => {
    if (phone) return;
    const open = !collapsed;
    if (!open) expand();
    window.clearTimeout(focusT.current);
    focusT.current = window.setTimeout(() => { searchRef.current?.focus(); searchRef.current?.select(); }, open ? 30 : 420);
  };
  const focusSearchRef = useRef(focusSearch);
  focusSearchRef.current = focusSearch;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); focusSearchRef.current(); }
      if (e.key === 'Escape') { closeBubble(); setTbMenu(null); closeSheet(); setOverlay(false); }
    };
    const onDown = (e: PointerEvent) => {
      const el = e.target as Node;
      if (!bubbleRef.current?.contains(el) && !railRef.current?.contains(el)) closeBubble();
      if (!tbMenuRef.current?.contains(el) && !tabbarRef.current?.contains(el)) setTbMenu(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [closeBubble, closeSheet]);

  const results = useMemo(() => searchNav(sections, q), [sections, q]);
  const hits = results.flatMap((g) => g.items);
  const onSearchKey = (e: RKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); setKbdIdx((i) => (i + 1) % hits.length); }
    else if (e.key === 'ArrowUp' && hits.length) { e.preventDefault(); setKbdIdx((i) => (i - 1 + hits.length) % hits.length); }
    else if (e.key === 'Enter' && hits[kbdIdx]) { e.preventDefault(); pick(hits[kbdIdx]); }
    else if (e.key === 'Escape') { if (q) { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setQ(''); } else e.currentTarget.blur(); }
  };

  /* ---------- Ancho del menú secundario ---------- */
  const clampW = (w: number) => Math.round(Math.max(W_MIN, Math.min(W_MAX, w)));
  const saveW = (w: number) => { const v = clampW(w); setWidth(v); save(WIDTH_KEY, String(v)); };
  const startResize = (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = e.currentTarget;
    const startX = e.clientX;
    const startW = width;
    let w = startW;
    el.setPointerCapture(e.pointerId);
    setResizing(true);
    const move = (ev: PointerEvent) => { w = clampW(startW + ev.clientX - startX); setWidth(w); };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      setResizing(false); saveW(w);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };

  /* ---------- Celular ---------- */
  const tabIds = sections.filter((s) => !s.bottom).slice(0, TABBAR_SIZE).map((s) => s.id);
  const lastTb = useRef<string | null>(null);
  if (tbMenu) lastTb.current = tbMenu;
  const tbSec = find(tbMenu || lastTb.current);
  useLayoutEffect(() => {
    const m = tbMenuRef.current;
    const btn = tbMenu && tabbarRef.current?.querySelector(`[data-tb="${tbMenu}"]`);
    if (!m || !btn) return;
    const r = btn.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    m.style.left = Math.max(12, Math.min(mid - m.offsetWidth / 2, window.innerWidth - m.offsetWidth - 12)) + 'px';
  }, [tbMenu]);
  const onTab = (s: NavSection) => {
    closeSheet();
    if (s.direct) { pick(s.items[0]); return; }
    setTbMenu(tbMenu === s.id ? null : s.id);
  };
  const sheetSec = find(sheet.sec);

  const railCurrent = activeSec?.direct && (secId === activeSec.id || !pinned) ? activeSec.id : pinned && !narrow ? secId : compact && overlay ? secId : activeSec?.id;
  const railButton = (s: NavSection) => (
    <button
      key={s.id}
      type="button"
      data-sec={s.id}
      title={s.title}
      aria-haspopup={s.direct ? undefined : 'menu'}
      aria-expanded={s.direct ? undefined : bubble === s.id}
      className={cx('an-rail-btn', s.id === railCurrent && 'an-current', s.id === bubble && 'an-hover', searching && !results.some((g) => g.sec.id === s.id) && 'an-dim')}
      onMouseEnter={() => onRailEnter(s.id)}
      onMouseLeave={onRailLeave}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) { window.clearTimeout(hideT.current); openBubble(s.id); } }}
      onClick={() => onRailClick(s)}
    >
      <NavSvg d={s.icon} size={23} sw={1.5} />
      <span>{s.short}</span>
    </button>
  );
  const onBlurFloat = (e: React.FocusEvent) => {
    const to = e.relatedTarget as Node | null;
    if (to && !bubbleRef.current?.contains(to) && !railRef.current?.contains(to)) scheduleHide();
  };

  return (
    <>
      <div
        className={cx('an-app', compact && 'an-compact', compact && overlay && 'an-overlay', collapsed && 'an-collapsed', resizing && 'an-resizing')}
        style={{ '--an-panel-w': width + 'px' } as React.CSSProperties}
      >
        <nav className="an-rail" ref={railRef} onMouseMove={onRailMove} aria-label={t('nav.menuMain')} onBlur={onBlurFloat}>
          <div className="an-expand-wrap"><div>
            <button type="button" className="an-expand-btn" tabIndex={collapsed ? 0 : -1} title={t('nav.showSecondary')} aria-label={t('nav.showSecondary')} onClick={expand}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 7l5 5-5 5M13 7l5 5-5 5" /></svg>
            </button>
            <div className="an-rail-sep" />
          </div></div>
          <div className="an-rail-list">{sections.filter((s) => !s.bottom).map(railButton)}</div>
          <div className="an-rail-tools"><div className="an-rail-bottom">{sections.filter((s) => s.bottom).map(railButton)}</div></div>
        </nav>

        <aside className="an-panel" aria-label={t('nav.menuSecondary')} {...(collapsed ? { inert: '' } : {})}>
          <div className="an-panel-inner">
            <label className="an-menu-search" style={{ marginTop: 14 }}>
              <NavSvg d={SEARCH} size={16} sw={2.1} />
              <input ref={searchRef} type="search" autoComplete="off" value={q} placeholder={t('nav.searchMenu')} aria-label={t('nav.searchMenu')} onChange={(e) => { setQ(e.target.value); setKbdIdx(0); }} onKeyDown={onSearchKey} />
              {q && (
                <button type="button" className="an-ms-clear" aria-label={t('nav.clearSearch')} onClick={() => { setQ(''); searchRef.current?.focus(); }}>
                  <NavSvg d="M6 6l12 12M18 6L6 18" size={12} sw={2.6} />
                </button>
              )}
            </label>
            <div className={cx('an-panel-body', secId !== shownId && 'an-swap')}>
              <div className="an-panel-head">
                <h2>{searching ? t('nav.results') : shown?.title}</h2>
                <button type="button" className="an-icon-btn" id="an-collapseBtn" title={t('nav.collapse')} aria-label={t('nav.collapse')} onClick={() => (compact ? setOverlay(false) : setPinned(false))}>
                  <NavSvg d="M18 7l-5 5 5 5M11 7l-5 5 5 5" size={16} sw={1.8} />
                </button>
              </div>
              <div className="an-panel-scroll">
                {searching
                  ? <Results sections={sections} q={q} active={active} kbdIdx={kbdIdx} onPick={pick} />
                  : shown?.items.map((it) => <Option key={it.id} item={it} active={active} onPick={pick} />)}
              </div>
            </div>
          </div>
          <div
            className="an-resizer" role="separator" aria-orientation="vertical" tabIndex={0}
            aria-valuemin={W_MIN} aria-valuemax={W_MAX} aria-valuenow={width} aria-label={t('nav.resize')} title={t('nav.resizeHint')}
            onPointerDown={startResize}
            onDoubleClick={() => saveW(W_DEF)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); saveW(width - 16); }
              if (e.key === 'ArrowRight') { e.preventDefault(); saveW(width + 16); }
            }}
          />
        </aside>

        {children}
      </div>

      {/* Burbuja: opciones de una sección sin cambiar el menú secundario */}
      <div ref={bubbleRef} className={cx('an-bubble', !!bubble && 'an-show')} {...(bubble ? {} : { inert: '' })} onMouseEnter={() => window.clearTimeout(hideT.current)} onMouseLeave={scheduleHide} onBlur={onBlurFloat}>
        <div className="an-bubble-head">
          <h3>{bubbleSec?.title}</h3>
          {(compact || !fixed) && (
            <button type="button" className="an-icon-btn" title={t('nav.pin')} aria-label={t('nav.pin')} onClick={pinBubble}><NavSvg d="M6 7l5 5-5 5M13 7l5 5-5 5" size={16} sw={1.8} /></button>
          )}
        </div>
        <div className="an-bubble-list">{bubbleSec?.items.map((it) => <Option key={it.id} item={it} active={active} onPick={pick} />)}</div>
      </div>

      <div className={cx('an-scrim', ((compact && overlay) || sheet.open) && 'an-show')} onClick={() => { closeSheet(); setOverlay(false); }} />

      {/* Celular: barra inferior, menú pequeño y hoja «Más» */}
      <nav className="an-tabbar" ref={tabbarRef} aria-label={t('nav.menuMain')} style={{ gridTemplateColumns: `repeat(${tabIds.length + 1},1fr)` }}>
        {tabIds.map((id) => {
          const s = find(id)!;
          return (
            <button key={id} type="button" data-tb={id} className={cx('an-tb', activeSec?.id === id && 'an-on')} aria-expanded={s.direct ? undefined : tbMenu === id} onClick={() => onTab(s)}>
              <NavSvg d={s.icon} size={22} sw={1.5} /><span>{s.short}</span>
            </button>
          );
        })}
        <button type="button" className={cx('an-tb', !tabIds.includes(activeSec?.id || '') && 'an-on')} aria-haspopup="dialog" onClick={() => { setTbMenu(null); setSheetQ(''); setSheet({ open: true, sec: null }); }}>
          <NavSvg d={MORE} size={22} sw={2.4} /><span>{t('nav.more')}</span>
        </button>
      </nav>

      <div ref={tbMenuRef} className={cx('an-tb-menu', !!tbMenu && 'an-show')} {...(tbMenu ? {} : { inert: '' })}>
        <div className="an-tbm-scroll">
          <div className="an-tbm-label">{tbSec?.title}</div>
          {tbSec?.items.map((it) => (
            <button key={it.id} type="button" className={cx('an-tbm-item', active === it.id && 'an-sel')} onClick={() => pick(it)}>
              {active === it.id ? <NavSvg d="M5 12l5 5 9-10" size={16} sw={2.4} className="an-ck" /> : <i />}
              <NavSvg d={it.icon} size={20} className="an-ic" /><span>{it.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={cx('an-sheet', sheet.open && 'an-show')} role="dialog" aria-label={t('nav.menu')} {...(sheet.open ? {} : { inert: '' })}>
        <div className="an-sheet-grab" />
        <div className="an-sheet-head">
          {sheetSec && (
            <button type="button" aria-label={t('common.back')} onClick={() => setSheet({ open: true, sec: null })}><NavSvg d="M15 6l-6 6 6 6" size={18} sw={2.2} /></button>
          )}
          <h2>{sheetSec ? sheetSec.title : t('nav.menu')}</h2>
          <button type="button" aria-label={t('common.close')} onClick={closeSheet}><NavSvg d="M6 6l12 12M18 6L6 18" size={16} sw={2.2} /></button>
        </div>
        <div className="an-sheet-body">
          {sheetSec ? sheetSec.items.map((it) => <Option key={it.id} item={it} active={active} onPick={pick} />) : (
            <>
              <label className="an-menu-search">
                <NavSvg d={SEARCH} size={16} sw={2.1} />
                <input type="search" autoComplete="off" value={sheetQ} placeholder={t('nav.searchMenu')} aria-label={t('nav.searchMenu')} onChange={(e) => setSheetQ(e.target.value)} />
              </label>
              {sheetQ.trim() ? <Results sections={sections} q={sheetQ} active={active} onPick={pick} /> : (
                <div className="an-sec-grid">
                  {sections.map((s) => (
                    <button key={s.id} type="button" className={cx('an-sec-tile', activeSec?.id === s.id && 'an-on')} onClick={() => (s.direct ? pick(s.items[0]) : setSheet({ open: true, sec: s.id }))}>
                      <i><NavSvg d={s.icon} size={22} /></i>{s.short}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

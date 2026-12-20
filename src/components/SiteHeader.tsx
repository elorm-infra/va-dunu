import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Menu, Moon, Search, ShoppingBag, Sun, X } from 'lucide-react';
import { GLOBAL_HUBS } from '../data/commerce';
import type { GlobalHubId } from '../types/cookbook';
import { MobileBottomDock } from './MobileBottomDock';
import { VaDunuMark } from './VaDunuMark';
import './SiteHeaderWayfinding.css';

export type AppSection = 'home' | 'dinner' | 'recipe' | 'shop' | 'kit' | 'partners' | 'atlas' | 'pantry';

interface SiteHeaderProps {
  activeSection?: AppSection;
  onNavigate: (section: AppSection) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  hubId: GlobalHubId;
  onChangeHub: (hubId: GlobalHubId) => void;
  bagCount: number;
  onOpenBag: () => void;
  onOpenCommandPalette: () => void;
  hideMobileDock?: boolean;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'home', label: 'Cook' },
  { id: 'dinner', label: 'Dinner clock' },
  { id: 'shop', label: 'Shop' },
  { id: 'partners', label: 'Host & chefs' },
  { id: 'atlas', label: 'Atlas' },
  { id: 'pantry', label: 'Pantry' },
];

export function SiteHeader({
  activeSection,
  onNavigate,
  theme,
  onToggleTheme,
  hubId,
  onChangeHub,
  bagCount,
  onOpenBag,
  onOpenCommandPalette,
  hideMobileDock,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Partial<Record<AppSection, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean; wrapped: boolean }>({
    left: 0,
    width: 0,
    ready: false,
    wrapped: false,
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    const headerEl = headerRef.current;
    if (!headerEl) return;

    const updateHeaderHeight = () => {
      const height = Math.ceil(headerEl.getBoundingClientRect().height);
      if (height > 0) {
        document.documentElement.style.setProperty('--site-header-height', `${height}px`);
      }
    };

    updateHeaderHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeaderHeight) : null;
    ro?.observe(headerEl);
    window.addEventListener('resize', updateHeaderHeight);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateHeaderHeight);
      document.documentElement.style.removeProperty('--site-header-height');
    };
  }, []);

  const activeNavId =
    activeSection === 'recipe' ? 'home' : activeSection === 'kit' ? 'shop' : activeSection;

  useLayoutEffect(() => {
    const measure = () => {
      const btn = activeNavId ? itemRefs.current[activeNavId] : undefined;
      if (!btn) return;
      const visibleButtons = NAV_ITEMS
        .map((item) => itemRefs.current[item.id])
        .filter((el): el is HTMLButtonElement => Boolean(el && el.offsetWidth > 0));
      const firstTop = visibleButtons[0]?.offsetTop ?? btn.offsetTop;
      const wrapped = visibleButtons.some((el) => Math.abs(el.offsetTop - firstTop) > 4);
      setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true, wrapped });
    };
    measure();
    const navEl = navRef.current;
    const ro = typeof ResizeObserver !== 'undefined' && navEl ? new ResizeObserver(measure) : null;
    if (ro && navEl) ro.observe(navEl);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeNavId]);

  const isOverHero = activeSection === 'home' && !scrolled && !mobileOpen;

  const handleNav = (id: AppSection) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <>
      <header
        ref={headerRef}
        className={`site-header ${isOverHero ? 'over-hero' : 'scrolled'}`}
        aria-label="Primary navigation"
      >
        <div className="container header-inner">
          <button
            type="button"
            className="brand-mark"
            onClick={() => handleNav('home')}
            aria-label="Va Dunu home"
          >
            <VaDunuMark size={26} inverted={isOverHero} />
            <span className="brand-wordmark">Va Dunu</span>
          </button>

          <nav
            ref={navRef}
            className="nav-links"
            aria-label="Main platform views"
            data-wrapped={indicator.wrapped ? 'true' : undefined}
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                ref={(el) => {
                  itemRefs.current[item.id] = el;
                }}
                type="button"
                className={`nav-link ${activeNavId === item.id ? 'active' : ''}`}
                onClick={() => handleNav(item.id)}
                aria-current={activeNavId === item.id ? 'page' : undefined}
              >
                {item.label}
              </button>
            ))}
            <span
              className="nav-sliding-indicator"
              aria-hidden="true"
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
                opacity: activeNavId && indicator.ready && !indicator.wrapped ? 1 : 0,
              }}
            />
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-control header-search-button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setMobileOpen(false);
                onOpenCommandPalette();
              }}
              data-search-trigger
              aria-label="Search Va Dunu"
              aria-haspopup="dialog"
              aria-keyshortcuts="Meta+K Control+K"
              title="Search Va Dunu"
            >
              <Search size={18} aria-hidden="true" />
              <span className="action-label tabular header-search-shortcut" aria-hidden="true">⌘K</span>
            </button>

            <label htmlFor="global-hub-select" className="sr-only">
              Select operating market and currency
            </label>
            <select
              id="global-hub-select"
              className="hub-select header-main-hub"
              value={hubId}
              title={GLOBAL_HUBS.find((h) => h.id === hubId)?.name}
              onChange={(e) => onChangeHub(e.target.value as GlobalHubId)}
            >
              {GLOBAL_HUBS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.id.toUpperCase()} · {h.currencyCode}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="icon-control"
              data-bag-target="true"
              onClick={onOpenBag}
              aria-label={`Open preview bag and fresh list (${bagCount} items)`}
            >
              <ShoppingBag size={15} strokeWidth={1.85} />
              <span className="action-label">Preview bag</span>
              {bagCount > 0 && <span className="tabular text-accent">({bagCount})</span>}
            </button>

            <button
              type="button"
              className="icon-control"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to evening forest mode' : 'Switch to sunlit studio mode'}
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            <button
              type="button"
              className="icon-control mobile-menu-btn"
              ref={mobileMenuRef}
              aria-controls={mobileOpen ? 'primary-mobile-nav' : undefined}
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {!hideMobileDock && (
        <MobileBottomDock activeSection={activeSection} hubId={hubId} onNavigate={handleNav} onChangeHub={onChangeHub} />
      )}

      {mobileOpen && (
        <nav
          id="primary-mobile-nav"
          className="mobile-nav-panel header-wayfinding-panel"
          aria-label="Mobile navigation"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            setMobileOpen(false);
            mobileMenuRef.current?.focus({ preventScroll: true });
          }}
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-link ${
                activeNavId === item.id
                  ? 'active'
                  : ''
              }`}
              aria-current={activeNavId === item.id ? 'page' : undefined}
              onClick={() => handleNav(item.id)}
            >
              {item.label}
            </button>
          ))}
          <label className="header-mobile-hub">
            <span>Market and currency</span>
            <select
              className="hub-select"
              value={hubId}
              onChange={(event) => onChangeHub(event.target.value as GlobalHubId)}
            >
              {GLOBAL_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>{hub.id.toUpperCase()} · {hub.currencyCode}</option>
              ))}
            </select>
          </label>
        </nav>
      )}
    </>
  );
}

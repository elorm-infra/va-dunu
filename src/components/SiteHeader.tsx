import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, Moon, Search, ShoppingBag, Sun, X } from 'lucide-react';
import { HUB_BY_ID } from '../data/commerce';
import {
  EXPLORE_DESTINATIONS,
  NAVIGATION_PILLARS,
  formatHubPillLabel,
  resolveWebPillar,
  type NavigationPillarId,
} from '../data/navigation';
import type { GlobalHubId } from '../types/cookbook';
import { MarketUnitsSheet } from './MarketUnitsSheet';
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
  const [desktopExploreOpen, setDesktopExploreOpen] = useState(false);
  const [marketSheetOpen, setMarketSheetOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const exploreTriggerRef = useRef<HTMLButtonElement>(null);
  const exploreMenuRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const itemRefs = useRef<Partial<Record<NavigationPillarId, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!desktopExploreOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        exploreMenuRef.current?.contains(target) ||
        exploreTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setDesktopExploreOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setDesktopExploreOpen(false);
      exploreTriggerRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopExploreOpen]);

  const activePillar = resolveWebPillar(activeSection);
  const activeHub = HUB_BY_ID[hubId] ?? HUB_BY_ID.us;
  const hubPillLabel = formatHubPillLabel(activeHub);

  useLayoutEffect(() => {
    const measure = () => {
      const btn = activePillar ? itemRefs.current[activePillar] : undefined;
      if (!btn) return;
      setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activePillar]);

  const isOverHero = activeSection === 'home' && !scrolled && !mobileOpen;

  const handleNav = (id: AppSection) => {
    setMobileOpen(false);
    setDesktopExploreOpen(false);
    onNavigate(id);
  };

  return (
    <>
      <header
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

          <nav ref={navRef} className="nav-links" aria-label="Main platform views">
            {NAVIGATION_PILLARS.map((pillar) =>
              pillar.webSection === 'explore' ? (
                <div key={pillar.id} className="nav-explore-wrap">
                  <button
                    ref={(el) => {
                      itemRefs.current[pillar.id] = el;
                      exploreTriggerRef.current = el;
                    }}
                    type="button"
                    className={`nav-link nav-link-explore ${activePillar === pillar.id ? 'active' : ''}`}
                    aria-haspopup="true"
                    aria-expanded={desktopExploreOpen}
                    aria-controls={desktopExploreOpen ? 'desktop-explore-menu' : undefined}
                    aria-current={activePillar === pillar.id ? 'true' : undefined}
                    onClick={() => setDesktopExploreOpen((open) => !open)}
                  >
                    <span>{pillar.label}</span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`nav-explore-chevron${desktopExploreOpen ? ' open' : ''}`}
                    />
                  </button>
                  {desktopExploreOpen && (
                    <div
                      id="desktop-explore-menu"
                      ref={exploreMenuRef}
                      className="desktop-explore-popover"
                      role="region"
                      aria-label="Explore destinations"
                    >
                      {EXPLORE_DESTINATIONS.map((dest) => (
                        <button
                          key={dest.id}
                          type="button"
                          className={`desktop-explore-item${activeSection === dest.webSection ? ' active' : ''}`}
                          aria-current={activeSection === dest.webSection ? 'page' : undefined}
                          onClick={() => handleNav(dest.webSection)}
                        >
                          <span className="desktop-explore-item-head">
                            <strong>{dest.label}</strong>
                            {dest.preview && (
                              <span className="nav-preview-badge">{dest.previewLabel ?? 'Preview'}</span>
                            )}
                          </span>
                          <span className="desktop-explore-item-detail">{dest.detail}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (() => {
                const targetSection = pillar.webSection;
                return (
                  <button
                    key={pillar.id}
                    ref={(el) => {
                      itemRefs.current[pillar.id] = el;
                    }}
                    type="button"
                    className={`nav-link ${activePillar === pillar.id ? 'active' : ''}`}
                    onClick={() => handleNav(targetSection)}
                    aria-current={activePillar === pillar.id ? 'page' : undefined}
                  >
                    {pillar.label}
                  </button>
                );
              })(),
            )}
            <span
              className="nav-sliding-indicator"
              aria-hidden="true"
              style={{
                width: `${indicator.width}px`,
                transform: `translate3d(${indicator.left}px, 0, 0)`,
                opacity: activePillar && indicator.ready ? 1 : 0,
              }}
            />
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="market-pill-btn header-main-hub"
              data-market-trigger="true"
              aria-haspopup="dialog"
              aria-expanded={marketSheetOpen}
              aria-label={`Select market and units (${activeHub.name}, ${activeHub.currencyCode})`}
              title={`${activeHub.name} · ${activeHub.currencyCode}`}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setMobileOpen(false);
                setDesktopExploreOpen(false);
                setMarketSheetOpen(true);
              }}
            >
              {hubPillLabel}
            </button>

            <button
              type="button"
              className="icon-control header-search-button"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setMobileOpen(false);
                setDesktopExploreOpen(false);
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
              className="icon-control header-theme-btn"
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
        <MobileBottomDock activeSection={activeSection} onNavigate={handleNav} />
      )}

      <MarketUnitsSheet
        open={marketSheetOpen}
        hubId={hubId}
        onChangeHub={onChangeHub}
        onClose={() => setMarketSheetOpen(false)}
      />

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
          {NAVIGATION_PILLARS.filter((pillar) => pillar.id !== 'explore').map((pillar) => (
            <button
              key={pillar.id}
              type="button"
              className={`nav-link ${activePillar === pillar.id ? 'active' : ''}`}
              aria-current={activePillar === pillar.id ? 'page' : undefined}
              onClick={() => handleNav(pillar.webSection as AppSection)}
            >
              {pillar.label}
            </button>
          ))}
          <div className="mobile-nav-explore-group">
            <span className="mobile-nav-group-label">Explore</span>
            {EXPLORE_DESTINATIONS.map((dest) => (
              <button
                key={dest.id}
                type="button"
                className={`nav-link ${activeSection === dest.webSection ? 'active' : ''}`}
                aria-current={activeSection === dest.webSection ? 'page' : undefined}
                onClick={() => handleNav(dest.webSection)}
              >
                <span>{dest.label}</span>
                {dest.preview && (
                  <span className="nav-preview-badge">{dest.previewLabel ?? 'Preview'}</span>
                )}
              </button>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}

import { designFoundations } from '@va-dunu/core';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, Menu, Monitor, Moon, Search, ShoppingBag, Sun, X } from 'lucide-react';
import { GLOBAL_HUBS, SHOPPING_GLOSSARY, type GlobalHubId, type ResolvedTheme, type ThemePreference } from '@va-dunu/core';
import { VaDunuMark } from './VaDunuMark';
import { FormField } from './ui/FormField';
import './SiteHeaderWayfinding.css';

export type AppSection = 'home' | 'dinner' | 'recipe' | 'shop' | 'kit' | 'partners' | 'atlas' | 'pantry';

interface SiteHeaderProps {
  activeSection?: AppSection;
  onNavigate: (section: AppSection) => void;
  themePreference: ThemePreference;
  systemTheme: ResolvedTheme;
  onChangeTheme: (next: ThemePreference) => void;
  hubId: GlobalHubId;
  onChangeHub: (hubId: GlobalHubId) => void;
  bagCount: number;
  onOpenBag: () => void;
  onOpenCommandPalette: () => void;
}

const THEME_OPTIONS: readonly { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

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
  themePreference,
  systemTheme,
  onChangeTheme,
  hubId,
  onChangeHub,
  bagCount,
  onOpenBag,
  onOpenCommandPalette,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const themeWrapRef = useRef<HTMLDivElement>(null);
  const themeButtonRef = useRef<HTMLButtonElement>(null);
  const themeOptionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pendingThemeFocus = useRef<number | null>(null);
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

    let rafId: number | null = null;
    const updateHeaderHeight = () => {
      const height = Math.ceil(headerEl.getBoundingClientRect().height);
      if (height > 0) {
        document.documentElement.style.setProperty('--site-header-height', `${height}px`);
      }
    };

    const scheduleHeaderMeasurement = () => {
      updateHeaderHeight();
      if (typeof window.requestAnimationFrame === 'function') {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          updateHeaderHeight();
        });
      }
    };

    updateHeaderHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeaderHeight) : null;
    ro?.observe(headerEl);
    window.addEventListener('resize', scheduleHeaderMeasurement);
    window.addEventListener('orientationchange', scheduleHeaderMeasurement);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', scheduleHeaderMeasurement);
    const screenOrientation = typeof screen !== 'undefined' ? screen.orientation : undefined;
    screenOrientation?.addEventListener?.('change', scheduleHeaderMeasurement);

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      ro?.disconnect();
      window.removeEventListener('resize', scheduleHeaderMeasurement);
      window.removeEventListener('orientationchange', scheduleHeaderMeasurement);
      visualViewport?.removeEventListener('resize', scheduleHeaderMeasurement);
      screenOrientation?.removeEventListener?.('change', scheduleHeaderMeasurement);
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

  useEffect(() => {
    if (!themeMenuOpen) return;
    if (pendingThemeFocus.current !== null) {
      const idx = pendingThemeFocus.current;
      pendingThemeFocus.current = null;
      themeOptionRefs.current[idx]?.focus({ preventScroll: true });
    }
    const onPointerDown = (event: MouseEvent) => {
      if (themeWrapRef.current && !themeWrapRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setThemeMenuOpen(false);
        themeButtonRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const isInsideMobileNav = (target: EventTarget | null) =>
      target instanceof Node &&
      Boolean(mobileNavRef.current?.contains(target) || mobileMenuRef.current?.contains(target));
    const onPointerDown = (event: MouseEvent) => {
      if (!isInsideMobileNav(event.target)) {
        setMobileOpen(false);
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      if (!isInsideMobileNav(event.target)) {
        setMobileOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        mobileMenuRef.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const isOverHero = activeSection === 'home' && !scrolled && !mobileOpen;

  const handleNav = (id: AppSection) => {
    setMobileOpen(false);
    setThemeMenuOpen(false);
    onNavigate(id);
  };

  const activeThemeIndex = THEME_OPTIONS.findIndex((option) => option.value === themePreference);
  const openThemeMenu = (focusIndex: number) => {
    setMobileOpen(false);
    pendingThemeFocus.current = focusIndex;
    setThemeMenuOpen(true);
  };
  const selectTheme = (next: ThemePreference) => {
    onChangeTheme(next);
    setThemeMenuOpen(false);
    themeButtonRef.current?.focus({ preventScroll: true });
  };
  const handleThemeTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openThemeMenu(activeThemeIndex >= 0 ? activeThemeIndex : 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openThemeMenu(THEME_OPTIONS.length - 1);
    }
  };
  const handleThemeMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const currentIndex = themeOptionRefs.current.findIndex((el) => el === document.activeElement);
    const count = THEME_OPTIONS.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % count : 0;
      themeOptionRefs.current[nextIndex]?.focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex = currentIndex >= 0 ? (currentIndex - 1 + count) % count : count - 1;
      themeOptionRefs.current[nextIndex]?.focus({ preventScroll: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      themeOptionRefs.current[0]?.focus({ preventScroll: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      themeOptionRefs.current[count - 1]?.focus({ preventScroll: true });
    } else if (event.key === 'Tab') {
      setThemeMenuOpen(false);
    }
  };

  const themeTriggerLabel =
    themePreference === 'system'
      ? `Appearance settings (System, following ${systemTheme} mode)`
      : `Appearance settings (${themePreference === 'dark' ? 'Dark' : 'Light'} mode)`;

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
              aria-haspopup="dialog"
              aria-keyshortcuts="Meta+K Control+K"
              title="Search Va Dunu"
            >
              <Search size={designFoundations.icon.size.lg} aria-hidden="true" />
              <span className="sr-only">Search Va Dunu </span>
              <span className="action-label tabular header-search-shortcut">⌘K</span>
            </button>

            <FormField
              label="Select operating market and currency"
              id="global-hub-select"
              hideLabel
              density="compact"
            >
              <select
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
            </FormField>

            <button
              type="button"
              className="icon-control"
              data-bag-target="true"
              onClick={onOpenBag}
              aria-label={SHOPPING_GLOSSARY.previewBag.headerTriggerAriaLabel(bagCount)}
            >
              <ShoppingBag size={designFoundations.icon.size.sm} strokeWidth={designFoundations.icon.stroke.default} />
              <span className="action-label">{SHOPPING_GLOSSARY.previewBag.name}</span>
              {bagCount > 0 && <span className="tabular text-accent">({bagCount})</span>}
            </button>

            <div className="appearance-menu-wrap" ref={themeWrapRef}>
              <button
                ref={themeButtonRef}
                type="button"
                className={`icon-control header-theme-btn ${themeMenuOpen ? 'active' : ''}`}
                onClick={() => {
                  if (themeMenuOpen) {
                    setThemeMenuOpen(false);
                  } else {
                    openThemeMenu(activeThemeIndex >= 0 ? activeThemeIndex : 0);
                  }
                }}
                onKeyDown={handleThemeTriggerKeyDown}
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                aria-controls={themeMenuOpen ? 'header-appearance-menu' : undefined}
                aria-label={themeTriggerLabel}
                title="Appearance"
              >
                {themePreference === 'system' ? (
                  <Monitor size={designFoundations.icon.size.sm} aria-hidden="true" />
                ) : themePreference === 'light' ? (
                  <Sun size={designFoundations.icon.size.sm} aria-hidden="true" />
                ) : (
                  <Moon size={designFoundations.icon.size.sm} aria-hidden="true" />
                )}
              </button>

              {themeMenuOpen && (
                <div
                  id="header-appearance-menu"
                  role="menu"
                  aria-label="Theme appearance"
                  className="appearance-menu"
                  onKeyDown={handleThemeMenuKeyDown}
                >
                  {THEME_OPTIONS.map((option, index) => {
                    const selected = themePreference === option.value;
                    return (
                      <button
                        key={option.value}
                        ref={(el) => {
                          themeOptionRefs.current[index] = el;
                        }}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        className="appearance-menu-item"
                        onClick={() => selectTheme(option.value)}
                      >
                        <span className="appearance-menu-item-lead">
                          <span className="appearance-menu-icon" aria-hidden="true">
                            {option.value === 'system' ? (
                              <Monitor size={designFoundations.icon.size.md} />
                            ) : option.value === 'light' ? (
                              <Sun size={designFoundations.icon.size.md} />
                            ) : (
                              <Moon size={designFoundations.icon.size.md} />
                            )}
                          </span>
                          <span className="appearance-menu-copy">
                            <span className="appearance-menu-label">{option.label}</span>
                            {option.value === 'system' && (
                              <span className="appearance-menu-subtitle">
                                {systemTheme === 'dark' ? 'Following dark mode' : 'Following light mode'}
                              </span>
                            )}
                          </span>
                        </span>
                        {selected && (
                          <Check size={designFoundations.icon.size.md} className="appearance-menu-check" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className="icon-control mobile-menu-btn"
              ref={mobileMenuRef}
              aria-controls={mobileOpen ? 'primary-mobile-nav' : undefined}
              onClick={() => {
                setThemeMenuOpen(false);
                setMobileOpen((open) => !open);
              }}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X size={designFoundations.icon.size.lg} /> : <Menu size={designFoundations.icon.size.lg} />}
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <nav
          ref={mobileNavRef}
          id="primary-mobile-nav"
          className="mobile-nav-panel header-wayfinding-panel"
          aria-label="Mobile menu"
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
          <FormField label="Market and currency" density="compact" className="header-mobile-hub">
            <select
              className="hub-select"
              value={hubId}
              onChange={(event) => onChangeHub(event.target.value as GlobalHubId)}
            >
              {GLOBAL_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>{hub.id.toUpperCase()} · {hub.currencyCode}</option>
              ))}
            </select>
          </FormField>
        </nav>
      )}
    </>
  );
}

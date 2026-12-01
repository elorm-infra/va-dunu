import { useEffect, useState } from 'react';
import { Menu, Moon, Search, ShoppingBag, Sun, X } from 'lucide-react';
import { GLOBAL_HUBS } from '../data/commerce';
import type { GlobalHubId } from '../types/cookbook';
import { VaDunuMark } from './VaDunuMark';

export type AppSection = 'home' | 'dinner' | 'recipe' | 'shop' | 'kit' | 'partners' | 'atlas' | 'pantry';

interface SiteHeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  hubId: GlobalHubId;
  onChangeHub: (hubId: GlobalHubId) => void;
  bagCount: number;
  onOpenBag: () => void;
  onOpenCommandPalette: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'home', label: 'Cook' },
  { id: 'dinner', label: 'Dinner clock' },
  { id: 'shop', label: 'Forge & kits' },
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
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 32);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isOverHero = activeSection === 'home' && !scrolled && !mobileOpen;

  const handleNav = (id: AppSection) => {
    setMobileOpen(false);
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

          <nav className="nav-links" aria-label="Main platform views">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-link ${
                  activeSection === item.id ||
                  (item.id === 'home' && activeSection === 'recipe') ||
                  (item.id === 'shop' && activeSection === 'kit')
                    ? 'active'
                    : ''
                }`}
                onClick={() => handleNav(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-control desktop-only-control"
              onClick={onOpenCommandPalette}
              aria-label="Open command search (Cmd+K)"
              title="Quick search (⌘K)"
            >
              <Search size={14} />
              <span className="action-label tabular" style={{ opacity: 0.72 }}>⌘K</span>
            </button>

            <label htmlFor="global-hub-select" className="sr-only">
              Select operating market and currency
            </label>
            <select
              id="global-hub-select"
              className="hub-select"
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
              onClick={onOpenBag}
              aria-label={`Open cart and market bag (${bagCount} items)`}
            >
              <ShoppingBag size={15} strokeWidth={1.85} />
              <span className="action-label">Bag</span>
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
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <nav className="mobile-nav-panel" aria-label="Mobile navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-link ${
                activeSection === item.id ||
                (item.id === 'home' && activeSection === 'recipe')
                  ? 'active'
                  : ''
              }`}
              style={{ textAlign: 'left', paddingBlock: '0.55rem', fontSize: 'var(--text-body)' }}
              onClick={() => handleNav(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Menu, Moon, ShoppingBag, Sun, X } from 'lucide-react';
import { AdinkraMark } from './AdinkraMark';

export type AppSection = 'home' | 'recipe' | 'playbooks' | 'atlas' | 'pantry' | 'heritage';

interface SiteHeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  theme: 'dark' | 'daylight';
  onToggleTheme: () => void;
  marketCount: number;
  onOpenMarket: () => void;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'home', label: 'Recipes' },
  { id: 'playbooks', label: 'Playbooks' },
  { id: 'atlas', label: 'Atlas' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'heritage', label: 'Heritage' },
];

export function SiteHeader({
  activeSection,
  onNavigate,
  theme,
  onToggleTheme,
  marketCount,
  onOpenMarket,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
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
            <AdinkraMark size={26} className="text-accent" />
            <span className="brand-wordmark">Va Dunu</span>
          </button>

          <nav className="nav-links" aria-label="Main sections">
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
                onClick={() => handleNav(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="icon-control"
              onClick={onOpenMarket}
              aria-label={`Open market list (${marketCount} items)`}
            >
              <ShoppingBag size={16} strokeWidth={1.75} />
              <span className="action-label">Market list</span>
              {marketCount > 0 && <span className="tabular text-accent">({marketCount})</span>}
            </button>

            <button
              type="button"
              className="icon-control"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to daylight kitchen theme' : 'Switch to evening asanka theme'
              }
              title={theme === 'dark' ? 'Daylight kitchen view' : 'Evening hearth view'}
            >
              {theme === 'dark' ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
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
        <nav className="mobile-nav-panel" aria-label="Mobile sections">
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
              style={{ textAlign: 'left', paddingBlock: '0.6rem', fontSize: 'var(--text-body)' }}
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

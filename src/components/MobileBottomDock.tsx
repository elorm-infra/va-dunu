import { useEffect, useState } from 'react';
import { Clock3, Compass, CookingPot, ShoppingBag, X } from 'lucide-react';
import {
  EXPLORE_DESTINATIONS,
  NAVIGATION_PILLARS,
  resolveWebPillar,
  type NavigationPillarId,
} from '../data/navigation';
import { useModalFocus } from '../utils/useModalFocus';
import type { AppSection } from './SiteHeader';
import './MobileCoverDock.css';

const PILLAR_ICONS: Record<NavigationPillarId, typeof CookingPot> = {
  cook: CookingPot,
  dinner: Clock3,
  shop: ShoppingBag,
  explore: Compass,
};

interface DockProps {
  activeSection?: AppSection;
  onNavigate: (section: AppSection) => void;
}

export function MobileBottomDock({ activeSection, onNavigate }: DockProps) {
  const [exploreOpen, setExploreOpen] = useState(false);
  const activePillar = resolveWebPillar(activeSection);
  const close = () => setExploreOpen(false);
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(exploreOpen, close);
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 680px)');
    const handleResize = () => { if (!narrow.matches) setExploreOpen(false); };
    narrow.addEventListener('change', handleResize);
    return () => narrow.removeEventListener('change', handleResize);
  }, []);

  return (
    <>
      <nav className="mobile-bottom-dock" aria-label="Mobile navigation">
        {NAVIGATION_PILLARS.map((pillar) => {
          const Icon = PILLAR_ICONS[pillar.id];
          if (pillar.id === 'explore') {
            return (
              <button
                key={pillar.id}
                type="button"
                className="mobile-dock-link"
                aria-haspopup="dialog"
                aria-expanded={exploreOpen}
                aria-current={activePillar === pillar.id ? 'true' : undefined}
                onClick={(event) => {
                  event.currentTarget.focus({ preventScroll: true });
                  setExploreOpen(true);
                }}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{pillar.label}</span>
              </button>
            );
          }
          const section = pillar.webSection as AppSection;
          return (
            <a
              key={pillar.id}
              href={`#/${section}`}
              className="mobile-dock-link"
              aria-current={activePillar === pillar.id ? 'page' : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onNavigate(section);
              }}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{pillar.label}</span>
            </a>
          );
        })}
      </nav>
      {exploreOpen && (
        <dialog
          ref={dialogRef}
          className="mobile-explore-dialog"
          aria-labelledby="mobile-explore-title"
          onKeyDown={onKeyDown}
          onCancel={(event) => { event.preventDefault(); close(); }}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        >
          <div className="mobile-explore-panel">
            <div className="mobile-explore-head">
              <h2 id="mobile-explore-title">Explore</h2>
              <button type="button" ref={closeButtonRef} className="icon-control" onClick={close} aria-label="Close Explore">
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {EXPLORE_DESTINATIONS.map((dest) => (
              <a
                key={dest.id}
                href={`#/${dest.webSection}`}
                className="mobile-explore-link"
                aria-current={dest.webSection === activeSection ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  close();
                  onNavigate(dest.webSection);
                }}
              >
                <span className="mobile-explore-link-head">
                  <strong>{dest.label}</strong>
                  {dest.preview && (
                    <span className="nav-preview-badge">{dest.previewLabel ?? 'Preview'}</span>
                  )}
                </span>
                <span className="mobile-explore-link-detail">{dest.detail}</span>
              </a>
            ))}
          </div>
        </dialog>
      )}
    </>
  );
}

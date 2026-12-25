import { useEffect, useState } from 'react';
import { Clock3, Compass, CookingPot, ShoppingBag, Users, X } from 'lucide-react';
import { GLOBAL_HUBS } from '@va-dunu/core';
import type { GlobalHubId } from '@va-dunu/core';
import { useModalFocus } from '../utils/useModalFocus';
import type { AppSection } from './SiteHeader';
import './MobileCoverDock.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

const tabs = [
  { section: 'home', label: 'Cook', Icon: CookingPot },
  { section: 'dinner', label: 'Plan', Icon: Clock3 },
  { section: 'explore', label: 'Explore', Icon: Compass },
  { section: 'shop', label: 'Shop', Icon: ShoppingBag },
  { section: 'partners', label: 'Host', Icon: Users },
] as const;

interface DockProps {
  activeSection?: AppSection;
  hubId: GlobalHubId;
  onNavigate: (section: AppSection) => void;
  onChangeHub: (id: GlobalHubId) => void;
}

export function MobileBottomDock({ activeSection, hubId, onNavigate, onChangeHub }: DockProps) {
  const [exploreOpen, setExploreOpen] = useState(false);
  const active = activeSection === 'recipe' ? 'home' : activeSection === 'kit' ? 'shop' :
    activeSection === 'atlas' || activeSection === 'pantry' ? 'explore' : activeSection;
  const close = () => setExploreOpen(false);
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(exploreOpen, close);
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 680px)');
    const handleResize = () => { if (!narrow.matches) setExploreOpen(false); };
    narrow.addEventListener('change', handleResize);
    return () => narrow.removeEventListener('change', handleResize);
  }, []);

  const destinations = [
    { section: 'atlas', title: 'Ghana Atlas', detail: 'Places, food stories and voices' },
    { section: 'pantry', title: 'Pantry & Techniques', detail: 'Ingredients, substitutions and skills' },
  ] as const;

  return (
    <>
      <nav className="mobile-bottom-dock" aria-label="Mobile navigation">
        {tabs.map(({ section, label, Icon }) => section === 'explore' ? (
          <button key={section} type="button" className="mobile-dock-link"
            aria-haspopup="dialog" aria-expanded={exploreOpen} aria-current={active === section ? 'true' : undefined}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              setExploreOpen(true);
            }}>
            <Icon size={designFoundations.icon.size.lg} aria-hidden="true" /> <span>{label}</span>
          </button>
        ) : (
          <a key={section} href={`#/${section}`} className="mobile-dock-link"
            aria-current={active === section ? 'page' : undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onNavigate(section);
            }}>
            <Icon size={designFoundations.icon.size.lg} aria-hidden="true" /> <span>{label}</span>
          </a>
        ))}
      </nav>
      {exploreOpen && (
        <dialog ref={dialogRef} className="mobile-explore-dialog" aria-labelledby="mobile-explore-title"
          onKeyDown={onKeyDown}
          onCancel={(event) => { event.preventDefault(); close(); }}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
          <div className="mobile-explore-panel">
            <div className="mobile-explore-head">
              <h2 id="mobile-explore-title">Explore</h2>
              <button type="button" ref={closeButtonRef} className="icon-control" onClick={close} aria-label="Close Explore">
                <X size={designFoundations.icon.size.lg} aria-hidden="true" />
              </button>
            </div>
            {destinations.map(({ section, title, detail }) => (
              <a key={section} href={`#/${section}`} className="mobile-explore-link"
                aria-current={section === activeSection ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  close();
                  onNavigate(section);
                }}>
                <strong>{title}</strong><span>{detail}</span>
              </a>
            ))}
            <label className="mobile-explore-market">
              <span>Market and currency</span>
              <select className="hub-select" value={hubId} onChange={(event) => onChangeHub(event.target.value as GlobalHubId)}>
                {GLOBAL_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>{hub.id.toUpperCase()} · {hub.currencyCode}</option>
                ))}
              </select>
            </label>
          </div>
        </dialog>
      )}
    </>
  );
}

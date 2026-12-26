import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Clock3, Compass, CookingPot, ShoppingBag, Users, X } from 'lucide-react';
import {
  EXPLORE_NAV_ITEMS,
  EXPLORE_NAV_LABEL,
  GLOBAL_HUBS,
  MOBILE_NAV_SLOTS,
  designFoundations,
  type GlobalHubId,
  type MobileNavSlotKey,
} from '@va-dunu/core';
import { ModalDialog } from './ModalDialog';
import type { AppSection } from './SiteHeader';
import { FormField } from './ui/FormField';
import './MobileCoverDock.css';

const SLOT_ICONS: Record<MobileNavSlotKey, typeof CookingPot> = {
  home: CookingPot,
  dinner: Clock3,
  explore: Compass,
  shop: ShoppingBag,
  partners: Users,
};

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
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 680px)');
    const handleResize = () => { if (!narrow.matches) setExploreOpen(false); };
    narrow.addEventListener('change', handleResize);
    return () => narrow.removeEventListener('change', handleResize);
  }, []);

  return (
    <>
      <nav className="mobile-bottom-dock" aria-label="Mobile navigation">
        {MOBILE_NAV_SLOTS.map(({ key, label, webHash }) => {
          const Icon = SLOT_ICONS[key];
          return key === 'explore' ? (
            <button key={key} type="button" className="mobile-dock-link"
              aria-haspopup="dialog" aria-expanded={exploreOpen} aria-current={active === key ? 'true' : undefined}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                setExploreOpen(true);
              }}>
              <Icon size={designFoundations.icon.size.lg} aria-hidden="true" /> <span>{label}</span>
            </button>
          ) : (
            <a key={key} href={webHash ?? `#/${key}`} className="mobile-dock-link"
              aria-current={active === key ? 'page' : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onNavigate(key);
              }}>
              <Icon size={designFoundations.icon.size.lg} aria-hidden="true" /> <span>{label}</span>
            </a>
          );
        })}
      </nav>
      {exploreOpen && (
        <ModalDialog
          open
          onClose={close}
          className="mobile-explore-dialog"
          backdrop="scrim"
          aria-labelledby="mobile-explore-title"
          initialFocusRef={closeButtonRef}
        >
          <div className="mobile-explore-panel">
            <div className="mobile-explore-head">
              <h2 id="mobile-explore-title">{EXPLORE_NAV_LABEL}</h2>
              <button type="button" ref={closeButtonRef} className="icon-control" onClick={close} aria-label={`Close ${EXPLORE_NAV_LABEL}`}>
                <X size={designFoundations.icon.size.lg} aria-hidden="true" />
              </button>
            </div>
            {EXPLORE_NAV_ITEMS.map(({ key, label, webHash, exploreSummary }) => (
              <a key={key} href={webHash} className="mobile-explore-link"
                aria-current={key === activeSection ? 'page' : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  close();
                  onNavigate(key);
                }}>
                <span className="mobile-explore-link-copy">
                  <strong>{label}</strong>
                  {exploreSummary && <span>{exploreSummary}</span>}
                </span>
                <ChevronRight size={designFoundations.icon.size.lg} className="mobile-explore-chevron" aria-hidden="true" />
              </a>
            ))}
            <FormField label="Market and currency" density="compact" className="mobile-explore-market">
              <select className="hub-select" value={hubId} onChange={(event) => onChangeHub(event.target.value as GlobalHubId)}>
                {GLOBAL_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>{hub.id.toUpperCase()} · {hub.currencyCode}</option>
                ))}
              </select>
            </FormField>
          </div>
        </ModalDialog>
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';

function routeAnnouncementLabel(documentTitle: string): string {
  return documentTitle.replace(/\s*\|\s*Va Dunu$/, '').trim();
}

interface RouteFocusAnnouncerProps {
  urlKey: string;
  documentTitle: string;
  skipFocus?: boolean;
}

export function RouteFocusAnnouncer({
  urlKey,
  documentTitle,
  skipFocus = false,
}: RouteFocusAnnouncerProps) {
  const [announcement, setAnnouncement] = useState('');
  const lastUrlKeyRef = useRef(urlKey);
  const lastAnnouncementRef = useRef('');

  useEffect(() => {
    if (lastUrlKeyRef.current === urlKey) return;
    lastUrlKeyRef.current = urlKey;

    const nextLabel = routeAnnouncementLabel(documentTitle);
    let frameId: number | undefined;

    if (nextLabel && nextLabel === lastAnnouncementRef.current) {
      setAnnouncement('');
      frameId = window.requestAnimationFrame(() => {
        setAnnouncement(nextLabel);
      });
    } else {
      lastAnnouncementRef.current = nextLabel;
      setAnnouncement(nextLabel);
    }

    let observer: MutationObserver | undefined;
    if (!skipFocus) {
      const focusMain = () => {
        const main = document.getElementById('main-content');
        if (!(main instanceof HTMLElement)) return false;
        main.focus({ preventScroll: true });
        return !main.hasAttribute('data-route-fallback');
      };

      if (!focusMain() && typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => {
          const active = document.activeElement;
          const stillOnFallbackOrBody =
            !active ||
            active === document.body ||
            (active instanceof HTMLElement && active.hasAttribute('data-route-fallback'));
          if (!stillOnFallbackOrBody) {
            observer?.disconnect();
            return;
          }
          if (focusMain()) {
            observer?.disconnect();
          }
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }

    return () => {
      observer?.disconnect();
      if (frameId !== undefined) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [urlKey, documentTitle, skipFocus]);

  return (
    <div
      className="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {announcement}
    </div>
  );
}

import { flushSync } from 'react-dom';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Wraps route or detail transitions in the native browser View Transitions API
 * (0 KB dependency) when available and reduced-motion is not enabled.
 */
export function runViewTransition(updateDom: () => void): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    updateDom();
    return;
  }

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (typeof doc.startViewTransition !== 'function') {
    updateDom();
    return;
  }

  try {
    doc.startViewTransition(() => {
      flushSync(updateDom);
    });
  } catch {
    updateDom();
  }
}

/**
 * Launches a lightweight GPU-composited micro-thumbnail arc from the clicked control
 * (or viewport center-bottom) directly to the SiteHeader Bag target, then triggers a spring bump.
 */
export function launchFlyToBag(sourceEl?: HTMLElement | null, imageUrl?: string): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const target = document.querySelector<HTMLElement>('[data-bag-target="true"]');
  if (!target) return;

  const triggerBump = () => {
    target.classList.remove('is-bag-bump');
    // Force reflow so rapid consecutive adds re-trigger the spring pop
    void target.offsetWidth;
    target.classList.add('is-bag-bump');
    window.setTimeout(() => target.classList.remove('is-bag-bump'), 480);
  };

  if (prefersReducedMotion() || typeof HTMLElement.prototype.animate !== 'function') {
    triggerBump();
    return;
  }

  const endRect = target.getBoundingClientRect();
  const startRect = sourceEl
    ? sourceEl.getBoundingClientRect()
    : {
        left: window.innerWidth * 0.5,
        top: window.innerHeight * 0.65,
        width: 24,
        height: 24,
      };

  const startX = startRect.left + startRect.width / 2;
  const startY = startRect.top + startRect.height / 2;
  const endX = endRect.left + endRect.width / 2;
  const endY = endRect.top + endRect.height / 2;
  const midX = (startX + endX) / 2;
  const midY = Math.min(startY, endY) - 68;

  const chip = document.createElement('div');
  chip.setAttribute('aria-hidden', 'true');
  chip.style.position = 'fixed';
  chip.style.left = '0';
  chip.style.top = '0';
  chip.style.width = imageUrl ? '38px' : '16px';
  chip.style.height = imageUrl ? '38px' : '16px';
  chip.style.borderRadius = '999px';
  chip.style.pointerEvents = 'none';
  chip.style.zIndex = '240';
  chip.style.boxShadow = '0 10px 24px rgba(13, 36, 28, 0.34)';
  chip.style.border = '2px solid #F6F6F2';
  chip.style.backgroundColor = '#D43E1C';
  if (imageUrl) {
    chip.style.backgroundImage = `url(${imageUrl})`;
    chip.style.backgroundSize = 'cover';
    chip.style.backgroundPosition = 'center';
  }

  document.body.appendChild(chip);

  const halfW = imageUrl ? 19 : 8;
  const anim = chip.animate(
    [
      {
        transform: `translate3d(${startX - halfW}px, ${startY - halfW}px, 0) scale(1)`,
        opacity: 0.96,
      },
      {
        transform: `translate3d(${midX - halfW}px, ${midY - halfW}px, 0) scale(0.86)`,
        opacity: 1,
        offset: 0.48,
      },
      {
        transform: `translate3d(${endX - halfW}px, ${endY - halfW}px, 0) scale(0.28)`,
        opacity: 0.25,
      },
    ],
    {
      duration: 520,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    }
  );

  anim.onfinish = () => {
    chip.remove();
    triggerBump();
  };
  anim.oncancel = () => {
    chip.remove();
  };
}

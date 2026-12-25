import type { ReactNode } from 'react';
import { ArrowDown } from 'lucide-react';
import { designFoundations } from '../../packages/core/src/design/tokens';

export function FirstScreenJump({ target, children }: { target: string; children: ReactNode }) {
  return (
    <button type="button" className="btn-secondary first-screen-jump" onClick={() => {
      const section = document.getElementById(target);
      if (!section) return;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    }}>
      {children} <ArrowDown size={designFoundations.icon.size.md} aria-hidden="true" />
    </button>
  );
}

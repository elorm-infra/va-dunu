import type { ReactNode } from 'react';
import { ArrowDown } from 'lucide-react';

export function FirstScreenJump({ target, children }: { target: string; children: ReactNode }) {
  return (
    <button type="button" className="btn-secondary first-screen-jump" onClick={() => {
      const section = document.getElementById(target);
      if (!section) return;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    }}>
      {children} <ArrowDown size={15} aria-hidden="true" />
    </button>
  );
}

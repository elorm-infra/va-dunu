import { parseReviewedMenu, reviewedMenu, type ReviewedMenu } from '../../../packages/core/src/gathering/reviewedMenu';
import type { SharedTable } from '../../../packages/core/src/gathering/sharedTable';

const KEY = 'va-dunu-table-rehearsal-draft';
const MAX_DRAFT_CHARS = 8192;
type DraftRead = { kind:'restored'; menu:ReviewedMenu } | { kind:'empty' | 'unreadable' | 'unavailable' };

function validDraft(raw: unknown): ReviewedMenu | null {
  const menu = parseReviewedMenu(raw);
  // The host's signature dish is not replaceable in this composer.
  return menu?.slots.some(slot => slot.id === 'main' && slot.hostOwned
    && slot.recipeRef === 'VD-009' && slot.dish === 'Party Jollof') ? menu : null;
}

export function readLocalTableDraft(): DraftRead {
  let raw: string | null;
  try { raw = window.sessionStorage.getItem(KEY); }
  catch { return { kind:'unavailable' }; }
  if (raw === null) return { kind:'empty' };
  if (raw.length > MAX_DRAFT_CHARS) return { kind:'unreadable' };
  try {
    const saved = JSON.parse(raw);
    const menu = saved?.version === 1 && validDraft(saved.menu);
    return menu ? { kind:'restored', menu } : { kind:'unreadable' };
  } catch {
    return { kind:'unreadable' };
  }
}

export function saveLocalTableDraft(table: SharedTable, serveAt: string): boolean {
  const menu = validDraft(reviewedMenu(table, serveAt));
  if (!menu) return false;
  try {
    const encoded = JSON.stringify({ version:1, menu });
    if (encoded.length > MAX_DRAFT_CHARS) return false;
    window.sessionStorage.setItem(KEY, encoded);
    return true;
  } catch {
    return false;
  }
}

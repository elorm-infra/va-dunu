import { designPalettes } from '../../../packages/core/src/design/tokens';
import type { ReviewedMenu } from '../../../packages/core/src/gathering/reviewedMenu';
import { formatShiftedServeTime } from '../../utils/dinnerRunOfShow';

const light = designPalettes.light;
const card = {
  forest: light.bgForest, cream: light.bgPaper, ink: light.textPrimary, muted: light.textMuted,
  scarlet: light.accent, gold: designPalettes.dark.gold, rule: light.borderStrong, mist: light.textOnForestMuted,
} as const;
const serif = 'Georgia, "Times New Roman", serif';
const sans = 'system-ui, sans-serif';
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();
const time = (value: string) => formatShiftedServeTime(value, 0);

export function menuShareText(menu: ReviewedMenu, matchingReadLink: string | null) {
  const lines = ['THE GHANA TABLE', oneLine(menu.occasion), `Serve at ${time(menu.serveAt)}`, '',
    ...menu.slots.map(s =>
      `• ${oneLine(s.dish)} · ${s.portions} portions · ${s.hostOwned ? 'host' : 'guest dish'} · by ${time(s.bringBy)}`)];
  if (matchingReadLink) lines.push('', `Read-only menu: ${matchingReadLink}`);
  else lines.push('', 'Draft menu. No link has been published.');
  return lines.join('\n');
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of oneLine(text).split(' ')) {
    const merged = line ? line + ' ' + word : word;
    if (ctx.measureText(merged).width <= width) { line = merged; continue; }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > width) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Photo unavailable'));
    image.src = path;
  });
}

export async function renderMenuCard(menu: ReviewedMenu, photoPath: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Card export unavailable');
  canvas.width = 1080;
  let titleSize = 82;
  const titleLines = () => {
    ctx.font = `bold ${titleSize}px ${serif}`;
    return wrap(ctx, menu.occasion, 505);
  };
  let headings = titleLines();
  while (headings.length > 4 && titleSize > 54) {
    titleSize -= 4;
    headings = titleLines();
  }
  const header = Math.max(500, 220 + headings.length * (titleSize + 3));
  ctx.font = `bold 41px ${serif}`;
  const rows = menu.slots.map(slot => {
    const lines = wrap(ctx, slot.dish, 555);
    return { slot, lines, height: Math.max(107, 36 + lines.length * 46) };
  });
  canvas.height = header + 220 + rows.reduce((sum, row) => sum + row.height, 0);
  const label = (text: string, x: number, y: number, font: string, color: string) => {
    ctx.font = font; ctx.fillStyle = color; ctx.fillText(text, x, y);
  };
  const caps = (text: string, x: number, y: number, color: string) => label(text, x, y, `bold 25px ${sans}`, color);
  ctx.fillStyle = card.cream; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = card.forest; ctx.fillRect(0, 0, canvas.width, header);

  // The signature dish is guaranteed by the composer; use its existing app photo.
  // A failed asset doesn't stop a usable, legible card from downloading.
  const coverX = 618, coverWidth = 462;
  let photo: HTMLImageElement | null = null;
  try { photo = await loadImage(photoPath); } catch { /* Botanical field below. */ }
  if (photo) {
    const scale = Math.max(coverWidth / photo.naturalWidth, header / photo.naturalHeight);
    const cropW = coverWidth / scale, cropH = header / scale;
    ctx.drawImage(photo, (photo.naturalWidth - cropW) / 2, (photo.naturalHeight - cropH) / 2,
      cropW, cropH, coverX, 0, coverWidth, header);
  } else {
    ctx.fillStyle = light.bgForestElevated; ctx.fillRect(coverX, 0, coverWidth, header);
    ctx.strokeStyle = card.mist;
    ctx.lineWidth = 1;
    for (let r = 45; r < 320; r += 32) {
      ctx.beginPath(); ctx.ellipse(850, header / 2, r * .59, r * .74, -.35, 0, Math.PI * 2); ctx.stroke();
    }
  }

  ctx.fillStyle = card.scarlet; ctx.fillRect(52, 53, 45, 6);
  caps('THE GHANA TABLE', 115, 64, card.gold);
  headings.forEach((line, index) => label(line, 52, 164 + index * (titleSize + 3), `bold ${titleSize}px ${serif}`, card.cream));
  caps(`SERVE AT ${time(menu.serveAt)}`, 54, header - 52, card.gold);
  const rightLabel = (text: string, x: number, y: number, font: string, color: string) => {
    ctx.textAlign = 'right'; label(text, x, y, font, color); ctx.textAlign = 'left';
  };
  caps('ON THE TABLE', 54, header + 71, card.scarlet);
  rightLabel(`${rows.length} ${rows.length === 1 ? 'DISH' : 'DISHES'}`, 1025, header + 71, `bold 25px ${sans}`, card.muted);
  let y = header + 101;
  rows.forEach(({ slot, lines, height }, index) => {
    ctx.fillStyle = card.rule; ctx.fillRect(54, y, 972, 2);
    label(String(index + 1).padStart(2, '0'), 54, y + 53, `bold 25px ${sans}`, card.scarlet);
    lines.forEach((line, i) => label(line, 121, y + 53 + i * 46, `bold 41px ${serif}`, card.ink));
    rightLabel(`${slot.portions} portions`, 1025, y + 46, `bold 29px ${sans}`, card.ink);
    rightLabel(`${slot.hostOwned ? 'Host' : 'Guest'} · by ${time(slot.bringBy)}`,
      1025, y + 80, `24px ${sans}`, card.muted);
    y += height;
  });
  ctx.fillStyle = card.rule; ctx.fillRect(54, y, 972, 2);
  label('Made to gather around.', 54, y + 68, `italic 39px ${serif}`, card.ink);
  rightLabel('VA DUNU', 1025, y + 68, `bold 25px ${sans}`, card.scarlet);

  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob) resolve(blob); else reject(new Error('Card export unavailable'));
  }, 'image/png'));
}

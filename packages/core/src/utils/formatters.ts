// Culinary fraction & unit formatting, workback clock calculations, and pronunciation audio

export function formatScaledAmount(amount: number | null, unit: string, scale: number): string {
  if (amount === null) return unit;
  const scaled = amount * scale;
  if ((unit === 'cup' || unit === 'cups') && scaled > 0) {
    const teaspoons = scaled * 48;
    const fraction = scaled % 1;
    const common = [0, 1/8, 1/4, 1/3, 1/2, 2/3, 3/4, 1];
    if (scaled < 1/8 || !common.some(value => Math.abs(value - fraction) < 0.012)) {
      const wholeCups = Math.floor(scaled);
      const remainder = teaspoons - wholeCups * 48;
      const divisible = Math.abs(remainder / 3 - Math.round(remainder / 3)) < 0.02;
      const extra = divisible && remainder >= 2.95
        ? `${toKitchenFraction(remainder / 3)} tbsp`
        : `${toKitchenFraction(remainder)} tsp`;
      return wholeCups ? `${wholeCups} ${wholeCups === 1 ? 'cup' : 'cups'} + ${extra}` : extra;
    }
    return `${toKitchenFraction(scaled)} ${scaled <= 1 ? 'cup' : 'cups'}`;
  }
  if (unit === 'g' || unit === 'ml') {
    const rounded = scaled >= 100 ? Math.round(scaled / 5) * 5 : Math.round(scaled);
    if (unit === 'g' && rounded >= 1000) {
      return `${(rounded / 1000).toFixed(2).replace(/\.?0+$/, '')} kg`;
    }
    if (unit === 'ml' && rounded >= 1000) {
      return `${(rounded / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
    }
    return `${rounded} ${unit}`;
  }
  if (unit === 'kg' || unit === 'L') {
    return `${Number(scaled.toFixed(2))} ${unit}`;
  }
  return `${toKitchenFraction(scaled)}${unit ? ` ${unit}` : ''}`;
}

export function toKitchenFraction(value: number): string {
  if (value <= 0) return '0';
  const whole = Math.floor(value);
  const frac = value - whole;

  const fractions: [number, string][] = [
    [0, ''],
    [0.125, '1/8'],
    [0.25, '1/4'],
    [0.333, '1/3'],
    [0.5, '1/2'],
    [0.666, '2/3'],
    [0.75, '3/4'],
    [1, '1'],
  ];

  let closest = fractions[0];
  let minDiff = Math.abs(frac - closest[0]);
  for (const candidate of fractions) {
    const diff = Math.abs(frac - candidate[0]);
    if (diff < minDiff) {
      minDiff = diff;
      closest = candidate;
    }
  }

  if (closest[0] === 1) {
    return `${whole + 1}`;
  }
  if (whole === 0) {
    return closest[1] || value.toFixed(1).replace(/\.0$/, '');
  }
  return closest[1] ? `${whole} ${closest[1]}` : `${whole}`;
}

export function formatMinutesReadable(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
}

export function formatClockFromOffset(
  arrivalHour: number,
  arrivalMinute: number,
  offsetMinutes: number
): string {
  const baseTotal = arrivalHour * 60 + arrivalMinute;
  let target = baseTotal + offsetMinutes;
  while (target < 0) target += 1440;
  target = target % 1440;
  const h24 = Math.floor(target / 60);
  const m = target % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTimerSeconds(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function speakPronunciation(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.85;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op when speech synthesis is unavailable
  }
}

export function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.5);
    });
  } catch {
    // Graceful no-op if audio blocked
  }
}

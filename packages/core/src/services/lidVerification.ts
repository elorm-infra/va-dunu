export interface QrBatchRecord {
  code: string;
  product_id: string;
  recipe_id: string;
  default_guests: number;
  origin_trace: string;
  packed_at_hub: string;
  fresh_date: string;
  heat_profile: string;
}

export type LidLookupResult =
  | { status: 'verified'; batch: QrBatchRecord }
  | { status: 'not_found' | 'unavailable' | 'invalid' };

export type LidScanState = LidLookupResult | { status: 'idle' | 'checking' };

// A camera payload may wrap a code (for example in a QR URL), but is never opened.
export function lidCode(input: string, camera = false): string | null {
  const text = input.trim().toUpperCase();
  if (!camera) return /^VD-[A-Z]{3}-\d{4}$/.test(text) ? text : null;
  const codes = text.match(/(?<![A-Z0-9])VD-[A-Z]{3}-\d{4}(?![A-Z0-9])/g);
  return codes?.length === 1 ? codes[0] : null;
}

export function lidScanMessage(state: LidScanState): string {
  switch (state.status) {
    case 'idle': return 'Not yet verified. Scan your lid or enter its printed code.';
    case 'checking': return 'Checking the Va Dunu batch registry…';
    case 'verified': return 'Batch verified by the Va Dunu registry.';
    case 'not_found': return 'This lid code was not found in the Va Dunu batch registry. Check the code and try again.';
    case 'unavailable': return 'Unable to verify this lid right now. Check your connection or try again later.';
    case 'invalid': return 'Enter the complete printed lid code, including both dashes.';
  }
}

function isBatchFor(value: unknown, code: string): value is QrBatchRecord {
  if (!value || typeof value !== 'object') return false;
  const batch = value as Partial<QrBatchRecord>;
  return batch.code === code &&
    typeof batch.default_guests === 'number' && Number.isInteger(batch.default_guests) &&
    batch.default_guests >= 2 && batch.default_guests <= 24 &&
    [batch.product_id, batch.recipe_id, batch.origin_trace, batch.packed_at_hub,
      batch.fresh_date, batch.heat_profile].every((text) => typeof text === 'string' && text.trim().length > 0);
}

export async function fetchLidVerification(base: string, input: string, signal?: AbortSignal): Promise<LidLookupResult> {
  const code = lidCode(input);
  if (!code) return { status: 'invalid' };
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return { status: 'unavailable' };
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 3500);
  try {
    const response = await fetch(`${base}/batches/${encodeURIComponent(code)}`, {
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });
    if (response.redirected || ![200, 404].includes(response.status)) return { status: 'unavailable' };
    const data = await response.json();
    if (controller.signal.aborted || !data || typeof data !== 'object' ||
        !response.headers.get('cache-control')?.split(',').some((part) => part.trim().toLowerCase() === 'no-store') ||
        data.code !== code || data.demoMode !== false) return { status: 'unavailable' };
    if (response.status === 404 && data.status === 'not_found' && data.verifiedByServer === false) {
      return { status: 'not_found' };
    }
    if (response.status === 200 && data.status === 'verified' && data.verifiedByServer === true &&
        isBatchFor(data.batch, code)) return { status: 'verified', batch: data.batch };
    return { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

// Each surface owns one coordinator; editing, dismissing or starting a newer check
// immediately invalidates the previous result even if an old request ignores abort.
export function createLidScan(
  verify: (code: string, signal: AbortSignal) => Promise<LidLookupResult>,
  publish: (state: LidScanState) => void,
) {
  let current: AbortController | null = null;
  function cancel() {
    current?.abort();
    current = null;
  }
  return {
    cancel,
    reset() {
      cancel();
      publish({ status: 'idle' });
    },
    async submit(input: string, camera = false) {
      cancel();
      const code = lidCode(input, camera);
      if (!code) {
        publish({ status: 'invalid' });
        return;
      }
      const request = new AbortController();
      current = request;
      publish({ status: 'checking' });
      try {
        const result = await verify(code, request.signal);
        if (current === request) publish(result);
      } catch {
        if (current === request) publish({ status: 'unavailable' });
      } finally {
        if (current === request) current = null;
      }
    },
  };
}

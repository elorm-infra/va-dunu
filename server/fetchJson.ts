export type ContentTypeMode = 'normalized' | 'trimmed' | 'exact';

export type ReadBoundedJsonFailureReason =
  | 'content-type'
  | 'missing-body'
  | 'too-large'
  | 'timeout'
  | 'invalid-json'
  | 'not-object';

export type ReadBoundedJsonOptions = {
  maxBytes: number;
  contentTypeMode: ContentTypeMode;
  signal?: AbortSignal;
  checkContentLength?: boolean;
  requirePlainObject?: boolean;
};

export type ReadBoundedJsonResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; reason: ReadBoundedJsonFailureReason };

export type JsonResponseOptions = {
  cacheControl?: 'no-store' | 'private, no-store';
  includeCharset?: boolean;
  nosniff?: boolean;
  headers?: Record<string, string | undefined>;
};

function matchesJsonContentType(headers: Headers, mode: ContentTypeMode): boolean {
  const mediaType = headers.get('content-type')?.split(';', 1)[0];
  if (mediaType === undefined) return false;
  if (mode === 'exact') return mediaType === 'application/json';
  if (mode === 'trimmed') return mediaType.trim() === 'application/json';
  return mediaType.trim().toLowerCase() === 'application/json';
}

export function readBoundedJson(
  message: Request | Response,
  options: ReadBoundedJsonOptions & { requirePlainObject: true },
): Promise<ReadBoundedJsonResult<Record<string, unknown>>>;
export function readBoundedJson(
  message: Request | Response,
  options: ReadBoundedJsonOptions,
): Promise<ReadBoundedJsonResult<unknown>>;
export async function readBoundedJson(
  message: Request | Response,
  options: ReadBoundedJsonOptions,
): Promise<ReadBoundedJsonResult<unknown>> {
  if (!matchesJsonContentType(message.headers, options.contentTypeMode)) {
    return { ok: false, reason: 'content-type' };
  }
  if (!message.body) {
    return { ok: false, reason: 'missing-body' };
  }
  if (options.checkContentLength) {
    const length = message.headers.get('content-length');
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > options.maxBytes)) {
      return { ok: false, reason: 'too-large' };
    }
  }

  const reader = message.body.getReader();
  const signal = options.signal;
  let onAbort: (() => void) | undefined;
  let timedOut = false;
  let completed = false;
  let interrupt: Promise<never> | null = null;

  try {
    if (signal?.aborted) {
      await reader.cancel().catch(() => {});
      return { ok: false, reason: 'timeout' };
    }
    if (signal) {
      interrupt = new Promise<never>((_, reject) => {
        onAbort = () => {
          timedOut = true;
          reject(new Error('Body timeout'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });
      interrupt.catch(() => {});
    }

    const decoder = new TextDecoder('utf-8', { fatal: true });
    let total = 0;
    let text = '';

    while (true) {
      const { done, value } = await (interrupt ? Promise.race([reader.read(), interrupt]) : reader.read());
      if (done) {
        completed = true;
        break;
      }
      total += value.byteLength;
      if (total > options.maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: 'too-large' };
      }
      text += decoder.decode(value, { stream: true });
    }

    const parsed: unknown = JSON.parse(text + decoder.decode());
    if (options.requirePlainObject) {
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, reason: 'not-object' };
      }
    }
    return { ok: true, value: parsed };
  } catch {
    if (!completed) {
      void reader.cancel().catch(() => {});
    }
    return { ok: false, reason: timedOut ? 'timeout' : 'invalid-json' };
  } finally {
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    reader.releaseLock();
  }
}

export function jsonResponse(
  status: number,
  payload: unknown,
  options: JsonResponseOptions = {},
): Response {
  const headers: Record<string, string> = {
    'content-type': options.includeCharset ? 'application/json; charset=utf-8' : 'application/json',
    'cache-control': options.cacheControl ?? 'no-store',
  };
  if (options.nosniff) {
    headers['x-content-type-options'] = 'nosniff';
  }
  if (options.headers) {
    for (const [name, value] of Object.entries(options.headers)) {
      if (value !== undefined) headers[name] = value;
    }
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

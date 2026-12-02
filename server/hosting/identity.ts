import type { HostingIdentity } from './service.ts';

interface IdentityOptions {
  projectUrl: string;
  publishableKey: string;
  fetchImpl?: typeof fetch;
}

// Validate against the project's Auth server; never trust a client-decoded JWT or user metadata.
// Deliberately support only permanent, confirmed accounts during the invitation pilot.
export function createSupabaseIdentityVerifier(options: IdentityOptions): (token: string) => Promise<HostingIdentity | null> {
  const url = new URL(options.projectUrl);
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('A dedicated hosted Supabase project HTTPS origin is required.');
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(options.publishableKey)) throw new Error('A Supabase publishable key is required.');
  const endpoint = new URL('/auth/v1/user', url);
  const fetchUser = options.fetchImpl ?? fetch;
  return async (token: string) => {
    if (typeof token !== 'string' || token.length > 8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
    try {
      const response = await fetchUser(endpoint, {
        method:'GET',
        headers:{apikey:options.publishableKey,Authorization:'Bearer '+token,Accept:'application/json'},
        redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),
      });
      if (response.status !== 200) return null;
      const user: unknown = await response.json();
      if (!user || typeof user !== 'object' || Array.isArray(user)) return null;
      const u = user as Record<string, unknown>;
      if (typeof u.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(u.id)) return null;
      if (u.aud !== 'authenticated' || u.role !== 'authenticated' || u.is_anonymous !== false) return null;
      const confirmed = [u.email_confirmed_at,u.phone_confirmed_at].some(v => typeof v === 'string' && Number.isFinite(Date.parse(v)));
      if (!confirmed) return null;
      if (typeof u.banned_until === 'string' && (!Number.isFinite(Date.parse(u.banned_until)) || Date.parse(u.banned_until) > Date.now())) return null;
      return {subject:u.id.toLowerCase()};
    } catch {
      // Do not log tokens or provider responses; failure is always a refusal.
      return null;
    }
  };
}

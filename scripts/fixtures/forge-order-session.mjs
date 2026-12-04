// Synthetic test authority only. Not imported by the application or HTTP adapter.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
export function fixtureAuthority() {
  const key=randomBytes(32);
  const issuer='https://fixture-auth.invalid';
  const audience='forge-fixture';
  const origin='https://forge-protected.invalid';
  const now=Date.UTC(2026,11,4,12);
  const mac=part=>createHmac('sha256',key).update(part).digest();
  return {
    origin,issuer,audience,now:()=>now,
    issue(sub,options={}) {
      const part=Buffer.from(JSON.stringify({
        iss:issuer,aud:audience,sub,exp:Math.floor(now/1000)+30,
        role:'shopper',market:'test-us',scopes:['forge:order:read','forge:order:write'],...options,
      })).toString('base64url');
      return part+'.'+mac(part).toString('base64url');
    },
    verifySession(token) {
      const [part,raw,...extra]=token.split('.');
      if (extra.length || !raw || !/^[A-Za-z0-9_-]+$/.test(part) || !/^[A-Za-z0-9_-]{43}$/.test(raw)) throw new Error('Invalid fixture token');
      const tag=Buffer.from(raw,'base64url');
      if (!timingSafeEqual(tag,mac(part))) throw new Error('Invalid fixture signature');
      return JSON.parse(Buffer.from(part,'base64url').toString('utf8'));
    },
  };
}

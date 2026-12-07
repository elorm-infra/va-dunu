// Standalone TLS rehearsal boundary. Never import into the public or Hosting API.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { protectedSharedTableAdmission } from './protectedAdmission.mjs';

const assets = new Map([
  ['/recipient',['recipient-preview.html','text/html; charset=utf-8']],
  ['/recipient-preview.mjs',['recipient-preview.mjs','text/javascript; charset=utf-8']],
]);
const routes = new Set(['publish','menu','join','guest-menu','claim'].map(op=>'/api/shared-table-rehearsal/'+op));
const headers = {
  'cache-control':'no-store',
  'referrer-policy':'no-referrer',
  'x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow, noarchive',
};
const files = new Map([...assets].map(([path,[file,contentType]])=>[
  path,{body:readFileSync(new URL(file,import.meta.url),'utf8'),contentType},
]));
const style = files.get('/recipient').body.match(/<style>([\s\S]+?)<\/style>/)?.[1];
const styleHash = createHash('sha256').update(style ?? '').digest('base64');
const csp = "default-src 'none'; script-src 'self'; style-src 'sha256-"+styleHash+
  "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export function createRecipientNodeAdapter({readTrustedAdmission,now,handleProtectedTableHttp}) {
  return async function recipient(req,res) {
    function send(status, body, extra={}) {
      res.writeHead(status,{...headers,...extra});
      res.end(body);
    }
    const unavailable = () => send(404,'Not found',{'content-type':'text/plain; charset=utf-8'});
    try {
      const first = protectedSharedTableAdmission({...await readTrustedAdmission(),now:now()});
      // This adapter is for TLS termination on the test socket. Do not trust
      // forwarded host/proto or repurpose it behind an unreviewed edge proxy.
      if (!first.admitted || !req.socket.encrypted || req.headers.host !== new URL(first.origin).host) return unavailable();
      const path = req.url;
      if (req.method === 'GET' && files.has(path)) {
        const {body,contentType} = files.get(path);
        return send(200,body,{'content-type':contentType,'content-security-policy':csp});
      }
      if (req.method !== 'POST' || !routes.has(path) || req.headers.origin !== first.origin) return unavailable();
      const forward = new Headers({'origin':req.headers.origin});
      for (const name of ['content-type','authorization','cookie']) {
        if (typeof req.headers[name] === 'string') forward.set(name,req.headers[name]);
      }
      const response = await handleProtectedTableHttp(new Request(first.origin+path,{
        method:'POST',headers:forward,body:Readable.toWeb(req),duplex:'half',
      }));
      const extra = {'content-type':response.headers.get('content-type') ?? 'application/json'};
      const cookies = response.headers.getSetCookie();
      if (cookies.length) extra['set-cookie']=cookies;
      return send(response.status,await response.text(),extra);
    } catch {
      if (!res.headersSent) return unavailable();
      res.end();
    }
  };
}

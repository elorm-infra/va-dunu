// Local synthetic rehearsal. Not imported by the public application or API.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  createInstacartDevelopmentHandler,
  createInstacartDevelopmentTransport,
  DEVELOPMENT_ROUTE,
  DEVELOPMENT_UPSTREAM,
} from '../../server/instacartDevelopment.mjs';
import { prepareInstacartShoppingList } from '../../packages/core/src/services/instacartShoppingList.ts';

const syntheticOrigin = 'https://instacart-rehearsal.example';
const TEST_KEY = 'synthetic-rehearsal-only';
const fixtureLine = (name, quantity, unit, marketSection, options = {}) => ({
  name, quantity, unit, displayAmount: quantity === null ? 'Check amount' : `${quantity} ${unit}`,
  marketSection, sourceLabel: 'Synthetic rehearsal', ...options,
});
const fixtures = new Map([
  ['party-jollof', { title: 'Party Jollof', lines: [
    fixtureLine('Long-grain rice', 2, 'cups', 'Rice, Grains & Pasta'),
    fixtureLine('Tomatoes', 4, 'each', 'Produce'),
    fixtureLine('Water', 1, 'liter', 'Pantry'),
  ] }],
  ['light-soup', { title: 'Goat Light Soup', lines: [
    fixtureLine('Goat', 850, 'gram', 'Meat & Poultry'),
    fixtureLine('Tomatoes', 4, 'each', 'Produce'),
    fixtureLine('Prekese', 1, 'each', 'African & International Grocer'),
  ] }],
  ['groundnut-stew', { title: 'Groundnut Stew', lines: [
    fixtureLine('Unsweetened peanut butter', 1, 'cup', 'Pantry'),
    fixtureLine('Onion', 1, 'each', 'Produce'),
    fixtureLine('Salt', null, '', 'Pantry', { quantityNeedsReview: true }),
  ] }],
]);
const outcomes = new Map([
  ['ready', 'Shopping list ready'],
  ['rejected', 'Provider unavailable'],
  ['invalid', 'Unexpected provider reply'],
]);
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function mockUpstream(scenario) {
  return async (url, init) => {
    if (url !== DEVELOPMENT_UPSTREAM || init.method !== 'POST' || init.redirect !== 'error' ||
        init.headers.Authorization !== 'Bearer ' + TEST_KEY) throw Error('Invalid development transport');
    const items = JSON.parse(init.body).line_items;
    if (!Array.isArray(items) || !items.length) throw Error('Expected measured fixture lines');
    const body = scenario === 'invalid'
      ? { products_link_url: 'https://www.instacart.com/store/checkout' }
      : { products_link_url: 'https://www.instacart.com/store/shopping_lists/123456' };
    const response = new Response(JSON.stringify(body), {
      status: scenario === 'rejected' ? 503 : 200, headers: { 'content-type': 'application/json' },
    });
    // Fetch normally populates Response.url. No socket is opened in this transport.
    Object.defineProperty(response, 'url', { value: DEVELOPMENT_UPSTREAM });
    return response;
  };
}

export async function rehearseInstacartHandoff(fixtureId, scenario) {
  const fixture = fixtures.get(fixtureId);
  if (!fixture || !outcomes.has(scenario)) return null;
  const handler = createInstacartDevelopmentHandler({
    enabled: true, environment: 'development', privateOrigin: syntheticOrigin,
    authenticate: () => 'synthetic-tester',
    consumeSharedBudget: () => true, // In-process fixture only, not a deployment adapter.
    getSyntheticFixture: id => fixtures.get(id)?.lines,
    transport: createInstacartDevelopmentTransport({ developmentKey: TEST_KEY, fetchImpl: mockUpstream(scenario) }),
  });
  const response = await handler(new Request(syntheticOrigin + DEVELOPMENT_ROUTE, {
    method: 'POST', headers: { origin: syntheticOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ fixtureId }),
  }));
  const { state } = await response.json();
  const prepared = prepareInstacartShoppingList(fixture.lines, 'us');
  const eligible = prepared.payload?.line_items ?? [];
  return {
    state, title: fixture.title, localLines: fixture.lines,
    eligibleNames: eligible.map(row => row.name), manualNames: prepared.manualLines.map(({ row }) => row.name),
    expiresInDays: state === 'shopping_list_ready' ? prepared.payload.expires_in : null,
  };
}

const renderSelect = (name, label, pairs, selected) => `<label>${label}
<select name="${name}">${Array.from(pairs, ([key, title]) =>
  `<option value="${key}"${key === selected ? ' selected' : ''}>${escape(title)}</option>`).join('')}</select></label>`;
const renderList = items => `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;

function page(fixtureId, scenario, result) {
  const ready = result?.state === 'shopping_list_ready';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Va Dunu · Instacart rehearsal</title><style>
  body{font:1rem/1.5 system-ui,sans-serif;background:#f5efe4;color:#17392a;margin:1.5rem;max-width:44rem}
  form,section{padding:1rem;margin-block:1rem;border:1px solid #839c8e;border-radius:1rem}
  label,select{display:block}label{margin-block-end:.75rem}select,button{min-height:44px;font:inherit}
  select{max-width:100%}button{background:#17392a;color:white;border:0;border-radius:.5rem;padding:.4rem .8rem}
  h1,h2,h3{line-height:1.15} :focus-visible{outline:3px solid #ad311a;outline-offset:3px}
</style></head><body><main><h1>Instacart handoff rehearsal</h1>
<p>Local simulation only. Nothing is sent to Instacart, and no cart, link for sharing, or order is created.</p>
<form action="/" method="get" aria-label="Choose synthetic scenario">
${renderSelect('fixture', 'Recipe list', Array.from(fixtures, ([key, { title }]) => [key, title]), fixtureId)}
${renderSelect('scenario', 'Mock provider result', outcomes, scenario)}
<button type="submit">Run rehearsal</button>
</form>
${result ? `<section aria-labelledby="result-heading"><h2 id="result-heading">${escape(result.title)}</h2>
<p role="status">${ready
    ? 'Mock shopping list ready. In a real enabled flow, Instacart matches products and the shopper reviews any purchase there.'
    : 'Provider unavailable. Nothing was handed off; use your full local list below.'}</p>
${ready ? `<p>Simulated link expiry: ${result.expiresInDays} day.</p>
<h3>Eligible for the provider</h3>${renderList(result.eligibleNames)}
<h3>Stays local</h3>${renderList(result.manualNames)}` : ''}
<h3>Full local list</h3>${renderList(result.localLines.map(line => `${line.name} · ${line.displayAmount}`))}</section>` : ''}
</main></body></html>`;
}

export function createInstacartRehearsalServer() {
  return createServer(async (request, response) => {
    // CLI binds an ephemeral loopback port and accepts only the same local Host.
    const host = '127.0.0.1:' + request.socket.localPort;
    const reply = (status, body = 'Not found') => {
      response.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      });
      response.end(body);
    };
    if (request.headers.host !== host || request.socket.remoteAddress !== '127.0.0.1' ||
        request.method !== 'GET' || !request.url?.startsWith('/') || request.url.length > 240) return reply(404);
    try {
      const url = new URL(request.url, 'http://' + host);
      if (url.origin !== 'http://' + host || url.pathname !== '/') return reply(404);
      const query = Array.from(url.searchParams);
      if (!query.length) return reply(200, page('party-jollof', 'ready', null));
      const fixtureId = url.searchParams.get('fixture');
      const scenario = url.searchParams.get('scenario');
      if (query.length !== 2 || !fixtures.has(fixtureId) || !outcomes.has(scenario)) return reply(400, 'Select a synthetic recipe and scenario.');
      return reply(200, page(fixtureId, scenario, await rehearseInstacartHandoff(fixtureId, scenario)));
    } catch {
      return reply(503, 'Local rehearsal unavailable.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createInstacartRehearsalServer();
  server.listen(0, '127.0.0.1', () => {
    console.log(`Open http://127.0.0.1:${server.address().port}/ for the local rehearsal. Ctrl+C stops it.`);
  });
}

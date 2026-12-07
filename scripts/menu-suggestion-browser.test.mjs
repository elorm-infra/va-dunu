import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import test from 'node:test';
import postgres from 'postgres';
import {createSharedTable,guestMenu} from '../packages/core/src/gathering/sharedTable.ts';
import {changeMenuSuggestion} from '../packages/core/src/gathering/menuSuggestions.ts';
import {parseGuestSuggestion,parseHostSuggestion,privateSuggestions} from '../qualification/shared-table/menuSuggestionContract.ts';
import {createTableIdentityRehearsal} from '../qualification/shared-table/identityModel.mjs';
import {createDurableIdentityFixture} from '../qualification/shared-table/durableIdentity.mjs';

const require = createRequire(import.meta.url);
const html = await readFile(new URL('../qualification/shared-table/guest-rehearsal.html',import.meta.url));
const tableKey = 'table', epoch = 1, proof = 'test-only-host-session';
const database = 'va_dunu_shared_table_browser_fixture';
const durable = process.env.VA_DUNU_SUGGESTION_BROWSER_BACKEND === 'postgres';
if (durable && (process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== database)) {
  throw new Error('Use an empty, disposable Shared Table browser database on loopback.');
}
const connect = () => postgres({
  host:'127.0.0.1', port:Number(process.env.PGPORT || 5432), database,
  max:1, connect_timeout:3, prepare:false, ssl:false,
});
const hostPage = `<!doctype html><html lang="en"><title>Host rehearsal</title>
<h1>Review suggestions</h1><p role="status"></p><form hidden><label>Portions <input type="number" min="1" max="40" required></label><button>Ask guest to confirm</button></form>
<script>
const form = document.querySelector('form'), notice = document.querySelector('[role=status]');
const post = (path,body) => fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
async function refresh() {
  const response = await post('/host-view',{});
  const item = response.suggestions?.find(row=>row.status==='submitted');
  form.hidden = !item;
  if (!item) return;
  notice.textContent = item.dish + ' · ' + item.note;
  form.querySelector('input').value = item.proposedTerms.portions;
  form.onsubmit = async event => {
    event.preventDefault();
    const command = {kind:'review',id:item.id,revision:item.revision,destination:{kind:'add'},
      terms:{portions:Number(form.querySelector('input').value),bringBy:item.proposedTerms.bringBy}};
    const result = await post('/host-review',{command});
    notice.textContent = result.ok ? 'Waiting for the original guest' : 'Suggestion not updated';
    form.hidden = result.ok;
  };
}
refresh();
</script></html>`;

test('forwarded browser guest suggests, host revises, and only the original guest can confirm'
  + (durable ? ' after a Postgres reconnect' : ''), {timeout:60000}, async t => {
  let state = {table:createSharedTable('Sunday Supper',[{
    id:'main',dish:'Party Jollof',recipeRef:'VD-009',portions:12,bringBy:'18:00',hostOwned:true,
  }]),suggestions:[]};
  const verifyHost = async credential => credential === proof ? 'test-owner' : null;
  const privateView = scope => privateSuggestions({tableKey,epoch,state}, {...scope,tableKey,epoch});
  function change(actor,command) {
    if (!command) return {ok:false};
    const result = changeMenuSuggestion(state,actor,command);
    if (result.ok) state = result.state;
    return {ok:result.ok};
  }
  // Use the existing process-local guest-pass model as the only guest admission
  // boundary. This adapter is deliberately isolated from real HTTP and storage.
  const claims = {
    view(member) {
      const menu = guestMenu(state.table,member);
      return member ? {...menu,suggestions:privateView({role:'guest',member})} : menu;
    },
    apply(member,_intent,input) {
      const command = parseGuestSuggestion(input);
      if (!command) return {ok:false};
      return change({role:'guest',member},command.kind === 'suggest' ? {...command,id:randomUUID()} : command);
    },
  };
  let sql, identity, originalBackendPid;
  if (durable) {
    sql = connect();
    t.after(() => sql.end({timeout:2}));
    [{pid:originalBackendPid}] = await sql`SELECT pg_backend_pid() AS pid`;
    await sql.unsafe(await readFile(new URL('../qualification/shared-table/durable-schema.sql',import.meta.url),'utf8'));
    await sql`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
      VALUES (${tableKey},'test-owner',${sql.json(state.table)})`;
    identity = createDurableIdentityFixture(sql,verifyHost);
  } else {
    identity = createTableIdentityRehearsal({verifyHost,tables:[{tableId:tableKey,owner:'test-owner',claims}]});
  }
  const {ok:published,readLink} = await identity.publish(tableKey,proof);
  assert.equal(published,true);
  const [a,b] = await Promise.all(['guest-a','guest-b'].map(id => identity.issuePass(tableKey,proof,id)));
  let origin;
  const server = createServer(async(req,res) => {
    const headers = {'cache-control':'no-store','referrer-policy':'no-referrer'};
    const json = (status,data,extra) => res.writeHead(status,{...headers,'content-type':'application/json',...extra}).end(JSON.stringify(data));
    try {
      if (req.method === 'GET' && (req.url === '/' || req.url === '/host')) {
        return res.writeHead(200,{...headers,'content-type':'text/html; charset=utf-8'}).end(req.url === '/host' ? hostPage : html);
      }
      if (req.method !== 'POST' || req.headers.origin !== origin) return json(403,{ok:false});
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 4096) return json(413,{ok:false}); }
      const body = JSON.parse(raw);
      const cookie = key => (req.headers.cookie ?? '').split(';').map(part=>part.trim())
        .find(part=>part.startsWith(key+'='))?.slice(key.length+1);
      const session = cookie('vd_fixture_guest');
      if (req.url === '/view') {
        const model = await identity.guestMenu(tableKey,session);
        if (!model.ok) return json(200,await identity.publicMenu(body.readCode));
        if (durable) {
          // Both reads verify the guest session. Do not fall back to the earlier
          // private view if the session was revoked between them.
          const scoped = await identity.guestSuggestions(tableKey,session);
          if (!scoped.ok) return json(200,await identity.publicMenu(body.readCode));
          return json(200,{ok:true,writable:true,menu:model.menu,suggestions:scoped.suggestions});
        }
        const {suggestions,...menu} = model.menu;
        return json(200,{ok:true,writable:true,menu,suggestions});
      }
      if (req.url === '/redeem') {
        const result = await identity.redeem(tableKey,body.pass);
        return result.ok ? json(200,{ok:true},{'set-cookie':`vd_fixture_guest=${result.session}; HttpOnly; SameSite=Strict; Path=/`})
          : json(403,{ok:false});
      }
      if (req.url === '/suggestion') {
        const result = durable ? await identity.guestSuggestion(tableKey,session,randomUUID(),body.command)
          : identity.guestAction(tableKey,session,randomUUID(),body.command);
        return json(result.ok?200:409,result);
      }
      if (req.url === '/host-view' || req.url === '/host-review') {
        const hostProof = cookie('vd_fixture_host');
        if (await verifyHost(hostProof) !== 'test-owner') return json(403,{ok:false});
        const result = durable ? (req.url === '/host-view' ? await identity.hostSuggestions(tableKey,hostProof)
          : await identity.hostSuggestion(tableKey,hostProof,randomUUID(),body.command))
          : req.url === '/host-view' ? {ok:true,suggestions:privateView({role:'host'})}
            : change({role:'host'},parseHostSuggestion(body.command));
        return json(result.ok?200:409,result);
      }
      return json(404,{ok:false});
    } catch { return json(400,{ok:false}); }
  });
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  origin = 'http://127.0.0.1:'+server.address().port;
  const {chromium} = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? {executablePath:process.env.VA_DUNU_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}
    : {channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const open = async width => {
    const context = await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
    await context.route('**/*',route=>new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await context.newPage(); page.setDefaultTimeout(6000);
    return {context,page};
  };
  const [anonymous,ama,kojo,host] = await Promise.all([390,320,390,1024].map(open));
  const link = origin+'/#'+readLink;
  await Promise.all([anonymous,ama,kojo].map(({page})=>page.goto(link)));
  const join = async(page,pass)=>{
    await page.getByText('Bring a dish',{exact:true}).click();
    await page.getByLabel('Your guest pass').fill(pass);
    await page.getByRole('button',{name:'Use guest pass'}).click();
    await page.getByText('Guest access active',{exact:true}).waitFor();
    await page.getByText('Suggest a dish',{exact:true}).click();
  };
  await Promise.all([join(ama.page,a.guestPass),join(kojo.page,b.guestPass)]);
  assert.equal(await anonymous.page.getByText('Suggest a dish',{exact:true}).isVisible(),false);
  await ama.page.getByLabel('Finished dish').fill('Plantain cake');
  await ama.page.getByLabel('Private note (optional)').fill('Family notebook\nBringing it warm');
  await ama.page.getByLabel('I can bring it').check();
  await ama.page.getByLabel('Portions',{exact:true}).fill('6');
  await ama.page.getByLabel('Bring by',{exact:true}).fill('17:50');
  await ama.page.getByRole('button',{name:'Send suggestion'}).click();
  await ama.page.getByText('Suggestion sent privately.').waitFor();
  await host.context.addCookies([{name:'vd_fixture_host',value:proof,url:origin,httpOnly:true,sameSite:'Strict'}]);
  await host.page.goto(origin+'/host');
  await host.page.getByText('Plantain cake · Family notebook Bringing it warm', {exact:true}).waitFor();
  await host.page.getByLabel('Portions').fill('8');
  await host.page.getByRole('button',{name:'Ask guest to confirm'}).click();
  await host.page.getByText('Waiting for the original guest').waitFor();
  if (durable) {
    // Leave all four browser contexts and guest sessions intact.
    await sql.end({timeout:2});
    sql = connect();
    const [{pid}] = await sql`SELECT pg_backend_pid() AS pid`;
    assert.notEqual(pid,originalBackendPid);
    identity = createDurableIdentityFixture(sql,verifyHost);
  }
  await Promise.all([anonymous,ama,kojo].map(({page})=>page.reload()));
  await anonymous.page.getByText('Read-only menu').waitFor();
  await kojo.page.getByText('Guest access active').waitFor();
  assert.equal(await kojo.page.getByText('Plantain cake',{exact:true}).count(),0);
  assert.equal(await anonymous.page.getByRole('listitem',{name:'Plantain cake'}).count(),0);
  await ama.page.getByText('Suggest a dish',{exact:true}).click();
  await ama.page.getByRole('button',{name:'Confirm Plantain cake: 8 portions by 17:50'}).press('Enter');
  await ama.page.getByText('Your dish is on the menu.').waitFor();
  await anonymous.page.getByRole('button',{name:'Refresh menu'}).click();
  const accepted = anonymous.page.getByRole('listitem',{name:'Plantain cake',exact:true});
  await accepted.getByText('8 portions · Covered').waitFor();
  await anonymous.page.reload();
  await accepted.getByText('8 portions · Covered').waitFor();
  assert.equal(await accepted.count(),1);
  assert.equal(await anonymous.page.getByRole('listitem',{name:'Party Jollof'}).count(),1);
  assert.equal(await anonymous.page.getByText(/Family notebook|Bringing it warm/).count(),0);
  assert.equal(await kojo.page.getByText(/Family notebook|Bringing it warm/).count(),0);
  assert.equal(await ama.page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
});

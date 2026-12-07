// Standalone rehearsal only. No public app routes, browser storage, or analytics.
const title = document.querySelector('#title');
const time = document.querySelector('#time');
const dishes = document.querySelector('#dishes');
const join = document.querySelector('#join');
const passInput = document.querySelector('#pass');
const notice = document.querySelector('#notice');
const readRef = location.hash.slice(1);
const validRef = /^[A-Za-z0-9_-]{43}$/.test(readRef);
let busy = false;

async function post(op, data) {
  const response = await fetch('/api/shared-table-rehearsal/' + op,{
    method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'content-type':'application/json'},body:JSON.stringify(data),
  });
  return {status:response.status,data:await response.json()};
}

function say(message, focus=false) {
  notice.textContent = message;
  if (focus) notice.focus();
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function render(menu, hasPass) {
  title.textContent = menu.occasion;
  time.textContent = menu.serveAt ? 'Serve at '+menu.serveAt : '';
  dishes.replaceChildren();
  join.hidden = hasPass;
  for (const slot of menu.slots) {
    const item = document.createElement('li');
    item.append(element('h2',slot.dish));
    item.append(element('p',slot.portions+' portions · Bring by '+slot.bringBy));
    const state = slot.coverage === 'host' ? 'Host is bringing this'
      : slot.coverage === 'covered' ? (hasPass && slot.mine ? 'You’re bringing this' : 'Covered')
      : slot.coverage === 'open' ? 'Still needed' : 'Awaiting confirmation';
    item.append(element('p',state));
    if (hasPass && slot.coverage === 'open') {
      const button = element('button','I’ll bring '+slot.dish);
      button.type='button';
      button.addEventListener('click',()=>confirm(item,slot));
      item.append(button);
    }
    dishes.append(item);
  }
}

function confirm(item, slot) {
  if (busy || item.querySelector('[data-confirm]')) return;
  const panel = document.createElement('div');
  panel.dataset.confirm='';
  panel.append(element('p','Confirm '+slot.dish+' for '+slot.portions+' portions by '+slot.bringBy+'.'));
  const accept = element('button','Confirm contribution');
  const cancel = element('button','Cancel');
  accept.type=cancel.type='button';
  const intent = crypto.randomUUID();
  accept.addEventListener('click',async()=>{
    if (busy) return;
    busy=true; accept.disabled=cancel.disabled=true;
    try {
      const result = await post('claim',{intent,slotId:slot.id,revision:slot.revision});
      if (result.status === 200) await refresh('Contribution confirmed.',true);
      else if (result.status === 409) await refresh('The menu changed or someone claimed this dish. Review the current terms before trying again.',true);
      else await refresh('We couldn’t confirm this contribution. Check the current menu.',true);
    } catch {
      say('Couldn’t verify the result. Try Confirm again or refresh to check your contribution.',true);
    } finally { busy=false;accept.disabled=cancel.disabled=false; }
  });
  cancel.addEventListener('click',()=>{panel.remove();item.querySelector('button')?.focus();});
  panel.append(accept,cancel); item.append(panel); accept.focus();
}

async function refresh(message, focus=false) {
  if (!validRef) { say('This menu link is incomplete.',focus); return; }
  const result = await post('menu',{readRef});
  if (result.status !== 200) {
    dishes.replaceChildren(); join.hidden=true; title.textContent='Menu unavailable'; time.textContent='';
    say('Ask the host for a current menu link.',focus); return;
  }
  const scoped = await post('guest-menu',{readRef});
  const hasPass = scoped.status === 200;
  render(hasPass ? scoped.data.menu : result.data.menu,hasPass);
  say((hasPass ? message : undefined) ?? (hasPass ? 'Choose an open dish to bring.' : 'You’re viewing the read-only menu.'),focus);
}

join.addEventListener('submit',async event=>{
  event.preventDefault();
  if (busy) return;
  busy=true;
  const value = passInput.value.trim();
  passInput.value='';
  try {
    const result = await post('join',{pass:value});
    if (result.status === 200) await refresh('Guest access is ready. Choose an open dish.',true);
    else say('That pass couldn’t be used. Ask your host for a current pass.',true);
  } catch { say('Couldn’t check the pass. Refresh to see whether guest access is ready.',true); }
  finally { busy=false; }
});

refresh().catch(()=>say('Couldn’t open the menu. Refresh to try again.'));

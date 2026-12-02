import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {hostingTimeline,hostingAvailableActions,parseQuoteSubtotal}=await vite.ssrLoadModule('/packages/core/src/hosting/presentation.ts');
const r={id:'r',hostId:'h',cookId:'c',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff',status:'draft',version:0,quotes:[]};
test('native timeline never conflates accepted quote with booking or payment',()=>{
  assert.deepEqual(hostingTimeline(r).map(s=>s.state),['complete','current','upcoming','upcoming']);
  assert.deepEqual(hostingTimeline({...r,status:'accepted'}).map(s=>s.state),['complete','complete','complete','complete']);
  assert.equal(hostingTimeline({...r,status:'cancelled'}).at(-1).state,'stopped');
  assert.equal(hostingTimeline({...r,status:'expired'}).at(-1).title,'Quote expired');
});
test('available actions reflect actor, expiry and request lifecycle',()=>{
  assert.deepEqual(hostingAvailableActions(r,'host',1),['submit','cancel']);
  assert.deepEqual(hostingAvailableActions(r,'cook',1),[]);
  const quoted={...r,status:'quoted',quotes:[{expiresAt:1000}]};
  assert.deepEqual(hostingAvailableActions(quoted,'host',999),['accept','cancel']);
  assert.deepEqual(hostingAvailableActions(quoted,'host',1000),['cancel']);
  assert.deepEqual(hostingAvailableActions(quoted,'cook',1000),['quote','decline']);
  assert.deepEqual(hostingAvailableActions({...r,status:'accepted'},'host',0),[]);
});
test('decimal quote input converts to integer cents without float multiplication',()=>{
  assert.equal(parseQuoteSubtotal('450.01'),45001);
  assert.equal(parseQuoteSubtotal('0.1'),10);
  for(const x of ['0','-1','1e3','1.234','1000000','NaN'])assert.equal(parseQuoteSubtotal(x),null);
});

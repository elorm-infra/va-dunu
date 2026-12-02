import type { HostingRequest,HostingRequestStatus } from './request.ts';
import type { HostingClientAction } from './client.ts';
import type { HostingRequestScope } from './directory.ts';

export type HostingDisplayStep={id:string;title:string;state:'complete'|'current'|'upcoming'|'stopped';detail?:string};
export const hostingStatusLabel:Record<HostingRequestStatus,string>={
  draft:'Draft',submitted:'Awaiting a quote',quoted:'Quote received',accepted:'Quote accepted — not booked or paid',
  declined:'Declined',cancelled:'Cancelled',expired:'Quote expired'
};
export function hostingTimeline(request:HostingRequest):HostingDisplayStep[]{
  const status=request.status;
  const stopped=['declined','cancelled','expired'].includes(status);
  const quoteHistory=request.quotes.length>0;
  if(stopped)return [
    {id:'draft',title:'Request created',state:'complete'},
    ...(quoteHistory?[{id:'quote',title:'Quote prepared',state:'complete' as const}]:[]),
    {id:'closed',title:hostingStatusLabel[status],state:'stopped'}
  ];
  const rank={draft:0,submitted:1,quoted:2,accepted:3}[status as 'draft'|'submitted'|'quoted'|'accepted'];
  return [
    {id:'draft',title:'Request created',state:'complete'},
    {id:'sent',title:'Send enquiry',state:rank>=1?'complete':'current'},
    {id:'quote',title:'Receive quote',state:rank>=2?'complete':rank===1?'current':'upcoming'},
    {id:'accept',title:'Accept quote',state:rank>=3?'complete':rank===2?'current':'upcoming'},
  ];
}
export function hostingAvailableActions(request:HostingRequest,role:HostingRequestScope,now:number):HostingClientAction['type'][]{
  const s=request.status;
  if(role==='cook')return s==='submitted'||s==='quoted'?['quote','decline']:[];
  if(s==='draft')return ['submit','cancel'];
  if(s==='submitted')return ['cancel'];
  if(s==='quoted'){
    const q=request.quotes[request.quotes.length-1];
    return q&&q.expiresAt>now?['accept','cancel']:['cancel'];
  }
  return [];
}
export function parseQuoteSubtotal(value:string):number|null{
  if(!/^\d{1,6}(\.\d{1,2})?$/.test(value))return null;
  const [whole,fraction='']=value.split('.');
  const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return cents>0&&cents<=100000000?cents:null;
}

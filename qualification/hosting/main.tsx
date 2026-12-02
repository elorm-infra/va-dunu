import { useMemo,useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createHostingClient } from '../../packages/core/src/hosting/client';
import { ProfessionalOnboarding } from '../../src/components/hosting/ProfessionalOnboarding';
import { HostingRequestWorkspace } from '../../src/components/hosting/HostingRequestWorkspace';

function Qualification(){
  const [role,setRole]=useState<'host'|'cook'|'applicant'>('host');
  const client=useMemo(()=>createHostingClient({token:async()=>role==='host'?'fixture-host':role==='cook'?'fixture-cook':'fixture-applicant'}),[role]);
  return <main style={{minHeight:'100vh',background:'#f3f6f1',padding:16,fontFamily:'system-ui,sans-serif'}}>
    <aside style={{maxWidth:680,margin:'0 auto 16px',padding:16,background:'#fff0cc',borderRadius:12}}>
      <strong>LOCAL QUALIFICATION ONLY</strong><p>Three synthetic accounts. Data is in memory and resets when the server stops. No real customers, booking or payments.</p>
      <div style={{display:'flex',gap:12}}><button aria-pressed={role==='host'} onClick={()=>setRole('host')}>Host account</button><button aria-pressed={role==='cook'} onClick={()=>setRole('cook')}>Cook account</button><button aria-pressed={role==='applicant'} onClick={()=>setRole('applicant')}>New professional</button></div>
    </aside>
    {role==='applicant'?<ProfessionalOnboarding key={role} client={client}/>:<HostingRequestWorkspace key={role} role={role} client={client}/>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Qualification/>);

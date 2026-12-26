import { useMemo, useState } from 'react';
import { createHostingClient } from '../../packages/core/src/hosting/client';
import { LiveStatusRegion } from '../../src/components/LiveStatusRegion';
import { ProfessionalOnboarding } from '../../src/components/hosting/ProfessionalOnboarding';
import { HostingRequestWorkspace } from '../../src/components/hosting/HostingRequestWorkspace';
import { PublishedCookProfile } from './PublishedCookProfile';
import { QualifiedServicePanel } from './QualifiedServicePanel';

declare const __VA_DUNU_LOCAL_AMENDMENT__: boolean;
declare const __VA_DUNU_LOCAL_BOOKING__: boolean;

export function Qualification() {
  const [role, setRole] = useState<'host' | 'cook' | 'applicant' | 'published'>('host');
  const client = useMemo(
    () =>
      createHostingClient({
        token: async () =>
          role === 'host'
            ? 'fixture-host'
            : role === 'cook' || role === 'published'
              ? 'fixture-cook'
              : 'fixture-applicant',
      }),
    [role]
  );
  return (
    <LiveStatusRegion>
      <main style={{ minHeight: '100vh', background: '#f3f6f1', padding: 16, fontFamily: 'system-ui,sans-serif' }}>
        <aside style={{ maxWidth: 680, margin: '0 auto 16px', padding: 16, background: '#fff0cc', borderRadius: 12 }}>
          <strong>LOCAL QUALIFICATION ONLY</strong>
          <p>Three synthetic accounts. Data is in memory and resets when the server stops. No real customers, booking or payments.</p>
          <div style={{ display: 'flex', gap: 12 }}>
            <button aria-pressed={role === 'host'} onClick={() => setRole('host')}>Host account</button>
            <button aria-pressed={role === 'cook'} onClick={() => setRole('cook')}>Cook account</button>
            <button aria-pressed={role === 'applicant'} onClick={() => setRole('applicant')}>New professional</button>
            {__VA_DUNU_LOCAL_AMENDMENT__ && (
              <button aria-pressed={role === 'published'} onClick={() => setRole('published')}>Published cook profile</button>
            )}
          </div>
        </aside>
        {role === 'published' ? (
          <PublishedCookProfile />
        ) : role === 'applicant' ? (
          <ProfessionalOnboarding key={role} client={client} />
        ) : (
          <HostingRequestWorkspace
            key={role}
            role={role}
            client={client}
            renderQualificationService={
              __VA_DUNU_LOCAL_BOOKING__
                ? (request) => <QualifiedServicePanel key={request.id} role={role} request={request} />
                : undefined
            }
          />
        )}
      </main>
    </LiveStatusRegion>
  );
}

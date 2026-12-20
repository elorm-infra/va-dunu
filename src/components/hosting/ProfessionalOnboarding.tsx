import { useEffect, useRef, useState } from 'react';
import type { HostingClient } from '../../../packages/core/src/hosting/client';
import type { ProfessionalApplication, ProfessionalApplicationInput } from '../../../packages/core/src/hosting/onboarding';
import { Badge, Button, Card, Field, Status, VaText } from '../ui';

const stackStyle = { display: 'grid', gap: 'var(--space-md)' } as const;
const containerStyle = { ...stackStyle, maxWidth: 680, margin: '0 auto' } as const;
const kickerStyle = { letterSpacing: '0.08em', fontWeight: 700 } as const;
const checkboxRowStyle = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 'var(--space-sm)',
  minHeight: 'var(--min-tap-height)',
  paddingBlock: 'var(--space-xs)',
  cursor: 'pointer',
} as const;
const checkboxInputStyle = {
  marginTop: 'var(--space-xs)',
  accentColor: 'var(--accent)',
} as const;

const labels = {
  submitted: 'Submitted for review',
  approved: 'Approved — awaiting publication',
  rejected: 'Application not approved',
  published: 'Business profile published',
  revoked: 'Business profile withdrawn',
} as const;

const statusTones = {
  submitted: 'gold',
  approved: 'fresh',
  rejected: 'danger',
  published: 'fresh',
  revoked: 'danger',
} as const;

export function ProfessionalOnboarding({ client }: { client: HostingClient }) {
  const [application, setApplication] = useState<ProfessionalApplication | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('Washington DC');
  const [capacity, setCapacity] = useState(40);
  const [livefire, setLivefire] = useState(false);
  const [specialty, setSpecialty] = useState('');
  const [ack, setAck] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<ProfessionalApplicationInput | null>(null);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setApplication(null);
    setPending(null);
    setError('');
    setEditing(false);
    void client
      .getApplication()
      .then((a) => {
        if (active) {
          setApplication(a);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setError('Unable to load your application. Refresh to try again.');
      });
    return () => {
      active = false;
    };
  }, [client]);

  async function refresh() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const a = await client.getApplication();
      setApplication(a);
      setLoaded(true);
      if (a) setPending(null);
      setEditing(false);
    } catch {
      setError('Unable to load your application.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function submit() {
    if (lock.current || !loaded || (!ack && !pending)) return;
    const payload: ProfessionalApplicationInput = pending ?? {
      displayName: name,
      city,
      capacity,
      livefire,
      specialty,
      acknowledgesReview: true,
    };
    const current = editing ? application : null;
    lock.current = true;
    setBusy(true);
    setError('');
    if (!current) setPending(payload);
    try {
      const saved = current
        ? await client.editProfessional(current.version, payload)
        : await client.applyProfessional(payload);
      setApplication(saved);
      setPending(null);
      setEditing(false);
    } catch (e) {
      setError(
        current
          ? 'Changes could not be saved. Refresh the application status before retrying.'
          : e instanceof Error
            ? e.message
            : 'Unable to submit your application. Refresh or retry the same application.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function edit() {
    if (application?.status !== 'submitted') return;
    setName(application.displayName);
    setCity(application.city);
    setCapacity(application.capacity);
    setLivefire(application.livefire);
    setSpecialty(application.specialty);
    setAck(true);
    setEditing(true);
    setError('');
  }

  return (
    <Card as="section" tone="surface" padding="xl" style={containerStyle}>
      <header style={{ display: 'grid', gap: 'var(--space-xs)' }}>
        <VaText as="p" role="caption" tone="fresh" style={kickerStyle}>
          CHEF STUDIO
        </VaText>
        <VaText as="h1" role="heading" tone="primary">
          Bring your kitchen to Va Dunu
        </VaText>
        <VaText role="body" tone="muted">
          Tell us about your business. A separate review is required before your listing can be published or receive enquiries.
        </VaText>
      </header>

      {error && <Status tone="error" title={error} />}

      <Button variant="secondary" fullWidth disabled={busy} onClick={() => void refresh()}>
        Refresh application status
      </Button>

      {!loaded && !error && <Status tone="neutral" title="Loading application…" />}

      {application && !editing ? (
        <Card as="article" tone="paper" padding="lg" style={stackStyle}>
          <Badge tone={statusTones[application.status]}>{application.status}</Badge>
          <VaText as="h2" role="title" tone="primary">
            {labels[application.status]}
          </VaText>
          <VaText as="strong" role="bodyStrong" tone="primary">
            {application.displayName}
          </VaText>
          <VaText as="span" role="small" tone="muted">
            {application.city} · Up to {application.capacity} guests
          </VaText>
          <VaText role="body" tone="primary">
            {application.status === 'submitted'
              ? 'Your profile has not been published.'
              : application.status === 'approved'
                ? 'Publication is a separate step.'
                : application.status === 'published'
                  ? 'Your business can receive eligible enquiries.'
                  : application.status === 'revoked'
                    ? 'This listing is no longer visible or eligible for enquiries. Contact the team about existing enquiries.'
                    : 'This application is closed. Contact the team about next steps.'}
          </VaText>
          {application.status === 'submitted' && (
            <Button variant="primary" fullWidth disabled={busy} onClick={edit}>
              Edit application
            </Button>
          )}
        </Card>
      ) : (
        loaded && (
          <Card
            as="form"
            tone="paper"
            padding="lg"
            style={stackStyle}
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Field
              label="Business / kitchen name"
              required
              maxLength={100}
              disabled={busy || !!pending}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Field
              label="Service city"
              required
              maxLength={128}
              disabled={busy || !!pending}
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <Field
              label="Maximum guests"
              required
              type="number"
              min={1}
              max={500}
              disabled={busy || !!pending}
              value={capacity}
              onChange={(e) => setCapacity(Number(e.target.value))}
            />
            <Field
              as="textarea"
              label="Culinary specialty"
              required
              maxLength={500}
              disabled={busy || !!pending}
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
            />
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                style={checkboxInputStyle}
                disabled={busy || !!pending}
                checked={livefire}
                onChange={(e) => setLivefire(e.target.checked)}
              />
              <VaText as="span" role="body" tone="primary">
                I offer live-fire / on-site cooking
              </VaText>
            </label>
            <label style={checkboxRowStyle}>
              <input
                type="checkbox"
                style={checkboxInputStyle}
                required
                disabled={busy || !!pending}
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              <VaText as="span" role="body" tone="primary">
                I understand that identity, business, food-safety, insurance and service-area review is required.
              </VaText>
            </label>
            <VaText role="small" tone="muted">
              Do not submit identity numbers or documents in this form.
            </VaText>
            <Button type="submit" variant="primary" fullWidth disabled={busy || !ack}>
              {editing ? 'Save changes for review' : pending ? 'Retry same application' : 'Submit for review'}
            </Button>
            {editing && (
              <Button
                variant="secondary"
                fullWidth
                disabled={busy}
                onClick={() => {
                  setEditing(false);
                  setError('');
                }}
              >
                Cancel edit
              </Button>
            )}
            {pending && (
              <Button variant="secondary" fullWidth disabled={busy} onClick={() => void refresh()}>
                Check whether submission succeeded
              </Button>
            )}
          </Card>
        )
      )}
    </Card>
  );
}

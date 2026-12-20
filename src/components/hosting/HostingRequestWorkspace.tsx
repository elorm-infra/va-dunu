import type { HostingBusinessCard, HostingPage, HostingRequestSummary } from '../../../packages/core/src/hosting/directory';
import { useRef, useState, type ReactNode } from 'react';
import type { HostingRequest } from '../../../packages/core/src/hosting/request';
import { HostingClientError } from '../../../packages/core/src/hosting/client';
import type { HostingClient, HostingClientAction } from '../../../packages/core/src/hosting/client';
import { Badge, Button, Card, Field, Status, VaText } from '../ui';

type Props = { role: 'host' | 'cook'; client: HostingClient; renderQualificationService?: (request: HostingRequest) => ReactNode };

const dollars = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const stackStyle = { display: 'grid', gap: 'var(--space-md)' } as const;
const workspaceStyle = { ...stackStyle, maxWidth: 680, margin: '0 auto' } as const;
const kickerStyle = { letterSpacing: '0.08em', fontWeight: 700 } as const;
const quoteListStyle = { display: 'grid', gridTemplateColumns: '1fr auto', gap: 'var(--space-xs) var(--space-md)', margin: 0 } as const;

export function HostingRequestWorkspace({ role, client, renderQualificationService }: Props) {
  const [directory, setDirectory] = useState<HostingPage<HostingBusinessCard> | null>(null);
  const [inbox, setInbox] = useState<HostingPage<HostingRequestSummary> | null>(null);
  const [selected, setSelected] = useState<HostingBusinessCard | null>(null);
  const [request, setRequest] = useState<HostingRequest | null>(null);
  const [city, setCity] = useState('Washington DC');
  const [guests, setGuests] = useState(24);
  const [date, setDate] = useState('');
  const [service, setService] = useState<'dropoff' | 'livefire'>('dropoff');
  const [price, setPrice] = useState('450.00');
  const [inclusions, setInclusions] = useState('');
  const [terms, setTerms] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef<(() => Promise<HostingRequest>) | null>(null);
  const lock = useRef(false);
  const [retryable, setRetryable] = useState(false);
  const [refreshNeeded, setRefreshNeeded] = useState(false);
  const quote = request?.quotes.at(-1);
  const editable = !busy && !retryable && !refreshNeeded;

  async function run(task: () => Promise<HostingRequest>, mutation: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    if (mutation) pending.current = task;
    try {
      const next = await task();
      setRequest(next);
      setInbox(null);
      setRetryable(false);
      setRefreshNeeded(false);
      pending.current = null;
    } catch (e) {
      const status = e instanceof HostingClientError ? e.status : 0;
      setError(e instanceof HostingClientError ? e.message : 'The action could not be completed.');
      const uncertain = mutation && (status === 0 || status >= 500);
      setRetryable(uncertain);
      setRefreshNeeded(status === 409 && !!request);
      if (!uncertain) pending.current = null;
      if (!mutation || status === 401 || status === 403) {
        setRequest(null);
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function act(action: HostingClientAction) {
    if (!request || !editable) return;
    const { id, version } = request;
    const key = crypto.randomUUID();
    void run(() => client.act(id, version, action, key), true);
  }

  function create() {
    if (!editable || !selected) return;
    const key = crypto.randomUUID();
    const input = { cookId: selected.id, city, guests, eventDate: date, service };
    void run(() => client.create(input, key), true);
  }

  function resetDirectory() {
    setDirectory(null);
    setSelected(null);
  }

  async function browse(kind: 'directory' | 'inbox', cursor?: string) {
    if (lock.current || retryable) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (kind === 'directory') {
        const result = await client.discover({ city, guests, service, cursor });
        setDirectory((previous) => (cursor && previous ? { items: [...previous.items, ...result.items], nextCursor: result.nextCursor } : result));
        if (!cursor) setSelected(null);
      } else {
        const result = await client.list(role, cursor);
        setInbox((previous) => (cursor && previous ? { items: [...previous.items, ...result.items], nextCursor: result.nextCursor } : result));
      }
    } catch (e) {
      if (kind === 'directory') {
        setDirectory(null);
        setSelected(null);
      } else {
        setInbox(null);
      }
      setError(e instanceof HostingClientError ? e.message : 'Unable to load results.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function issueQuote() {
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(price) || Number(price) <= 0 || !inclusions.trim() || !terms.trim()) {
      setError('Enter a positive price, inclusions and cancellation terms.');
      return;
    }
    const [whole, fraction = ''] = price.split('.');
    const subtotalCents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    act({
      type: 'quote',
      quote: { subtotalCents, inclusions, cancellationTerms: terms, expiresAt: Date.now() + 24 * 60 * 60 * 1000 },
    });
  }

  return (
    <Card as="section" tone="surface" padding="xl" style={workspaceStyle}>
      <header style={{ display: 'grid', gap: 'var(--space-xs)' }}>
        <VaText as="p" role="caption" tone="fresh" style={kickerStyle}>
          {role === 'host' ? 'HOSTING' : 'CHEF STUDIO'}
        </VaText>
        <VaText as="h1" role="heading" tone="primary">
          {role === 'host' ? 'Your gathering' : 'Your enquiries'}
        </VaText>
        <VaText role="body" tone="muted">
          Plan and agree a quote. No payment or booking is made here.
        </VaText>
      </header>

      {role === 'host' && !request && (
        <Card
          as="form"
          tone="paper"
          padding="lg"
          style={stackStyle}
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <VaText as="h2" role="title" tone="primary">
            Create a request
          </VaText>
          <Field
            label="City"
            required
            value={city}
            disabled={busy || retryable}
            onChange={(e) => {
              setCity(e.target.value);
              resetDirectory();
            }}
          />
          <Field
            label="Guests"
            required
            type="number"
            min={1}
            max={500}
            value={guests}
            disabled={busy || retryable}
            onChange={(e) => {
              setGuests(Number(e.target.value));
              resetDirectory();
            }}
          />
          <Field
            label="Event date"
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Field
            as="select"
            label="Service"
            value={service}
            disabled={busy || retryable}
            onChange={(e) => {
              setService(e.target.value as 'dropoff' | 'livefire');
              resetDirectory();
            }}
          >
            <option value="dropoff">Chef-prepared delivery</option>
            <option value="livefire">Cook at my event</option>
          </Field>
          <Button variant="forest" fullWidth disabled={busy || retryable} onClick={() => void browse('directory')}>
            Find eligible cooks
          </Button>
          {directory && (
            <Card tone="tinted" padding="lg" style={stackStyle}>
              <VaText as="h3" role="bodyStrong" tone="primary">
                Available profiles
              </VaText>
              <VaText role="small" tone="muted">
                Matching service and capacity, not a guarantee of availability on your date.
              </VaText>
              {!directory.items.length && (
                <VaText role="small" tone="muted">
                  No matching profiles yet.
                </VaText>
              )}
              {directory.items.map((b) => (
                <Button
                  key={b.id}
                  variant="secondary"
                  fullWidth
                  align="left"
                  aria-pressed={selected?.id === b.id}
                  disabled={busy || retryable}
                  onClick={() => setSelected(b)}
                >
                  <span>
                    <strong>{b.displayName}</strong>
                    <br />
                    {b.city} · Up to {b.capacity} guests
                  </span>
                </Button>
              ))}
              {directory.nextCursor && (
                <Button
                  variant="secondary"
                  fullWidth
                  disabled={busy || retryable}
                  onClick={() => void browse('directory', directory.nextCursor ?? undefined)}
                >
                  More cooks
                </Button>
              )}
            </Card>
          )}
          <Button type="submit" variant="primary" fullWidth disabled={!editable || !selected}>
            Create draft{selected ? ' with ' + selected.displayName : ''}
          </Button>
        </Card>
      )}

      <Card as="section" tone="paper" padding="lg" style={stackStyle}>
        <VaText as="h2" role="title" tone="primary">
          {role === 'host' ? 'My requests' : 'Enquiry inbox'}
        </VaText>
        <Button variant="forest" fullWidth disabled={busy || retryable} onClick={() => void browse('inbox')}>
          Refresh {role === 'host' ? 'requests' : 'enquiries'}
        </Button>
        {inbox &&
          (!inbox.items.length ? (
            <VaText role="small" tone="muted">
              No requests to show.
            </VaText>
          ) : (
            inbox.items.map((item) => (
              <Button
                key={item.id}
                variant="secondary"
                fullWidth
                align="left"
                disabled={busy || retryable}
                onClick={() => void run(() => client.read(item.id), false)}
              >
                <span>
                  <strong>
                    {item.city} · {item.guests} guests
                  </strong>
                  <br />
                  {item.eventDate} · {item.status === 'accepted' ? 'Quote accepted — not booked' : item.status}
                </span>
              </Button>
            ))
          ))}
        {inbox?.nextCursor && (
          <Button
            variant="secondary"
            fullWidth
            disabled={busy || retryable}
            onClick={() => void browse('inbox', inbox.nextCursor ?? undefined)}
          >
            More requests
          </Button>
        )}
        {request && (
          <Button
            variant="secondary"
            fullWidth
            disabled={busy || retryable}
            onClick={() => void run(() => client.read(request.id), false)}
          >
            Refresh open request
          </Button>
        )}
        {request && role === 'host' && (
          <Button
            variant="secondary"
            fullWidth
            disabled={busy || retryable}
            onClick={() => {
              setRequest(null);
              setRefreshNeeded(false);
              setError('');
              resetDirectory();
            }}
          >
            Plan another gathering
          </Button>
        )}
      </Card>

      {error && <Status tone="error" title={error} />}
      {retryable && (
        <Button
          variant="primary"
          fullWidth
          disabled={busy}
          onClick={() => {
            if (pending.current) void run(pending.current, true);
          }}
        >
          Retry the same action
        </Button>
      )}
      {refreshNeeded && <Status tone="warning" title="Refresh the request before making another change." />}
      {busy && <Status tone="neutral" title="Working…" />}

      {request && (
        <Card as="article" tone="paper" padding="lg" style={stackStyle}>
          <VaText as="h2" role="title" tone="primary">
            {request.city} · {request.guests} guests
          </VaText>
          <VaText role="small" tone="muted">
            {request.eventDate} · {request.service === 'dropoff' ? 'Chef-prepared delivery' : 'Cook at event'}
          </VaText>
          <Badge tone={request.status === 'accepted' ? 'fresh' : request.status === 'quoted' ? 'gold' : 'neutral'}>
            Status: {request.status === 'accepted' ? 'Quote accepted — not booked or paid' : request.status}
          </Badge>
          {role === 'host' && request.status === 'draft' && (
            <Button variant="primary" fullWidth disabled={!editable} onClick={() => act({ type: 'submit' })}>
              Send request to cook
            </Button>
          )}
          {quote && (
            <Card tone="tinted" padding="lg" style={stackStyle}>
              <VaText as="h3" role="bodyStrong" tone="primary">
                Quote {quote.revision}
              </VaText>
              <VaText role="body" tone="primary">
                {quote.inclusions}
              </VaText>
              <dl style={quoteListStyle}>
                <dt>Food and service</dt>
                <dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>{dollars(quote.subtotalCents)}</dd>
                <dt>Fees</dt>
                <dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>{dollars(quote.feesCents)}</dd>
                <dt>Tax</dt>
                <dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>{dollars(quote.taxCents)}</dd>
                <dt>Total</dt>
                <dd style={{ margin: 0, fontVariantNumeric: 'tabular-nums' }}>
                  <strong>{dollars(quote.totalCents)}</strong>
                </dd>
              </dl>
              <VaText role="small" tone="muted">
                Expires: {new Date(quote.expiresAt).toLocaleString()}
              </VaText>
              <VaText role="small" tone="muted">
                Cancellation terms: {quote.cancellationTerms}
              </VaText>
              {role === 'host' && request.status === 'quoted' && (
                <Button
                  variant="primary"
                  fullWidth
                  disabled={!editable || Date.now() >= quote.expiresAt}
                  onClick={() => act({ type: 'accept', quoteRevision: quote.revision })}
                >
                  Accept quote · {dollars(quote.totalCents)}
                </Button>
              )}
            </Card>
          )}
          {role === 'cook' && ['submitted', 'quoted'].includes(request.status) && (
            <Card
              as="form"
              tone="tinted"
              padding="lg"
              style={stackStyle}
              onSubmit={(e) => {
                e.preventDefault();
                issueQuote();
              }}
            >
              <VaText as="h3" role="bodyStrong" tone="primary">
                {request.status === 'quoted' ? 'Revise quote' : 'Prepare quote'}
              </VaText>
              <Field
                label="Food and service (USD)"
                required
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
              <Field
                as="textarea"
                label="What is included"
                required
                value={inclusions}
                onChange={(e) => setInclusions(e.target.value)}
              />
              <Field
                as="textarea"
                label="Cancellation terms"
                required
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
              />
              <VaText role="small" tone="muted">
                Quote expires in 24 hours. The server calculates fees and tax.
              </VaText>
              <Button type="submit" variant="primary" fullWidth disabled={!editable}>
                Send quote
              </Button>
              <Button variant="secondary" fullWidth disabled={!editable} onClick={() => act({ type: 'decline' })}>
                Decline request
              </Button>
            </Card>
          )}
          {request.status === 'accepted' && renderQualificationService?.(request)}
          {role === 'host' && ['draft', 'submitted', 'quoted'].includes(request.status) && (
            <Button variant="secondary" fullWidth disabled={!editable} onClick={() => act({ type: 'cancel' })}>
              Cancel request
            </Button>
          )}
        </Card>
      )}
    </Card>
  );
}

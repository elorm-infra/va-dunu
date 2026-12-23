import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import {
  createHostingWorkspaceController,
  formatHostingUsd,
  hostingAvailableActions,
  hostingStatusLabel,
  hostingTimeline,
  type HostingClient,
  type HostingDisplayStep,
  type HostingRequest,
  type HostingRequestStatus,
} from '../../../packages/core/src/index';
import './HostingRequestWorkspace.css';

type Props = {
  role: 'host' | 'cook';
  client: HostingClient;
  renderQualificationService?: (request: HostingRequest) => ReactNode;
};

type DangerAction = 'decline' | 'cancel';

const TIMELINE_STATE_LABEL: Record<HostingDisplayStep['state'], string> = {
  complete: 'Completed',
  current: 'Current step',
  upcoming: 'Not started',
  stopped: 'Stopped',
};

function statusToneClass(status: HostingRequestStatus): string {
  if (status === 'submitted') return 'hosting-status-pill--submitted';
  if (status === 'accepted') return 'hosting-status-pill--accepted';
  if (status === 'declined' || status === 'cancelled' || status === 'expired') {
    return 'hosting-status-pill--stopped';
  }
  return 'hosting-status-pill--neutral';
}

function HostingProgressTimeline({ request }: { request: HostingRequest }) {
  const steps = hostingTimeline(request);
  const compact = steps.length !== 4;
  return (
    <ol
      className={`hosting-timeline${compact ? ' hosting-timeline--compact' : ''}`}
      aria-label="Request progress"
    >
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <li
            key={step.id}
            className="hosting-timeline-step"
            aria-current={step.state === 'current' ? 'step' : undefined}
          >
            <div className="hosting-timeline-track">
              <span
                className={`hosting-timeline-node hosting-timeline-node--${step.state}`}
                aria-hidden="true"
              >
                {step.state === 'complete' ? (
                  <Check size={14} strokeWidth={2.5} />
                ) : step.state === 'stopped' ? (
                  <X size={14} strokeWidth={2.5} />
                ) : (
                  <span
                    className={`hosting-timeline-dot${step.state === 'upcoming' ? ' hosting-timeline-dot--upcoming' : ''}`}
                  />
                )}
              </span>
              {!isLast && (
                <span
                  className={`hosting-timeline-connector${step.state === 'complete' ? ' hosting-timeline-connector--complete' : ''}`}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="hosting-timeline-text">
              <p className={`hosting-timeline-title hosting-timeline-title--${step.state}`}>
                {step.title}
              </p>
              <p className={`hosting-timeline-state hosting-timeline-state--${step.state}`}>
                {TIMELINE_STATE_LABEL[step.state]}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function HostingRequestWorkspace({ role, client, renderQualificationService }: Props) {
  const controller = useMemo(
    () => createHostingWorkspaceController({ role, client, browseErrorMessage: 'Unable to load results.' }),
    [role, client],
  );
  const {
    directory,
    inbox,
    inboxLoading,
    selected,
    request,
    busy,
    error,
    retryable,
    refreshNeeded,
    editable,
    latestQuote: quote,
  } = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  const [city, setCity] = useState('Washington DC');
  const [guests, setGuests] = useState(24);
  const [date, setDate] = useState('');
  const [service, setService] = useState<'dropoff' | 'livefire'>('dropoff');
  const [price, setPrice] = useState('450.00');
  const [inclusions, setInclusions] = useState('');
  const [terms, setTerms] = useState('');
  const [pendingDanger, setPendingDanger] = useState<{ action: DangerAction; scope: string } | null>(null);

  useEffect(() => {
    if (!controller.getSnapshot().retryable) {
      void controller.browseInbox();
    }
  }, [controller]);

  const available = request ? hostingAvailableActions(request, role, Date.now()) : [];
  const dangerAction: DangerAction | null = available.includes('decline')
    ? 'decline'
    : available.includes('cancel')
      ? 'cancel'
      : null;
  const dangerScope = request && editable ? `${request.id}:${request.version}` : null;
  const activePendingDanger =
    pendingDanger && dangerScope && pendingDanger.scope === dangerScope ? pendingDanger.action : null;

  function create() {
    if (!editable || !selected) return;
    void controller.createRequest({ cookId: selected.id, city, guests, eventDate: date, service });
  }

  function issueQuote() {
    void controller.issueQuote({
      price,
      inclusions,
      cancellationTerms: terms,
      invalidMessage: 'Enter a positive price, inclusions and cancellation terms.',
    });
  }

  function confirmDanger(action: DangerAction) {
    setPendingDanger(null);
    void controller.act({ type: action });
  }

  return (
    <section className="hosting-workspace">
      <header className="hosting-card">
        <div>
          <p className="hosting-kicker">{role === 'host' ? 'HOSTING' : 'CHEF STUDIO'}</p>
          <h1 className="hosting-heading">{role === 'host' ? 'Your gathering' : 'Your enquiries'}</h1>
          <p className="hosting-subtitle">Plan and agree a quote. No payment or booking is made here.</p>
        </div>
      </header>

      {role === 'host' && !request && (
        <form
          className="hosting-card"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <h2 className="hosting-section-title">Create a request</h2>
          <label className="hosting-field">
            City
            <input
              required
              className="hosting-control"
              value={city}
              disabled={busy || retryable}
              onChange={(e) => {
                setCity(e.target.value);
                controller.resetDirectory();
              }}
            />
          </label>
          <label className="hosting-field">
            Guests
            <input
              required
              type="number"
              min={1}
              max={500}
              className="hosting-control"
              value={guests}
              disabled={busy || retryable}
              onChange={(e) => {
                setGuests(Number(e.target.value));
                controller.resetDirectory();
              }}
            />
          </label>
          <label className="hosting-field">
            Event date
            <input
              required
              type="date"
              className="hosting-control"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="hosting-field">
            Service
            <select
              className="hosting-control"
              value={service}
              disabled={busy || retryable}
              onChange={(e) => {
                setService(e.target.value as 'dropoff' | 'livefire');
                controller.resetDirectory();
              }}
            >
              <option value="dropoff">Chef-prepared delivery</option>
              <option value="livefire">Cook at my event</option>
            </select>
          </label>
          <button
            type="button"
            className="hosting-btn hosting-btn--primary hosting-btn--full"
            disabled={busy || retryable}
            onClick={() => void controller.browseDirectory({ city, guests, service })}
          >
            Find eligible cooks
          </button>
          {directory && (
            <div className="hosting-subcard">
              <h3 className="hosting-section-title">Available profiles</h3>
              <p className="hosting-copy">
                Matching service and capacity, not a guarantee of availability on your date.
              </p>
              {!directory.items.length && <p className="hosting-copy">No matching profiles yet.</p>}
              {directory.items.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  aria-pressed={selected?.id === b.id}
                  className={`hosting-directory-row${selected?.id === b.id ? ' hosting-directory-row--selected' : ''}`}
                  disabled={busy || retryable}
                  onClick={() => controller.selectBusiness(b)}
                >
                  <strong>{b.displayName}</strong>
                  <span className="hosting-inbox-date">
                    {b.city} · Up to {b.capacity} guests
                  </span>
                </button>
              ))}
              {directory.nextCursor && (
                <button
                  type="button"
                  className="hosting-btn hosting-btn--full"
                  disabled={busy || retryable}
                  onClick={() => void controller.browseDirectory({ city, guests, service }, directory.nextCursor ?? undefined)}
                >
                  More cooks
                </button>
              )}
            </div>
          )}
          <button className="hosting-btn hosting-btn--primary hosting-btn--full" disabled={!editable || !selected}>
            Create draft{selected ? ' with ' + selected.displayName : ''}
          </button>
        </form>
      )}

      <section className="hosting-card" aria-busy={inboxLoading}>
        <div className="hosting-card-header">
          <h2 className="hosting-section-title">{role === 'host' ? 'My requests' : 'Enquiry inbox'}</h2>
          <button
            type="button"
            className="hosting-btn"
            disabled={busy || retryable}
            onClick={() => void controller.browseInbox()}
          >
            <RefreshCw size={16} aria-hidden="true" />
            <span>Refresh {role === 'host' ? 'requests' : 'enquiries'}</span>
          </button>
        </div>

        {inboxLoading && !inbox && (
          <p className="hosting-status-note" role="status">
            Loading {role === 'host' ? 'requests' : 'enquiries'}…
          </p>
        )}

        {inbox &&
          (!inbox.items.length ? (
            <p className="hosting-copy">No requests to show.</p>
          ) : (
            <div className="hosting-inbox-list" role="list">
              {inbox.items.map((item) => {
                const isSelected = request?.id === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`hosting-inbox-row${isSelected ? ' hosting-inbox-row--selected' : ''}`}
                    disabled={busy || retryable}
                    onClick={() => void controller.readRequest(item.id)}
                  >
                    <span className="hosting-inbox-meta">
                      <span className="hosting-inbox-title">
                        {item.city} · {item.guests} guests
                      </span>
                      <span className="hosting-inbox-date">{item.eventDate}</span>
                    </span>
                    <span className={`hosting-status-pill ${statusToneClass(item.status)}`}>
                      {hostingStatusLabel[item.status]}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}

        {inbox?.nextCursor && (
          <button
            type="button"
            className="hosting-btn hosting-btn--full"
            disabled={busy || retryable}
            onClick={() => void controller.browseInbox(inbox.nextCursor ?? undefined)}
          >
            More requests
          </button>
        )}

        {(request || (request && role === 'host')) && (
          <div className="hosting-actions-row">
            {request && (
              <button
                type="button"
                className="hosting-btn"
                disabled={busy || retryable}
                onClick={() => void controller.readRequest(request.id)}
              >
                Refresh open request
              </button>
            )}
            {request && role === 'host' && (
              <button
                type="button"
                className="hosting-btn"
                disabled={busy || retryable}
                onClick={() => controller.clearRequest()}
              >
                Plan another gathering
              </button>
            )}
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="hosting-alert">
          {error}
        </p>
      )}
      {retryable && (
        <button
          type="button"
          className="hosting-btn hosting-btn--primary hosting-btn--full"
          disabled={busy}
          onClick={() => void controller.retryPending()}
        >
          Retry the same action
        </button>
      )}
      {refreshNeeded && (
        <p role="status" className="hosting-status-note">
          Refresh the request before making another change.
        </p>
      )}
      {busy && !inboxLoading && (
        <p role="status" className="hosting-status-note">
          Working…
        </p>
      )}

      {request && (
        <article className="hosting-card">
          <div className="hosting-detail-header">
            <div>
              <h2 className="hosting-section-title">
                {request.city} · {request.guests} guests
              </h2>
              <p className="hosting-subtitle">
                {request.eventDate} ·{' '}
                {request.service === 'dropoff' ? 'Chef-prepared delivery' : 'Cook at event'}
              </p>
            </div>
            <span className={`hosting-status-pill ${statusToneClass(request.status)}`}>
              Status: {hostingStatusLabel[request.status]}
            </span>
          </div>

          <HostingProgressTimeline request={request} />

          {available.includes('submit') && (
            <button
              type="button"
              className="hosting-btn hosting-btn--primary hosting-btn--full"
              disabled={!editable}
              onClick={() => void controller.act({ type: 'submit' })}
            >
              Send request to cook
            </button>
          )}

          {quote && (
            <div className="hosting-subcard">
              <h3 className="hosting-section-title">Quote {quote.revision}</h3>
              <p className="hosting-copy">{quote.inclusions}</p>
              <dl className="hosting-quote-dl">
                <dt>Food and service</dt>
                <dd>{formatHostingUsd(quote.subtotalCents)}</dd>
                <dt>Fees</dt>
                <dd>{formatHostingUsd(quote.feesCents)}</dd>
                <dt>Tax</dt>
                <dd>{formatHostingUsd(quote.taxCents)}</dd>
                <dt>Total</dt>
                <dd>
                  <strong>{formatHostingUsd(quote.totalCents)}</strong>
                </dd>
              </dl>
              <p className="hosting-copy">Expires: {new Date(quote.expiresAt).toLocaleString()}</p>
              <p className="hosting-copy">Cancellation terms: {quote.cancellationTerms}</p>
              {role === 'host' && request.status === 'quoted' && (
                <button
                  type="button"
                  className="hosting-btn hosting-btn--primary hosting-btn--full"
                  disabled={!editable || !available.includes('accept')}
                  onClick={() => void controller.act({ type: 'accept', quoteRevision: quote.revision })}
                >
                  Accept quote · {formatHostingUsd(quote.totalCents)}
                </button>
              )}
            </div>
          )}

          {available.includes('quote') && (
            <form
              className="hosting-subcard"
              onSubmit={(e) => {
                e.preventDefault();
                issueQuote();
              }}
            >
              <h3 className="hosting-section-title">
                {request.status === 'quoted' ? 'Revise quote' : 'Prepare quote'}
              </h3>
              <label className="hosting-field">
                Food and service (USD)
                <input
                  required
                  inputMode="decimal"
                  className="hosting-control"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
              <label className="hosting-field">
                What is included
                <textarea
                  required
                  rows={3}
                  className="hosting-control"
                  value={inclusions}
                  onChange={(e) => setInclusions(e.target.value)}
                />
              </label>
              <label className="hosting-field">
                Cancellation terms
                <textarea
                  required
                  rows={2}
                  className="hosting-control"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                />
              </label>
              <p className="hosting-copy">Quote expires in 24 hours. The server calculates fees and tax.</p>
              <button className="hosting-btn hosting-btn--primary hosting-btn--full" disabled={!editable}>
                Send quote
              </button>
            </form>
          )}

          {request.status === 'accepted' && renderQualificationService?.(request)}

          {dangerAction && (
            <div className="hosting-danger-zone">
              {activePendingDanger === dangerAction ? (
                <div
                  className="hosting-danger-confirm"
                  role="region"
                  aria-label={dangerAction === 'decline' ? 'Confirm declining enquiry' : 'Confirm cancelling request'}
                >
                  <p className="hosting-danger-message">
                    {dangerAction === 'decline'
                      ? 'Declining ends this enquiry permanently. You cannot reopen it.'
                      : 'Cancelling ends this request permanently. You cannot reopen it.'}
                  </p>
                  <div className="hosting-actions-row">
                    <button
                      type="button"
                      className="hosting-btn hosting-btn--danger"
                      disabled={!editable}
                      onClick={() => confirmDanger(dangerAction)}
                    >
                      {dangerAction === 'decline' ? 'Confirm decline' : 'Confirm cancel'}
                    </button>
                    <button
                      type="button"
                      className="hosting-btn"
                      onClick={() => setPendingDanger(null)}
                    >
                      Keep open
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="hosting-btn hosting-btn--danger-outline"
                  disabled={!editable}
                  onClick={() => {
                    if (dangerScope) setPendingDanger({ action: dangerAction, scope: dangerScope });
                  }}
                >
                  {dangerAction === 'decline' ? 'Decline request' : 'Cancel request'}
                </button>
              )}
            </div>
          )}
        </article>
      )}
    </section>
  );
}

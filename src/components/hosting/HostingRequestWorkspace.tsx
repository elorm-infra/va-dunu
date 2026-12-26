import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import {
  createHostingWorkspaceController,
  designFoundations,
  formatHostingUsd,
  hostingStatusLabel,
  hostingTimeline,
  type HostingClient,
  type HostingDisplayStep,
  type HostingQuote,
  type HostingRequest,
  type HostingRequestStatus,
} from '@va-dunu/core';
import { ModalDialog } from '../ModalDialog';
import { Button } from '../ui/Button';
import { StatusNotice } from '../ui/StatusNotice';
import { useStatusAnnouncer } from '../../utils/useStatusAnnouncer';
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
  if (status === 'submitted') return 'hosting-ws-status-pill--submitted';
  if (status === 'accepted') return 'hosting-ws-status-pill--accepted';
  if (status === 'declined' || status === 'cancelled' || status === 'expired') {
    return 'hosting-ws-status-pill--stopped';
  }
  return 'hosting-ws-status-pill--neutral';
}

function HostingProgressTimeline({ request }: { request: HostingRequest }) {
  const steps = hostingTimeline(request);
  const compact = steps.length !== 4;
  return (
    <ol
      className={`hosting-ws-timeline${compact ? ' hosting-ws-timeline--compact' : ''}`}
      aria-label="Request progress"
    >
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <li
            key={step.id}
            className="hosting-ws-timeline-step"
            aria-current={step.state === 'current' ? 'step' : undefined}
          >
            <div className="hosting-ws-timeline-track">
              <span
                className={`hosting-ws-timeline-node hosting-ws-timeline-node--${step.state}`}
                aria-hidden="true"
              >
                {step.state === 'complete' ? (
                  <Check size={designFoundations.icon.size.sm} strokeWidth={designFoundations.icon.stroke.emphasis} />
                ) : step.state === 'stopped' ? (
                  <X size={designFoundations.icon.size.sm} strokeWidth={designFoundations.icon.stroke.emphasis} />
                ) : (
                  <span
                    className={`hosting-ws-timeline-dot${step.state === 'upcoming' ? ' hosting-ws-timeline-dot--upcoming' : ''}`}
                  />
                )}
              </span>
              {!isLast && (
                <span
                  className={`hosting-ws-timeline-connector${step.state === 'complete' ? ' hosting-ws-timeline-connector--complete' : ''}`}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="hosting-ws-timeline-text">
              <p className={`hosting-ws-timeline-title hosting-ws-timeline-title--${step.state}`}>
                {step.title}
              </p>
              <p className={`hosting-ws-timeline-state hosting-ws-timeline-state--${step.state}`}>
                {TIMELINE_STATE_LABEL[step.state]}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function HostingQuoteForm({
  isRevision,
  initialQuote,
  editable,
  loading,
  onSubmit,
}: {
  isRevision: boolean;
  initialQuote: HostingQuote | undefined;
  editable: boolean;
  loading: boolean;
  onSubmit: (values: { price: string; inclusions: string; cancellationTerms: string }) => void;
}) {
  const [price, setPrice] = useState(() =>
    initialQuote ? (initialQuote.subtotalCents / 100).toFixed(2) : '',
  );
  const [inclusions, setInclusions] = useState(() => initialQuote?.inclusions ?? '');
  const [terms, setTerms] = useState(() => initialQuote?.cancellationTerms ?? '');

  return (
    <form
      className="hosting-ws-subcard"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ price, inclusions, cancellationTerms: terms });
      }}
    >
      <h3 className="hosting-ws-section-title">{isRevision ? 'Revise quote' : 'Prepare quote'}</h3>
      <label className="hosting-ws-field">
        Food and service (USD)
        <input
          required
          inputMode="decimal"
          placeholder="0.00"
          className="hosting-ws-control"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      <label className="hosting-ws-field">
        What is included
        <textarea
          required
          rows={3}
          className="hosting-ws-control"
          value={inclusions}
          onChange={(e) => setInclusions(e.target.value)}
        />
      </label>
      <label className="hosting-ws-field">
        Cancellation terms
        <textarea
          required
          rows={2}
          className="hosting-ws-control"
          value={terms}
          onChange={(e) => setTerms(e.target.value)}
        />
      </label>
      <p className="hosting-ws-copy">
        Quote expires in 24 hours. Fees and tax are added automatically when you send this quote.
      </p>
      <Button type="submit" variant="primary" fullWidth loading={loading} disabled={!editable}>
        Send quote
      </Button>
    </form>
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
    availableActions: available,
  } = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  const [city, setCity] = useState('Washington DC');
  const [guests, setGuests] = useState(24);
  const [date, setDate] = useState('');
  const [service, setService] = useState<'dropoff' | 'livefire'>('dropoff');
  const [pendingDanger, setPendingDanger] = useState<{ action: DangerAction; scope: string } | null>(null);
  const { announce } = useStatusAnnouncer();
  const keepOpenRef = useRef<HTMLButtonElement>(null);
  const prevInboxLoadingRef = useRef(false);
  const prevRefreshNeededRef = useRef(false);
  const prevWorkingRef = useRef(false);
  const dangerDialogId = useId();
  const dangerTitleId = useId();
  const dangerDescId = useId();
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  useEffect(() => {
    if (!controller.getSnapshot().retryable) {
      void controller.browseInbox();
    }
  }, [controller]);

  const showInboxLoading = inboxLoading && !inbox;
  const showWorking = busy && !inboxLoading;
  const inboxLoadingMessage = role === 'host' ? 'Loading requests…' : 'Loading enquiries…';
  const refreshNeededMessage = 'Refresh the request before making another change.';
  const workingMessage = 'Working…';

  useEffect(() => {
    if (showInboxLoading && !prevInboxLoadingRef.current) {
      announce(inboxLoadingMessage);
    }
    prevInboxLoadingRef.current = showInboxLoading;
  }, [announce, inboxLoadingMessage, showInboxLoading]);

  useEffect(() => {
    if (refreshNeeded && !prevRefreshNeededRef.current) {
      announce(refreshNeededMessage);
    }
    prevRefreshNeededRef.current = refreshNeeded;
  }, [announce, refreshNeeded]);

  useEffect(() => {
    if (showWorking && !prevWorkingRef.current) {
      announce(workingMessage);
    }
    prevWorkingRef.current = showWorking;
  }, [announce, showWorking]);

  const dangerAction: DangerAction | null = available.includes('decline')
    ? 'decline'
    : available.includes('cancel')
      ? 'cancel'
      : null;
  const dangerScope = request && !retryable && !refreshNeeded ? `${request.id}:${request.version}` : null;
  const activePendingDanger =
    pendingDanger && dangerScope && pendingDanger.scope === dangerScope ? pendingDanger.action : null;
  const dangerDialogOpen = Boolean(dangerAction && activePendingDanger === dangerAction);

  function closeDangerDialog() {
    setPendingDanger(null);
  }

  function runTracked(name: string, task: Promise<unknown>) {
    setPendingAction(name);
    void task.finally(() => {
      setPendingAction((current) => (current === name ? null : current));
    });
  }

  function create() {
    if (!editable || !selected) return;
    runTracked(
      'create',
      controller.createRequest({ cookId: selected.id, city, guests, eventDate: date, service }),
    );
  }

  function issueQuote(values: { price: string; inclusions: string; cancellationTerms: string }) {
    runTracked(
      'quote',
      controller.issueQuote({
        ...values,
        invalidMessage: 'Enter a positive price, inclusions and cancellation terms.',
      }),
    );
  }

  function confirmDanger(action: DangerAction) {
    const scope = dangerScope;
    runTracked(
      'danger',
      controller.act({ type: action }).finally(() => {
        setPendingDanger((current) => (current && scope && current.scope === scope ? null : current));
      }),
    );
  }

  return (
    <section className="hosting-ws-workspace">
      <header className="hosting-ws-card">
        <div>
          <p className="hosting-ws-kicker">{role === 'host' ? 'HOSTING' : 'CHEF STUDIO'}</p>
          <h1 className="hosting-ws-heading" tabIndex={-1}>{role === 'host' ? 'Your gathering' : 'Your enquiries'}</h1>
          <p className="hosting-ws-subtitle">Plan and agree a quote. No payment or booking is made here.</p>
        </div>
      </header>

      {role === 'host' && !request && (
        <form
          className="hosting-ws-card"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <h2 className="hosting-ws-section-title">Create a request</h2>
          <label className="hosting-ws-field">
            City
            <input
              required
              className="hosting-ws-control"
              value={city}
              disabled={busy || retryable}
              onChange={(e) => {
                setCity(e.target.value);
                controller.resetDirectory();
              }}
            />
          </label>
          <label className="hosting-ws-field">
            Guests
            <input
              required
              type="number"
              min={1}
              max={500}
              className="hosting-ws-control"
              value={guests}
              disabled={busy || retryable}
              onChange={(e) => {
                setGuests(Number(e.target.value));
                controller.resetDirectory();
              }}
            />
          </label>
          <label className="hosting-ws-field">
            Event date
            <input
              required
              type="date"
              className="hosting-ws-control"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="hosting-ws-field">
            Service
            <select
              className="hosting-ws-control"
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
          <Button
            variant="primary"
            fullWidth
            loading={busy && pendingAction === 'directory'}
            disabled={busy || retryable}
            onClick={() => runTracked('directory', controller.browseDirectory({ city, guests, service }))}
          >
            Find eligible cooks
          </Button>
          {directory && (
            <div className="hosting-ws-subcard">
              <h3 className="hosting-ws-section-title">Available profiles</h3>
              <p className="hosting-ws-copy">
                Matching service and capacity, not a guarantee of availability on your date.
              </p>
              {!directory.items.length && <p className="hosting-ws-copy">No matching profiles yet.</p>}
              {directory.items.map((b) => (
                <button
                  type="button"
                  key={b.id}
                  aria-pressed={selected?.id === b.id}
                  className={`hosting-ws-directory-row${selected?.id === b.id ? ' hosting-ws-directory-row--selected' : ''}`}
                  disabled={busy || retryable}
                  onClick={() => controller.selectBusiness(b)}
                >
                  <strong>{b.displayName}</strong>
                  <span className="hosting-ws-inbox-date">
                    {b.city} · Up to {b.capacity} guests
                  </span>
                </button>
              ))}
              {directory.nextCursor && (
                <Button
                  variant="secondary"
                  fullWidth
                  loading={busy && pendingAction === 'moreCooks'}
                  disabled={busy || retryable}
                  onClick={() =>
                    runTracked(
                      'moreCooks',
                      controller.browseDirectory({ city, guests, service }, directory.nextCursor ?? undefined),
                    )
                  }
                >
                  More cooks
                </Button>
              )}
            </div>
          )}
          <Button
            type="submit"
            variant="primary"
            fullWidth
            loading={busy && pendingAction === 'create'}
            disabled={!editable || !selected}
          >
            Create draft{selected ? ' with ' + selected.displayName : ''}
          </Button>
        </form>
      )}

      <section className="hosting-ws-card" aria-busy={inboxLoading}>
        <div className="hosting-ws-card-header">
          <h2 className="hosting-ws-section-title">{role === 'host' ? 'My requests' : 'Enquiry inbox'}</h2>
          <Button
            variant="secondary"
            loading={inboxLoading}
            disabled={busy}
            onClick={() => void controller.browseInbox()}
          >
            <RefreshCw size={designFoundations.icon.size.md} aria-hidden="true" />
            <span>Refresh {role === 'host' ? 'requests' : 'enquiries'}</span>
          </Button>
        </div>

        {showInboxLoading && (
          <StatusNotice tone="neutral" role="none">
            {inboxLoadingMessage}
          </StatusNotice>
        )}

        {inbox &&
          (!inbox.items.length ? (
            <p className="hosting-ws-copy">No requests to show.</p>
          ) : (
            <ul className="hosting-ws-inbox-list">
              {inbox.items.map((item) => {
                const isSelected = request?.id === item.id;
                return (
                  <li key={item.id} className="hosting-ws-inbox-item">
                    <button
                      type="button"
                      aria-current={isSelected ? 'true' : undefined}
                      className={`hosting-ws-inbox-row${isSelected ? ' hosting-ws-inbox-row--selected' : ''}`}
                      disabled={busy}
                      onClick={() => void controller.readRequest(item.id)}
                    >
                      <span className="hosting-ws-inbox-meta">
                        <span className="hosting-ws-inbox-title">
                          {item.city} · {item.guests} guests
                        </span>
                        <span className="hosting-ws-inbox-date">{item.eventDate}</span>
                      </span>
                      <span className={`hosting-ws-status-pill ${statusToneClass(item.status)}`}>
                        {hostingStatusLabel[item.status]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ))}

        {inbox?.nextCursor && (
          <Button
            variant="secondary"
            fullWidth
            loading={busy && pendingAction === 'moreRequests'}
            disabled={busy}
            onClick={() => runTracked('moreRequests', controller.browseInbox(inbox.nextCursor ?? undefined))}
          >
            More requests
          </Button>
        )}

        {(request || (request && role === 'host')) && (
          <div className="hosting-ws-actions-row">
            {request && (
              <Button
                variant="secondary"
                loading={busy && pendingAction === 'read'}
                disabled={busy}
                onClick={() => runTracked('read', controller.readRequest(request.id))}
              >
                Refresh open request
              </Button>
            )}
            {request && role === 'host' && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => controller.clearRequest()}
              >
                Plan another gathering
              </Button>
            )}
          </div>
        )}
      </section>

      {error && !retryable && (
        <p role="alert" className="hosting-ws-alert">
          {error}
        </p>
      )}
      {retryable && (
        <section role="status" aria-live="polite" className="hosting-ws-recovery">
          <div className="hosting-ws-recovery-text">
            <h3 className="hosting-ws-section-title">We could not confirm your last action</h3>
            <p className="hosting-ws-copy">
              {error || 'The connection was interrupted. You can retry the same action or check the latest status first.'}
            </p>
          </div>
          <div className="hosting-ws-actions-row">
            <Button
              variant="primary"
              loading={busy && pendingAction === 'retry'}
              disabled={busy}
              onClick={() => runTracked('retry', controller.retryPending())}
            >
              Retry same action
            </Button>
            <Button
              variant="secondary"
              loading={busy && pendingAction === 'checkStatus'}
              disabled={busy}
              onClick={() => runTracked('checkStatus', controller.checkStatus())}
            >
              Check status
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => controller.dismissPending()}
            >
              Dismiss
            </Button>
          </div>
        </section>
      )}
      {refreshNeeded && (
        <StatusNotice tone="warning" role="none">
          {refreshNeededMessage}
        </StatusNotice>
      )}
      {showWorking && (
        <StatusNotice tone="neutral" role="none">
          {workingMessage}
        </StatusNotice>
      )}

      {request && (
        <article className="hosting-ws-card">
          <div className="hosting-ws-detail-header">
            <div>
              <h2
                className="hosting-ws-section-title"
                tabIndex={-1}
                data-hosting-detail-heading="true"
              >
                {request.city} · {request.guests} guests
              </h2>
              <p className="hosting-ws-subtitle">
                {request.eventDate} ·{' '}
                {request.service === 'dropoff' ? 'Chef-prepared delivery' : 'Cook at event'}
              </p>
            </div>
            <span className={`hosting-ws-status-pill ${statusToneClass(request.status)}`}>
              Status: {hostingStatusLabel[request.status]}
            </span>
          </div>

          <HostingProgressTimeline request={request} />

          {available.includes('submit') && (
            <Button
              variant="primary"
              fullWidth
              loading={busy && pendingAction === 'submit'}
              disabled={!editable}
              onClick={() => runTracked('submit', controller.act({ type: 'submit' }))}
            >
              Send request to cook
            </Button>
          )}

          {quote && (
            <div className="hosting-ws-subcard">
              <h3 className="hosting-ws-section-title">Quote {quote.revision}</h3>
              <p className="hosting-ws-copy">{quote.inclusions}</p>
              <dl className="hosting-ws-quote-dl">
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
              <p className="hosting-ws-copy">Expires: {new Date(quote.expiresAt).toLocaleString()}</p>
              <p className="hosting-ws-copy">Cancellation terms: {quote.cancellationTerms}</p>
              {role === 'host' && request.status === 'quoted' && (
                <Button
                  variant="primary"
                  fullWidth
                  loading={busy && pendingAction === 'accept'}
                  disabled={!editable || !available.includes('accept')}
                  onClick={() =>
                    runTracked('accept', controller.act({ type: 'accept', quoteRevision: quote.revision }))
                  }
                >
                  Accept quote · {formatHostingUsd(quote.totalCents)}
                </Button>
              )}
            </div>
          )}

          {available.includes('quote') && (
            <HostingQuoteForm
              key={`${request.id}:${quote?.revision ?? 'none'}`}
              isRevision={request.status === 'quoted'}
              initialQuote={quote}
              editable={editable}
              loading={busy && pendingAction === 'quote'}
              onSubmit={issueQuote}
            />
          )}

          {request.status === 'accepted' && renderQualificationService?.(request)}

          {dangerAction && (
            <div className="hosting-ws-danger-zone">
              <Button
                variant="dangerOutline"
                aria-haspopup="dialog"
                aria-controls={dangerDialogId}
                disabled={!editable}
                onClick={() => {
                  if (dangerScope) setPendingDanger({ action: dangerAction, scope: dangerScope });
                }}
              >
                {dangerAction === 'decline' ? 'Decline request' : 'Cancel request'}
              </Button>
            </div>
          )}
        </article>
      )}

      <ModalDialog
        open={dangerDialogOpen}
        onClose={closeDangerDialog}
        id={dangerDialogId}
        className="hosting-ws-danger-dialog"
        backdrop="scrim"
        aria-labelledby={dangerTitleId}
        aria-describedby={dangerDescId}
        initialFocusRef={keepOpenRef}
        fallbackSelector='[data-hosting-detail-heading="true"], .hosting-ws-heading'
      >
        {activePendingDanger && (
          <div className="hosting-ws-danger-dialog-body">
            <h2 id={dangerTitleId} className="hosting-ws-section-title">
              {activePendingDanger === 'decline' ? 'Decline enquiry?' : 'Cancel request?'}
            </h2>
            <p id={dangerDescId} className="hosting-ws-danger-message">
              {activePendingDanger === 'decline'
                ? 'Declining ends this enquiry permanently. You cannot reopen it.'
                : 'Cancelling ends this request permanently. You cannot reopen it.'}
            </p>
            <div className="hosting-ws-actions-row">
              <Button
                variant="danger"
                loading={busy && pendingAction === 'danger'}
                disabled={!editable}
                onClick={() => confirmDanger(activePendingDanger)}
              >
                {activePendingDanger === 'decline' ? 'Confirm decline' : 'Confirm cancel'}
              </Button>
              <Button
                ref={keepOpenRef}
                variant="secondary"
                disabled={busy}
                onClick={closeDangerDialog}
              >
                Keep open
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </section>
  );
}

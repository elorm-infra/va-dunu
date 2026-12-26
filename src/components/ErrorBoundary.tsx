import { Component, createRef, type ErrorInfo, type ReactNode } from 'react';
import { MainLandmark } from './MainLandmark';
import { ModalDialog } from './ModalDialog';
import { StatusNotice } from './ui/StatusNotice';
import './WebRecovery.css';

export interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: 'root' | 'section' | 'modal';
  resetKey?: string | number | null;
  title?: string;
  message?: string;
  onGoHome?: () => void;
  onClose?: () => void;
  onResetStorage?: () => void;
  onReload?: () => void;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  prevResetKey?: string | number | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  private recoveryActionRef = createRef<HTMLButtonElement>();

  state: ErrorBoundaryState = {
    hasError: false,
    prevResetKey: this.props.resetKey,
  };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: false,
        prevResetKey: props.resetKey,
      };
    }
    return null;
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.props.onError?.(error, errorInfo);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false });
  };

  private handleGoHome = (): void => {
    this.setState({ hasError: false });
    this.props.onGoHome?.();
  };

  private handleClose = (): void => {
    this.setState({ hasError: false });
    this.props.onClose?.();
  };

  private handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  };

  private handleResetStorage = (): void => {
    this.props.onResetStorage?.();
    this.handleReload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const scope = this.props.scope ?? 'section';

    if (scope === 'root') {
      const heading = this.props.title ?? 'Something went wrong';
      const body = this.props.message
        ?? 'We ran into an unexpected problem opening Va Dunu. Reload the page to try again, or reset saved kitchen data if this keeps happening.';
      return (
        <MainLandmark className="page-top-offset recovery-page">
          <div className="container">
            <section className="recovery-card">
              <span className="recovery-kicker">Va Dunu kitchen</span>
              <h1 className="section-heading">{heading}</h1>
              <StatusNotice tone="error" role="alert">
                {body}
              </StatusNotice>
              <div className="recovery-actions">
                <button type="button" className="btn-primary" onClick={this.handleReload}>
                  Reload page
                </button>
                {this.props.onResetStorage && (
                  <button type="button" className="btn-secondary" onClick={this.handleResetStorage}>
                    Reset saved data
                  </button>
                )}
              </div>
            </section>
          </div>
        </MainLandmark>
      );
    }

    if (scope === 'modal') {
      const heading = this.props.title ?? 'This window could not load';
      const body = this.props.message
        ?? 'Your active timers and saved lists are still safe. Try opening this again or return to Va Dunu.';
      const dismissible = Boolean(this.props.onClose);
      return (
        <ModalDialog
          open
          onClose={this.handleClose}
          className="modal-backdrop"
          backdrop="transparent"
          aria-label={heading}
          dismissible={dismissible}
          closeOnBackdropClick={dismissible}
          initialFocusRef={this.recoveryActionRef}
        >
          <section className="recovery-card">
            <span className="recovery-kicker">Va Dunu kitchen</span>
            <h2 className="section-heading">{heading}</h2>
            <StatusNotice tone="error" role="alert">
              {body}
            </StatusNotice>
            <div className="recovery-actions">
              <button
                ref={this.recoveryActionRef}
                type="button"
                className="btn-primary"
                onClick={this.handleRetry}
              >
                Try again
              </button>
              {this.props.onClose && (
                <button type="button" className="btn-secondary" onClick={this.handleClose}>
                  Close
                </button>
              )}
              {this.props.onGoHome && (
                <button type="button" className="btn-secondary" onClick={this.handleGoHome}>
                  Go to Va Dunu home
                </button>
              )}
            </div>
          </section>
        </ModalDialog>
      );
    }

    const heading = this.props.title ?? 'This section could not load';
    const body = this.props.message
      ?? 'Your active timers and saved grocery lists are still safe. Try loading this section again or return to Va Dunu home.';
    return (
      <MainLandmark className="page-top-offset recovery-page">
        <div className="container">
          <section className="recovery-card">
            <span className="recovery-kicker">Va Dunu kitchen</span>
            <h2 className="section-heading">{heading}</h2>
            <StatusNotice tone="error" role="alert">
              {body}
            </StatusNotice>
            <div className="recovery-actions">
              <button type="button" className="btn-primary" onClick={this.handleRetry}>
                Try again
              </button>
              {this.props.onGoHome && (
                <button type="button" className="btn-secondary" onClick={this.handleGoHome}>
                  Go to Va Dunu home
                </button>
              )}
            </div>
          </section>
        </div>
      </MainLandmark>
    );
  }
}

export default ErrorBoundary;

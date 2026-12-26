import type { ReactNode } from 'react';
import './EmptyState.css';

export type EmptyStateHeadingLevel = 'h2' | 'h3' | 'h4';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  variant?: 'secondary' | 'primary';
}

export interface EmptyStateSuggestion {
  label: string;
  onClick: () => void;
}

export interface EmptyStateSuggestions {
  label?: string;
  items: readonly EmptyStateSuggestion[];
}

export interface EmptyStateCardProps {
  variant?: 'card' | 'compact';
  headingLevel: EmptyStateHeadingLevel;
  title: string;
  body?: ReactNode;
  icon?: ReactNode;
  action?: EmptyStateAction;
  suggestions?: EmptyStateSuggestions;
  className?: string;
}

export interface EmptyStateInlineProps {
  variant: 'inline';
  as?: 'p' | 'span';
  children: ReactNode;
  className?: string;
}

export type EmptyStateProps = EmptyStateCardProps | EmptyStateInlineProps;

export function EmptyState(props: EmptyStateProps) {
  if (props.variant === 'inline') {
    const Tag = props.as ?? 'p';
    const inlineClass = ['empty-state-inline', props.className].filter(Boolean).join(' ');
    return <Tag className={inlineClass}>{props.children}</Tag>;
  }

  const {
    variant = 'card',
    headingLevel: HeadingTag,
    title,
    body,
    icon,
    action,
    suggestions,
    className,
  } = props;

  const containerClass = [
    'empty-state',
    variant === 'compact' ? 'empty-state-compact' : 'empty-state-card',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const hasSuggestions = Boolean(suggestions && suggestions.items.length > 0);
  const hasFooter = Boolean(action || hasSuggestions);

  return (
    <div className={containerClass}>
      <div className="empty-state-header">
        {icon && (
          <span className="empty-state-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <HeadingTag className="empty-state-title">{title}</HeadingTag>
      </div>

      {body && <p className="empty-state-body">{body}</p>}

      {hasFooter && (
        <div className="empty-state-actions">
          {action && (
            <button
              type="button"
              className={action.variant === 'primary' ? 'btn-primary empty-state-action' : 'btn-secondary empty-state-action'}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          )}
          {hasSuggestions && suggestions && (
            <div className="empty-state-suggestions">
              {suggestions.label && (
                <span className="empty-state-suggestions-label">{suggestions.label}</span>
              )}
              {suggestions.items.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="empty-state-suggestion"
                  onClick={item.onClick}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

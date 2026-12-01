import React from 'react';

export interface EmptyStateProps {
  /** Why the list is empty. */
  title: string;
  /** The next step. */
  children?: React.ReactNode;
  action?: React.ReactNode;
}

export const EmptyState = ({ title, children, action }: EmptyStateProps) => (
  <div className="ui-empty" role="status">
    <p className="ui-empty-title">{title}</p>
    {Boolean(children) && <p className="ui-empty-text">{children}</p>}
    {Boolean(action) && <div className="ui-empty-action">{action}</div>}
  </div>
);

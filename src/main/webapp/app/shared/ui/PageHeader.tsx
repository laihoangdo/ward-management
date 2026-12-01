import React from 'react';

export interface PageHeaderProps {
  title: string;
  /** Short figure beside the title, e.g. "1.321 hộ". */
  count?: React.ReactNode;
  /** Territory scope control or chip (hamlet picker). */
  scope?: React.ReactNode;
  /** Primary and secondary actions, right-aligned. */
  actions?: React.ReactNode;
  /** 1 on a standalone page, 2 inside the dashboard whose header owns the h1. */
  headingLevel?: 1 | 2;
}

/** One-line page heading: title, count and scope on the left, actions on the right. */
export const PageHeader = ({ title, count, scope, actions, headingLevel = 2 }: PageHeaderProps) => {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <div className="ui-page-header">
      <div className="ui-page-header-main">
        <Heading className="ui-page-title">{title}</Heading>
        {count !== undefined && count !== null && <span className="ui-page-count">{count}</span>}
        {Boolean(scope) && <div className="ui-page-scope">{scope}</div>}
      </div>
      {Boolean(actions) && <div className="ui-page-actions">{actions}</div>}
    </div>
  );
};

import React from 'react';

export interface SectionProps {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}

/** Flat block: small title and actions on one line, content below. */
export const Section = ({ title, actions, children, className, headingLevel = 2 }: SectionProps) => {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  return (
    <section className={`ui-section${className ? ` ${className}` : ''}`}>
      {Boolean(title || actions) && (
        <div className="ui-section-head">
          {Boolean(title) && <Heading className="ui-section-title">{title}</Heading>}
          {Boolean(actions) && <div className="ui-section-actions">{actions}</div>}
        </div>
      )}
      <div className="ui-section-body">{children}</div>
    </section>
  );
};

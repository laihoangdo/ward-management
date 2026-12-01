import React from 'react';

export interface StatusPillProps {
  tone: 'neutral' | 'ok' | 'warning' | 'danger';
  children: React.ReactNode;
}

/** Small status label; colour always comes with text. */
export const StatusPill = ({ tone, children }: StatusPillProps) => <span className={`ui-pill ui-pill--${tone}`}>{children}</span>;

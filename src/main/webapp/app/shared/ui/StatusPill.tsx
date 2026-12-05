import React from 'react';
import { Badge, type Tone } from './primitives/badge';

export interface StatusPillProps {
  tone: Extract<Tone, 'neutral' | 'ok' | 'warning' | 'danger'>;
  children: React.ReactNode;
}

/** Small status label; colour always comes with text. Kept for existing callers; new code uses Badge or StatusBadge. */
export const StatusPill = ({ tone, children }: StatusPillProps) => (
  <Badge tone={tone} className="ui-pill">
    {children}
  </Badge>
);

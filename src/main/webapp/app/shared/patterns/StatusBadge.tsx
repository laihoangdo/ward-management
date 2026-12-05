import React from 'react';
import { Badge } from '../ui/primitives/badge';
import { statusOf } from '../status/registry';

/** Badge for a registered business status; renders nothing for a value the registry does not know. */
export const StatusBadge = ({ kind, value }: { kind: string; value: string }) => {
  const status = statusOf(kind, value);
  return status ? <Badge tone={status.tone}>{status.label}</Badge> : null;
};

import type { AppUser } from '../types';

/** Short wording of the territory an officer is assigned to (hamlets, ward or unit), for the header and scope bar. */
export function formatScopeLabel(user: AppUser): string {
  const hamlets = user.assignedHamlets ?? [];
  const ward = user.assignedWard?.trim();
  const unit = user.unit?.trim();
  if (hamlets.length === 1) return hamlets[0];
  if (hamlets.length > 1 && hamlets.length <= 3) return hamlets.join(', ');
  if (hamlets.length > 3) return ward ? `${ward} (${hamlets.length} ấp)` : `${hamlets.length} ấp được giao`;
  return ward || unit || '';
}

export function formatAssignedTerritory(user: AppUser): string {
  const hamlets = (user.assignedHamlets ?? []).map(h => h.trim()).filter(Boolean);
  const ward = user.assignedWard?.trim() ?? '';
  if (hamlets.length === 0) return ward;
  if (hamlets.length > 3) return ward ? `${ward} (${hamlets.length} ấp)` : `${hamlets.length} ấp được giao`;
  const parts = [...hamlets];
  if (ward) {
    const normalizedWard = ward.normalize('NFC').toLowerCase();
    const alreadyIncludesWard = hamlets.some(h => h.normalize('NFC').toLowerCase().includes(normalizedWard));
    if (!alreadyIncludesWard) parts.push(ward);
  }
  return parts.join(', ');
}

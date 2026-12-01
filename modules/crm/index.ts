export type Stage = 'discovered' | 'contacted' | 'interested' | 'proposal' | 'closed' | 'lost' | 'archived' | 'opted_out';

export interface Lead { id: string; orgId: string; businessId: string; stage: Stage; ownerId?: string; }

export function canTransition(from: Stage, to: Stage): boolean {
  const order: Stage[] = ['discovered','contacted','interested','proposal','closed'];
  if (to === 'lost' || to === 'archived' || to === 'opted_out') return true;
  const fi = order.indexOf(from); const ti = order.indexOf(to);
  if (fi === -1 || ti === -1) return false;
  return ti >= fi;
}

export function activeOpportunityKey(orgId: string, businessId: string, offer: string): string {
  return `${orgId}:${businessId}:${offer}`;
}

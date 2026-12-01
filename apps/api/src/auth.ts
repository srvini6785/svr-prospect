import { z } from 'zod';

export const Role = z.enum(['super_admin','owner','admin','sales_manager','operator','analyst','viewer']);
export type Role = z.infer<typeof Role>;

export interface AuthContext {
  userId: string;
  orgId: string;
  role: Role;
}

export function requireRole(ctx: AuthContext, allowed: Role[]) {
  if (!allowed.includes(ctx.role)) throw new Error('FORBIDDEN');
}

export function orgFromSession(sessionOrgId: string | null): string {
  if (!sessionOrgId) throw new Error('NO_ORG');
  return sessionOrgId;
}

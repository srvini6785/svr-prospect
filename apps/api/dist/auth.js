import { z } from 'zod';
export const Role = z.enum(['super_admin', 'owner', 'admin', 'sales_manager', 'operator', 'analyst', 'viewer']);
export function requireRole(ctx, allowed) {
    if (!allowed.includes(ctx.role))
        throw new Error('FORBIDDEN');
}
export function orgFromSession(sessionOrgId) {
    if (!sessionOrgId)
        throw new Error('NO_ORG');
    return sessionOrgId;
}

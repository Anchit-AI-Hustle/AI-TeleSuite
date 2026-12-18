import type { AuthRole } from './users';

export type AppRole = AuthRole;

const ALLOWED_ROLES: Record<AppRole, AppRole[]> = {
  admin: ['admin'],
  manager: ['admin', 'manager'],
  agent: ['admin', 'manager', 'agent'],
  qa: ['admin', 'manager', 'qa'],
  readonly: ['admin', 'manager', 'agent', 'qa', 'readonly'],
};

export function roleCanAccess(role: AppRole, minimumRole: AppRole): boolean {
  return ALLOWED_ROLES[minimumRole].includes(role);
}

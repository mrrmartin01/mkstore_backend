import { Role } from '@prisma/client';

export const STAFF_ROLES: Role[] = [Role.ADMIN, Role.SALES_MANAGER, Role.CASHIER];
export const CATALOGUE_WRITE_ROLES: Role[] = [Role.ADMIN, Role.SALES_MANAGER];
export const ORDER_MANAGE_ROLES: Role[] = [Role.ADMIN, Role.SALES_MANAGER, Role.CASHIER];
export const REPORT_ROLES: Role[] = [Role.ADMIN, Role.SALES_MANAGER];
export const REFUND_ROLES: Role[] = [Role.ADMIN, Role.SALES_MANAGER];

function asRole(role: Role | string): Role {
  return role as Role;
}

export function isStaff(role: Role | string): boolean {
  return STAFF_ROLES.includes(asRole(role));
}

export function canManageCatalogue(role: Role | string): boolean {
  return CATALOGUE_WRITE_ROLES.includes(asRole(role));
}

export function canManageOrders(role: Role | string): boolean {
  return ORDER_MANAGE_ROLES.includes(asRole(role));
}

export function canViewReports(role: Role | string): boolean {
  return REPORT_ROLES.includes(asRole(role));
}

export function canAdministerUsers(role: Role | string): boolean {
  return asRole(role) === Role.ADMIN;
}

export function canRecordRefund(role: Role | string): boolean {
  return REFUND_ROLES.includes(asRole(role));
}

import { ForbiddenException } from '@nestjs/common';
import { RolUsuario } from '../generated/prisma/enums';

export type PermissionKey =
  | 'USERS_MANAGE'
  | 'PATIENTS_READ'
  | 'PATIENTS_MANAGE'
  | 'CLINICAL_READ'
  | 'CLINICAL_WRITE'
  | 'FORMULATIONS_READ'
  | 'FORMULATIONS_WRITE'
  | 'INVENTORY_READ'
  | 'INVENTORY_MANAGE'
  | 'DISPENSATION_READ'
  | 'DISPENSATION_WRITE'
  | 'REPORTS_READ';

export type AuthorizationActor = {
  activo: boolean;
  rol: RolUsuario;
  roles?: { rol: RolUsuario }[];
  permisos?: { permiso: string; permitido: boolean }[];
  servicioId?: number | null;
  servicio?: { activo: boolean } | null;
};

// A personal permission can only restrict a permission inherited from a role.
// It can never turn an unauthorized professional act into an authorized one.
export function effectiveRoles(actor: AuthorizationActor): RolUsuario[] {
  return [
    ...new Set([actor.rol, ...(actor.roles ?? []).map((item) => item.rol)]),
  ];
}

export function hasAuthorizedRole(
  actor: AuthorizationActor,
  allowedRoles: readonly RolUsuario[],
  permission?: PermissionKey,
) {
  if (!actor.activo) return false;
  const inherited = effectiveRoles(actor).some((role) =>
    allowedRoles.includes(role),
  );
  if (!inherited) return false;
  return (
    !permission ||
    !actor.permisos?.some(
      (item) => item.permiso === permission && !item.permitido,
    )
  );
}

export function requireAuthorizedRole(
  actor: AuthorizationActor,
  allowedRoles: readonly RolUsuario[],
  permission?: PermissionKey,
) {
  if (!hasAuthorizedRole(actor, allowedRoles, permission)) {
    throw new ForbiddenException('No tienes autorización para esta operación');
  }
}

export const PERMISSION_MODULES: Record<string, readonly PermissionKey[]> = {
  Usuarios: ['USERS_MANAGE'],
  Pacientes: ['PATIENTS_READ', 'PATIENTS_MANAGE'],
  'Atención clínica': ['CLINICAL_READ', 'CLINICAL_WRITE'],
  Formulación: ['FORMULATIONS_READ', 'FORMULATIONS_WRITE'],
  Inventario: ['INVENTORY_READ', 'INVENTORY_MANAGE'],
  Dispensación: ['DISPENSATION_READ', 'DISPENSATION_WRITE'],
  Reportes: ['REPORTS_READ'],
};

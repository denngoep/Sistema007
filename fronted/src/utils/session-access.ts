import type { PermissionKey, UserRole } from "../services/users.service";

type RoleEntry = UserRole | { rol?: UserRole | null } | null | undefined;

export type SessionAccessUser = {
  activo?: boolean;
  rol?: UserRole | null;
  roles?: RoleEntry[] | null;
  permisos?: { permiso: PermissionKey; permitido: boolean }[] | null;
};

/**
 * Normaliza la sesión devuelta por autenticación y la estructura utilizada por
 * administración de usuarios. La API puede representar los roles como códigos
 * o como objetos { rol }; la interfaz no debe depender del rol principal.
 */
export function sessionEffectiveRoles(user: SessionAccessUser | null | undefined): UserRole[] {
  const roles: UserRole[] = [];

  if (user?.rol) roles.push(user.rol);

  for (const entry of user?.roles ?? []) {
    const role = typeof entry === "string" ? entry : entry?.rol;
    if (role) roles.push(role);
  }

  return Array.from(new Set(roles));
}

export function hasSessionRole(
  user: SessionAccessUser | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  return sessionEffectiveRoles(user).some((role) => allowedRoles.includes(role));
}

/**
 * Las excepciones individuales solo restringen. El backend continúa siendo la
 * fuente de autorización para cualquier operación sensible.
 */
export function isSessionPermissionRestricted(
  user: SessionAccessUser | null | undefined,
  permission: PermissionKey,
): boolean {
  return (user?.permisos ?? []).some(
    (item) => item.permiso === permission && item.permitido === false,
  );
}

export function readSessionAccessUser(): SessionAccessUser | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem("user") || "null");
    return parsed && typeof parsed === "object" ? (parsed as SessionAccessUser) : null;
  } catch {
    return null;
  }
}

import {
  hasSessionRole,
  isSessionPermissionRestricted,
  type SessionAccessUser,
} from "../utils/session-access";

// UI gating only. The backend always checks current roles, restrictions and JWT.
export function canRegisterClinicalAttention(storedUser: string | null): boolean {
  try {
    const user = JSON.parse(storedUser ?? "null") as SessionAccessUser | null;
    return Boolean(
      user?.activo === true &&
        hasSessionRole(user, ["MEDICO"]) &&
        !isSessionPermissionRestricted(user, "CLINICAL_WRITE"),
    );
  } catch {
    return false;
  }
}

import { useEffect, useState, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import type { UserRole } from "../services/users.service";
import { getUserPermissions, USER_ROLES } from "../services/users.service";
import { isAdminSupervisionEnabled } from "./admin-supervision";
import { sessionEffectiveRoles, type SessionAccessUser } from "../utils/session-access";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  supervisionFallback?: ReactNode;
  allowPasswordChange?: boolean;
}

interface SessionUser extends SessionAccessUser {
  id: number;
  nombre: string;
  email: string;
  activo: boolean;
  debeCambiarPassword?: boolean;
}

function ProtectedRoute({ children, allowedRoles, supervisionFallback, allowPasswordChange = false }: ProtectedRouteProps) {
  const token = localStorage.getItem("token");
  const storedUser = localStorage.getItem("user");

  if (!token || !storedUser) {
    return <Navigate to="/login" replace />;
  }

  let user: SessionUser;

  try {
    user = JSON.parse(storedUser) as SessionUser;
  } catch {
    return <Navigate to="/login" replace />;
  }

  const effectiveRoles = sessionEffectiveRoles(user);
  if (
    !user ||
    user.activo !== true ||
    effectiveRoles.length === 0 ||
    !effectiveRoles.every((role) => USER_ROLES.includes(role))
  ) {
    return <Navigate to="/login" replace />;
  }
  if (user.debeCambiarPassword === true && !allowPasswordChange) return <Navigate to="/change-password" replace />;

  if (allowedRoles && !effectiveRoles.some((role) => role && allowedRoles.includes(role))) {
    return <FunctionalTestRouteGate user={user} supervisionFallback={supervisionFallback}>{children}</FunctionalTestRouteGate>;
  }

  return <>{children}</>;
}

function FunctionalTestRouteGate({ children, user, supervisionFallback }: { children: ReactNode; user: SessionUser; supervisionFallback?: ReactNode }) {
  const [verified, setVerified] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    getUserPermissions()
      .then((permissions) => { if (active) setVerified(permissions.functionalTestAccess === true); })
      .catch(() => { if (active) setVerified(false); });
    return () => { active = false; };
  }, []);

  if (verified === null) return <p>Verificando autorizaciÃ³n...</p>;
  if (verified) return <>{children}</>;
  if (supervisionFallback && isAdminSupervisionEnabled(user)) return <>{supervisionFallback}</>;
  return <Navigate to="/dashboard" replace />;
}

export default ProtectedRoute;

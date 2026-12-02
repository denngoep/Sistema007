import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  FileText,
  Package,
  Pill,
  Stethoscope,
  Users,
  ShieldCheck,
  ShieldAlert,
  LayoutGrid,
  Building2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import type {
  UserRole,
  PermissionKey,
  UserManagementPermissions,
} from "../services/users.service";

import { subscribeUserPermissions } from "../services/users.service";
import { isAdminSupervisionEnabled } from "../components/admin-supervision";
import {
  isSessionPermissionRestricted,
  sessionEffectiveRoles,
} from "../utils/session-access";

import "../styles/Dashboard.css";
import "../styles/DashboardPanel.css";

type SessionUser = {
  nombre?: string;
  rol?: UserRole;
  roles?: UserRole[] | { rol: UserRole }[];
  permisos?: {
    permiso: PermissionKey;
    permitido: boolean;
  }[];
};

type DashboardCard = {
  label: string;
  description: string;
  category: string;
  path: string;
  show: boolean;
  icon: LucideIcon;
  color: string;
};

const pharmacy: UserRole[] = [
  "REGENTE_FARMACIA",
  "QUIMICO_FARMACEUTICO",
  "AUXILIAR_FARMACIA",
];

const inventory: UserRole[] = ["ADMINISTRADOR", ...pharmacy];

const roleLabels: Record<UserRole, string> = {
  ADMINISTRADOR: "Administrador general",
  MEDICO: "Médico",
  ENFERMERO: "Enfermero",
  AUXILIAR_ENFERMERIA: "Auxiliar de enfermería",
  RECEPCION_ADMISIONES: "Recepción y admisiones",
  REGENTE_FARMACIA: "Regente de farmacia",
  AUXILIAR_FARMACIA: "Auxiliar de farmacia",
  QUIMICO_FARMACEUTICO: "Químico farmacéutico",
};

function readSessionUser(): SessionUser {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}") as SessionUser;
  } catch {
    return {};
  }
}

export default function Dashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [user, setUser] = useState<SessionUser>(readSessionUser);

  const [permissions, setPermissions] =
    useState<UserManagementPermissions | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [today, setToday] = useState(new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setToday(new Date());
    }, 60000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(
    () =>
      subscribeUserPermissions(
        (value) => {
          setUser(readSessionUser());
          setPermissions(value);
          setLoading(false);
          setError(false);
        },
        () => {
          setPermissions(null);
          setLoading(false);
          setError(true);
        },
      ),
    [],
  );

  const effectiveRoles = useMemo(() => sessionEffectiveRoles(user), [user]);

  const restrictions = useMemo(
    () =>
      new Set(
        (user.permisos ?? [])
          .filter((item) => isSessionPermissionRestricted(user, item.permiso))
          .map((item) => item.permiso),
      ),
    [user],
  );

  const functionalTestAccess = permissions?.functionalTestAccess === true;

  const supervision = !functionalTestAccess && isAdminSupervisionEnabled(user);

  const isAdmin = permissions?.isAdmin === true;

  const roleName = isAdmin
    ? "Administrador general"
    : user.rol
      ? roleLabels[user.rol]
      : "Usuario institucional";

  const serviceName =
    permissions?.servicio?.nombre ??
    (isAdmin ? "Administración institucional" : "Sin servicio asignado");

  const firstName = user.nombre?.trim().split(/\s+/)[0] || "Usuario";

  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "America/Bogota",
    }).format(today),
  );

  const greeting =
    hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  const formattedDate = new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(today);

  const cards = useMemo<DashboardCard[]>(() => {
    if (!permissions) return [];

    const hasRole = (allowed: UserRole[]) =>
      effectiveRoles.some((role) => allowed.includes(role));

    const allowed = (permission: PermissionKey) =>
      !restrictions.has(permission);

    return [
      {
        label: "Usuarios",
        description: "Administración de cuentas, roles y permisos.",
        category: "Administración",
        path: "/users",
        icon: Users,
        color: "blue",
        show: permissions.canManageUsers && allowed("USERS_MANAGE"),
      },
      {
        label: "Pacientes",
        description: "Consulta y gestión de información de pacientes.",
        category: "Gestión asistencial",
        path: "/patients",
        icon: UserRound,
        color: "indigo",
        show: effectiveRoles.length > 0 && allowed("PATIENTS_READ"),
      },
      {
        label: "Historia clínica",
        description: supervision
          ? "Vista de supervisión sin datos clínicos reales."
          : "Atenciones, diagnósticos y formulaciones.",
        category: "Atención clínica",
        path: "/clinical-history",
        icon: Stethoscope,
        color: "green",
        show:
          allowed("CLINICAL_READ") &&
          (functionalTestAccess ||
            supervision ||
            hasRole(["ADMINISTRADOR", "MEDICO", "ENFERMERO"])),
      },
      {
        label: "Inventario",
        description: "Existencias, recepciones y movimientos.",
        category: "Gestión farmacéutica",
        path: "/inventory",
        icon: Package,
        color: "teal",
        show:
          allowed("INVENTORY_READ") &&
          (functionalTestAccess || hasRole(inventory)),
      },
      {
        label: "Dispensación",
        description: supervision
          ? "Vista de supervisión sin entregas reales."
          : "Entrega de medicamentos y trazabilidad.",
        category: "Gestión farmacéutica",
        path: "/dispensations",
        icon: Pill,
        color: "purple",
        show:
          allowed("DISPENSATION_READ") &&
          (functionalTestAccess ||
            supervision ||
            hasRole(["ADMINISTRADOR", ...pharmacy])),
      },
      {
        label: "Reportes",
        description: "Consulta y exportación de información.",
        category: "Información y seguimiento",
        path: "/reports",
        icon: FileText,
        color: "amber",
        show: hasRole(inventory) && allowed("REPORTS_READ"),
      },
    ];
  }, [
    permissions,
    effectiveRoles,
    restrictions,
    functionalTestAccess,
    supervision,
  ]);

  const visibleCards = cards.filter((card) => card.show);

  const message = (
    location.state as {
      userManagementMessage?: string;
    } | null
  )?.userManagementMessage;

  const accessDenied =
    !loading && !error && permissions?.canManageUsers === false;

  function dismissAlert() {
    const state = {
      ...(location.state ?? {}),
    };

    delete state.userManagementMessage;

    navigate(location.pathname + location.search + location.hash, {
      replace: true,
      state,
    });
  }

  return (
    <main className="dashboard-page dashboard-panel-v2">
      {message && (
        <div className="dp-security-alert" role="alert">
          <span className="dp-security-alert-icon">
            <ShieldAlert size={23} strokeWidth={1.8} />
          </span>

          <div className="dp-security-alert-content">
            <strong>
              {accessDenied ? "Acceso restringido" : "Aviso de seguridad"}
            </strong>

            <p>
              {accessDenied
                ? "Tu perfil no cuenta con los permisos necesarios para administrar usuarios. Si necesitas acceso, comunícate con el administrador general."
                : message}
            </p>
          </div>

          <button
            type="button"
            className="dp-security-alert-close"
            onClick={dismissAlert}
            aria-label="Cerrar aviso"
            title="Cerrar aviso"
          >
            <X size={19} />
          </button>
        </div>
      )}

      <section className="dp-welcome">
        <div className="dp-welcome-content">
          <span className="dp-eyebrow">PANEL DE CONTROL</span>

          <h2>
            {greeting}, {firstName}
          </h2>

          <p>Bienvenido a tu espacio de trabajo institucional.</p>

          <p className="dp-profile-details">
            <UserRound size={15} aria-hidden="true" />
            <span>{roleName}</span>
            <span className="dp-profile-details__separator" aria-hidden="true">
              ·
            </span>
            <Building2 size={15} aria-hidden="true" />
            <span>
              {loading
                ? "Consultando servicio..."
                : error
                  ? "Servicio no verificado"
                  : serviceName}
            </span>
          </p>
        </div>

        <div className="dp-welcome-date">
          <CalendarDays size={17} />
          <span>{formattedDate}</span>
        </div>
      </section>

      <section className="dp-modules-section">
        <header className="dp-section-heading">
          <div>
            <h3>Módulos de trabajo</h3>

            <p>Selecciona una herramienta para comenzar.</p>
          </div>

          {!loading && !error && (
            <span className="dp-module-count">
              {visibleCards.length} disponibles
            </span>
          )}
        </header>

        {loading ? (
          <div className="dp-empty-state" role="status">
            <LayoutGrid size={25} />

            <h4>Consultando tus accesos</h4>

            <p>Preparando el espacio de trabajo.</p>
          </div>
        ) : error ? (
          <div className="dp-empty-state" role="alert">
            <ShieldCheck size={25} />

            <h4>No fue posible consultar tus accesos</h4>

            <p>Actualiza la página o inicia sesión nuevamente.</p>

            <button
              type="button"
              className="dp-retry"
              onClick={() => window.location.reload()}
            >
              Actualizar página
            </button>
          </div>
        ) : visibleCards.length === 0 ? (
          <div className="dp-empty-state">
            <ShieldCheck size={25} />

            <h4>No hay módulos disponibles</h4>

            <p>Contacta al administrador para revisar tu perfil de acceso.</p>
          </div>
        ) : (
          <div className="dp-modules-grid">
            {visibleCards.map((card) => {
              const Icon = card.icon;

              return (
                <button
                  key={card.path}
                  type="button"
                  className="dp-module-card"
                  onClick={() => navigate(card.path)}
                >
                  <span className={`dp-module-icon ${card.color}`}>
                    <Icon size={22} strokeWidth={1.8} />
                  </span>

                  <span className="dp-module-content">
                    <span className="dp-module-category">{card.category}</span>

                    <strong className="dp-module-title">{card.label}</strong>

                    <span className="dp-module-description">
                      {card.description}
                    </span>
                  </span>

                  <ArrowRight size={18} className="dp-module-arrow" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      <footer className="dp-footer">
        <span>
          <ShieldCheck size={15} />
          Acceso institucional según roles y permisos.
        </span>

        <span>Sistema 007</span>
      </footer>
    </main>
  );
}

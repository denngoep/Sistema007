import { useEffect, useState, type ReactNode } from "react";
import {
  ChevronDown,
  FileText,
  Home,
  LogOut,
  Menu,
  Package,
  Pill,
  Stethoscope,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { NavLink, useLocation, useNavigate } from "react-router-dom";

import type { UserRole } from "../services/users.service";
import { subscribeUserPermissions } from "../services/users.service";
import { isAdminSupervisionEnabled } from "./admin-supervision";
import { hasSessionRole, sessionEffectiveRoles } from "../utils/session-access";
import ThemeToggle from "./ThemeToggle";

import "../styles/ModuleNavigation.css";

type SessionUser = {
  nombre?: string;
  rol?: UserRole;
  roles?: UserRole[] | { rol: UserRole }[];
};

type NavigationItem = {
  label: string;
  to: string;
  show: boolean;
};

type NavigationGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavigationItem[];
  show: boolean;
};

const pharmacy: UserRole[] = [
  "REGENTE_FARMACIA",
  "QUIMICO_FARMACEUTICO",
  "AUXILIAR_FARMACIA",
];

const inventory: UserRole[] = ["ADMINISTRADOR", ...pharmacy];

const clinical: UserRole[] = ["ADMINISTRADOR", "MEDICO", "ENFERMERO"];

const inventoryManagement: UserRole[] = [
  "REGENTE_FARMACIA",
  "QUIMICO_FARMACEUTICO",
];

// ============================================
// ENCABEZADOS DINÁMICOS
// ============================================

function titleForPath(pathname: string, search: string): [string, string] {
  const section = new URLSearchParams(search).get("section");

  if (pathname === "/users/new") {
    return ["Nuevo usuario", "Registro y administración de usuarios"];
  }

  if (/^\/users\/\d+\/edit$/.test(pathname)) {
    return ["Editar usuario", "Actualización de información y permisos"];
  }

  if (pathname.startsWith("/users")) {
    return ["Usuarios", "Administración de usuarios"];
  }

  if (pathname === "/patients/new") {
    return ["Nuevo paciente", "Registro de información del paciente"];
  }

  if (/^\/patients\/\d+\/edit$/.test(pathname)) {
    return ["Editar paciente", "Actualización de información del paciente"];
  }

  if (pathname.startsWith("/patients")) {
    return ["Pacientes", "Consulta y registro de pacientes"];
  }

  if (pathname.startsWith("/clinical-history")) {
    return ["Historia clínica", "Atenciones, diagnósticos y formulaciones"];
  }

  if (pathname.startsWith("/inventory/supports")) {
    return [
      "Soportes de movimientos",
      "Consulta y gestión documental de operaciones",
    ];
  }

  if (pathname.startsWith("/inventory/movements")) {
    return [
      "Movimientos de inventario",
      "Historial y trazabilidad de operaciones",
    ];
  }

  if (pathname.startsWith("/inventory/receipts/")) {
    return [
      "Gestión de recepción",
      "Verificación técnica y trazabilidad documental",
    ];
  }

  if (pathname === "/inventory") {
    switch (section) {
      case "entry":
        return [
          "Recepción de productos",
          "Ingreso y verificación técnica de productos farmacéuticos",
        ];

      case "receipts":
        return [
          "Seguimiento de recepciones",
          "Consulta y gestión de recepciones registradas",
        ];

      case "transfer":
        return [
          "Traslados de inventario",
          "Movimiento de existencias entre bodegas",
        ];

      case "adjustment":
        return [
          "Ajustes de inventario",
          "Control y conciliación de existencias",
        ];

      case "expiration":
        return ["Control de vencimientos", "Seguimiento y gestión de lotes"];

      case "products":
        return [
          "Productos y existencias",
          "Consulta del catálogo y disponibilidad",
        ];

      case "warehouses":
        return [
          "Configuración de bodegas",
          "Administración de espacios de almacenamiento",
        ];

      default:
        return ["Inventario", "Control de existencias y movimientos"];
    }
  }

  if (pathname.startsWith("/inventory")) {
    return ["Inventario", "Gestión de operaciones farmacéuticas"];
  }

  if (pathname.startsWith("/dispensations")) {
    return ["Dispensación", "Entregas y trazabilidad farmacéutica"];
  }

  if (pathname.startsWith("/reports")) {
    return ["Reportes farmacéuticos", "Consulta y exportación de información"];
  }

  return ["Panel principal", "Inicio / Vista general"];
}

// ============================================
// IDENTIFICACIÓN DE LA OPCIÓN ACTIVA
// ============================================

function itemIsActive(
  item: NavigationItem,
  location: ReturnType<typeof useLocation>,
) {
  const [path, query] = item.to.split("?");

  const currentSection = new URLSearchParams(location.search).get("section");

  if (path === "/inventory") {
    if (
      query === "section=receipts" &&
      location.pathname.startsWith("/inventory/receipts/")
    ) {
      return true;
    }

    if (location.pathname !== "/inventory") {
      return false;
    }

    if (!query) {
      return !currentSection || currentSection === "home";
    }

    const itemSection = new URLSearchParams(query).get("section");

    return currentSection === itemSection;
  }

  // Evitar que Consulta de pacientes y Registrar
  // paciente permanezcan seleccionados simultáneamente.

  if (path === "/patients") {
    return (
      location.pathname === "/patients" ||
      /^\/patients\/\d+\/edit$/.test(location.pathname)
    );
  }

  if (location.pathname !== path) {
    return !query && location.pathname.startsWith(`${path}/`);
  }

  if (!query) {
    return true;
  }

  return location.search === `?${query}`;
}

// ============================================
// COMPONENTE PRINCIPAL
// ============================================

export default function ModuleNavigation({
  children,
}: {
  children: ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("s007-nav-collapsed") === "true",
  );
  const [isNarrowViewport, setIsNarrowViewport] = useState(
    () => window.matchMedia("(max-width: 760px)").matches,
  );
  const [compactSubmenu, setCompactSubmenu] = useState<string | null>(null);

  const [permissions, setPermissions] = useState({
    canManageUsers: false,
    functionalTestAccess: false,
  });

  const user: SessionUser = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();

  const role = user.rol;
  const effectiveRoles = sessionEffectiveRoles(user);
  const hasRole = (allowedRoles: readonly UserRole[]) =>
    hasSessionRole(user, allowedRoles);

  const functionalTestAccess = permissions.functionalTestAccess;

  const isAdministrator = hasRole(["ADMINISTRADOR"]);

  const supervision = !functionalTestAccess && isAdminSupervisionEnabled(user);

  useEffect(
    () =>
      subscribeUserPermissions(
        (value) =>
          setPermissions({
            canManageUsers: value.canManageUsers,
            functionalTestAccess: value.functionalTestAccess === true,
          }),

        () =>
          setPermissions({
            canManageUsers: false,
            functionalTestAccess: false,
          }),
      ),
    [],
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const updateViewport = () => setIsNarrowViewport(media.matches);

    updateViewport();
    media.addEventListener("change", updateViewport);

    return () => media.removeEventListener("change", updateViewport);
  }, []);

  // ============================================
  // MÓDULOS Y PERMISOS
  // ============================================

  const groups: NavigationGroup[] = [
    {
      id: "users",
      label: "Usuarios",
      icon: Users,
      show: permissions.canManageUsers,

      items: [
        {
          label: "Administración",
          to: "/users",
          show: true,
        },
      ],
    },

    {
      id: "patients",
      label: "Pacientes",
      icon: Users,
      show: effectiveRoles.length > 0,

      items: [
        {
          label: "Consulta de pacientes",
          to: "/patients",
          show: true,
        },

        {
          label: "Registrar paciente",
          to: "/patients/new",
          show:
            functionalTestAccess ||
            isAdministrator ||
            hasRole(["RECEPCION_ADMISIONES"]),
        },
      ],
    },

    {
      id: "clinical",
      label: "Atención clínica",
      icon: Stethoscope,

      show:
        functionalTestAccess ||
        supervision ||
        hasRole(clinical),

      items: [
        {
          label: "Historias clínicas",
          to: "/clinical-history",
          show: true,
        },
      ],
    },

    {
      id: "inventory",
      label: "Inventario",
      icon: Package,

      show: functionalTestAccess || hasRole(inventory),

      items: [
        {
          label: "Resumen",
          to: "/inventory",
          show: true,
        },

        {
          label: "Recepción de productos",
          to: "/inventory?section=entry",

          show:
            functionalTestAccess ||
            supervision ||
            isAdministrator ||
            hasRole(inventoryManagement),
        },

        {
          label: "Seguimiento de recepciones",
          to: "/inventory?section=receipts",
          show: true,
        },

        {
          label: "Traslados",
          to: "/inventory?section=transfer",

          show:
            functionalTestAccess ||
            supervision ||
            isAdministrator ||
            hasRole(pharmacy),
        },

        {
          label: "Ajustes",
          to: "/inventory?section=adjustment",

          show:
            functionalTestAccess ||
            supervision ||
            isAdministrator ||
            hasRole(inventoryManagement),
        },

        {
          label: "Vencimientos",
          to: "/inventory?section=expiration",
          show: true,
        },

        {
          label: "Productos y existencias",
          to: "/inventory?section=products",
          show: true,
        },

        {
          label: "Configuración · Bodegas",
          to: "/inventory?section=warehouses",

          show:
            functionalTestAccess ||
            isAdministrator ||
            hasRole(inventoryManagement),
        },

        {
          label: "Movimientos",
          to: "/inventory/movements",
          show: true,
        },

        {
          label: "Soportes de movimientos",
          to: "/inventory/supports",
          show: true,
        },
      ],
    },

    {
      id: "dispensations",
      label: "Dispensación",
      icon: Pill,

      show:
        functionalTestAccess ||
        supervision ||
        isAdministrator ||
        hasRole(pharmacy),

      items: [
        {
          label: "Gesti\u00f3n de dispensaci\u00f3n",
          to: "/dispensations",
          show: true,
        },
      ],
    },

    {
      id: "reports",
      label: "Reportes",
      icon: FileText,

      show: hasRole(inventory),

      items: [
        {
          label: "Reportes farmacéuticos",
          to: "/reports",
          show: true,
        },
      ],
    },
  ];

  // ============================================
  // ESTADO DE LA NAVEGACIÓN
  // ============================================

  const activeGroup =
    groups.find(
      (group) =>
        group.show &&
        group.items.some((item) => item.show && itemIsActive(item, location)),
    )?.id ?? (location.pathname.startsWith("/inventory/") ? "inventory" : null);

  const routeKey = `${location.pathname}${location.search}`;

  const [opened, setOpened] = useState<{
    route: string;
    group: string | null;
  }>({
    route: routeKey,
    group: activeGroup,
  });

  const [title, subtitle] = titleForPath(location.pathname, location.search);

  const isOpen = (id: string) => {
    if (isNarrowViewport && collapsed) {
      return compactSubmenu === id;
    }

    return !collapsed &&
      (opened.route === routeKey ? opened.group === id : activeGroup === id);
  };

  const hasExpandedGroup = groups.some((group) => group.show && isOpen(group.id));

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;

      localStorage.setItem("s007-nav-collapsed", String(next));

      return next;
    });
    setCompactSubmenu(null);
  };

  const toggleGroup = (groupId: string) => {
    if (isNarrowViewport && collapsed) {
      setCompactSubmenu((current) =>
        current === groupId ? null : groupId,
      );
      return;
    }

    if (collapsed) {
      localStorage.setItem("s007-nav-collapsed", "false");

      setCollapsed(false);

      setOpened({
        route: routeKey,
        group: groupId,
      });

      return;
    }

    setCompactSubmenu(null);

    setOpened({
      route: routeKey,
      group: isOpen(groupId) ? null : groupId,
    });
  };

  const closeCompactSubmenu = () => {
    if (isNarrowViewport) {
      setCompactSubmenu(null);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    navigate("/login");
  };

  // ============================================
  // INTERFAZ
  // ============================================

  return (
    <div
      className={`module-layout ${collapsed ? "module-layout--collapsed" : ""} ${
        isNarrowViewport && !collapsed
          ? "module-layout--mobile-expanded"
          : ""
      }`}
    >
      <aside className="module-navigation" aria-label="Navegación principal">
        <div className="module-navigation__brand">
          <span className="module-navigation__mark">S</span>

          {!collapsed && (
            <span>
              <strong>
                Sistema<span>007</span>
              </strong>

              <small>Gestión clínica y farmacia</small>
            </span>
          )}

          {isNarrowViewport && !collapsed && (
            <button
              type="button"
              className="module-navigation__close"
              onClick={toggleCollapsed}
              aria-label="Cerrar menú lateral"
              title="Cerrar menú lateral"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav
          className={`module-navigation__menu ${
            hasExpandedGroup ? "module-navigation__menu--expanded" : ""
          }`}
        >
          <NavLink
            to="/dashboard"
            title="Inicio"
            onClick={closeCompactSubmenu}
            className={({ isActive }) =>
              `module-navigation__link ${isActive ? "active" : ""}`
            }
          >
            <span className="module-navigation__icon">
              <Home size={18} />
            </span>

            {!collapsed && "Inicio"}
          </NavLink>

          {groups
            .filter((group) => group.show)
            .map((group) => {
              const Icon = group.icon;

              return (
                <div
                  className={`module-navigation__group ${
                    activeGroup === group.id ? "active-group" : ""
                  }`}
                  key={group.id}
                >
                  <button
                    type="button"
                    className="module-navigation__group-toggle"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isOpen(group.id)}
                    aria-label={collapsed ? `${group.label}: abrir submódulos` : group.label}
                    title={group.label}
                  >
                    <span className="module-navigation__icon">
                      <Icon size={18} />
                    </span>

                    {!collapsed && (
                      <>
                        <span>{group.label}</span>

                        <ChevronDown
                          className="module-navigation__chevron"
                          size={16}
                        />
                      </>
                    )}
                  </button>

                  {isOpen(group.id) && (
                    <div className="module-navigation__subitems">
                      {group.items
                        .filter((item) => item.show)
                        .map((item) => (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            title={item.label}
                            onClick={closeCompactSubmenu}
                            className={() =>
                              `module-navigation__sublink ${
                                itemIsActive(item, location) ? "active" : ""
                              }`
                            }
                          >
                            {item.label}
                          </NavLink>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
        </nav>

        <button
          type="button"
          className="module-navigation__logout"
          onClick={logout}
          title="Cerrar sesión"
        >
          <span className="module-navigation__icon">
            <LogOut size={18} />
          </span>

          {!collapsed && "Cerrar sesión"}
        </button>
      </aside>

      <section className="module-workspace">
        <header className="module-workspace__header">
          <div className="module-workspace__heading">
            <button
              type="button"
              className="module-workspace__toggle"
              onClick={toggleCollapsed}
              aria-label={
                collapsed ? "Expandir menú lateral" : "Contraer menú lateral"
              }
              aria-expanded={!collapsed}
            >
              <Menu size={20} />
            </button>

            <div>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>

          <div className="module-workspace__user">
            <ThemeToggle />

            {supervision && (
              <span className="module-workspace__supervision">
                Supervisión DEV
              </span>
            )}

            <span>{(user.nombre || "Usuario").charAt(0).toUpperCase()}</span>

            <div>
              <strong>{user.nombre || "Usuario"}</strong>

              <small>
                {role?.replaceAll("_", " ") || "Usuario del sistema"}
              </small>
            </div>
          </div>
        </header>

        <div className="module-workspace__content">{children}</div>
      </section>
    </div>
  );
}

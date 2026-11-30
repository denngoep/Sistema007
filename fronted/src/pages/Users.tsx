import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Eraser, ArrowLeft, UserPlus } from "lucide-react";

import {
  searchUsers,
  updateUserStatus,
  UserRequestError,
} from "../services/users.service";

import type { User, UserRole } from "../services/users.service";

import "../styles/Users.css";

import { useUserManagement } from "../components/user-management-context";

const roleNames: Record<UserRole, string> = {
  ADMINISTRADOR: "Administrador",
  MEDICO: "Médico",
  ENFERMERO: "Enfermero/a",
  AUXILIAR_ENFERMERIA: "Auxiliar de Enfermería",
  RECEPCION_ADMISIONES: "Recepción / Admisiones",
  REGENTE_FARMACIA: "Regente de Farmacia",
  AUXILIAR_FARMACIA: "Auxiliar de Farmacia",
  QUIMICO_FARMACEUTICO: "Químico Farmacéutico",
};

function Users() {
  const permissions = useUserManagement();
  const navigate = useNavigate();

  const [users, setUsers] = useState<User[]>([]);
  const [message, setMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [rol, setRol] = useState("");
  const [estado, setEstado] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [reload, setReload] = useState(0);
  const [showAll, setShowAll] = useState(false);

  const query = search.trim();

  const hasFilters = Boolean(query || rol || estado);

  const shouldSearch = hasFilters || showAll;

  const [completedRequest, setCompletedRequest] = useState("");

  const requestKey = JSON.stringify([
    query,
    rol,
    estado,
    page,
    limit,
    reload,
    shouldSearch,
  ]);

  const loading = shouldSearch && completedRequest !== requestKey;

  const copyEmail = async (email: string) => {
    try {
      if (!navigator.clipboard) return;

      await navigator.clipboard.writeText(email);

      setStatusMessage("Correo copiado correctamente.");
    } catch {
      setStatusMessage("No fue posible copiar el correo automáticamente.");
    }
  };

  // CONSULTA BAJO DEMANDA

  useEffect(() => {
    if (!shouldSearch) return;

    let active = true;

    const timeout = window.setTimeout(() => {
      searchUsers({
        search: query,
        rol,
        estado,
        page,
        limit,
      })
        .then((data) => {
          if (!active) return;

          setUsers(data.users);
          setTotal(data.total);
          setTotalPages(data.totalPages);
          setMessage("");
          setCompletedRequest(requestKey);
        })
        .catch((error) => {
          if (!active) return;

          setUsers([]);
          setTotal(0);
          setTotalPages(0);

          setMessage(
            error instanceof Error
              ? error.message
              : "No fue posible consultar los usuarios.",
          );

          setCompletedRequest(requestKey);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [query, rol, estado, page, limit, reload, shouldSearch, requestKey]);

  // LIMPIAR FILTROS

  function limpiarFiltros() {
    setSearch("");
    setRol("");
    setEstado("");
    setShowAll(false);
    setPage(1);

    setUsers([]);
    setTotal(0);
    setTotalPages(0);

    setMessage("");
    setStatusMessage("");
    setCompletedRequest("");
  }

  function changeSearch(value: string) {
    setSearch(value);
    setShowAll(false);
    setPage(1);
    setStatusMessage("");
    setCompletedRequest("");
  }

  function changeRole(value: string) {
    setRol(value);
    setShowAll(false);
    setPage(1);
    setStatusMessage("");
    setCompletedRequest("");
  }

  function changeStatus(value: string) {
    setEstado(value);
    setShowAll(false);
    setPage(1);
    setStatusMessage("");
    setCompletedRequest("");
  }

  // ACTUALIZAR ESTADO DEL USUARIO

  const handleStatusChange = async (user: User) => {
    if (updatingUserId !== null) return;

    const newStatus = !user.activo;

    setStatusMessage("");
    setUpdatingUserId(user.id);

    try {
      const response = await updateUserStatus(user.id, newStatus);

      setUsers((currentUsers) =>
        currentUsers.map((currentUser) =>
          currentUser.id === user.id
            ? {
                ...currentUser,
                activo: response.user.activo,
              }
            : currentUser,
        ),
      );

      setStatusMessage(response.message);
      setReload((value) => value + 1);
    } catch (error) {
      if (error instanceof UserRequestError && error.status === 404) {
        setUsers((current) => current.filter((item) => item.id !== user.id));
      }

      setStatusMessage(
        error instanceof Error
          ? error.message
          : "No fue posible actualizar el estado del usuario.",
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  const buttonStyle = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 36,
    padding: "8px 12px",
    fontSize: 12,
    fontWeight: 500,
    whiteSpace: "nowrap" as const,
    boxSizing: "border-box" as const,
  };

  const labelStyle = {
    display: "flex",
    flexDirection: "column" as const,
    gap: 6,
    minWidth: 0,
    fontSize: 12,
    fontWeight: 500,
    color: "var(--s007-muted)",
  };

  return (
    <main className="users-page">
      {/* ENCABEZADO */}

      <header className="users-header">
        <div>
          <h1>Gestión de usuarios</h1>

          <p>Consulta y administra los usuarios registrados en Sistema007.</p>
        </div>

        <button
          type="button"
          className="users-back-button"
          style={buttonStyle}
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft size={16} />
          Volver al panel
        </button>
      </header>

      <section className="users-content">
        {/* ENCABEZADO DE CONSULTA */}

        <div className="users-toolbar">
          <div>
            <h2>Usuarios registrados</h2>

            <span>
              {shouldSearch
                ? loading
                  ? "Consultando usuarios..."
                  : message
                    ? "Consulta no disponible"
                    : `${total} ${
                        total === 1
                          ? "usuario encontrado"
                          : "usuarios encontrados"
                      }`
                : "Utiliza los filtros para consultar usuarios."}
            </span>
          </div>

          <button
            type="button"
            className="users-primary-button"
            style={buttonStyle}
            onClick={() => navigate("/users/new")}
          >
            <UserPlus size={16} />
            Nuevo usuario
          </button>
        </div>

        {/* FILTROS */}

        <div
          className="users-filters s007-filters"
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(170px, 100%), 1fr))",
            alignItems: "end",
            gap: 12,
            padding: 12,
            border: "1px solid var(--s007-border)",
            borderRadius: 8,
            boxSizing: "border-box",
          }}
        >
          <label style={labelStyle}>
            Nombre o correo
            <input
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Buscar usuario"
              autoComplete="off"
              style={{ width: "100%", minWidth: 0 }}
            />
          </label>

          <label style={labelStyle}>
            Rol
            <select
              value={rol}
              onChange={(event) => changeRole(event.target.value)}
              style={{ width: "100%", minWidth: 0 }}
            >
              <option value="">Todos los roles</option>

              {Object.entries(roleNames).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label style={labelStyle}>
            Estado
            <select
              value={estado}
              onChange={(event) => changeStatus(event.target.value)}
              style={{ width: "100%", minWidth: 0 }}
            >
              <option value="">Todos los estados</option>
              <option value="ACTIVO">Activos</option>
              <option value="INACTIVO">Inactivos</option>
            </select>
          </label>

          <label style={labelStyle}>
            Registros por página
            <select
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));
                setPage(1);
              }}
              style={{ width: "100%", minWidth: 0 }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>

          <button
            type="button"
            className="users-back-button"
            style={buttonStyle}
            disabled={updatingUserId !== null}
            onClick={() => {
              setSearch("");
              setRol("");
              setEstado("");
              setPage(1);
              setShowAll(true);
              setCompletedRequest("");
              setReload((value) => value + 1);
            }}
          >
            <Search size={15} />
            Consultar todos
          </button>

          <button
            type="button"
            className="users-back-button"
            style={buttonStyle}
            onClick={limpiarFiltros}
            disabled={updatingUserId !== null}
          >
            <Eraser size={15} />
            Limpiar filtros
          </button>
        </div>

        {/* MENSAJES DEL SISTEMA */}

        {statusMessage && (
          <div className="users-message" role="status">
            {statusMessage}
          </div>
        )}

        {/* ESTADO INICIAL */}

        {!shouldSearch && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              minHeight: 150,
              marginTop: 18,
              padding: 20,
              border: "1px dashed var(--s007-border)",
              borderRadius: 8,
              background: "var(--s007-surface)",
              color: "var(--s007-muted)",
              textAlign: "center",
            }}
          >
            <Search size={30} strokeWidth={1.5} />

            <strong
              style={{
                color: "var(--s007-heading)",
                fontSize: 14,
                fontWeight: 500,
              }}
            >
              Realiza una búsqueda
            </strong>

            <span style={{ fontSize: 12 }}>
              Ingresa un nombre, correo, rol o estado para consultar los
              usuarios.
            </span>
          </div>
        )}

        {/* CARGANDO */}

        {loading && (
          <div className="users-message" role="status">
            Consultando usuarios...
          </div>
        )}

        {/* ERROR DE CONSULTA */}

        {shouldSearch && !loading && message && (
          <div className="users-message" role="alert">
            {message}
          </div>
        )}

        {/* SIN RESULTADOS */}

        {shouldSearch && !loading && !message && users.length === 0 && (
          <div className="users-message" role="status">
            {hasFilters
              ? "No se encontraron usuarios que coincidan con los filtros seleccionados."
              : permissions.isAdmin
                ? "No hay usuarios registrados para mostrar."
                : `No hay usuarios ordinarios que puedas administrar en ${
                    permissions.servicio?.nombre ?? "tu servicio"
                  }.`}
          </div>
        )}

        {/* TABLA DE RESULTADOS */}

        {shouldSearch && !loading && !message && users.length > 0 && (
          <div className="users-table-container s007-table-wrap">
            <table className="users-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nombre</th>
                  <th>Correo</th>
                  <th>Rol</th>
                  <th>Servicio / Coordinación</th>
                  <th>Estado</th>
                  <th>Intentos fallidos</th>
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.id}</td>

                    <td>
                      <strong
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        {user.nombre}
                      </strong>
                    </td>

                    <td className="users-email">
                      <button
                        type="button"
                        className="users-email__copy"
                        title={`${user.correo} — clic para copiar`}
                        aria-label={`Copiar correo ${user.correo}`}
                        onClick={() => void copyEmail(user.correo)}
                      >
                        {user.correo}
                      </button>
                    </td>

                    <td>
                      <span className="role-badge">
                        {roleNames[user.rol] ?? user.rol}
                      </span>
                    </td>

                    <td>
                      {user.servicio?.nombre ?? "Sin asignar"}

                      {user.esCoordinador ? " · Coordinador" : ""}
                    </td>

                    <td>
                      <span
                        className={
                          user.activo
                            ? "status-badge status-active"
                            : "status-badge status-inactive"
                        }
                      >
                        {user.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>

                    <td>{user.intentosFallidos}</td>

                    <td>
                      <div className="users-actions">
                        <button
                          type="button"
                          className="action-edit"
                          onClick={() =>
                            navigate(`/users/${user.id}/edit`, {
                              state: { user },
                            })
                          }
                        >
                          Editar
                        </button>

                        <button
                          type="button"
                          className="action-status"
                          disabled={updatingUserId !== null}
                          onClick={() => void handleStatusChange(user)}
                        >
                          {updatingUserId === user.id
                            ? "Procesando..."
                            : user.activo
                              ? "Desactivar"
                              : "Activar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINACIÓN */}

        {shouldSearch && !loading && !message && totalPages > 1 && (
          <div className="table-pagination s007-pagination">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Anterior
            </button>

            <span>
              Página {page} de {totalPages}
            </span>

            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

export default Users;

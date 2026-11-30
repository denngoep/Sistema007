import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Eraser, ArrowLeft, UserPlus } from "lucide-react";

import { searchPatients } from "../services/patients.service";
import type { Patient } from "../services/patients.service";
import type { UserRole } from "../services/users.service";

import { useFunctionalTestAccess } from "../components/functional-test-access";

import "../styles/Patients.css";

function Patients() {
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);

  const [search, setSearch] = useState("");
  const [estado, setEstado] = useState("");

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [message, setMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [showAll, setShowAll] = useState(false);
  const [reload, setReload] = useState(0);

  const [completedRequest, setCompletedRequest] = useState("");

  const query = search.trim();

  const hasFilters = Boolean(query || estado);

  const shouldSearch = hasFilters || showAll;

  const requestKey = JSON.stringify([
    query,
    estado,
    page,
    limit,
    reload,
    shouldSearch,
  ]);

  const loading = shouldSearch && completedRequest !== requestKey;

  // COPIAR CORREO

  const copyEmail = async (email: string) => {
    try {
      if (!navigator.clipboard) return;

      await navigator.clipboard.writeText(email);

      setStatusMessage("Correo copiado correctamente.");
    } catch {
      setStatusMessage("No fue posible copiar el correo automáticamente.");
    }
  };

  // USUARIO AUTENTICADO

  const userRole = useMemo(() => {
    try {
      const storedUser = localStorage.getItem("user");

      if (!storedUser) return null;

      const user = JSON.parse(storedUser) as {
        rol?: UserRole;
      };

      return user.rol ?? null;
    } catch {
      return null;
    }
  }, []);

  const functionalTestAccess = useFunctionalTestAccess();

  // PERMISOS DE GESTIÓN

  const canManagePatients =
    functionalTestAccess ||
    userRole === "ADMINISTRADOR" ||
    userRole === "RECEPCION_ADMISIONES";

  // PERMISOS DE CONSULTA CLÍNICA

  const canViewClinicalHistory =
    functionalTestAccess ||
    userRole === "ADMINISTRADOR" ||
    userRole === "MEDICO" ||
    userRole === "ENFERMERO";

  // CONSULTA BAJO DEMANDA

  useEffect(() => {
    if (!shouldSearch) return;

    let active = true;

    const timeout = window.setTimeout(() => {
      searchPatients({
        search: query,
        estado,
        page,
        limit,
      })
        .then((data) => {
          if (!active) return;

          setPatients(data.patients);
          setTotal(data.total);
          setTotalPages(data.totalPages);

          setMessage("");
          setCompletedRequest(requestKey);
        })
        .catch((error) => {
          if (!active) return;

          setPatients([]);
          setTotal(0);
          setTotalPages(0);

          setMessage(
            error instanceof Error
              ? error.message
              : "No fue posible consultar los pacientes.",
          );

          setCompletedRequest(requestKey);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [query, estado, page, limit, reload, shouldSearch, requestKey]);

  // FILTROS

  function changeSearch(value: string) {
    setSearch(value);
    setShowAll(false);
    setPage(1);

    setStatusMessage("");
    setCompletedRequest("");

    setReload((current) => current + 1);
  }

  function changeStatus(value: string) {
    setEstado(value);
    setShowAll(false);
    setPage(1);

    setStatusMessage("");
    setCompletedRequest("");

    setReload((current) => current + 1);
  }

  function consultarTodos() {
    setSearch("");
    setEstado("");
    setPage(1);

    setShowAll(true);

    setMessage("");
    setStatusMessage("");
    setCompletedRequest("");

    setReload((current) => current + 1);
  }

  function limpiarFiltros() {
    setSearch("");
    setEstado("");

    setShowAll(false);
    setPage(1);

    setPatients([]);
    setTotal(0);
    setTotalPages(0);

    setMessage("");
    setStatusMessage("");
    setCompletedRequest("");
  }

  // FORMATO DE FECHAS

  const formatDate = (date: string) => {
    if (!date) return "No registrada";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "No registrada";
    }

    return new Intl.DateTimeFormat("es-CO", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "UTC",
    }).format(parsedDate);
  };

  // ESTILOS DE CONTROLES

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

  const inputStyle = {
    width: "100%",
    minWidth: 0,
    minHeight: 36,
    padding: "8px 10px",
    border: "1px solid var(--s007-border)",
    borderRadius: 8,
    background: "var(--s007-control)",
    color: "var(--s007-text)",
    fontFamily: "inherit",
    fontSize: 12,
    boxSizing: "border-box" as const,
  };

  return (
    <main className="patients-page">
      {/* ENCABEZADO */}

      <header className="patients-header">
        <div>
          <span className="patients-section-label">Sistema007</span>

          <h1>Gestión de pacientes</h1>

          <p>
            Consulta la información de los pacientes registrados según los
            permisos de tu rol.
          </p>
        </div>

        <button
          type="button"
          className="patients-back-button"
          style={buttonStyle}
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft size={16} />
          Volver al panel
        </button>
      </header>

      <section className="patients-content">
        {/* ENCABEZADO DE CONSULTA */}

        <div className="patients-toolbar">
          <div>
            <h2>Pacientes registrados</h2>

            <span>
              {shouldSearch
                ? loading
                  ? "Consultando pacientes..."
                  : message
                    ? "Consulta no disponible"
                    : `${total} ${
                        total === 1
                          ? "paciente encontrado"
                          : "pacientes encontrados"
                      }`
                : "Utiliza los filtros para consultar pacientes."}
            </span>
          </div>

          {canManagePatients && (
            <button
              type="button"
              className="patients-primary-button"
              style={buttonStyle}
              onClick={() => navigate("/patients/new")}
            >
              <UserPlus size={16} />
              Nuevo paciente
            </button>
          )}
        </div>

        {/* FILTROS DE BÚSQUEDA */}

        <div
          className="patients-search-container s007-filters"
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
            Documento o nombre
            <input
              id="patient-search"
              type="search"
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Documento, nombre o apellido"
              autoComplete="off"
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Estado
            <select
              value={estado}
              onChange={(event) => changeStatus(event.target.value)}
              style={inputStyle}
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

                setReload((current) => current + 1);
              }}
              style={inputStyle}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>

          <button
            type="button"
            className="patients-back-button"
            style={buttonStyle}
            onClick={consultarTodos}
          >
            <Search size={15} />
            Consultar todos
          </button>

          <button
            type="button"
            className="patients-back-button"
            style={buttonStyle}
            onClick={limpiarFiltros}
          >
            <Eraser size={15} />
            Limpiar filtros
          </button>
        </div>

        {/* MENSAJES */}

        {statusMessage && (
          <div className="patients-message" role="status">
            {statusMessage}
          </div>
        )}

        {/* PANTALLA INICIAL */}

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
              Ingresa el documento, nombre, apellido o estado para consultar los
              pacientes.
            </span>
          </div>
        )}

        {/* CARGANDO RESULTADOS */}

        {loading && (
          <div className="patients-message" role="status">
            Consultando pacientes...
          </div>
        )}

        {/* ERROR DE CONSULTA */}

        {shouldSearch && !loading && message && (
          <div className="patients-message" role="alert">
            {message}
          </div>
        )}

        {/* SIN RESULTADOS */}

        {shouldSearch && !loading && !message && patients.length === 0 && (
          <div className="patients-empty" role="status">
            <Search size={28} strokeWidth={1.5} />

            <h3>No se encontraron pacientes</h3>

            <p>
              {hasFilters
                ? "No existen pacientes que coincidan con los filtros seleccionados."
                : "No hay pacientes disponibles para consultar."}
            </p>
          </div>
        )}

        {/* TABLA DE RESULTADOS */}

        {shouldSearch && !loading && !message && patients.length > 0 && (
          <div className="patients-table-container s007-table-wrap">
            <table className="patients-table">
              <thead>
                <tr>
                  <th>Documento</th>
                  <th>Paciente</th>
                  <th>Fecha de nacimiento</th>
                  <th>Teléfono</th>
                  <th>Correo</th>

                  {(canManagePatients || canViewClinicalHistory) && (
                    <th>Acciones</th>
                  )}
                </tr>
              </thead>

              <tbody>
                {patients.map((patient) => (
                  <tr key={patient.id}>
                    <td>
                      <div className="patient-document">
                        <span>{patient.tipoDocumento}</span>

                        <strong
                          style={{
                            fontSize: 12,
                            fontWeight: 500,
                          }}
                        >
                          {patient.numeroDocumento}
                        </strong>
                      </div>
                    </td>

                    <td>
                      <strong
                        className="patient-name"
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                        }}
                      >
                        {patient.nombres} {patient.apellidos}
                      </strong>
                    </td>

                    <td>{formatDate(patient.fechaNacimiento)}</td>

                    <td>{patient.telefono || "No registrado"}</td>

                    <td className="patients-email">
                      {patient.correo ? (
                        <button
                          type="button"
                          className="patients-email__copy"
                          title={`${patient.correo} — clic para copiar`}
                          aria-label={`Copiar correo ${patient.correo}`}
                          onClick={() => void copyEmail(patient.correo!)}
                        >
                          {patient.correo}
                        </button>
                      ) : (
                        "No registrado"
                      )}
                    </td>

                    {(canManagePatients || canViewClinicalHistory) && (
                      <td>
                        <div className="patients-actions">
                          {canManagePatients && (
                            <button
                              type="button"
                              className="patient-action-secondary"
                              onClick={() =>
                                navigate(`/patients/${patient.id}/edit`, {
                                  state: {
                                    patient,
                                  },
                                })
                              }
                            >
                              Editar
                            </button>
                          )}

                          {canViewClinicalHistory && (
                            <button
                              type="button"
                              className="patient-action-primary"
                              onClick={() =>
                                navigate(
                                  `/clinical-history/patient/${patient.id}`,
                                )
                              }
                            >
                              Historia clínica
                            </button>
                          )}
                        </div>
                      </td>
                    )}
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

export default Patients;

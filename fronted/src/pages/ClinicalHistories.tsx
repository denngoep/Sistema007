import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Eraser, ArrowLeft } from "lucide-react";

import { searchPatients, type Patient } from "../services/patients.service";

import "../styles/ClinicalHistories.css";

const emptyFilters = {
  numeroIngreso: "",
  numeroDocumento: "",
  nombre: "",
};

const buttonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  height: 36,
  minHeight: 36,
  maxHeight: 36,
  padding: "8px 12px",
  margin: 0,
  fontFamily: "inherit",
  fontSize: 12,
  fontWeight: 500,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
};

const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "flex-end",
  gap: 6,
  minWidth: 0,
  margin: 0,
  padding: 0,
  fontSize: 12,
  fontWeight: 500,
  lineHeight: "16px",
  color: "var(--s007-muted)",
};

const inputStyle: CSSProperties = {
  display: "block",
  width: "100%",
  minWidth: 0,
  height: 36,
  minHeight: 36,
  maxHeight: 36,
  margin: 0,
  padding: "8px 10px",
  border: "1px solid var(--s007-border)",
  borderRadius: 8,
  background: "var(--s007-control)",
  color: "var(--s007-text)",
  fontFamily: "inherit",
  fontSize: 12,
  boxSizing: "border-box",
};

function ClinicalHistories() {
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);

  const [filters, setFilters] = useState({
    ...emptyFilters,
  });

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [showAll, setShowAll] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");

  const [completedRequest, setCompletedRequest] = useState("");

  const numeroIngreso = filters.numeroIngreso.trim();
  const numeroDocumento = filters.numeroDocumento.trim();
  const nombre = filters.nombre.trim();

  const hasFilters = Boolean(numeroIngreso || numeroDocumento || nombre);

  const shouldSearch = hasFilters || showAll;

  const requestKey = JSON.stringify([
    numeroIngreso,
    numeroDocumento,
    nombre,
    page,
    limit,
    reload,
    shouldSearch,
  ]);

  const loading = shouldSearch && completedRequest !== requestKey;

  // CONSULTA BAJO DEMANDA

  useEffect(() => {
    if (!shouldSearch) return;

    let active = true;

    const timeout = window.setTimeout(() => {
      searchPatients({
        numeroIngreso,
        numeroDocumento,
        nombre,
        page,
        limit,
      })
        .then((data) => {
          if (!active) return;

          setPatients(data.patients);
          setTotal(data.total);
          setTotalPages(data.totalPages);

          setError("");
          setCompletedRequest(requestKey);
        })
        .catch((err) => {
          if (!active) return;

          setPatients([]);
          setTotal(0);
          setTotalPages(0);

          setError(
            err instanceof Error
              ? err.message
              : "No fue posible consultar los pacientes.",
          );

          setCompletedRequest(requestKey);
        });
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [
    numeroIngreso,
    numeroDocumento,
    nombre,
    page,
    limit,
    reload,
    shouldSearch,
    requestKey,
  ]);

  // ACTUALIZAR FILTROS

  function changeFilter(field: keyof typeof emptyFilters, value: string) {
    setFilters((current) => ({
      ...current,
      [field]: value,
    }));

    setShowAll(false);
    setPage(1);
    setCompletedRequest("");
    setReload((current) => current + 1);
  }

  // CONSULTAR TODOS

  function consultarTodos() {
    setFilters({ ...emptyFilters });
    setShowAll(true);
    setPage(1);

    setError("");
    setCompletedRequest("");
    setReload((current) => current + 1);
  }

  // LIMPIAR FILTROS

  function limpiarFiltros() {
    setFilters({ ...emptyFilters });
    setShowAll(false);
    setPage(1);

    setPatients([]);
    setTotal(0);
    setTotalPages(0);

    setError("");
    setCompletedRequest("");
  }

  // ABRIR HISTORIA CLÍNICA

  function handleOpenClinicalHistory(patientId: number) {
    navigate(`/clinical-history/patient/${patientId}`);
  }

  return (
    <main className="clinical-histories-page">
      {/* ENCABEZADO */}

      <header className="clinical-histories-header">
        <div>
          <span className="clinical-histories-label">Módulo clínico</span>

          <h1>Historia clínica</h1>

          <p>
            Consulta la historia clínica del paciente y accede a la información
            necesaria para su atención.
          </p>
        </div>

        <button
          type="button"
          className="clinical-histories-back-button"
          style={buttonStyle}
          onClick={() => navigate("/dashboard")}
        >
          <ArrowLeft size={16} />
          Volver al panel
        </button>
      </header>

      {/* SECCIÓN DE BÚSQUEDA */}

      <section className="clinical-histories-search-section">
        <div className="clinical-histories-search-heading">
          <div>
            <h2>Buscar paciente</h2>

            <p>
              Consulta por número de ingreso, documento o nombre del paciente.
            </p>
          </div>

          {shouldSearch && !loading && !error && (
            <span className="clinical-histories-count">
              {total}{" "}
              {total === 1 ? "paciente encontrado" : "pacientes encontrados"}
            </span>
          )}
        </div>

        {/* FILTROS */}

        <div
          className="clinical-histories-search-box s007-filters"
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(175px, 100%), 1fr))",
            alignItems: "end",
            gap: 12,
            width: "100%",
            maxWidth: "none",
            padding: 12,
            border: "1px solid var(--s007-border)",
            borderRadius: 8,
            background: "var(--s007-surface)",
            boxSizing: "border-box",
          }}
        >
          <label style={labelStyle}>
            Número de ingreso
            <input
              id="clinical-history-admission"
              type="text"
              value={filters.numeroIngreso}
              onChange={(event) =>
                changeFilter("numeroIngreso", event.target.value)
              }
              placeholder="Ej. 00004"
              autoComplete="off"
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Número de documento
            <input
              id="clinical-history-document"
              type="text"
              value={filters.numeroDocumento}
              onChange={(event) =>
                changeFilter("numeroDocumento", event.target.value)
              }
              placeholder="Documento del paciente"
              autoComplete="off"
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Nombre del paciente
            <input
              id="clinical-history-name"
              type="text"
              value={filters.nombre}
              onChange={(event) => changeFilter("nombre", event.target.value)}
              placeholder="Nombre o apellido"
              autoComplete="off"
              style={inputStyle}
            />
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
            className="clinical-histories-back-button"
            style={{
              ...buttonStyle,
              width: "100%",
              alignSelf: "end",
            }}
            onClick={consultarTodos}
          >
            <Search size={15} />
            Consultar todos
          </button>

          <button
            type="button"
            className="clinical-histories-back-button"
            style={{
              ...buttonStyle,
              width: "100%",
              alignSelf: "end",
            }}
            onClick={limpiarFiltros}
          >
            <Eraser size={15} />
            Limpiar filtros
          </button>
        </div>
      </section>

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
            Ingresa el número de ingreso, documento o nombre del paciente para
            consultar su historia clínica.
          </span>
        </div>
      )}

      {/* RESULTADOS */}

      {shouldSearch && (
        <section className="clinical-histories-results">
          <div className="clinical-histories-results-heading">
            <div>
              <h2>Pacientes</h2>

              <p>Selecciona un paciente para ingresar a su historia clínica.</p>
            </div>

            {!loading && !error && (
              <span>
                {total} {total === 1 ? "resultado" : "resultados"}
              </span>
            )}
          </div>

          {/* CARGANDO */}

          {loading && (
            <div className="clinical-histories-message" role="status">
              Consultando pacientes...
            </div>
          )}

          {/* ERRORES */}

          {!loading && error && (
            <div
              className="clinical-histories-message clinical-histories-error"
              role="alert"
            >
              {error}
            </div>
          )}

          {/* SIN RESULTADOS */}

          {!loading && !error && patients.length === 0 && (
            <div className="clinical-histories-message" role="status">
              {hasFilters
                ? "No se encontraron pacientes que coincidan con los filtros seleccionados."
                : "No hay pacientes disponibles para consultar."}
            </div>
          )}

          {/* TARJETAS DE PACIENTES */}

          {!loading && !error && patients.length > 0 && (
            <div className="clinical-histories-list">
              {patients.map((patient) => (
                <article
                  key={patient.id}
                  className="clinical-histories-patient-card"
                >
                  <div className="clinical-histories-patient-avatar">
                    {patient.nombres.charAt(0).toUpperCase()}

                    {patient.apellidos.charAt(0).toUpperCase()}
                  </div>

                  <div className="clinical-histories-patient-main">
                    <strong
                      style={{
                        color: "var(--s007-heading)",
                        fontSize: 12,
                        fontWeight: 500,
                      }}
                    >
                      {patient.nombres} {patient.apellidos}
                    </strong>

                    <span
                      style={{
                        color: "var(--s007-muted)",
                        fontSize: 11,
                      }}
                    >
                      {patient.tipoDocumento} {patient.numeroDocumento}
                    </span>

                    {numeroIngreso && (
                      <span
                        style={{
                          color: "var(--s007-text)",
                          fontSize: 11,
                          fontWeight: 500,
                        }}
                      >
                        Ingreso consultado: {numeroIngreso}
                      </span>
                    )}
                  </div>

                  <div className="clinical-histories-patient-contact">
                    <span
                      style={{
                        color: "var(--s007-muted)",
                        fontSize: 11,
                      }}
                    >
                      Teléfono
                    </span>

                    <strong
                      style={{
                        color: "var(--s007-text)",
                        fontSize: 12,
                        fontWeight: 400,
                      }}
                    >
                      {patient.telefono || "No registrado"}
                    </strong>
                  </div>

                  <div className="clinical-histories-patient-contact">
                    <span
                      style={{
                        color: "var(--s007-muted)",
                        fontSize: 11,
                      }}
                    >
                      Correo
                    </span>

                    <strong
                      title={patient.correo || undefined}
                      style={{
                        color: "var(--s007-text)",
                        fontSize: 12,
                        fontWeight: 400,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {patient.correo || "No registrado"}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="clinical-histories-open-button"
                    style={buttonStyle}
                    onClick={() => handleOpenClinicalHistory(patient.id)}
                  >
                    Abrir historia clínica
                  </button>
                </article>
              ))}
            </div>
          )}

          {/* PAGINACIÓN */}

          {!loading && !error && totalPages > 1 && (
            <div
              className="table-pagination s007-pagination"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                flexWrap: "wrap",
                gap: 10,
                marginTop: 16,
              }}
            >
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
      )}
    </main>
  );
}

export default ClinicalHistories;

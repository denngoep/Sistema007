import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import {
  ArrowLeft,
  Download,
  Eye,
  FilePlus2,
  Printer,
  Search,
} from "lucide-react";

import { Link } from "react-router-dom";

import {
  generateInventorySupport,
  getInventorySupports,
  openInventorySupport,
  type InventorySupport,
} from "../services/inventory.service";

import "../styles/InventorySupports.css";

// TIPOS DE OPERACIONES

const typeLabel: Record<string, string> = {
  INGRESO: "Ingreso de mercancía",
  TRASLADO: "Traslado entre bodegas",
  AJUSTE_ENTRADA: "Ajuste de entrada",
  AJUSTE_SALIDA: "Ajuste de salida",
  DEVOLUCION_PROVEEDOR: "Devolución a proveedor",
  DISPENSACION: "Dispensación",
  RECEPCION: "Recepción técnica",
  CORRECCION_RECEPCION: "Corrección de recepción",
};

// TIPOS DOCUMENTALES

const documentLabel: Record<string, string> = {
  COMPROBANTE_MOVIMIENTO: "Comprobante de movimiento",
  COMPROBANTE_DISPENSACION: "Comprobante de dispensación",
  ACTA_TECNICA: "Acta técnica",
  FACTURA: "Factura adjunta",
  SOPORTE_CORRECCION: "Soporte de corrección",
  SOPORTE_FIRMADO: "Soporte firmado",
};

// ESTADOS DOCUMENTALES

const statusLabel: Record<string, string> = {
  DISPONIBLE: "Disponible",
  PENDIENTE_GENERACION: "Pendiente de generación",
  ARCHIVO_NO_DISPONIBLE: "Archivo no disponible",
  ERROR_INTEGRIDAD: "Error de integridad",
};

// FILTROS INICIALES

const initialFilters = {
  tipo: "",
  tipoDocumento: "",
  estadoDocumental: "",
  desde: "",
  hasta: "",
  comprobante: "",
  referencia: "",
  bodegaId: "",
  sedeId: "",
  paciente: "",
};

export default function InventorySupports() {
  const [rows, setRows] = useState<InventorySupport[]>([]);

  const [filters, setFilters] = useState(initialFilters);
  const [draft, setDraft] = useState(initialFilters);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(false);
  const [hasQueried, setHasQueried] = useState(false);

  const [actionId, setActionId] = useState<string | null>(null);

  const [error, setError] = useState("");

  // CONSULTAR SOPORTES

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getInventorySupports({
        ...filters,
        page,
        limit,
      });

      setRows(result.items);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible consultar los soportes",
      );
    } finally {
      setLoading(false);
    }
  }, [filters, limit, page]);

  useEffect(() => {
    if (!hasQueried) return;
    const timer = window.setTimeout(() => {
      void load();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [hasQueried, load]);

  // ACCIONES DOCUMENTALES

  const execute = async (
    row: InventorySupport,
    action: "view" | "download" | "print" | "generate",
  ) => {
    const key = `${row.origen}-${row.id ?? row.operationId}-${action}`;

    setActionId(key);
    setError("");

    try {
      if (action === "generate") {
        if (!row.generateUrl) return;

        await generateInventorySupport(row.generateUrl);
        await load();
      } else if (row.downloadUrl) {
        await openInventorySupport(row.downloadUrl, action !== "download");
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible completar la acción documental",
      );
    } finally {
      setActionId(null);
    }
  };

  // APLICAR FILTROS

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setFilters(draft);
    setPage(1);
    setHasQueried(true);
  };

  // LIMPIAR FILTROS

  const clear = () => {
    setDraft(initialFilters);
    setFilters(initialFilters);
    setPage(1);
    setHasQueried(false);
    setRows([]);
    setTotal(0);
    setTotalPages(1);
    setError("");
  };

  const queryAll = () => {
    setDraft(initialFilters);
    setFilters(initialFilters);
    setPage(1);
    setHasQueried(true);
  };

  return (
    <main className="inventory-supports">
      {/* NAVEGACIÓN SUPERIOR */}

      <header
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <Link to="/inventory" className="inventory-supports__back">
          <ArrowLeft size={16} />
          Volver a Inventario
        </Link>
      </header>

      {/* FILTROS DOCUMENTALES */}

      <form
        className="inventory-supports__filters s007-filters"
        onSubmit={submit}
      >
        <label>
          Tipo de operación
          <select
            value={draft.tipo}
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                tipo: event.target.value,
              }))
            }
          >
            <option value="">Todos</option>

            {Object.entries(typeLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Tipo documental
          <select
            value={draft.tipoDocumento}
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                tipoDocumento: event.target.value,
              }))
            }
          >
            <option value="">Todos</option>

            {Object.entries(documentLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Estado
          <select
            value={draft.estadoDocumental}
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                estadoDocumental: event.target.value,
              }))
            }
          >
            <option value="">Todos</option>

            {Object.entries(statusLabel).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label>
          Desde
          <input
            type="date"
            value={draft.desde}
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                desde: event.target.value,
              }))
            }
          />
        </label>

        <label>
          Hasta
          <input
            type="date"
            value={draft.hasta}
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                hasta: event.target.value,
              }))
            }
          />
        </label>

        <label>
          Número
          <input
            value={draft.comprobante}
            placeholder="MOV, ACT o COMP"
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                comprobante: event.target.value,
              }))
            }
          />
        </label>

        <label>
          Referencia
          <input
            value={draft.referencia}
            placeholder="Factura o referencia"
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                referencia: event.target.value,
              }))
            }
          />
        </label>

        <label>
          ID bodega
          <input
            inputMode="numeric"
            value={draft.bodegaId}
            placeholder="Opcional"
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                bodegaId: event.target.value,
              }))
            }
          />
        </label>

        <label>
          ID sede
          <input
            inputMode="numeric"
            value={draft.sedeId}
            placeholder="Opcional"
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                sedeId: event.target.value,
              }))
            }
          />
        </label>

        <label>
          Documento paciente
          <input
            value={draft.paciente}
            placeholder="Solo dispensaciones"
            onChange={(event) =>
              setDraft((value) => ({
                ...value,
                paciente: event.target.value,
              }))
            }
          />
        </label>

        <button className="inventory-supports__search" type="submit">
          <Search size={16} />
          Buscar
        </button>

        <button
          className="inventory-supports__clear"
          type="button"
          onClick={clear}
        >
          Limpiar filtros
        </button>

        <button
          className="inventory-supports__clear"
          type="button"
          onClick={queryAll}
        >
          Consultar todos
        </button>
      </form>

      {/* MENSAJES */}

      {error && (
        <p className="inventory-supports__error" role="alert">
          {error}
        </p>
      )}

      {/* CONTADOR DE RESULTADOS */}

      {hasQueried ? (
        <p className="inventory-supports__count">
          {loading
            ? "Consultando soportes..."
            : `${total} resultado(s) encontrado(s)`}
        </p>
      ) : (
        <div className="inventory-supports__empty">
          <h2>Consulta bajo demanda</h2>
          <p>Define filtros o pulsa «Consultar todos» para cargar los soportes de movimientos.</p>
        </div>
      )}

      {/* TABLA DOCUMENTAL */}

      {hasQueried && <div className="inventory-table-wrapper inventory-supports__table">
        <table className="inventory-table">
          <colgroup>
            <col className="inventory-supports__col--number" />
            <col className="inventory-supports__col--operation" />
            <col className="inventory-supports__col--document" />
            <col className="inventory-supports__col--date" />
            <col className="inventory-supports__col--reference" />
            <col className="inventory-supports__col--warehouse" />
            <col className="inventory-supports__col--responsible" />
            <col className="inventory-supports__col--version" />
            <col className="inventory-supports__col--status" />
            <col className="inventory-supports__col--actions" />
          </colgroup>
          <thead>
            <tr>
              <th>Comprobante</th>
              <th>Operación</th>
              <th>Documento</th>
              <th>Fecha</th>
              <th>Referencia</th>
              <th>Bodega</th>
              <th>Responsable</th>
              <th>Versión</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>

          <tbody>
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={10}>
                  No hay documentos u operaciones que coincidan con los filtros.
                </td>
              </tr>
            )}

            {rows.map((row) => {
              const busy = actionId?.startsWith(
                `${row.origen}-${row.id ?? row.operationId}-`,
              );

              const warehouse =
                [row.sede, row.bodegaOrigen, row.bodegaDestino]
                  .filter(Boolean)
                  .join(" · ") || "No aplica";

              const date = new Intl.DateTimeFormat("es-CO", {
                dateStyle: "short",
                timeStyle: "short",
                timeZone: "America/Bogota",
              }).format(new Date(row.fecha));

              return (
                <tr
                  key={`${row.origen}-${row.id ?? `pending-${row.operationId}`}-${row.tipoDocumento}-${row.version}`}
                >
                  <td>
                    <span className="s007-ellipsis" title={row.numero}>
                      {row.numero}
                    </span>
                  </td>

                  <td>{typeLabel[row.tipo] ?? row.tipo}</td>

                  <td>
                    {documentLabel[row.tipoDocumento] ??
                      row.tipoDocumento.replaceAll("_", " ")}
                  </td>

                  <td className="s007-nowrap">{date}</td>

                  <td>
                    <span
                      className="s007-ellipsis"
                      title={row.referencia || "Sin referencia"}
                    >
                      {row.referencia || "Sin referencia"}
                    </span>
                  </td>

                  <td>
                    <span className="s007-ellipsis" title={warehouse}>
                      {warehouse}
                    </span>
                  </td>

                  <td>
                    <span className="s007-ellipsis" title={row.responsable}>
                      {row.responsable}
                    </span>
                  </td>

                  <td className="s007-nowrap">
                    {row.version ? `v${row.version}` : "—"}
                  </td>

                  <td>
                    <span
                      className={`inventory-supports__status inventory-supports__status--${row.estadoDocumental.toLowerCase()}`}
                    >
                      {statusLabel[row.estadoDocumental] ??
                        row.estadoDocumental.replaceAll("_", " ")}
                    </span>
                  </td>

                  {/* CELDA DE ACCIONES */}

                  <td>
                    <div className="inventory-supports__actions">
                      {row.estadoDocumental === "PENDIENTE_GENERACION" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void execute(row, "generate")}
                          title="Generar comprobante histórico"
                        >
                          <FilePlus2 size={16} />
                          Generar
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busy || !row.downloadUrl}
                            onClick={() => void execute(row, "view")}
                            title="Visualizar"
                          >
                            <Eye size={16} />
                            Ver
                          </button>

                          <button
                            type="button"
                            disabled={busy || !row.downloadUrl}
                            onClick={() => void execute(row, "download")}
                            title="Descargar"
                          >
                            <Download size={16} />
                            Descargar
                          </button>

                          <button
                            type="button"
                            disabled={busy || !row.downloadUrl}
                            onClick={() => void execute(row, "print")}
                            title="Imprimir"
                          >
                            <Printer size={16} />
                            Imprimir
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>}

      {/* PAGINACIÓN */}

      {hasQueried && <div className="s007-pagination">
        <label>
          Registros
          <select
            value={limit}
            onChange={(event) => {
              setLimit(Number(event.target.value));
              setPage(1);
            }}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </label>

        <button
          type="button"
          disabled={loading || page <= 1}
          onClick={() => setPage((value) => value - 1)}
        >
          Anterior
        </button>

        <span>
          Página {page} de {totalPages}
        </span>

        <button
          type="button"
          disabled={loading || page >= totalPages}
          onClick={() => setPage((value) => value + 1)}
        >
          Siguiente
        </button>
      </div>}
    </main>
  );
}

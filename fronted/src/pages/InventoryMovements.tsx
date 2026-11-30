import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Download, RefreshCw, FileText, Eraser } from "lucide-react";

import {
  createInventoryMovementReceipt,
  downloadInventoryDocument,
} from "../services/inventory.service";

import "../styles/Inventory.css";

type DataRecord = Record<string, unknown>;
type ReportType = "movements" | "stock";
type ExportFormat = "csv" | "excel";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");

const endpoints = {
  movements: "/inventory/movements",
  movementsExport: "/inventory/movements/export",
  movementsExcel: "/inventory/movements/export/excel",
  stock: "/inventory/stock-report",
  stockExport: "/inventory/stock-report/export",
  stockExcel: "/inventory/stock-report/export/excel",
};

const inventoryDocumentsEnabled =
  import.meta.env.VITE_INVENTORY_DOCUMENTS_ENABLED === "true";

const initialFilters = {
  search: "",
  id: "",
  code: "",
  product: "",
  lot: "",
  type: "",
  warehouse: "",
  origin: "",
  destination: "",
  reference: "",
  responsible: "",
  from: "",
  to: "",
  status: "",
};

type ReportFilters = typeof initialFilters;

const movementLabels: Record<string, string> = {
  INGRESO: "Ingreso",
  TRASLADO: "Traslado",
  AJUSTE_ENTRADA: "Ajuste de entrada",
  AJUSTE_SALIDA: "Ajuste de salida",
  DEVOLUCION_PROVEEDOR: "Devolución a proveedor",
  DISPENSACION: "Dispensación",
  RECEPCION: "Recepción técnica",
  CORRECCION_RECEPCION: "Corrección de recepción",
};

const movementColumnOrder = [
  "fechaMovimiento",
  "fecha",
  "createdAt",
  "fechaCreacion",
  "tipo",
  "tipoMovimiento",
  "codigoInterno",
  "codigoProducto",
  "producto",
  "descripcion",
  "medicamento",
  "numeroLote",
  "lote",
  "fechaVencimiento",
  "cantidad",
  "cantidadAnterior",
  "cantidadNueva",
  "bodegaOrigen",
  "bodegaDestino",
  "bodega",
  "referencia",
  "numeroFactura",
  "responsable",
  "usuario",
  "motivo",
  "observaciones",
  "estado",
  "id",
];

const stockColumnOrder = [
  "codigoInterno",
  "codigoProducto",
  "producto",
  "descripcion",
  "medicamento",
  "tipo",
  "registroInvima",
  "laboratorio",
  "numeroLote",
  "lote",
  "fechaVencimiento",
  "sede",
  "bodega",
  "cantidad",
  "existencia",
  "existencias",
  "estado",
  "disponible",
  "id",
];

const normalize = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .toLocaleLowerCase("es-CO")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function getToken(): string {
  const keys = ["token", "accessToken", "access_token", "authToken"];

  for (const key of keys) {
    const value = localStorage.getItem(key) || sessionStorage.getItem(key);

    if (value) {
      try {
        const parsed: unknown = JSON.parse(value);

        if (typeof parsed === "string") {
          return parsed;
        }

        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "token" in parsed &&
          typeof parsed.token === "string"
        ) {
          return parsed.token;
        }
      } catch {
        return value;
      }
    }
  }

  return "";
}

function getHeaders(): HeadersInit {
  const token = getToken();

  return token ? { Authorization: `Bearer ${token}` } : {};
}

function extractRecords(value: unknown): DataRecord[] {
  if (Array.isArray(value)) {
    return value.filter(
      (item): item is DataRecord =>
        typeof item === "object" && item !== null && !Array.isArray(item),
    );
  }

  if (typeof value !== "object" || value === null) {
    return [];
  }

  const data = value as DataRecord;

  for (const key of [
    "movimientos",
    "existencias",
    "productos",
    "registros",
    "items",
    "results",
    "data",
  ]) {
    if (key in data) {
      const result = extractRecords(data[key]);

      if (Array.isArray(data[key]) || result.length) {
        return result;
      }
    }
  }

  return [];
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Sí" : "No";
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(displayValue).join(", ");
  }

  if (typeof value === "object") {
    const record = value as DataRecord;

    for (const key of [
      "nombre",
      "nombreCompleto",
      "descripcion",
      "numeroLote",
      "codigoInterno",
      "razonSocial",
    ]) {
      if (record[key] !== undefined) {
        return displayValue(record[key]);
      }
    }

    return JSON.stringify(value);
  }

  return String(value);
}

function readField(record: DataRecord, ...paths: string[]): unknown {
  for (const path of paths) {
    let value: unknown = record;

    for (const part of path.split(".")) {
      if (typeof value !== "object" || value === null) {
        value = undefined;
        break;
      }

      value = (value as DataRecord)[part];
    }

    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return undefined;
}

/** Flattens the report relation fields used by the operational table. The API
 * keeps its relational payload for traceability; the UI should expose the
 * product code and description instead of a technical JSON representation. */
function normalizeMovementRecord(record: DataRecord): DataRecord {
  const base = { ...record };
  for (const relation of [
    "lote",
    "usuario",
    "bodegaOrigen",
    "bodegaDestino",
    "ingresoInventario",
    "dispensacion",
  ]) {
    delete base[relation];
  }

  return {
    ...base,
    codigoInterno: readField(record, "lote.productoInventario.codigoInterno") ?? "—",
    producto:
      readField(
        record,
        "lote.productoInventario.descripcion",
        "lote.productoInventario.medicamento.nombre",
      ) ?? "—",
    numeroLote: readField(record, "lote.numeroLote") ?? "—",
    fechaVencimiento: readField(record, "lote.fechaVencimiento") ?? "—",
    bodegaOrigen: readField(record, "bodegaOrigen.nombre") ?? "—",
    bodegaDestino: readField(record, "bodegaDestino.nombre") ?? "—",
    responsable: readField(record, "usuario.nombre") ?? "—",
    ingreso: readField(record, "ingresoInventario.numeroIngreso") ?? "—",
    dispensacion: readField(record, "dispensacion.numeroDispensacion") ?? "—",
  };
}

function matchesField(
  record: DataRecord,
  filter: string,
  ...paths: string[]
): boolean {
  if (!filter.trim()) return true;

  return paths.some((path) =>
    normalize(displayValue(readField(record, path))).includes(
      normalize(filter),
    ),
  );
}

function readableColumn(key: string): string {
  const labels: Record<string, string> = {
    id: "ID movimiento",
    tipo: "Tipo",
    tipoMovimiento: "Tipo de movimiento",
    fecha: "Fecha",
    fechaMovimiento: "Fecha del movimiento",
    fechaCreacion: "Fecha de registro",
    createdAt: "Fecha de registro",
    producto: "Producto",
    productoId: "ID producto",
    codigoInterno: "Código",
    codigoProducto: "Código",
    descripcion: "Descripción",
    medicamento: "Medicamento",
    lote: "Lote",
    numeroLote: "Número de lote",
    fechaVencimiento: "Vencimiento",
    cantidad: "Cantidad",
    cantidadAnterior: "Cantidad anterior",
    cantidadNueva: "Cantidad nueva",
    bodega: "Bodega",
    bodegaOrigen: "Bodega origen",
    bodegaDestino: "Bodega destino",
    usuario: "Usuario",
    responsable: "Responsable",
    observaciones: "Observaciones",
    motivo: "Motivo",
    referencia: "Referencia",
    numeroFactura: "Factura",
    existencia: "Existencia",
    existencias: "Existencias",
    estado: "Estado",
    sede: "Sede",
    registroInvima: "Registro INVIMA",
    laboratorio: "Laboratorio",
    disponible: "Disponible",
  };

  if (labels[key]) return labels[key];

  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

function isTechnicalColumn(key: string): boolean {
  if (key === "id") return false;

  return (
    /Id$/.test(key) ||
    /_id$/i.test(key) ||
    ["updatedAt", "deletedAt", "password", "passwordHash", "token"].includes(
      key,
    )
  );
}

function formatCell(key: string, value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "—";
  }

  if (
    [
      "fecha",
      "fechaMovimiento",
      "fechaCreacion",
      "createdAt",
      "fechaVencimiento",
    ].includes(key)
  ) {
    const date = new Date(String(value));

    if (!Number.isNaN(date.getTime())) {
      if (
        key === "fechaVencimiento" ||
        /^\d{4}-\d{2}-\d{2}$/.test(String(value))
      ) {
        return new Intl.DateTimeFormat("es-CO", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "UTC",
        }).format(date);
      }

      return new Intl.DateTimeFormat("es-CO", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Bogota",
      }).format(date);
    }
  }

  if (key === "tipo" || key === "tipoMovimiento") {
    return (
      movementLabels[String(value)] ?? displayValue(value).replaceAll("_", " ")
    );
  }

  if (key === "estado") {
    return displayValue(value).replaceAll("_", " ");
  }

  return displayValue(value);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "No fue posible completar la operación.";
}

async function requestRecords(
  endpoint: string,
  signal?: AbortSignal,
): Promise<DataRecord[]> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "GET",
    headers: getHeaders(),
    signal,
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        "La sesión no está autorizada. Verifica que hayas iniciado sesión.",
      );
    }

    if (response.status === 403) {
      throw new Error(
        "Tu usuario no tiene permisos para consultar este reporte.",
      );
    }

    throw new Error(
      `No fue posible consultar el reporte. Código HTTP ${response.status}.`,
    );
  }

  const data: unknown = await response.json();

  return extractRecords(data);
}

const filterPanelStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))",
  gap: "12px",
  alignItems: "end",
  padding: "12px",
  minWidth: 0,
  border: "1px solid var(--s007-border)",
  borderRadius: "8px",
  background: "var(--s007-surface)",
  boxSizing: "border-box",
} as const;

const filterLabelStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  minWidth: 0,
  width: "100%",
  fontSize: "12px",
  fontWeight: 500,
  color: "var(--s007-muted)",
} as const;

const filterInputStyle = {
  width: "100%",
  minWidth: 0,
  maxWidth: "100%",
  height: "36px",
  padding: "0 10px",
  border: "1px solid var(--s007-border)",
  borderRadius: "8px",
  background: "var(--s007-control)",
  color: "var(--s007-text)",
  fontFamily: "inherit",
  fontSize: "12px",
  fontWeight: 400,
  boxSizing: "border-box",
} as const;

const buttonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  minHeight: "36px",
  padding: "8px 12px",
  border: "1px solid var(--s007-border)",
  borderRadius: "8px",
  background: "var(--s007-control)",
  color: "var(--s007-heading)",
  fontFamily: "inherit",
  fontSize: "12px",
  fontWeight: 500,
  cursor: "pointer",
  boxSizing: "border-box",
} as const;

export default function InventoryMovements() {
  const [reportType, setReportType] = useState<ReportType>("movements");

  const [movements, setMovements] = useState<DataRecord[]>([]);

  const [stock, setStock] = useState<DataRecord[]>([]);

  const [loading, setLoading] = useState(false);

  const [downloading, setDownloading] = useState<ExportFormat | null>(null);

  const [error, setError] = useState("");

  const [actionError, setActionError] = useState("");

  const [filters, setFilters] = useState<ReportFilters>({
    ...initialFilters,
  });

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [hasQueried, setHasQueried] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const [generatingReceiptId, setGeneratingReceiptId] = useState<number | null>(
    null,
  );

  useEffect(() => {
    if (!hasQueried) return;
    const controller = new AbortController();

    const endpoint =
      reportType === "movements" ? endpoints.movements : endpoints.stock;

    requestRecords(endpoint, controller.signal)
      .then((records) => {
        if (controller.signal.aborted) return;

        if (reportType === "movements") {
          setMovements(records.map(normalizeMovementRecord));
        } else {
          setStock(records);
        }

        setError("");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;

        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [hasQueried, reportType, reloadKey]);

  const records = reportType === "movements" ? movements : stock;

  const updateFilter = (field: keyof ReportFilters, value: string) => {
    setFilters((previous) => ({
      ...previous,
      [field]: value,
    }));

    setPage(1);
    setHasQueried(true);
  };

  const clearFilters = () => {
    setFilters({ ...initialFilters });
    setPage(1);
    setHasQueried(false);
  };

  const queryAll = () => {
    setFilters({ ...initialFilters });
    setPage(1);
    setHasQueried(true);
  };

  // OPCIONES DE LOS FILTROS

  const typeOptions = useMemo(() => {
    return Array.from(
      new Set(
        records
          .map((record) => readField(record, "tipo", "tipoMovimiento"))
          .filter(
            (value) => value !== undefined && value !== null && value !== "",
          )
          .map(String),
      ),
    ).sort();
  }, [records]);

  const statusOptions = useMemo(() => {
    return Array.from(
      new Set(
        records
          .map((record) => readField(record, "estado", "lote.estado"))
          .filter(
            (value) => value !== undefined && value !== null && value !== "",
          )
          .map(String),
      ),
    ).sort();
  }, [records]);

  const warehouseOptions = useMemo(() => {
    const options = new Set<string>();

    records.forEach((record) => {
      for (const key of [
        "bodega",
        "bodegaOrigen",
        "bodegaDestino",
        "nombreBodega",
        "nombreBodegaOrigen",
        "nombreBodegaDestino",
      ]) {
        const value = displayValue(record[key]);

        if (value !== "—") {
          options.add(value);
        }
      }
    });

    return Array.from(options).sort((a, b) => a.localeCompare(b, "es"));
  }, [records]);

  // FILTRADO DE REPORTES

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const query = normalize(filters.search);

      if (
        query &&
        !Object.entries(record).some(
          ([key, value]) =>
            normalize(formatCell(key, value)).includes(query) ||
            normalize(displayValue(value)).includes(query),
        )
      ) {
        return false;
      }

      if (!matchesField(record, filters.id, "id", "movimientoId")) {
        return false;
      }

      if (
        !matchesField(
          record,
          filters.code,
          "codigoInterno",
          "codigoProducto",
          "codigo",
          "producto.codigoInterno",
          "lote.producto.codigoInterno",
          "lote.productoInventario.codigoInterno",
        )
      ) {
        return false;
      }

      if (
        !matchesField(
          record,
          filters.product,
          "producto",
          "descripcion",
          "medicamento",
          "nombreProducto",
          "producto.descripcion",
          "lote.producto.descripcion",
          "lote.productoInventario.descripcion",
        )
      ) {
        return false;
      }

      if (
        !matchesField(
          record,
          filters.lot,
          "lote",
          "numeroLote",
          "lote.numeroLote",
        )
      ) {
        return false;
      }

      const type = readField(record, "tipo", "tipoMovimiento");

      if (filters.type && String(type) !== filters.type) {
        return false;
      }

      const warehouse = displayValue(
        readField(record, "bodega", "nombreBodega"),
      );

      const origin = displayValue(
        readField(record, "bodegaOrigen", "nombreBodegaOrigen"),
      );

      const destination = displayValue(
        readField(record, "bodegaDestino", "nombreBodegaDestino"),
      );

      if (
        filters.warehouse &&
        warehouse !== filters.warehouse &&
        origin !== filters.warehouse &&
        destination !== filters.warehouse
      ) {
        return false;
      }

      if (filters.origin && origin !== filters.origin) {
        return false;
      }

      if (filters.destination && destination !== filters.destination) {
        return false;
      }

      if (
        !matchesField(
          record,
          filters.reference,
          "referencia",
          "numeroFactura",
          "factura",
        )
      ) {
        return false;
      }

      if (
        !matchesField(
          record,
          filters.responsible,
          "responsable",
          "usuario",
          "nombreUsuario",
          "usuario.nombre",
          "usuario.nombreCompleto",
          "responsable.nombre",
        )
      ) {
        return false;
      }

      if (filters.status) {
        const status = readField(record, "estado", "lote.estado");

        if (String(status) !== filters.status) {
          return false;
        }
      }

      if (filters.from || filters.to) {
        const rawDate =
          reportType === "movements"
            ? readField(
                record,
                "fechaMovimiento",
                "fecha",
                "createdAt",
                "fechaCreacion",
              )
            : readField(record, "fechaVencimiento", "lote.fechaVencimiento");

        if (!rawDate) return false;

        const parsed = new Date(String(rawDate));

        if (Number.isNaN(parsed.getTime())) {
          return false;
        }

        const dateParts = new Intl.DateTimeFormat("en-CA", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          timeZone:
            reportType === "movements" &&
            !/^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))
              ? "America/Bogota"
              : "UTC",
        }).formatToParts(parsed);

        const getPart = (type: string) =>
          dateParts.find((part) => part.type === type)?.value ?? "";

        const date = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;

        if (filters.from && date < filters.from) {
          return false;
        }

        if (filters.to && date > filters.to) {
          return false;
        }
      }

      return true;
    });
  }, [records, filters, reportType]);

  // ORGANIZACIÓN DE COLUMNAS

  const columns = useMemo(() => {
    const keys = new Set<string>();

    records.forEach((record) => {
      Object.keys(record).forEach((key) => {
        if (!isTechnicalColumn(key)) {
          keys.add(key);
        }
      });
    });

    const order =
      reportType === "movements" ? movementColumnOrder : stockColumnOrder;

    const ordered = order.filter((key) => keys.has(key));

    const additional = Array.from(keys).filter((key) => !order.includes(key));

    return [
      ...ordered.filter((key) => key !== "id"),
      ...additional,
      ...(keys.has("id") ? ["id"] : []),
    ];
  }, [records, reportType]);

  // PAGINACIÓN

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / limit));

  const currentPage = Math.min(page, totalPages);

  const pagedRecords = filteredRecords.slice(
    (currentPage - 1) * limit,
    currentPage * limit,
  );

  const changeReport = (type: ReportType) => {
    if (type === reportType) return;

    setReportType(type);
    clearFilters();
    setError("");
    setActionError("");
    setLoading(false);
  };

  const refresh = () => {
    setHasQueried(true);
    setLoading(true);
    setError("");
    setActionError("");

    setReloadKey((previous) => previous + 1);
  };

  // COMPROBANTES PDF

  const generateReceipt = async (record: DataRecord) => {
    const id = Number(record.id);

    if (!Number.isInteger(id) || id <= 0 || generatingReceiptId !== null) {
      return;
    }

    setGeneratingReceiptId(id);
    setActionError("");

    try {
      const result = await createInventoryMovementReceipt(id);

      await downloadInventoryDocument(result.documentoId);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setGeneratingReceiptId(null);
    }
  };

  // DESCARGAR REPORTES CSV Y EXCEL

  const downloadReport = async (format: ExportFormat) => {
    if (downloading !== null) return;

    setDownloading(format);
    setActionError("");

    const endpoint =
      reportType === "movements"
        ? format === "excel"
          ? endpoints.movementsExcel
          : endpoints.movementsExport
        : format === "excel"
          ? endpoints.stockExcel
          : endpoints.stockExport;

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "GET",
        headers: getHeaders(),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error(
            "La sesión no está autorizada. Inicia sesión nuevamente.",
          );
        }

        if (response.status === 403) {
          throw new Error(
            "Tu usuario no tiene permisos para descargar este reporte.",
          );
        }

        throw new Error(
          `No fue posible descargar el reporte. Código HTTP ${response.status}.`,
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      const date = new Date().toISOString().slice(0, 10);

      const extension = format === "excel" ? "xlsx" : "csv";

      const filename =
        reportType === "movements"
          ? `Sistema007_Movimientos_${date}.${extension}`
          : `Sistema007_Existencias_${date}.${extension}`;

      link.href = url;
      link.download = filename;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (err: unknown) {
      setActionError(getErrorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <main className="inventory-page">
      <header className="inventory-header">
        <div>
          <span className="inventory-section-label">
            SISTEMA 007 / INVENTARIO
          </span>

          <h1>Movimientos de inventario</h1>

          <p>
            Consulta los movimientos registrados, verifica las existencias y
            descarga reportes de inventario.
          </p>
        </div>

        <Link to="/inventory" className="inventory-back-button">
          <ArrowLeft size={16} />
          Volver a Inventario
        </Link>
      </header>

      <section
        className="inventory-content"
        style={{
          minWidth: 0,
          fontSize: "12px",
        }}
      >
        <div className="inventory-toolbar">
          <div>
            <h2>Reportes de inventario</h2>

            <span>Selecciona el reporte que deseas consultar.</span>
          </div>
        </div>

        {/* SELECTOR DE REPORTES */}

        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => changeReport("movements")}
            aria-pressed={reportType === "movements"}
            style={{
              ...buttonStyle,
              background:
                reportType === "movements" ? "#087985" : "var(--s007-control)",
              color:
                reportType === "movements" ? "#ffffff" : "var(--s007-heading)",
              borderColor:
                reportType === "movements" ? "#087985" : "var(--s007-border)",
            }}
          >
            Movimientos
          </button>

          <button
            type="button"
            onClick={() => changeReport("stock")}
            aria-pressed={reportType === "stock"}
            style={{
              ...buttonStyle,
              background:
                reportType === "stock" ? "#087985" : "var(--s007-control)",
              color: reportType === "stock" ? "#ffffff" : "var(--s007-heading)",
              borderColor:
                reportType === "stock" ? "#087985" : "var(--s007-border)",
            }}
          >
            Existencias
          </button>
        </div>

        {/* FILTROS DEL REPORTE */}

        <div className="s007-filters" style={filterPanelStyle}>
          <label style={filterLabelStyle}>
            Búsqueda general
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Producto, lote, bodega..."
              style={filterInputStyle}
            />
          </label>

          {reportType === "movements" && (
            <label style={filterLabelStyle}>
              ID movimiento
              <input
                value={filters.id}
                onChange={(event) => updateFilter("id", event.target.value)}
                placeholder="Número de movimiento"
                style={filterInputStyle}
              />
            </label>
          )}

          <label style={filterLabelStyle}>
            Código interno
            <input
              value={filters.code}
              onChange={(event) => updateFilter("code", event.target.value)}
              placeholder="Código del producto"
              style={filterInputStyle}
            />
          </label>

          <label style={filterLabelStyle}>
            Producto
            <input
              value={filters.product}
              onChange={(event) => updateFilter("product", event.target.value)}
              placeholder="Nombre del producto"
              style={filterInputStyle}
            />
          </label>

          <label style={filterLabelStyle}>
            Número de lote
            <input
              value={filters.lot}
              onChange={(event) => updateFilter("lot", event.target.value)}
              placeholder="Número de lote"
              style={filterInputStyle}
            />
          </label>

          <label style={filterLabelStyle}>
            {reportType === "movements"
              ? "Tipo de movimiento"
              : "Tipo de producto"}

            <select
              value={filters.type}
              onChange={(event) => updateFilter("type", event.target.value)}
              style={filterInputStyle}
            >
              <option value="">Todos los tipos</option>

              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {movementLabels[type] ?? type.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>

          {reportType === "movements" ? (
            <>
              <label style={filterLabelStyle}>
                Bodega origen
                <select
                  value={filters.origin}
                  onChange={(event) =>
                    updateFilter("origin", event.target.value)
                  }
                  style={filterInputStyle}
                >
                  <option value="">Todas las bodegas</option>

                  {warehouseOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={filterLabelStyle}>
                Bodega destino
                <select
                  value={filters.destination}
                  onChange={(event) =>
                    updateFilter("destination", event.target.value)
                  }
                  style={filterInputStyle}
                >
                  <option value="">Todas las bodegas</option>

                  {warehouseOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={filterLabelStyle}>
                Referencia
                <input
                  value={filters.reference}
                  onChange={(event) =>
                    updateFilter("reference", event.target.value)
                  }
                  placeholder="Factura o referencia"
                  style={filterInputStyle}
                />
              </label>

              <label style={filterLabelStyle}>
                Responsable
                <input
                  value={filters.responsible}
                  onChange={(event) =>
                    updateFilter("responsible", event.target.value)
                  }
                  placeholder="Nombre del usuario"
                  style={filterInputStyle}
                />
              </label>
            </>
          ) : (
            <>
              <label style={filterLabelStyle}>
                Bodega
                <select
                  value={filters.warehouse}
                  onChange={(event) =>
                    updateFilter("warehouse", event.target.value)
                  }
                  style={filterInputStyle}
                >
                  <option value="">Todas las bodegas</option>

                  {warehouseOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={filterLabelStyle}>
                Estado
                <select
                  value={filters.status}
                  onChange={(event) =>
                    updateFilter("status", event.target.value)
                  }
                  style={filterInputStyle}
                >
                  <option value="">Todos los estados</option>

                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {status.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label style={filterLabelStyle}>
            {reportType === "movements" ? "Fecha desde" : "Vence desde"}

            <input
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(event) => updateFilter("from", event.target.value)}
              style={filterInputStyle}
            />
          </label>

          <label style={filterLabelStyle}>
            {reportType === "movements" ? "Fecha hasta" : "Vence hasta"}

            <input
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(event) => updateFilter("to", event.target.value)}
              style={filterInputStyle}
            />
          </label>

          <label style={filterLabelStyle}>
            Registros por página
            <select
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));

                setPage(1);
              }}
              style={filterInputStyle}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>

          <button type="button" onClick={clearFilters} style={buttonStyle}>
            <Eraser size={15} />
            Limpiar filtros
          </button>

          <button type="button" onClick={queryAll} style={buttonStyle}>
            Consultar todos
          </button>
        </div>

        {/* RESUMEN Y DESCARGAS */}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            margin: "16px 0",
          }}
        >
          <div>
            <strong
              style={{
                color: "var(--s007-heading)",
                fontSize: "14px",
                fontWeight: 600,
              }}
            >
              {reportType === "movements"
                ? "Historial de movimientos"
                : "Reporte de existencias"}
            </strong>

            <p
              style={{
                margin: "5px 0 0",
                color: "var(--s007-muted)",
                fontSize: "12px",
              }}
            >
              {loading
                ? "Consultando información..."
                : `${filteredRecords.length} de ${records.length} registros`}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              style={buttonStyle}
            >
              <RefreshCw size={15} />
              Actualizar
            </button>

            <button
              type="button"
              onClick={() => void downloadReport("csv")}
              disabled={downloading !== null}
              title="Descargar reporte completo"
              style={{
                ...buttonStyle,
                background: "#087985",
                borderColor: "#087985",
                color: "#ffffff",
              }}
            >
              <Download size={15} />

              {downloading === "csv" ? "Descargando..." : "Descargar CSV"}
            </button>

            <button
              type="button"
              onClick={() => void downloadReport("excel")}
              disabled={downloading !== null}
              title="Descargar reporte completo"
              style={{
                ...buttonStyle,
                background: "#217346",
                borderColor: "#217346",
                color: "#ffffff",
              }}
            >
              <Download size={15} />

              {downloading === "excel" ? "Descargando..." : "Descargar Excel"}
            </button>
          </div>
        </div>

        <p
          style={{
            margin: "0 0 12px",
            color: "var(--s007-muted)",
            fontSize: "11px",
          }}
        >
          Los filtros se aplican a la consulta en pantalla. Las descargas
          contienen el reporte completo autorizado.
        </p>

        {/* MENSAJES */}

        {error && (
          <div className="inventory-message" role="alert">
            {error}
          </div>
        )}

        {actionError && (
          <div className="inventory-message" role="alert">
            {actionError}
          </div>
        )}

        {loading && (
          <div className="inventory-message">
            Cargando información del inventario...
          </div>
        )}

        {!loading && !error && !hasQueried && (
          <div className="inventory-empty">
            <h3>Consulta bajo demanda</h3>

            <p>
              Usa los filtros o pulsa «Consultar todos» para consultar este
              reporte.
            </p>
          </div>
        )}

        {!loading && !error && hasQueried && filteredRecords.length === 0 && (
          <div className="inventory-empty">
            <h3>No se encontraron registros</h3>

            <p>
              No hay resultados que coincidan con los filtros seleccionados.
            </p>
          </div>
        )}

        {/* TABLA DE RESULTADOS */}

        {!loading && !error && hasQueried && filteredRecords.length > 0 && (
          <div
            className="inventory-table-container s007-table-wrap"
            style={{
              maxHeight: "min(60vh, 620px)",
              overflow: "auto",
              marginTop: 12,
              minWidth: 0,
              background: "var(--s007-surface)",
            }}
          >
            <table
              className="inventory-table"
              style={{
                width: "100%",
                minWidth: "1150px",
                borderCollapse: "separate",
                borderSpacing: 0,
              }}
            >
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th
                      key={column}
                      style={{
                        position: "sticky",
                        top: 0,
                        zIndex: 2,
                        background: "var(--s007-table-header)",
                        fontSize: "12px",
                        fontWeight: 600,
                        padding: "8px 10px",
                      }}
                    >
                      {column === "id" && reportType === "stock"
                        ? "ID existencia"
                        : readableColumn(column)}
                    </th>
                  ))}

                  {inventoryDocumentsEnabled && reportType === "movements" && (
                    <th
                      style={{
                        position: "sticky",
                        top: 0,
                        zIndex: 2,
                        background: "var(--s007-table-header)",
                      }}
                    >
                      Comprobante
                    </th>
                  )}
                </tr>
              </thead>

              <tbody>
                {pagedRecords.map((record, index) => (
                  <tr key={`${String(record.id ?? index)}-${index}`}>
                    {columns.map((column) => {
                      const value = formatCell(column, record[column]);

                      return (
                        <td
                          key={column}
                          title={value}
                          style={{
                            fontSize: "12px",
                            fontWeight: 400,
                            lineHeight: 1.5,
                            padding: "8px 10px",
                            maxWidth: "260px",
                            overflowWrap: "anywhere",
                            borderColor: "var(--s007-border)",
                          }}
                        >
                          {value}
                        </td>
                      );
                    })}

                    {inventoryDocumentsEnabled &&
                      reportType === "movements" && (
                        <td>
                          {readField(record, "tipo", "tipoMovimiento") ===
                          "DISPENSACION" ? (
                            <span
                              style={{
                                fontSize: "11px",
                                color: "var(--s007-muted)",
                              }}
                            >
                              Soporte de dispensación
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void generateReceipt(record)}
                              disabled={
                                generatingReceiptId !== null ||
                                !Number.isInteger(Number(record.id)) ||
                                Number(record.id) <= 0
                              }
                              style={{
                                ...buttonStyle,
                                minHeight: "30px",
                                padding: "5px 10px",
                                whiteSpace: "nowrap",
                              }}
                            >
                              <FileText size={14} />

                              {generatingReceiptId === Number(record.id)
                                ? "Generando..."
                                : "PDF"}
                            </button>
                          )}
                        </td>
                      )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINACIÓN */}

        {!loading && !error && hasQueried && filteredRecords.length > 0 && (
          <div className="s007-pagination">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Anterior
            </button>

            <span>
              Página {currentPage} de {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

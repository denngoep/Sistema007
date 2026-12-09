import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import InventoryReceipts from "./InventoryReceipts";
import InventoryTransfers from "./InventoryTransfers";
import InventoryAdjustments from "./InventoryAdjustments";
import InventoryExpirations from "./InventoryExpirations";
import InventoryWarehouses from "./InventoryWarehouses";
import { useFunctionalTestAccess } from "../components/functional-test-access";
import {
  readSessionAccessUser,
  sessionEffectiveRoles,
} from "../utils/session-access";

import {
  createInventoryProduct,
  createInventoryReceipt,
  createInventorySupplier,
  getInventoryProducts,
  getInventoryAlerts,
  getInventoryStockMinimumConfigurations,
  getInventorySuppliers,
  getInventoryWarehouses,
  configureInventoryStockMinimum,
  type CreateInventoryProduct,
  type CreateInventorySupplier,
  type InventoryConservationCondition,
  type InventoryInvimaStatus,
  type InventoryProduct,
  type InventoryProductType,
  type InventoryReceiptItem,
  type InventoryReceiptResponse,
  type InventorySupplier,
  type InventoryVerificationResult,
  type InventoryWarehouseOption,
  type InventoryAlertsResponse,
  type InventoryStockAlertItem,
  type InventoryStockMinimumConfiguration,
} from "../services/inventory.service";

import "../styles/Inventory.css";
import "../styles/InventoryEntry.css";

type InventorySection =
  | "home"
  | "products"
  | "entry"
  | "receipts"
  | "transfer"
  | "adjustment"
  | "expiration"
  | "warehouses";

const inventorySections: InventorySection[] = [
  "home",
  "products",
  "entry",
  "receipts",
  "transfer",
  "adjustment",
  "expiration",
  "warehouses",
];

function sectionFromUrl(value: string | null): InventorySection {
  return inventorySections.includes(value as InventorySection)
    ? (value as InventorySection)
    : "home";
}

type ModuleIcon =
  | "entry"
  | "transfer"
  | "adjustment"
  | "expiration"
  | "products"
  | "movements"
  | "supports";

interface InventoryModule {
  id: string;
  title: string;
  description: string;
  icon: ModuleIcon;
  enabled: boolean;
}

interface ReceiptForm {
  numeroFactura: string;
  fechaFactura: string;
  proveedorId: string;
  bodegaDestinoId: string;
  observaciones: string;
}

interface ReceiptRow {
  id: number;
  codigo: string;
  productoId: string;
  numeroLote: string;
  fechaVencimiento: string;
  cantidad: string;
  costoUnitario: string;
  estadoVerificacionInvima: InventoryInvimaStatus;
  temperaturaRegistrada: string;
  humedadRegistrada: string;
  resultadoVerificacion: InventoryVerificationResult;
  observacionesVerificacion: string;
}

interface NewProductForm {
  tipo: InventoryProductType;
  descripcion: string;
  nombre: string;
  concentracion: string;
  formaFarmaceutica: string;
  marca: string;
  laboratorio: string;
  registroInvima: string;
  condicionConservacion: InventoryConservationCondition;
  claseRiesgo: string;
}

const inventoryModules: InventoryModule[] = [
  {
    id: "entry",
    title: "Ingreso de productos",
    description: "Recepción de medicamentos e insumos mediante factura.",
    icon: "entry",
    enabled: true,
  },
  {
    id: "receipts",
    title: "Seguimiento de recepciones",
    description:
      "Consulta las facturas registradas y el estado de su verificación técnica.",
    icon: "movements",
    enabled: true,
  },
  {
    id: "transfer",
    title: "Traslados",
    description: "Movimiento de existencias entre bodegas.",
    icon: "transfer",
    enabled: true,
  },
  {
    id: "adjustment",
    title: "Ajustes de inventario",
    description: "Corrección y justificación de existencias.",
    icon: "adjustment",
    enabled: true,
  },
  {
    id: "expiration",
    title: "Vencimientos",
    description: "Seguimiento y gestión de lotes.",
    icon: "expiration",
    enabled: true,
  },
  {
    id: "products",
    title: "Productos y existencias",
    description: "Consulta de medicamentos, insumos y lotes.",
    icon: "products",
    enabled: true,
  },
  {
    id: "movements",
    title: "Movimientos",
    description: "Consulta, filtra y descarga los movimientos de inventario.",
    icon: "movements",
    enabled: true,
  },
  {
    id: "supports",
    title: "Soportes de movimientos",
    description:
      "Consulta, visualiza, descarga e imprime comprobantes privados.",
    icon: "supports",
    enabled: true,
  },
  {
    id: "warehouses",
    title: "Configuración de bodegas",
    description: "Registra, activa y desactiva bodegas con trazabilidad.",
    icon: "products",
    enabled: true,
  },
];

const emptyReceiptForm: ReceiptForm = {
  numeroFactura: "",
  fechaFactura: "",
  proveedorId: "",
  bodegaDestinoId: "",
  observaciones: "",
};

const emptySupplierForm = (): CreateInventorySupplier => ({
  nit: "",
  razonSocial: "",
  nombreComercial: "",
  telefono: "",
  correo: "",
  direccion: "",
  contacto: "",
});

const emptyNewProductForm = (): NewProductForm => ({
  tipo: "MEDICAMENTO",
  descripcion: "",
  nombre: "",
  concentracion: "",
  formaFarmaceutica: "",
  marca: "",
  laboratorio: "",
  registroInvima: "",
  condicionConservacion: "AMBIENTE",
  claseRiesgo: "",
});

const createEmptyRow = (id: number): ReceiptRow => ({
  id,
  codigo: "",
  productoId: "",
  numeroLote: "",
  fechaVencimiento: "",
  cantidad: "",
  costoUnitario: "",
  estadoVerificacionInvima: "PENDIENTE",
  temperaturaRegistrada: "",
  humedadRegistrada: "",
  resultadoVerificacion: "PENDIENTE",
  observacionesVerificacion: "",
});

const emptyProductFilters = {
  search: "",
  code: "",
  product: "",
  type: "",
  lot: "",
  invima: "",
  warehouse: "",
  status: "",
  stockScope: "",
  expirationFrom: "",
  expirationTo: "",
};

type ProductFilters = typeof emptyProductFilters;

const todayColombia = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
};

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(date));

const formatMoney = (amount: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 2,
  }).format(amount);

const isMedicalDevice = (product: InventoryProduct) =>
  product.tipo === "DISPOSITIVO_MEDICO";

const normalizeSearch = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

function InventoryIcon({
  name,
  size = 24,
}: {
  name: ModuleIcon;
  size?: number;
}) {
  const paths: Record<ModuleIcon, ReactNode> = {
    entry: (
      <>
        <path d="M12 3v12M7 10l5 5 5-5" />
        <path d="M4 17v4h16v-4" />
      </>
    ),
    transfer: (
      <>
        <path d="M4 7h16M16 3l4 4-4 4" />
        <path d="M20 17H4M8 13l-4 4 4 4" />
      </>
    ),
    adjustment: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4.5h6M9 11h6M9 15h4" />
        <path d="M17 17l3-3" />
      </>
    ),
    expiration: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4M17 3v4M3 10h18" />
        <circle cx="12" cy="15" r="3" />
        <path d="M12 13.5V15l1 1" />
      </>
    ),
    products: (
      <>
        <path d="m3 7 9-4 9 4-9 4-9-4Z" />
        <path d="M3 7v10l9 4 9-4" />
        <path d="M12 11v10" />
      </>
    ),
    movements: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v5h5" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    supports: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const modalOverlayStyle = {
  position: "fixed",
  inset: 0,
  zIndex: 1000,
  background: "rgba(4, 24, 47, 0.65)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "20px",
} as const;

const modalPanelStyle = {
  width: "100%",
  maxWidth: "720px",
  maxHeight: "90vh",
  overflowY: "auto",
  background: "var(--s007-surface)",
  color: "var(--s007-text)",
  border: "1px solid var(--s007-border)",
  borderRadius: "8px",
  padding: "20px",
  boxSizing: "border-box",
  boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
} as const;

type InventoryUserRole =
  | "ADMINISTRADOR"
  | "REGENTE_FARMACIA"
  | "AUXILIAR_FARMACIA"
  | "QUIMICO_FARMACEUTICO";

const MANAGEMENT_ROLES: InventoryUserRole[] = [
  "ADMINISTRADOR",
  "REGENTE_FARMACIA",
  "QUIMICO_FARMACEUTICO",
];

type InventoryAlertKind = "bajoStock" | "agotados" | "proximos" | "vencidos";

const MODULES_BY_ROLE: Record<InventoryUserRole, ReadonlySet<string>> = {
  ADMINISTRADOR: new Set(inventoryModules.map((module) => module.id)),
  REGENTE_FARMACIA: new Set(inventoryModules.map((module) => module.id)),
  QUIMICO_FARMACEUTICO: new Set(inventoryModules.map((module) => module.id)),
  AUXILIAR_FARMACIA: new Set([
    "products",
    "movements",
    "receipts",
    "transfer",
    "expiration",
  ]),
};

function getInventoryUserRoles(): InventoryUserRole[] {
  return sessionEffectiveRoles(readSessionAccessUser()).filter(
    (role): role is InventoryUserRole =>
      role === "ADMINISTRADOR" ||
      role === "REGENTE_FARMACIA" ||
      role === "AUXILIAR_FARMACIA" ||
      role === "QUIMICO_FARMACEUTICO",
  );
}

function Inventory() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const userRoles = getInventoryUserRoles();
  const functionalTestAccess = useFunctionalTestAccess();

  const canManageInventory =
    functionalTestAccess ||
    userRoles.some((role) => MANAGEMENT_ROLES.includes(role));

  const canManageWarehouses =
    functionalTestAccess ||
    userRoles.includes("ADMINISTRADOR") ||
    userRoles.some((role) => MANAGEMENT_ROLES.includes(role));

  const allowedModules = functionalTestAccess
    ? new Set(inventoryModules.map((module) => module.id))
    : new Set(
        userRoles.flatMap((role) => [...MODULES_BY_ROLE[role]]),
      );

  const visibleModules = inventoryModules.filter((module) =>
    allowedModules.has(module.id),
  );

  const nextRowId = useRef(2);

  const requestedSection = sectionFromUrl(searchParams.get("section"));

  const sectionAllowed =
    requestedSection === "home" ||
    (requestedSection === "entry" &&
      canManageInventory) ||
    (requestedSection !== "entry" && allowedModules.has(requestedSection));

  const section = sectionAllowed ? requestedSection : "home";

  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [alerts, setAlerts] = useState<InventoryAlertsResponse | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertsError, setAlertsError] = useState("");
  const [activeAlert, setActiveAlert] = useState<InventoryAlertKind | null>(null);
  const [stockMinimumConfigurations, setStockMinimumConfigurations] = useState<
    InventoryStockMinimumConfiguration[]
  >([]);
  const [stockMinimumForm, setStockMinimumForm] = useState({
    productoInventarioId: "",
    bodegaId: "",
    stockMinimo: "",
  });
  const [stockMinimumSaving, setStockMinimumSaving] = useState(false);
  const [stockMinimumError, setStockMinimumError] = useState("");

  // FILTROS DE PRODUCTOS Y EXISTENCIAS

  const [productFilters, setProductFilters] = useState<ProductFilters>({
    ...emptyProductFilters,
  });

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [hasProductQuery, setHasProductQuery] = useState(false);

  const updateProductFilter = (field: keyof ProductFilters, value: string) => {
    setProductFilters((previous) => ({
      ...previous,
      [field]: value,
    }));

    setPage(1);
    setHasProductQuery(Boolean(value));
  };

  const resetProductFilters = () => {
    setProductFilters({ ...emptyProductFilters });
    setPage(1);
    setHasProductQuery(false);
  };

  const [suppliers, setSuppliers] = useState<InventorySupplier[]>([]);
  const [warehouses, setWarehouses] = useState<InventoryWarehouseOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");

  const [receiptForm, setReceiptForm] = useState<ReceiptForm>({
    ...emptyReceiptForm,
  });

  const [receiptRows, setReceiptRows] = useState<ReceiptRow[]>([
    createEmptyRow(1),
  ]);

  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [receiptResult, setReceiptResult] =
    useState<InventoryReceiptResponse | null>(null);

  const goToSection = (next: InventorySection) => {
    setSearchParams(next === "home" ? {} : { section: next });
  };

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);

  const [supplierForm, setSupplierForm] =
    useState<CreateInventorySupplier>(emptySupplierForm);

  const [supplierSaving, setSupplierSaving] = useState(false);
  const [supplierError, setSupplierError] = useState("");

  const [productModalOpen, setProductModalOpen] = useState(false);

  const [newProductForm, setNewProductForm] =
    useState<NewProductForm>(emptyNewProductForm);

  const [productSaving, setProductSaving] = useState(false);
  const [newProductError, setNewProductError] = useState("");

  const [productTargetRowId, setProductTargetRowId] = useState<number | null>(
    null,
  );

  const loadInventory = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getInventoryProducts();

      setProducts(data.productos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible consultar el inventario.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    getInventoryProducts()
      .then((data) => {
        if (active) {
          setProducts(data.productos);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "No fue posible consultar el inventario.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const loadInventoryAlerts = async () => {
    setAlertsLoading(true);
    setAlertsError("");
    try {
      const alertData = await getInventoryAlerts();
      setAlerts(alertData);
      if (canManageInventory) {
        const configurations = await getInventoryStockMinimumConfigurations();
        setStockMinimumConfigurations(configurations);
      }
    } catch (err) {
      setAlertsError(
        err instanceof Error
          ? err.message
          : "No fue posible consultar las alertas operativas.",
      );
    } finally {
      setAlertsLoading(false);
    }
  };

  useEffect(() => {
    if (section !== "home") return;

    let active = true;
    const configurationsRequest = canManageInventory
      ? getInventoryStockMinimumConfigurations()
      : Promise.resolve(null);

    Promise.all([getInventoryAlerts(), configurationsRequest])
      .then(([alertData, configurations]) => {
        if (!active) return;
        setAlerts(alertData);
        if (configurations) setStockMinimumConfigurations(configurations);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setAlertsError(
          err instanceof Error
            ? err.message
            : "No fue posible consultar las alertas operativas.",
        );
      })
      .finally(() => {
        if (active) setAlertsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [section, canManageInventory]);

  useEffect(() => {
    if (!canManageInventory || section !== "home") return;
    if (warehouses.length > 0) return;
    void getInventoryWarehouses().then(setWarehouses).catch(() => undefined);
  }, [canManageInventory, section, warehouses.length]);

  useEffect(() => {
    if (section !== "entry") return;

    let active = true;

    const loadCatalogs = async () => {
      setCatalogLoading(true);
      setCatalogError("");

      try {
        const [supplierData, warehouseData] = await Promise.all([
          getInventorySuppliers(),
          getInventoryWarehouses(),
        ]);

        if (!active) return;

        setSuppliers(supplierData);
        setWarehouses(warehouseData);
      } catch (err) {
        if (active) {
          setCatalogError(
            err instanceof Error
              ? err.message
              : "No fue posible cargar proveedores y bodegas.",
          );
        }
      } finally {
        if (active) setCatalogLoading(false);
      }
    };

    void loadCatalogs();

    return () => {
      active = false;
    };
  }, [section]);

  // EXISTENCIAS Y DISPONIBILIDAD

  const rows = useMemo(() => {
    const today = todayColombia();

    return products.flatMap((product) =>
      product.lotes.flatMap((batch) =>
        batch.existencias.map((stock) => {
          const expired = batch.fechaVencimiento.slice(0, 10) < today;

          const available =
            product.estado === "ACTIVO" &&
            batch.estado === "DISPONIBLE" &&
            stock.bodega.activa &&
            stock.bodega.permiteDispensacion &&
            !expired &&
            stock.cantidad > 0;

          return {
            id: stock.id,
            product,
            batch,
            stock,
            expired,
            available,
          };
        }),
      ),
    );
  }, [products]);

  // BODEGAS DISPONIBLES PARA FILTRAR

  const warehouseOptions = useMemo(() => {
    const options = new Map<number, string>();

    rows.forEach(({ stock }) => {
      options.set(
        stock.bodegaId,
        `${stock.bodega.nombre} - ${stock.bodega.sede.nombre}`,
      );
    });

    return Array.from(options, ([id, name]) => ({
      id,
      name,
    })).sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [rows]);

  // FILTRADO DE PRODUCTOS

  const filteredRows = useMemo(() => {
    const matches = (value: unknown, filter: string) =>
      normalizeSearch(value).includes(normalizeSearch(filter));

    return rows.filter((row) => {
      const { product, batch, stock, expired, available } = row;

      const generalMatch = [
        product.codigoInterno,
        product.codigoBarras,
        product.descripcion,
        product.tipo,
        product.marca,
        product.laboratorio,
        product.registroInvima,
        product.claseRiesgo,
        batch.numeroLote,
        stock.bodega.nombre,
        stock.bodega.sede.nombre,
      ].some((field) => matches(field, productFilters.search));

      if (!generalMatch) return false;

      if (!matches(product.codigoInterno, productFilters.code)) {
        return false;
      }

      if (!matches(product.descripcion, productFilters.product)) {
        return false;
      }

      if (productFilters.type && product.tipo !== productFilters.type) {
        return false;
      }

      if (!matches(batch.numeroLote, productFilters.lot)) {
        return false;
      }

      if (!matches(product.registroInvima, productFilters.invima)) {
        return false;
      }

      if (
        productFilters.warehouse &&
        stock.bodegaId !== Number(productFilters.warehouse)
      ) {
        return false;
      }

      const expirationDate = batch.fechaVencimiento.slice(0, 10);

      if (
        productFilters.expirationFrom &&
        expirationDate < productFilters.expirationFrom
      ) {
        return false;
      }

      if (
        productFilters.expirationTo &&
        expirationDate > productFilters.expirationTo
      ) {
        return false;
      }

      if (productFilters.status === "DISPONIBLE" && !available) {
        return false;
      }

      if (productFilters.status === "VENCIDO" && !expired) {
        return false;
      }

      if (productFilters.status === "NO_DISPONIBLE" && (available || expired)) {
        return false;
      }

      if (
        productFilters.stockScope === "NO_CONFORMES" &&
        stock.bodega.permiteDispensacion
      ) {
        return false;
      }

      return true;
    });
  }, [rows, productFilters]);

  // RESULTADOS Y PAGINACIÓN

  const filteredProductCount = new Set(
    filteredRows.map((row) => row.product.id),
  ).size;

  const filteredUnits = filteredRows.reduce(
    (total, row) => total + row.stock.cantidad,
    0,
  );

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / limit));

  const currentPage = Math.min(page, totalPages);

  const pagedRows = filteredRows.slice(
    (currentPage - 1) * limit,
    currentPage * limit,
  );

  const activeProducts = useMemo(
    () => products.filter((product) => product.estado === "ACTIVO"),
    [products],
  );

  const availableWarehouses = warehouses.filter(
    (warehouse) => warehouse.permiteDispensacion,
  );

  const totalUnits = rows.reduce((total, row) => total + row.stock.cantidad, 0);

  const enabledWarehouseUnits = rows.reduce(
    (total, row) => total + (row.available ? row.stock.cantidad : 0),
    0,
  );

  const nonConformingUnits = rows.reduce(
    (total, row) =>
      total + (!row.stock.bodega.permiteDispensacion ? row.stock.cantidad : 0),
    0,
  );

  const hasActiveProductFilters = Object.values(productFilters).some(Boolean);
  const showProductResults = hasProductQuery || hasActiveProductFilters;

  const openProducts = (status = "", stockScope = "") => {
    setProductFilters({
      ...emptyProductFilters,
      ...(status ? { status } : {}),
      ...(stockScope ? { stockScope } : {}),
    });
    setPage(1);
    setHasProductQuery(true);
    goToSection("products");
  };

  const alertItems = useMemo<InventoryStockAlertItem[]>(() => {
    if (!alerts || !activeAlert) return [];
    if (activeAlert === "bajoStock") return alerts.bajoStock;
    if (activeAlert === "agotados") return alerts.agotados;
    if (activeAlert === "vencidos") return alerts.vencidos;
    return [
      ...alerts.proximosAVencer.hasta30,
      ...alerts.proximosAVencer.de31a60,
      ...alerts.proximosAVencer.de61a90,
    ];
  }, [activeAlert, alerts]);

  const configuredMinimum = stockMinimumConfigurations.find(
    (configuration) =>
      configuration.productoInventarioId === Number(stockMinimumForm.productoInventarioId) &&
      configuration.bodegaId === Number(stockMinimumForm.bodegaId),
  );

  const saveStockMinimum = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const productoInventarioId = Number(stockMinimumForm.productoInventarioId);
    const bodegaId = Number(stockMinimumForm.bodegaId);
    const stockMinimo = Number(stockMinimumForm.stockMinimo);
    if (!Number.isInteger(productoInventarioId) || !Number.isInteger(bodegaId) || !Number.isInteger(stockMinimo) || stockMinimo < 0) {
      setStockMinimumError("Selecciona producto, bodega y un stock mínimo válido.");
      return;
    }
    setStockMinimumSaving(true);
    setStockMinimumError("");
    try {
      await configureInventoryStockMinimum({ productoInventarioId, bodegaId, stockMinimo });
      await loadInventoryAlerts();
    } catch (err) {
      setStockMinimumError(
        err instanceof Error ? err.message : "No fue posible guardar el stock mínimo.",
      );
    } finally {
      setStockMinimumSaving(false);
    }
  };

  // RESUMEN DE RECEPCIÓN

  const validDraftRows = receiptRows.filter(
    (row) =>
      row.productoId !== "" ||
      row.codigo.trim() !== "" ||
      row.numeroLote.trim() !== "" ||
      row.fechaVencimiento !== "" ||
      row.cantidad.trim() !== "" ||
      row.costoUnitario.trim() !== "" ||
      row.temperaturaRegistrada.trim() !== "" ||
      row.humedadRegistrada.trim() !== "" ||
      row.observacionesVerificacion.trim() !== "",
  );

  const receiptTotalUnits = validDraftRows.reduce(
    (total, row) =>
      total + (Number(row.cantidad) > 0 ? Number(row.cantidad) : 0),
    0,
  );

  const receiptTotalValue = validDraftRows.reduce(
    (total, row) =>
      total +
      (Number(row.cantidad) > 0 ? Number(row.cantidad) : 0) *
        (Number(row.costoUnitario) || 0),
    0,
  );

  const receiptConformingUnits = validDraftRows.reduce(
    (total, row) =>
      total +
      (row.resultadoVerificacion === "CONFORME"
        ? Math.max(0, Number(row.cantidad) || 0)
        : 0),
    0,
  );

  const receiptPendingUnits = validDraftRows.reduce(
    (total, row) =>
      total +
      (row.resultadoVerificacion === "PENDIENTE"
        ? Math.max(0, Number(row.cantidad) || 0)
        : 0),
    0,
  );

  const receiptNonConformingUnits = validDraftRows.reduce(
    (total, row) =>
      total +
      (row.resultadoVerificacion === "NO_CONFORME"
        ? Math.max(0, Number(row.cantidad) || 0)
        : 0),
    0,
  );

  const updateReceiptField = (field: keyof ReceiptForm, value: string) => {
    setReceiptForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setFormError("");
  };

  const updateRow = <K extends keyof ReceiptRow>(
    id: number,
    field: K,
    value: ReceiptRow[K],
  ) => {
    setReceiptRows((previous) =>
      previous.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );

    setFormError("");
  };

  const findProductByCode = (code: string) => {
    const value = code.trim().toLowerCase();

    if (!value) return undefined;

    return activeProducts.find(
      (product) =>
        String(product.codigoInterno).toLowerCase() === value ||
        product.codigoBarras?.trim().toLowerCase() === value,
    );
  };

  const changeRowCode = (id: number, code: string) => {
    const match = findProductByCode(code);

    setReceiptRows((previous) =>
      previous.map((row) =>
        row.id === id
          ? {
              ...row,
              codigo: code,
              productoId: match ? String(match.id) : "",
              estadoVerificacionInvima:
                match && match.tipo === "INSUMO" && !match.registroInvima
                  ? "NO_APLICA"
                  : row.estadoVerificacionInvima,
            }
          : row,
      ),
    );

    setFormError("");
  };

  const chooseRowProduct = (id: number, productId: string) => {
    const product = activeProducts.find(
      (item) => item.id === Number(productId),
    );

    setReceiptRows((previous) =>
      previous.map((row) =>
        row.id === id
          ? {
              ...row,
              productoId: productId,
              codigo: product ? String(product.codigoInterno) : "",
              estadoVerificacionInvima:
                product && product.tipo === "INSUMO" && !product.registroInvima
                  ? "NO_APLICA"
                  : row.estadoVerificacionInvima,
            }
          : row,
      ),
    );

    setFormError("");
  };

  const addRow = () => {
    setReceiptRows((previous) => [
      ...previous,
      createEmptyRow(nextRowId.current++),
    ]);

    setFormError("");
  };

  const removeRow = (id: number) => {
    setReceiptRows((previous) =>
      previous.length === 1
        ? [createEmptyRow(nextRowId.current++)]
        : previous.filter((row) => row.id !== id),
    );

    setFormError("");
  };

  const resetReceipt = () => {
    setReceiptForm({ ...emptyReceiptForm });
    setReceiptRows([createEmptyRow(nextRowId.current++)]);
    setFormError("");
    setReceiptResult(null);
  };

  // NAVEGACIÓN ENTRE MÓDULOS

  const openModule = (module: InventoryModule) => {
    if (
      !module.enabled ||
      !visibleModules.some((item) => item.id === module.id)
    ) {
      return;
    }

    if (module.id === "products") {
      resetProductFilters();
      goToSection("products");
    }

    if (module.id === "entry") {
      if (!canManageInventory) return;

      resetReceipt();
      goToSection("entry");
    }

    if (module.id === "receipts") {
      goToSection("receipts");
    }

    if (module.id === "transfer") {
      goToSection("transfer");
    }

    if (module.id === "adjustment") {
      if (!canManageInventory) return;

      goToSection("adjustment");
    }

    if (module.id === "expiration") {
      goToSection("expiration");
    }

    if (module.id === "warehouses") {
      if (!canManageInventory) return;

      goToSection("warehouses");
    }

    if (module.id === "movements") {
      navigate("/inventory/movements");
    }

    if (module.id === "supports") {
      navigate("/inventory/supports");
    }
  };

  // REGISTRO DE PROVEEDORES

  const updateSupplierField = (
    field: keyof CreateInventorySupplier,
    value: string,
  ) => {
    setSupplierForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setSupplierError("");
  };

  const submitSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (supplierSaving) return;

    const nit = supplierForm.nit.trim();
    const razonSocial = supplierForm.razonSocial.trim();

    if (!nit || !razonSocial) {
      setSupplierError("El NIT y la razón social son obligatorios.");
      return;
    }

    setSupplierSaving(true);
    setSupplierError("");

    try {
      const created = await createInventorySupplier({
        nit,
        razonSocial,
        nombreComercial: supplierForm.nombreComercial?.trim() || undefined,
        telefono: supplierForm.telefono?.trim() || undefined,
        correo: supplierForm.correo?.trim() || undefined,
        direccion: supplierForm.direccion?.trim() || undefined,
        contacto: supplierForm.contacto?.trim() || undefined,
      });

      setSuppliers((previous) =>
        [...previous.filter((item) => item.id !== created.id), created].sort(
          (a, b) => a.razonSocial.localeCompare(b.razonSocial, "es"),
        ),
      );

      setReceiptForm((previous) => ({
        ...previous,
        proveedorId: String(created.id),
      }));

      setSupplierModalOpen(false);
      setSupplierForm(emptySupplierForm());
    } catch (err) {
      setSupplierError(
        err instanceof Error
          ? err.message
          : "No fue posible registrar el proveedor.",
      );
    } finally {
      setSupplierSaving(false);
    }
  };

  // REGISTRO DE PRODUCTOS

  const updateNewProductField = <K extends keyof NewProductForm>(
    field: K,
    value: NewProductForm[K],
  ) => {
    setNewProductForm((previous) => ({
      ...previous,
      [field]: value,
    }));

    setNewProductError("");
  };

  const openProductModal = (rowId: number) => {
    setProductTargetRowId(rowId);
    setNewProductForm(emptyNewProductForm());
    setNewProductError("");
    setProductModalOpen(true);
  };

  const submitNewProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (productSaving) return;

    setNewProductError("");

    const form = newProductForm;

    const descripcion =
      form.tipo === "MEDICAMENTO"
        ? [
            form.nombre.trim(),
            form.concentracion.trim(),
            form.formaFarmaceutica.trim(),
          ]
            .filter(Boolean)
            .join(" ")
        : form.descripcion.trim();

    if (
      form.tipo === "MEDICAMENTO" &&
      (!form.nombre.trim() ||
        !form.concentracion.trim() ||
        !form.formaFarmaceutica.trim())
    ) {
      setNewProductError(
        "Completa el nombre, concentración y forma farmacéutica.",
      );
      return;
    }

    if (!descripcion) {
      setNewProductError("La descripción del producto es obligatoria.");
      return;
    }

    if (form.tipo === "DISPOSITIVO_MEDICO" && !form.claseRiesgo) {
      setNewProductError(
        "Selecciona la clase de riesgo del dispositivo médico.",
      );
      return;
    }

    const payload: CreateInventoryProduct = {
      tipo: form.tipo,
      descripcion,
      marca: form.marca.trim() || undefined,
      laboratorio: form.laboratorio.trim() || undefined,
      registroInvima: form.registroInvima.trim() || undefined,
      condicionConservacion: form.condicionConservacion,
      claseRiesgo:
        form.tipo === "DISPOSITIVO_MEDICO" ? form.claseRiesgo : undefined,
    };

    if (form.tipo === "MEDICAMENTO") {
      payload.medicamento = {
        nombre: form.nombre.trim(),
        concentracion: form.concentracion.trim(),
        formaFarmaceutica: form.formaFarmaceutica.trim(),
      };
    }

    setProductSaving(true);

    try {
      const previousIds = new Set(products.map((product) => product.id));

      const created = await createInventoryProduct(payload);

      const result = created as unknown as {
        id?: number;
        producto?: { id?: number };
        productoInventario?: { id?: number };
      };

      const createdId =
        result.id ?? result.producto?.id ?? result.productoInventario?.id;

      const catalog = await getInventoryProducts();

      setProducts(catalog.productos);

      const match =
        catalog.productos.find((product) => product.id === createdId) ??
        catalog.productos.find(
          (product) =>
            !previousIds.has(product.id) && product.descripcion === descripcion,
        );

      if (!match) {
        setNewProductError(
          "El producto se creó, pero no apareció en el catálogo. Actualiza el inventario antes de continuar.",
        );
        return;
      }

      if (productTargetRowId !== null) {
        setReceiptRows((previous) =>
          previous.map((row) =>
            row.id === productTargetRowId
              ? {
                  ...row,
                  productoId: String(match.id),
                  codigo: String(match.codigoInterno),
                  estadoVerificacionInvima:
                    match.tipo === "INSUMO" && !match.registroInvima
                      ? "NO_APLICA"
                      : "PENDIENTE",
                }
              : row,
          ),
        );
      }

      setProductModalOpen(false);
      setProductTargetRowId(null);
      setNewProductForm(emptyNewProductForm());
      setFormError("");
    } catch (err) {
      setNewProductError(
        err instanceof Error
          ? err.message
          : "No fue posible registrar el producto.",
      );
    } finally {
      setProductSaving(false);
    }
  };

  // VALIDACIÓN DE RECEPCIÓN TÉCNICA

  const validateReceiptRows = (): InventoryReceiptItem[] | null => {
    const populated = validDraftRows;

    if (!populated.length) {
      setFormError("Agrega al menos un producto antes de confirmar.");
      return null;
    }

    const seen = new Set<string>();
    const items: InventoryReceiptItem[] = [];

    for (const row of populated) {
      const number = receiptRows.findIndex((item) => item.id === row.id) + 1;

      const product = activeProducts.find(
        (item) => item.id === Number(row.productoId),
      );

      if (!product) {
        setFormError(
          `Fila ${number}: selecciona un producto válido del catálogo.`,
        );
        return null;
      }

      const numeroLote = row.numeroLote.trim();

      if (!numeroLote) {
        setFormError(`Fila ${number}: ingresa el número de lote.`);
        return null;
      }

      if (!row.fechaVencimiento) {
        setFormError(`Fila ${number}: ingresa la fecha de vencimiento.`);
        return null;
      }

      if (row.fechaVencimiento < todayColombia()) {
        setFormError(`Fila ${number}: no puedes ingresar un lote vencido.`);
        return null;
      }

      const cantidad = Number(row.cantidad);

      if (
        !row.cantidad.trim() ||
        !Number.isInteger(cantidad) ||
        cantidad <= 0
      ) {
        setFormError(
          `Fila ${number}: la cantidad debe ser un entero mayor que cero.`,
        );
        return null;
      }

      if (
        row.costoUnitario.trim() &&
        (!Number.isFinite(Number(row.costoUnitario)) ||
          Number(row.costoUnitario) < 0)
      ) {
        setFormError(`Fila ${number}: el costo unitario no es válido.`);
        return null;
      }

      const existingBatch = product.lotes.find(
        (batch) =>
          batch.numeroLote.trim().toLowerCase() === numeroLote.toLowerCase(),
      );

      if (
        existingBatch &&
        existingBatch.fechaVencimiento.slice(0, 10) !== row.fechaVencimiento
      ) {
        setFormError(
          `Fila ${number}: el lote ${numeroLote} ya existe con vencimiento ${formatDate(existingBatch.fechaVencimiento)}.`,
        );
        return null;
      }

      const key = `${product.id}|${numeroLote.toLowerCase()}`;

      if (seen.has(key)) {
        setFormError(
          `Fila ${number}: este producto y lote ya aparecen en otra fila.`,
        );
        return null;
      }

      seen.add(key);

      if (
        row.temperaturaRegistrada.trim() &&
        !Number.isFinite(Number(row.temperaturaRegistrada))
      ) {
        setFormError(`Fila ${number}: la temperatura no es válida.`);
        return null;
      }

      if (
        row.humedadRegistrada.trim() &&
        (!Number.isFinite(Number(row.humedadRegistrada)) ||
          Number(row.humedadRegistrada) < 0 ||
          Number(row.humedadRegistrada) > 100)
      ) {
        setFormError(`Fila ${number}: la humedad debe estar entre 0 y 100 %.`);
        return null;
      }

      if (row.resultadoVerificacion === "CONFORME") {
        if (
          row.estadoVerificacionInvima !== "VIGENTE" &&
          row.estadoVerificacionInvima !== "NO_APLICA"
        ) {
          setFormError(
            `Fila ${number}: para marcar conforme, INVIMA debe estar vigente o no aplicar.`,
          );
          return null;
        }

        if (
          row.estadoVerificacionInvima === "VIGENTE" &&
          !product.registroInvima?.trim()
        ) {
          setFormError(
            `Fila ${number}: registra el número INVIMA del producto en el catálogo antes de marcarlo como vigente.`,
          );
          return null;
        }

        const requiresTemperature =
          product.condicionConservacion === "CADENA_FRIO" ||
          product.condicionConservacion === "OTRA" ||
          product.temperaturaMinima !== null ||
          product.temperaturaMaxima !== null;

        if (requiresTemperature && !row.temperaturaRegistrada.trim()) {
          setFormError(
            `Fila ${number}: registra la temperatura para verificar este producto.`,
          );
          return null;
        }

        const temperature = Number(row.temperaturaRegistrada);

        if (
          row.temperaturaRegistrada.trim() &&
          ((product.temperaturaMinima !== null &&
            temperature < product.temperaturaMinima) ||
            (product.temperaturaMaxima !== null &&
              temperature > product.temperaturaMaxima))
        ) {
          setFormError(
            `Fila ${number}: temperatura fuera del rango configurado; no marques conforme.`,
          );
          return null;
        }

        if (product.humedadMaxima !== null && !row.humedadRegistrada.trim()) {
          setFormError(
            `Fila ${number}: registra la humedad para verificar la conservación.`,
          );
          return null;
        }

        if (
          product.humedadMaxima !== null &&
          row.humedadRegistrada.trim() &&
          Number(row.humedadRegistrada) > product.humedadMaxima
        ) {
          setFormError(
            `Fila ${number}: la humedad supera el máximo configurado.`,
          );
          return null;
        }
      }

      const item: InventoryReceiptItem = {
        productoId: product.id,
        numeroLote,
        fechaVencimiento: row.fechaVencimiento,
        cantidad,
        estadoVerificacionInvima: row.estadoVerificacionInvima,
        resultadoVerificacion: row.resultadoVerificacion,
      };

      if (row.costoUnitario.trim()) {
        item.costoUnitario = Number(row.costoUnitario);
      }

      if (row.temperaturaRegistrada.trim()) {
        item.temperaturaRegistrada = Number(row.temperaturaRegistrada);
      }

      if (row.humedadRegistrada.trim()) {
        item.humedadRegistrada = Number(row.humedadRegistrada);
      }

      if (row.observacionesVerificacion.trim()) {
        item.observacionesVerificacion = row.observacionesVerificacion.trim();
      }

      items.push(item);
    }

    return items;
  };

  // CONFIRMAR RECEPCIÓN

  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saving) return;

    setFormError("");

    if (
      !receiptForm.numeroFactura.trim() ||
      !receiptForm.fechaFactura ||
      !receiptForm.proveedorId ||
      !receiptForm.bodegaDestinoId
    ) {
      setFormError("Completa los datos obligatorios de la factura.");
      return;
    }

    if (
      !availableWarehouses.some(
        (warehouse) => warehouse.id === Number(receiptForm.bodegaDestinoId),
      )
    ) {
      setFormError("Selecciona una bodega de recepción válida.");
      return;
    }

    const items = validateReceiptRows();

    if (!items) return;

    const total = items.reduce((sum, item) => sum + item.cantidad, 0);

    const conformes = items
      .filter((item) => item.resultadoVerificacion === "CONFORME")
      .reduce((sum, item) => sum + item.cantidad, 0);

    const pendientes = items
      .filter((item) => item.resultadoVerificacion === "PENDIENTE")
      .reduce((sum, item) => sum + item.cantidad, 0);

    const noConformes = items
      .filter((item) => item.resultadoVerificacion === "NO_CONFORME")
      .reduce((sum, item) => sum + item.cantidad, 0);

    const confirmed = window.confirm(
      `¿Confirmas la recepción de ${total} unidades de la factura ${receiptForm.numeroFactura.trim()}?\n\n` +
        `Conformes: ${conformes}\n` +
        `Pendientes: ${pendientes}\n` +
        `No conformes: ${noConformes}\n\n` +
        "Solo las unidades conformes podrán actualizar las existencias disponibles.",
    );

    if (!confirmed) return;

    setSaving(true);
    setReceiptResult(null);

    try {
      const result = await createInventoryReceipt({
        numeroFactura: receiptForm.numeroFactura.trim(),
        fechaFactura: receiptForm.fechaFactura,
        proveedorId: Number(receiptForm.proveedorId),
        bodegaDestinoId: Number(receiptForm.bodegaDestinoId),
        observaciones: receiptForm.observaciones.trim() || undefined,
        productos: items,
      });

      setReceiptResult(result);
      setReceiptForm({ ...emptyReceiptForm });
      setReceiptRows([createEmptyRow(nextRowId.current++)]);

      await loadInventory();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "No fue posible registrar el ingreso.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="inventory-page">
      {/* ENCABEZADO */}

      <header className="inventory-header">
        <div>
          <span className="inventory-section-label">
            SISTEMA 007 / INVENTARIO
          </span>

          <h1>
            {section === "home"
              ? "Gestión de inventario"
              : section === "products"
                ? "Productos y existencias"
                : section === "receipts"
                  ? "Seguimiento de recepciones"
                  : section === "transfer"
                    ? "Traslados de inventario"
                    : section === "adjustment"
                      ? "Ajustes de inventario"
                      : section === "expiration"
                        ? "Vencimientos de inventario"
                        : section === "warehouses"
                          ? "Configuración de bodegas"
                          : "Ingreso de productos"}
          </h1>

          <p>
            {section === "home"
              ? "Administra y controla los procesos del inventario farmacéutico."
              : section === "products"
                ? "Consulta los productos, lotes y existencias por bodega."
                : section === "receipts"
                  ? "Consulta las facturas registradas y el resultado de su verificación técnica."
                  : section === "transfer"
                    ? "Traslada existencias entre bodegas con control de lotes y cantidades."
                    : section === "adjustment"
                      ? "Registra conteos físicos, identifica diferencias y realiza ajustes justificados con trazabilidad."
                      : section === "expiration"
                        ? "Consulta los lotes vencidos y próximos a vencer y gestiona sus existencias."
                        : section === "warehouses"
                          ? "Consulta, registra y administra las bodegas disponibles para operaciones nuevas."
                          : "Registra la recepción y verificación técnica de medicamentos e insumos mediante factura física."}
          </p>
        </div>

        <button
          type="button"
          className="inventory-back-button"
          onClick={() =>
            section === "home" ? navigate("/dashboard") : goToSection("home")
          }
        >
          <ArrowLeft size={16} />

          {section === "home" ? "Volver al panel" : "Volver a Inventario"}
        </button>
      </header>

      {/* RESUMEN GENERAL */}

      {section === "home" && (
        <>
          <section className="inventory-overview">
            <div className="inventory-overview-heading">
              <span className="inventory-eyebrow">RESUMEN GENERAL</span>

              <h2>Estado del inventario</h2>

              <p>Información actual de los productos registrados.</p>
            </div>

            {error && <div className="inventory-message">{error}</div>}

            <div className="inventory-stats-grid">
              <button type="button" className="inventory-stat-card" onClick={() => openProducts()}>
                <span>Productos registrados</span>

                <strong>{loading ? "—" : products.length}</strong>

                <small>Medicamentos e insumos</small>
              </button>

              <button type="button" className="inventory-stat-card" onClick={() => openProducts()}>
                <span>Unidades registradas</span>

                <strong>{loading ? "—" : totalUnits}</strong>

                <small>Existencias actuales en bodegas</small>
              </button>

              <button type="button" className="inventory-stat-card" onClick={() => openProducts("DISPONIBLE")}>
                <span>Unidades disponibles</span>

                <strong>{loading ? "—" : enabledWarehouseUnits}</strong>

                <small>En bodegas habilitadas</small>
              </button>

              <button type="button" className="inventory-stat-card" onClick={() => openProducts("", "NO_CONFORMES")}>
                <span>Unidades no conformes</span>

                <strong>{loading ? "—" : nonConformingUnits}</strong>

                <small>En bodegas no habilitadas</small>
              </button>
            </div>

            <div className="inventory-alerts" aria-live="polite">
              <div className="inventory-alerts__heading">
                <div>
                  <span className="inventory-eyebrow">ALERTAS OPERATIVAS</span>
                  <h3>Existencias aptas para dispensación</h3>
                  <p>
                    Excluye lotes vencidos, bloqueados y existencias en Productos No Conformes.
                  </p>
                </div>
                {alerts && (
                  <small>
                    Próximos: {alerts.resumen.proximos30} hasta 30 días, {alerts.resumen.proximos60} de 31 a 60 y {alerts.resumen.proximos90} de 61 a 90.
                  </small>
                )}
              </div>

              {alertsLoading && <div className="inventory-message">Actualizando alertas…</div>}
              {alertsError && <div className="inventory-message inventory-alerts__error">{alertsError}</div>}

              {!alertsLoading && alerts && (
                <>
                  <div className="inventory-alerts__grid">
                    <button type="button" className={`inventory-alert-card inventory-alert-card--warning ${activeAlert === "bajoStock" ? "is-active" : ""}`} onClick={() => setActiveAlert("bajoStock")}>
                      <span>Bajo stock</span><strong>{alerts.resumen.bajoStock}</strong><small>Configuraciones en umbral</small>
                    </button>
                    <button type="button" className={`inventory-alert-card inventory-alert-card--danger ${activeAlert === "agotados" ? "is-active" : ""}`} onClick={() => setActiveAlert("agotados")}>
                      <span>Productos agotados</span><strong>{alerts.resumen.agotados}</strong><small>Sin unidades aptas</small>
                    </button>
                    <button type="button" className={`inventory-alert-card inventory-alert-card--info ${activeAlert === "proximos" ? "is-active" : ""}`} onClick={() => setActiveAlert("proximos")}>
                      <span>Próximos a vencer</span><strong>{alerts.resumen.proximosAVencer}</strong><small>Dentro de 90 días</small>
                    </button>
                    <button type="button" className={`inventory-alert-card inventory-alert-card--danger ${activeAlert === "vencidos" ? "is-active" : ""}`} onClick={() => setActiveAlert("vencidos")}>
                      <span>Productos vencidos</span><strong>{alerts.resumen.vencidos}</strong><small>En bodega operativa</small>
                    </button>
                  </div>

                  {activeAlert && (
                    <div className="inventory-alerts__detail">
                      <div className="inventory-alerts__detail-heading">
                        <h4>{activeAlert === "bajoStock" ? "Productos con bajo stock" : activeAlert === "agotados" ? "Productos agotados" : activeAlert === "proximos" ? "Lotes próximos a vencer" : "Lotes vencidos"}</h4>
                        <button type="button" onClick={() => setActiveAlert(null)}>Cerrar detalle</button>
                      </div>
                      {alertItems.length === 0 ? (
                        <p>No hay registros para esta alerta.</p>
                      ) : (
                        <div className="inventory-alerts__detail-list">
                          {alertItems.map((item) => (
                            <article key={`${item.productoInventarioId}-${item.bodegaId ?? item.loteId}`}>
                              <strong>{item.producto}</strong>
                              <span>{item.codigoInterno ? `Código ${item.codigoInterno}` : "Sin código interno"}</span>
                              {item.numeroLote ? <span>Lote {item.numeroLote} · vence {formatDate(item.fechaVencimiento ?? "")}</span> : <span>{item.bodega} · stock apto {item.stockApto} / mínimo {item.stockMinimo}</span>}
                              {item.diasParaVencer !== undefined && <small>{item.diasParaVencer < 0 ? "Vencido" : `${item.diasParaVencer} días para vencer`}</small>}
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {canManageInventory && (
                <form className="inventory-stock-minimum" onSubmit={saveStockMinimum}>
                  <div>
                    <h4>Configurar stock mínimo</h4>
                    <p>Solo aplica a bodegas activas habilitadas para dispensación.</p>
                  </div>
                  <label>Producto
                    <select value={stockMinimumForm.productoInventarioId} onChange={(event) => setStockMinimumForm((current) => ({ ...current, productoInventarioId: event.target.value }))}>
                      <option value="">Selecciona un producto</option>
                      {activeProducts.map((product) => <option key={product.id} value={product.id}>{product.descripcion}</option>)}
                    </select>
                  </label>
                  <label>Bodega
                    <select value={stockMinimumForm.bodegaId} onChange={(event) => setStockMinimumForm((current) => ({ ...current, bodegaId: event.target.value }))}>
                      <option value="">Selecciona una bodega</option>
                      {warehouses.filter((warehouse) => warehouse.permiteDispensacion && warehouse.tipo !== "NO_CONFORMES").map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.nombre} · {warehouse.sede.nombre}</option>)}
                    </select>
                  </label>
                  <label>Unidades mínimas
                    <input type="number" min="0" step="1" value={stockMinimumForm.stockMinimo} onChange={(event) => setStockMinimumForm((current) => ({ ...current, stockMinimo: event.target.value }))} placeholder="0" />
                  </label>
                  <button type="submit" disabled={stockMinimumSaving}>{stockMinimumSaving ? "Guardando…" : "Guardar umbral"}</button>
                  {configuredMinimum && <small className="inventory-stock-minimum__current">Configurado actualmente: {configuredMinimum.stockMinimo} unidades.</small>}
                  {stockMinimumError && <p className="inventory-alerts__error">{stockMinimumError}</p>}
                </form>
              )}
            </div>
          </section>

          <section className="inventory-operations">
            <div className="inventory-operations-heading">
              <h2>Operaciones de inventario</h2>

              <p>Selecciona el proceso que deseas realizar.</p>
            </div>

            <div className="inventory-modules-grid">
              {visibleModules.map((module) => (
                <button
                  key={module.id}
                  type="button"
                  className={`inventory-module-card ${
                    !module.enabled ? "inventory-module-disabled" : ""
                  }`}
                  onClick={() => openModule(module)}
                  disabled={!module.enabled}
                >
                  <span className="inventory-module-icon">
                    <InventoryIcon name={module.icon} />
                  </span>

                  <span className="inventory-module-information">
                    <strong>{module.title}</strong>
                    <small>{module.description}</small>
                  </span>

                  <span
                    className={`inventory-module-status ${
                      module.enabled ? "inventory-module-ready" : ""
                    }`}
                  >
                    {module.enabled ? "Ingresar" : "Por integrar"}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {/* SUBMÓDULOS */}

      {allowedModules.has("receipts") && section === "receipts" && (
        <InventoryReceipts />
      )}

      {allowedModules.has("transfer") && section === "transfer" && (
        <InventoryTransfers onSuccess={loadInventory} />
      )}

      {allowedModules.has("adjustment") && section === "adjustment" && (
        <InventoryAdjustments onSuccess={loadInventory} />
      )}

      {allowedModules.has("expiration") && section === "expiration" && (
        <InventoryExpirations onSuccess={loadInventory} />
      )}

      {canManageWarehouses && section === "warehouses" && (
        <InventoryWarehouses />
      )}

      {/* PRODUCTOS Y EXISTENCIAS */}

      {section === "products" && (
        <section className="inventory-content inventory-products-page">
          <div className="inventory-toolbar">
            <div>
              <h2>Catálogo de productos</h2>

              <span>{products.length} productos registrados</span>
            </div>
          </div>

          {/* FILTROS DEL CATÁLOGO */}

          <div className="inventory-products-filters s007-filters">
            <label>
              Búsqueda general
              <input
                type="search"
                value={productFilters.search}
                onChange={(event) =>
                  updateProductFilter("search", event.target.value)
                }
                placeholder="Producto, código, lote o INVIMA"
              />
            </label>

            <label>
              Código interno
              <input
                value={productFilters.code}
                onChange={(event) =>
                  updateProductFilter("code", event.target.value)
                }
                placeholder="Código del producto"
              />
            </label>

            <label>
              Producto
              <input
                value={productFilters.product}
                onChange={(event) =>
                  updateProductFilter("product", event.target.value)
                }
                placeholder="Nombre del producto"
              />
            </label>

            <label>
              Tipo de producto
              <select
                value={productFilters.type}
                onChange={(event) =>
                  updateProductFilter("type", event.target.value)
                }
              >
                <option value="">Todos los tipos</option>

                <option value="MEDICAMENTO">Medicamento</option>

                <option value="DISPOSITIVO_MEDICO">Dispositivo médico</option>

                <option value="INSUMO">Insumo</option>
              </select>
            </label>

            <label>
              Número de lote
              <input
                value={productFilters.lot}
                onChange={(event) =>
                  updateProductFilter("lot", event.target.value)
                }
                placeholder="Número de lote"
              />
            </label>

            <label>
              Registro INVIMA
              <input
                value={productFilters.invima}
                onChange={(event) =>
                  updateProductFilter("invima", event.target.value)
                }
                placeholder="Registro sanitario"
              />
            </label>

            <label>
              Bodega
              <select
                value={productFilters.warehouse}
                onChange={(event) =>
                  updateProductFilter("warehouse", event.target.value)
                }
              >
                <option value="">Todas las bodegas</option>

                {warehouseOptions.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Estado
              <select
                value={productFilters.status}
                onChange={(event) =>
                  updateProductFilter("status", event.target.value)
                }
              >
                <option value="">Todos los estados</option>

                <option value="DISPONIBLE">Disponible</option>

                <option value="NO_DISPONIBLE">No disponible</option>

                <option value="VENCIDO">Vencido</option>
              </select>
            </label>

            <label>
              Ubicación operativa
              <select
                value={productFilters.stockScope}
                onChange={(event) =>
                  updateProductFilter("stockScope", event.target.value)
                }
              >
                <option value="">Todas las ubicaciones</option>
                <option value="NO_CONFORMES">Productos no conformes</option>
              </select>
            </label>

            <label>
              Vence desde
              <input
                type="date"
                value={productFilters.expirationFrom}
                max={productFilters.expirationTo || undefined}
                onChange={(event) =>
                  updateProductFilter("expirationFrom", event.target.value)
                }
              />
            </label>

            <label>
              Vence hasta
              <input
                type="date"
                value={productFilters.expirationTo}
                min={productFilters.expirationFrom || undefined}
                onChange={(event) =>
                  updateProductFilter("expirationTo", event.target.value)
                }
              />
            </label>

            <label>
              Registros por página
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
              className="inventory-products-clear"
              onClick={resetProductFilters}
            >
              Limpiar filtros
            </button>

            <button type="button" className="inventory-products-clear" onClick={() => { setHasProductQuery(true); setPage(1); }}>
              Consultar todos
            </button>
          </div>

          {/* RESULTADOS */}

          {!loading && !error && showProductResults && (
            <div className="inventory-products-results">
              <span>
                <strong>{filteredProductCount}</strong> productos
              </span>

              <span>
                <strong>{filteredRows.length}</strong> registros de existencias
              </span>

              <span>
                <strong>{filteredUnits}</strong> unidades
              </span>
            </div>
          )}

          {loading && (
            <div className="inventory-message">Cargando inventario...</div>
          )}

          {error && <div className="inventory-message">{error}</div>}

          {!loading && !error && !showProductResults && (
            <div className="inventory-empty"><h3>Consulta bajo demanda</h3><p>Usa los filtros o pulsa «Consultar todos» para consultar productos y existencias.</p></div>
          )}

          {!loading && !error && showProductResults && filteredRows.length === 0 && (
            <div className="inventory-empty">
              <h3>No se encontraron productos</h3>

              <p>
                No existen registros que coincidan con los filtros
                seleccionados.
              </p>
            </div>
          )}

          {/* TABLA DE EXISTENCIAS */}

          {!loading && !error && showProductResults && filteredRows.length > 0 && (
            <div className="inventory-table-container s007-table-wrap">
              <table className="inventory-table inventory-products-table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Producto</th>
                    <th>Tipo</th>
                    <th>Registro INVIMA</th>
                    <th>Clase de riesgo</th>
                    <th>Lote</th>
                    <th>Vencimiento</th>
                    <th>Bodega</th>
                    <th>Existencia</th>
                    <th>Estado</th>
                  </tr>
                </thead>

                <tbody>
                  {pagedRows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.product.codigoInterno}</td>

                      <td>
                        <strong className="inventory-product-name">
                          {row.product.descripcion}
                        </strong>

                        <small>
                          {row.product.laboratorio || "Sin laboratorio"}
                        </small>
                      </td>

                      <td>
                        {row.product.tipo === "DISPOSITIVO_MEDICO"
                          ? "Dispositivo médico"
                          : row.product.tipo === "MEDICAMENTO"
                            ? "Medicamento"
                            : "Insumo"}
                      </td>

                      <td>{row.product.registroInvima || "Sin registrar"}</td>

                      <td>
                        {isMedicalDevice(row.product)
                          ? row.product.claseRiesgo
                            ? `Clase ${row.product.claseRiesgo}`
                            : "Sin registrar"
                          : "—"}
                      </td>

                      <td>{row.batch.numeroLote}</td>

                      <td className="s007-nowrap">
                        {formatDate(row.batch.fechaVencimiento)}
                      </td>

                      <td>{row.stock.bodega.nombre}</td>

                      <td>
                        <strong>{row.stock.cantidad}</strong>
                      </td>

                      <td>
                        <span
                          className={`inventory-status ${
                            row.available
                              ? "inventory-status-available"
                              : "inventory-status-unavailable"
                          }`}
                        >
                          {row.expired
                            ? "Vencido"
                            : row.available
                              ? "Disponible"
                              : "No disponible"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* PAGINACIÓN */}

          {!loading && !error && showProductResults && filteredRows.length > 0 && (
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
      )}

      {/* RECEPCIÓN DE PRODUCTOS */}

      {canManageInventory &&
        section === "entry" && (
          <section className="inventory-content inventory-entry-content">
            <div className="inventory-toolbar inventory-entry-toolbar">
              <div>
                <h2>Recepción por factura</h2>

                <span>
                  Completa la factura y registra cada lote en una fila.
                </span>
              </div>
            </div>

            {catalogLoading && (
              <div className="inventory-message">
                Cargando proveedores y bodegas...
              </div>
            )}

            {catalogError && (
              <div className="inventory-receipt-error">{catalogError}</div>
            )}

            {error && <div className="inventory-receipt-error">{error}</div>}

            {receiptResult && (
              <div className="inventory-receipt-success" role="status">
                <h3>
                  {receiptResult.numeroIngreso
                    ? "Ingreso registrado correctamente"
                    : "Recepción registrada correctamente"}
                </h3>

                {receiptResult.numeroIngreso ? (
                  <p>
                    Número de ingreso:{" "}
                    <strong>{receiptResult.numeroIngreso}</strong>
                  </p>
                ) : (
                  <p>
                    La recepción quedó registrada, pero no se generó un ingreso
                    de existencias porque no hay productos conformes.
                  </p>
                )}

                <div className="inventory-receipt-success-details">
                  <span>
                    <strong>Factura:</strong> {receiptResult.numeroFactura}
                  </span>

                  <span>
                    <strong>Proveedor:</strong> {receiptResult.proveedor}
                  </span>

                  <span>
                    <strong>Bodega:</strong> {receiptResult.bodegaDestino}
                  </span>

                  <span>
                    <strong>Estado:</strong> {receiptResult.estado}
                  </span>

                  <span>
                    <strong>Conformes:</strong> {receiptResult.totalConformes}
                  </span>

                  <span>
                    <strong>Pendientes:</strong> {receiptResult.totalPendientes}
                  </span>

                  <span>
                    <strong>No conformes:</strong>{" "}
                    {receiptResult.totalNoConformes}
                  </span>
                </div>

                <p>
                  Solo los productos conformes se incorporan a las existencias
                  disponibles.
                </p>
              </div>
            )}

            <form onSubmit={submitReceipt} className="inventory-entry-form">
              <div className="inventory-entry-header">
                <div className="inventory-entry-section-title">
                  <h3>Datos de la factura</h3>

                  <span>Información general</span>
                </div>

                <div className="inventory-entry-fields">
                  <div className="inventory-receipt-field">
                    <label htmlFor="receipt-number">Número de factura</label>

                    <input
                      id="receipt-number"
                      type="text"
                      value={receiptForm.numeroFactura}
                      onChange={(event) =>
                        updateReceiptField("numeroFactura", event.target.value)
                      }
                      placeholder="Ej. FAC-001"
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="inventory-receipt-field">
                    <label htmlFor="receipt-date">Fecha de factura</label>

                    <input
                      id="receipt-date"
                      type="date"
                      value={receiptForm.fechaFactura}
                      onChange={(event) =>
                        updateReceiptField("fechaFactura", event.target.value)
                      }
                      required
                    />
                  </div>

                  <div className="inventory-receipt-field">
                    <div className="inventory-entry-label-line">
                      <label htmlFor="receipt-supplier">Proveedor</label>

                      <button
                        type="button"
                        className="inventory-entry-text-action"
                        onClick={() => {
                          setSupplierForm(emptySupplierForm());
                          setSupplierError("");
                          setSupplierModalOpen(true);
                        }}
                      >
                        + Nuevo
                      </button>
                    </div>

                    <select
                      id="receipt-supplier"
                      value={receiptForm.proveedorId}
                      onChange={(event) =>
                        updateReceiptField("proveedorId", event.target.value)
                      }
                      required
                    >
                      <option value="">Seleccionar proveedor</option>

                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.razonSocial} - {supplier.nit}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="inventory-receipt-field">
                    <label htmlFor="receipt-warehouse">Bodega de destino</label>

                    <select
                      id="receipt-warehouse"
                      value={receiptForm.bodegaDestinoId}
                      onChange={(event) =>
                        updateReceiptField(
                          "bodegaDestinoId",
                          event.target.value,
                        )
                      }
                      required
                    >
                      <option value="">Seleccionar bodega</option>

                      {availableWarehouses.map((warehouse) => (
                        <option key={warehouse.id} value={warehouse.id}>
                          {warehouse.nombre} - {warehouse.sede.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="inventory-receipt-field inventory-entry-observations">
                    <label htmlFor="receipt-observations">
                      Observaciones generales (opcional)
                    </label>

                    <input
                      id="receipt-observations"
                      type="text"
                      value={receiptForm.observaciones}
                      onChange={(event) =>
                        updateReceiptField("observaciones", event.target.value)
                      }
                      placeholder="Novedades generales de la factura"
                    />
                  </div>
                </div>
              </div>

              {/* DETALLE DE RECEPCIÓN */}

              <div className="inventory-entry-detail">
                <div className="inventory-entry-detail-heading">
                  <div>
                    <h3>Detalle de recepción</h3>

                    <p>
                      Escribe el código o selecciona el producto. Registra cada
                      lote en su propia fila.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="inventory-receipt-add"
                    onClick={addRow}
                    disabled={saving}
                  >
                    + Agregar fila
                  </button>
                </div>

                <div className="inventory-entry-table-scroll">
                  <table className="inventory-entry-table">
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Producto</th>
                        <th>Lote</th>
                        <th>Vencimiento</th>
                        <th>Cantidad</th>
                        <th>Costo unit.</th>
                        <th>Número INVIMA</th>
                        <th>Estado INVIMA</th>
                        <th>Clase de riesgo</th>
                        <th>Temp. °C</th>
                        <th>Humedad %</th>
                        <th>Verificación</th>
                        <th>Observaciones</th>
                        <th>Acción</th>
                      </tr>
                    </thead>

                    <tbody>
                      {receiptRows.map((row, index) => {
                        const selectedProduct = activeProducts.find(
                          (product) => product.id === Number(row.productoId),
                        );

                        const suggestions =
                          row.codigo.trim() && !selectedProduct
                            ? activeProducts
                                .filter((product) =>
                                  [
                                    product.codigoInterno,
                                    product.codigoBarras,
                                    product.descripcion,
                                    product.marca,
                                    product.laboratorio,
                                  ].some((value) =>
                                    String(value ?? "")
                                      .toLowerCase()
                                      .includes(
                                        row.codigo.trim().toLowerCase(),
                                      ),
                                  ),
                                )
                                .slice(0, 15)
                            : [];

                        const existingBatch = selectedProduct?.lotes.find(
                          (batch) =>
                            batch.numeroLote.trim().toLowerCase() ===
                            row.numeroLote.trim().toLowerCase(),
                        );

                        const medicalDevice = selectedProduct
                          ? isMedicalDevice(selectedProduct)
                          : false;

                        const invimaNumber = selectedProduct
                          ? selectedProduct.registroInvima?.trim() ||
                            "Sin registrar"
                          : "";

                        return (
                          <tr key={row.id}>
                            <td>
                              <input
                                className="inventory-entry-code"
                                aria-label={`Código fila ${index + 1}`}
                                value={row.codigo}
                                onChange={(event) =>
                                  changeRowCode(row.id, event.target.value)
                                }
                                placeholder="Código"
                                list={`product-codes-${row.id}`}
                                autoComplete="off"
                              />

                              <datalist id={`product-codes-${row.id}`}>
                                {activeProducts.map((product) => (
                                  <option
                                    key={product.id}
                                    value={String(product.codigoInterno)}
                                  >
                                    {product.descripcion}
                                  </option>
                                ))}
                              </datalist>
                            </td>

                            <td>
                              <div className="inventory-entry-product-cell">
                                <select
                                  aria-label={`Producto fila ${index + 1}`}
                                  value={row.productoId}
                                  onChange={(event) =>
                                    chooseRowProduct(row.id, event.target.value)
                                  }
                                >
                                  <option value="">Seleccionar producto</option>

                                  {selectedProduct && (
                                    <option value={selectedProduct.id}>
                                      {selectedProduct.descripcion}
                                    </option>
                                  )}

                                  {(suggestions.length
                                    ? suggestions
                                    : !row.codigo.trim()
                                      ? activeProducts
                                      : []
                                  )
                                    .filter(
                                      (product) =>
                                        product.id !== selectedProduct?.id,
                                    )
                                    .map((product) => (
                                      <option
                                        key={product.id}
                                        value={product.id}
                                      >
                                        {product.codigoInterno} -{" "}
                                        {product.descripcion}
                                      </option>
                                    ))}
                                </select>

                                <button
                                  type="button"
                                  className="inventory-entry-new-product"
                                  onClick={() => openProductModal(row.id)}
                                  disabled={saving}
                                  title="Registrar un producto nuevo"
                                >
                                  + Nuevo producto
                                </button>

                                {selectedProduct && (
                                  <small
                                    title={`Conservación: ${selectedProduct.condicionConservacion}`}
                                  >
                                    {selectedProduct.laboratorio ||
                                      "Sin laboratorio"}
                                  </small>
                                )}

                                {row.codigo.trim() &&
                                  !selectedProduct &&
                                  suggestions.length === 0 && (
                                    <small className="inventory-entry-not-found">
                                      Código no encontrado
                                    </small>
                                  )}
                              </div>
                            </td>

                            <td>
                              <input
                                className="inventory-entry-lot"
                                aria-label={`Lote fila ${index + 1}`}
                                value={row.numeroLote}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "numeroLote",
                                    event.target.value,
                                  )
                                }
                                placeholder="Lote"
                                title={
                                  existingBatch
                                    ? `Lote existente. Vence ${formatDate(existingBatch.fechaVencimiento)}`
                                    : ""
                                }
                              />
                            </td>

                            <td>
                              <input
                                className="inventory-entry-date"
                                type="date"
                                aria-label={`Vencimiento fila ${index + 1}`}
                                value={row.fechaVencimiento}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "fechaVencimiento",
                                    event.target.value,
                                  )
                                }
                              />
                            </td>

                            <td>
                              <input
                                className="inventory-entry-small-number"
                                type="number"
                                min="1"
                                step="1"
                                aria-label={`Cantidad fila ${index + 1}`}
                                value={row.cantidad}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "cantidad",
                                    event.target.value,
                                  )
                                }
                                placeholder="0"
                              />
                            </td>

                            <td>
                              <input
                                className="inventory-entry-cost"
                                type="number"
                                min="0"
                                step="0.01"
                                aria-label={`Costo unitario fila ${index + 1}`}
                                value={row.costoUnitario}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "costoUnitario",
                                    event.target.value,
                                  )
                                }
                                placeholder="Opcional"
                              />
                            </td>

                            <td>
                              <input
                                type="text"
                                readOnly
                                aria-label={`Número INVIMA fila ${index + 1}`}
                                value={invimaNumber}
                                title={
                                  selectedProduct
                                    ? invimaNumber
                                    : "Número de registro INVIMA del producto"
                                }
                                style={{
                                  minWidth: "150px",
                                  width: "100%",
                                  background: "var(--s007-header)",
                                  color: "var(--s007-text)",
                                  fontSize: "12px",
                                  cursor: "default",
                                }}
                              />
                            </td>

                            <td>
                              <select
                                className="inventory-entry-status-select"
                                aria-label={`Estado INVIMA fila ${index + 1}`}
                                value={row.estadoVerificacionInvima}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "estadoVerificacionInvima",
                                    event.target.value as InventoryInvimaStatus,
                                  )
                                }
                              >
                                <option value="PENDIENTE">Pendiente</option>

                                <option value="VIGENTE">Vigente</option>

                                <option value="NO_VIGENTE">No vigente</option>

                                <option value="NO_APLICA">No aplica</option>
                              </select>
                            </td>

                            <td>
                              {medicalDevice ? (
                                <input
                                  type="text"
                                  readOnly
                                  aria-label={`Clase de riesgo fila ${index + 1}`}
                                  value={
                                    selectedProduct?.claseRiesgo
                                      ? `Clase ${selectedProduct.claseRiesgo}`
                                      : "Sin registrar"
                                  }
                                  style={{
                                    minWidth: "120px",
                                    width: "100%",
                                    background: "var(--s007-header)",
                                    color: "var(--s007-text)",
                                    fontSize: "12px",
                                    cursor: "default",
                                  }}
                                />
                              ) : (
                                <span
                                  style={{
                                    display: "block",
                                    textAlign: "center",
                                    color: "var(--s007-muted)",
                                    fontSize: "12px",
                                  }}
                                >
                                  {selectedProduct ? "—" : ""}
                                </span>
                              )}
                            </td>

                            <td>
                              <input
                                className="inventory-entry-measure"
                                type="number"
                                step="any"
                                aria-label={`Temperatura fila ${index + 1}`}
                                value={row.temperaturaRegistrada}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "temperaturaRegistrada",
                                    event.target.value,
                                  )
                                }
                                placeholder="°C"
                              />
                            </td>

                            <td>
                              <input
                                className="inventory-entry-measure"
                                type="number"
                                min="0"
                                max="100"
                                step="any"
                                aria-label={`Humedad fila ${index + 1}`}
                                value={row.humedadRegistrada}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "humedadRegistrada",
                                    event.target.value,
                                  )
                                }
                                placeholder="%"
                              />
                            </td>

                            <td>
                              <select
                                className="inventory-entry-status-select"
                                aria-label={`Verificación fila ${index + 1}`}
                                value={row.resultadoVerificacion}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "resultadoVerificacion",
                                    event.target
                                      .value as InventoryVerificationResult,
                                  )
                                }
                              >
                                <option value="PENDIENTE">Pendiente</option>

                                <option value="CONFORME">Conforme</option>

                                <option value="NO_CONFORME">No conforme</option>
                              </select>
                            </td>

                            <td>
                              <input
                                className="inventory-entry-notes"
                                aria-label={`Observaciones fila ${index + 1}`}
                                value={row.observacionesVerificacion}
                                onChange={(event) =>
                                  updateRow(
                                    row.id,
                                    "observacionesVerificacion",
                                    event.target.value,
                                  )
                                }
                                placeholder="Opcional"
                              />
                            </td>

                            <td>
                              <button
                                type="button"
                                className="inventory-receipt-remove inventory-entry-remove"
                                onClick={() => removeRow(row.id)}
                                disabled={saving}
                                title="Quitar fila"
                                aria-label={`Quitar fila ${index + 1}`}
                              >
                                ×
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="inventory-entry-table-bottom">
                  <span>
                    Los productos pendientes o no conformes no aumentan las
                    existencias disponibles.
                  </span>
                </div>
              </div>

              {/* TOTALES Y CONFIRMACIÓN */}

              <div className="inventory-entry-bottom">
                <div className="inventory-entry-totals">
                  <span>
                    <strong>{validDraftRows.length}</strong> lotes
                  </span>

                  <span>
                    <strong>{receiptTotalUnits}</strong> unidades
                  </span>

                  <span>
                    <strong>{receiptConformingUnits}</strong> conformes
                  </span>

                  <span>
                    <strong>{receiptPendingUnits}</strong> pendientes
                  </span>

                  <span>
                    <strong>{receiptNonConformingUnits}</strong> no conformes
                  </span>

                  <span>
                    Valor: <strong>{formatMoney(receiptTotalValue)}</strong>
                  </span>
                </div>

                <div className="inventory-receipt-footer">
                  <button
                    type="button"
                    className="inventory-receipt-cancel"
                    onClick={resetReceipt}
                    disabled={saving}
                  >
                    Limpiar
                  </button>

                  <button
                    type="submit"
                    className="inventory-receipt-submit"
                    disabled={
                      saving ||
                      loading ||
                      catalogLoading ||
                      !!catalogError ||
                      !!error ||
                      validDraftRows.length === 0
                    }
                  >
                    {saving ? "Registrando ingreso..." : "Confirmar recepción"}
                  </button>
                </div>
              </div>

              {formError && (
                <div className="inventory-receipt-error" role="alert">
                  {formError}
                </div>
              )}
            </form>
          </section>
        )}

      {/* MODAL DE NUEVO PROVEEDOR */}

      {canManageInventory && supplierModalOpen && (
        <div style={modalOverlayStyle}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-modal-title"
            style={{
              ...modalPanelStyle,
              maxWidth: "640px",
            }}
          >
            <div className="inventory-entry-modal-heading">
              <div>
                <span className="inventory-eyebrow">
                  REGISTRO DE PROVEEDORES
                </span>

                <h2 id="supplier-modal-title">Nuevo proveedor</h2>

                <p>
                  Registra los datos del proveedor para asociarlo a la factura.
                </p>
              </div>

              <button
                type="button"
                className="inventory-entry-modal-close"
                onClick={() => {
                  if (!supplierSaving) {
                    setSupplierModalOpen(false);
                    setSupplierError("");
                  }
                }}
                disabled={supplierSaving}
                aria-label="Cerrar ventana"
              >
                ×
              </button>
            </div>

            <form onSubmit={submitSupplier}>
              <div className="inventory-receipt-grid">
                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-nit">NIT (obligatorio)</label>

                  <input
                    id="supplier-nit"
                    value={supplierForm.nit}
                    onChange={(event) =>
                      updateSupplierField("nit", event.target.value)
                    }
                    maxLength={30}
                    placeholder="Ej. 900123456-7"
                    required
                    autoFocus
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-name">
                    Razón social (obligatoria)
                  </label>

                  <input
                    id="supplier-name"
                    value={supplierForm.razonSocial}
                    onChange={(event) =>
                      updateSupplierField("razonSocial", event.target.value)
                    }
                    maxLength={150}
                    placeholder="Nombre legal del proveedor"
                    required
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-commercial">
                    Nombre comercial (opcional)
                  </label>

                  <input
                    id="supplier-commercial"
                    value={supplierForm.nombreComercial ?? ""}
                    onChange={(event) =>
                      updateSupplierField("nombreComercial", event.target.value)
                    }
                    maxLength={150}
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-phone">Teléfono (opcional)</label>

                  <input
                    id="supplier-phone"
                    type="tel"
                    value={supplierForm.telefono ?? ""}
                    onChange={(event) =>
                      updateSupplierField("telefono", event.target.value)
                    }
                    maxLength={30}
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-email">Correo (opcional)</label>

                  <input
                    id="supplier-email"
                    type="email"
                    value={supplierForm.correo ?? ""}
                    onChange={(event) =>
                      updateSupplierField("correo", event.target.value)
                    }
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="supplier-contact">
                    Persona de contacto (opcional)
                  </label>

                  <input
                    id="supplier-contact"
                    value={supplierForm.contacto ?? ""}
                    onChange={(event) =>
                      updateSupplierField("contacto", event.target.value)
                    }
                    maxLength={100}
                  />
                </div>

                <div className="inventory-receipt-field inventory-receipt-full">
                  <label htmlFor="supplier-address">Dirección (opcional)</label>

                  <input
                    id="supplier-address"
                    value={supplierForm.direccion ?? ""}
                    onChange={(event) =>
                      updateSupplierField("direccion", event.target.value)
                    }
                    maxLength={200}
                  />
                </div>
              </div>

              {supplierError && (
                <div
                  className="inventory-receipt-error"
                  role="alert"
                  style={{ marginTop: 16 }}
                >
                  {supplierError}
                </div>
              )}

              <div
                className="inventory-receipt-footer"
                style={{ marginTop: 22 }}
              >
                <button
                  type="button"
                  className="inventory-receipt-cancel"
                  onClick={() => {
                    if (!supplierSaving) {
                      setSupplierModalOpen(false);
                    }
                  }}
                  disabled={supplierSaving}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="inventory-receipt-submit"
                  disabled={supplierSaving}
                >
                  {supplierSaving
                    ? "Guardando proveedor..."
                    : "Guardar proveedor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE NUEVO PRODUCTO */}

      {canManageInventory && productModalOpen && (
        <div style={modalOverlayStyle}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            style={modalPanelStyle}
          >
            <div className="inventory-entry-modal-heading">
              <div>
                <span className="inventory-eyebrow">
                  CATÁLOGO DE INVENTARIO
                </span>

                <h2 id="product-modal-title">Nuevo producto</h2>

                <p>
                  El código interno se genera automáticamente. El lote y sus
                  condiciones se registran en la tabla de recepción.
                </p>
              </div>

              <button
                type="button"
                className="inventory-entry-modal-close"
                onClick={() => {
                  if (!productSaving) {
                    setProductModalOpen(false);
                    setNewProductError("");
                    setProductTargetRowId(null);
                  }
                }}
                disabled={productSaving}
                aria-label="Cerrar ventana"
              >
                ×
              </button>
            </div>

            <form onSubmit={submitNewProduct}>
              <div className="inventory-receipt-grid">
                <div className="inventory-receipt-field">
                  <label htmlFor="new-product-type">Tipo de producto</label>

                  <select
                    id="new-product-type"
                    value={newProductForm.tipo}
                    onChange={(event) => {
                      const tipo = event.target.value as InventoryProductType;

                      setNewProductForm((previous) => ({
                        ...previous,
                        tipo,
                        claseRiesgo:
                          tipo === "DISPOSITIVO_MEDICO"
                            ? previous.claseRiesgo
                            : "",
                      }));

                      setNewProductError("");
                    }}
                    required
                  >
                    <option value="MEDICAMENTO">Medicamento</option>

                    <option value="DISPOSITIVO_MEDICO">
                      Dispositivo médico
                    </option>

                    <option value="INSUMO">Insumo</option>
                  </select>
                </div>

                {newProductForm.tipo !== "MEDICAMENTO" && (
                  <div className="inventory-receipt-field">
                    <label htmlFor="new-product-description">
                      Descripción del producto
                    </label>

                    <input
                      id="new-product-description"
                      value={newProductForm.descripcion}
                      onChange={(event) =>
                        updateNewProductField("descripcion", event.target.value)
                      }
                      required
                      placeholder="Nombre o descripción del producto"
                    />
                  </div>
                )}

                {newProductForm.tipo === "MEDICAMENTO" && (
                  <>
                    <div className="inventory-receipt-field">
                      <label htmlFor="new-med-name">
                        Nombre del medicamento
                      </label>

                      <input
                        id="new-med-name"
                        value={newProductForm.nombre}
                        onChange={(event) =>
                          updateNewProductField("nombre", event.target.value)
                        }
                        required
                        placeholder="Ej. Omeprazol"
                      />
                    </div>

                    <div className="inventory-receipt-field">
                      <label htmlFor="new-med-concentration">
                        Concentración
                      </label>

                      <input
                        id="new-med-concentration"
                        value={newProductForm.concentracion}
                        onChange={(event) =>
                          updateNewProductField(
                            "concentracion",
                            event.target.value,
                          )
                        }
                        required
                        placeholder="Ej. 20 mg"
                      />
                    </div>

                    <div className="inventory-receipt-field">
                      <label htmlFor="new-med-form">Forma farmacéutica</label>

                      <input
                        id="new-med-form"
                        value={newProductForm.formaFarmaceutica}
                        onChange={(event) =>
                          updateNewProductField(
                            "formaFarmaceutica",
                            event.target.value,
                          )
                        }
                        required
                        placeholder="Ej. Cápsula"
                      />
                    </div>
                  </>
                )}

                <div className="inventory-receipt-field">
                  <label htmlFor="new-product-brand">Marca (opcional)</label>

                  <input
                    id="new-product-brand"
                    value={newProductForm.marca}
                    onChange={(event) =>
                      updateNewProductField("marca", event.target.value)
                    }
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="new-product-lab">
                    Laboratorio / fabricante (opcional)
                  </label>

                  <input
                    id="new-product-lab"
                    value={newProductForm.laboratorio}
                    onChange={(event) =>
                      updateNewProductField("laboratorio", event.target.value)
                    }
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="new-product-invima">
                    Número de registro INVIMA (opcional)
                  </label>

                  <input
                    id="new-product-invima"
                    value={newProductForm.registroInvima}
                    onChange={(event) =>
                      updateNewProductField(
                        "registroInvima",
                        event.target.value,
                      )
                    }
                    placeholder="Número del registro sanitario"
                  />
                </div>

                <div className="inventory-receipt-field">
                  <label htmlFor="new-product-storage">
                    Condición de conservación
                  </label>

                  <select
                    id="new-product-storage"
                    value={newProductForm.condicionConservacion}
                    onChange={(event) =>
                      updateNewProductField(
                        "condicionConservacion",
                        event.target.value as InventoryConservationCondition,
                      )
                    }
                  >
                    <option value="AMBIENTE">Ambiente</option>

                    <option value="CADENA_FRIO">Cadena de frío</option>

                    <option value="OTRA">Otra</option>
                  </select>
                </div>

                {newProductForm.tipo === "DISPOSITIVO_MEDICO" && (
                  <div className="inventory-receipt-field">
                    <label htmlFor="new-product-risk">
                      Clase de riesgo del dispositivo médico
                    </label>

                    <select
                      id="new-product-risk"
                      value={newProductForm.claseRiesgo}
                      onChange={(event) =>
                        updateNewProductField("claseRiesgo", event.target.value)
                      }
                      required
                    >
                      <option value="">Seleccionar clase de riesgo</option>

                      <option value="I">Clase I</option>

                      <option value="IIA">Clase IIa</option>

                      <option value="IIB">Clase IIb</option>

                      <option value="III">Clase III</option>
                    </select>
                  </div>
                )}
              </div>

              <p
                className="inventory-receipt-hint"
                style={{
                  background: "var(--s007-header)",
                  color: "var(--s007-text)",
                  borderColor: "var(--s007-border)",
                }}
              >
                Después de guardar, el producto quedará seleccionado en la fila
                donde lo estás registrando. La clase de riesgo se solicita
                únicamente para dispositivos médicos.
              </p>

              {newProductError && (
                <div
                  className="inventory-receipt-error"
                  role="alert"
                  style={{ marginTop: 16 }}
                >
                  {newProductError}
                </div>
              )}

              <div
                className="inventory-receipt-footer"
                style={{ marginTop: 22 }}
              >
                <button
                  type="button"
                  className="inventory-receipt-cancel"
                  onClick={() => {
                    if (!productSaving) {
                      setProductModalOpen(false);
                      setProductTargetRowId(null);
                    }
                  }}
                  disabled={productSaving}
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="inventory-receipt-submit"
                  disabled={productSaving}
                >
                  {productSaving ? "Guardando producto..." : "Guardar producto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default Inventory;

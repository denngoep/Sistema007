import DispensationDocuments from "../components/DispensationDocuments";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, CSSProperties, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Pill,
  History,
  FileText,
  X,
  CheckCircle2,
  Search,
} from "lucide-react";

import {
  getPatientMedications,
  searchDispensationPatients,
  validateDispensation,
  createDispensation,
  generateDispensationReceipt,
  pendingDispensation,
  recoverDispensation,
} from "../services/dispensations.service";

import type {
  PatientMedicationsResponse,
  DispensationMedication,
  DispensationFormulation,
  ValidateDispensationResponse,
  ValidateDispensationRequest,
  CreateDispensationResponse,
  DispensationReceiptResponse,
  DispensationSearchCandidate,
  DispensationSearchFilters,
} from "../services/dispensations.service";

import { getInventoryWarehouses } from "../services/inventory.service";
import type { InventoryWarehouseOption } from "../services/inventory.service";
import { hasSessionRole, readSessionAccessUser } from "../utils/session-access";

import "../styles/Inventory.css";
import "../styles/DispensationDocuments.css";

type DispensationSection = "operation" | "history";

type SelectedMedication = {
  formulacion: DispensationFormulation;
  medicamento: DispensationMedication;
};

type ConfirmedDispensation = {
  id: number;
  numeroDispensacion: string;
  fechaDispensacion: string;
  estado: string;
  medicamento: string;
  concentracion: string;
  cantidad: number;
  bodega: string;
};

const cardStyle: CSSProperties = {
  background: "var(--s007-surface)",
  color: "var(--s007-text)",
  border: "1px solid var(--s007-border)",
  borderRadius: 8,
  padding: 16,
  marginTop: 14,
  fontSize: 12,
  lineHeight: 1.6,
  minWidth: 0,
};

const fieldStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  height: 36,
  padding: "8px 10px",
  border: "1px solid var(--s007-border)",
  borderRadius: 8,
  background: "var(--s007-control)",
  color: "var(--s007-text)",
  fontFamily: "inherit",
  fontSize: 12,
  boxSizing: "border-box",
  margin: 0,
};

const labelStyle: CSSProperties = {
  display: "block",
  fontSize: 12,
  fontWeight: 500,
  marginBottom: 6,
  color: "var(--s007-muted)",
};

const tableCellStyle: CSSProperties = {
  padding: "9px 10px",
  borderBottom: "1px solid var(--s007-border)",
  color: "var(--s007-text)",
  fontSize: 12,
  textAlign: "left",
  verticalAlign: "middle",
  lineHeight: 1.5,
  whiteSpace: "normal",
  overflowWrap: "normal",
};

const numberCellStyle: CSSProperties = {
  ...tableCellStyle,
  textAlign: "center",
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
};

const primaryButtonStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minHeight: 36,
  width: "fit-content",
  background: "#062b55",
  color: "#ffffff",
  border: "1px solid #062b55",
  borderRadius: 8,
  padding: "8px 12px",
  fontFamily: "inherit",
  fontSize: 12,
  fontWeight: 500,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const secondaryButtonStyle: CSSProperties = {
  ...primaryButtonStyle,
  background: "#087985",
  borderColor: "#087985",
};

const neutralButtonStyle: CSSProperties = {
  ...primaryButtonStyle,
  background: "var(--s007-control)",
  borderColor: "var(--s007-border)",
  color: "var(--s007-heading)",
};

const noticeStyle: CSSProperties = {
  marginTop: 12,
  padding: 12,
  background: "var(--s007-control)",
  color: "var(--s007-text)",
  border: "1px solid var(--s007-border)",
  borderLeft: "3px solid #d5a13a",
  borderRadius: 8,
  fontSize: 12,
  lineHeight: 1.6,
};

const headingStyle: CSSProperties = {
  margin: "0 0 10px",
  color: "var(--s007-heading)",
  fontSize: 16,
  fontWeight: 600,
};

const actionsStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-end",
  flexWrap: "wrap",
  gap: 8,
  marginTop: 14,
};

const gridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
  gap: 12,
};

function formatDate(value?: string | null): string {
  if (!value) return "No registrada";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getWarehouseLabel(bodega: InventoryWarehouseOption) {
  const codigo =
    "codigo" in bodega && typeof bodega.codigo === "string"
      ? bodega.codigo
      : "";

  return [codigo, bodega.nombre, bodega.sede.nombre]
    .filter(Boolean)
    .join(" — ");
}

function DataField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      <span style={labelStyle}>{label}</span>

      <strong
        style={{
          color: "var(--s007-heading)",
          fontSize: 12,
          fontWeight: 500,
        }}
      >
        {children}
      </strong>
    </div>
  );
}

function QuantityCard({
  label,
  value,
  pending = false,
}: {
  label: string;
  value: number;
  pending?: boolean;
}) {
  return (
    <div
      style={{
        padding: 12,
        minWidth: 0,
        border: "1px solid var(--s007-border)",
        borderRadius: 8,
        background: "var(--s007-control)",
      }}
    >
      <span style={labelStyle}>{label}</span>

      <strong
        style={{
          fontSize: 20,
          fontWeight: 600,
          color: pending && value > 0 ? "#d5a13a" : "var(--s007-heading)",
        }}
      >
        {value}
      </strong>
    </div>
  );
}

function DispensationModal({
  title,
  subtitle,
  busy,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;

      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dispensation-modal-title"
      onCancel={(event) => {
        event.preventDefault();

        if (!busy) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || busy) {
          return;
        }

        const bounds = event.currentTarget.getBoundingClientRect();

        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        ) {
          onClose();
        }
      }}
      style={{
        position: "fixed",
        inset: 0,
        margin: "auto",
        width: "min(900px, calc(100vw - 32px))",
        maxWidth: "none",
        maxHeight: "90dvh",
        padding: 0,
        border: "1px solid var(--s007-border)",
        borderRadius: 10,
        background: "var(--s007-surface)",
        color: "var(--s007-text)",
        boxShadow: "0 20px 60px rgba(0, 0, 0, 0.35)",
        overflow: "auto",
        boxSizing: "border-box",
        fontFamily: "inherit",
        fontSize: 12,
        lineHeight: 1.6,
      }}
    >
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 5,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "14px 18px",
          borderBottom: "1px solid var(--s007-border)",
          background: "var(--s007-surface)",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <span
            style={{
              color: "var(--s007-muted)",
              fontSize: 11,
            }}
          >
            SISTEMA 007 / DISPENSACIÓN
          </span>

          <h2
            id="dispensation-modal-title"
            style={{
              ...headingStyle,
              margin: "4px 0",
              fontSize: 17,
            }}
          >
            {title}
          </h2>

          <span
            style={{
              color: "var(--s007-muted)",
              fontSize: 12,
            }}
          >
            {subtitle}
          </span>
        </div>

        <button
          type="button"
          aria-label="Cerrar ventana"
          title="Cerrar ventana"
          disabled={busy}
          onClick={onClose}
          style={{
            ...neutralButtonStyle,
            width: 36,
            height: 36,
            padding: 0,
            flexShrink: 0,
          }}
        >
          <X size={18} />
        </button>
      </header>

      <div style={{ padding: 18 }}>{children}</div>
    </dialog>
  );
}

function Dispensations() {
  const navigate = useNavigate();

  const sessionUser = readSessionAccessUser();
  const isReadOnlyAdministrator =
    hasSessionRole(sessionUser, ["ADMINISTRADOR"]) &&
    !hasSessionRole(sessionUser, [
      "REGENTE_FARMACIA",
      "QUIMICO_FARMACEUTICO",
      "AUXILIAR_FARMACIA",
    ]);

  const [section, setSection] = useState<DispensationSection>(
    isReadOnlyAdministrator ? "history" : "operation",
  );

  const activeSection = isReadOnlyAdministrator ? "history" : section;

  const [filtrosConsulta, setFiltrosConsulta] = useState({
    numeroDocumento: "",
    nombre: "",
    numeroIngreso: "",
    formulacionId: "",
  });
  const [coincidencias, setCoincidencias] = useState<
    DispensationSearchCandidate[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [resultado, setResultado] = useState<PatientMedicationsResponse | null>(
    null,
  );

  const [bodegas, setBodegas] = useState<InventoryWarehouseOption[]>([]);

  const [errorBodegas, setErrorBodegas] = useState("");
  const [cargandoBodegas, setCargandoBodegas] = useState(!isReadOnlyAdministrator);

  const [seleccion, setSeleccion] = useState<SelectedMedication | null>(null);

  const [modalAbierto, setModalAbierto] = useState(false);

  const [bodegaId, setBodegaId] = useState("");
  const [cantidad, setCantidad] = useState("");

  const [validando, setValidando] = useState(false);
  const [errorValidacion, setErrorValidacion] = useState("");

  const [validacion, setValidacion] =
    useState<ValidateDispensationResponse | null>(null);

  const [datosValidados, setDatosValidados] =
    useState<ValidateDispensationRequest | null>(null);

  const [confirmando, setConfirmando] = useState(false);
  const [errorRegistro, setErrorRegistro] = useState("");

  const [dispensacionConfirmada, setDispensacionConfirmada] =
    useState<ConfirmedDispensation | null>(null);

  const [generandoComprobante, setGenerandoComprobante] = useState(false);

  const [errorComprobante, setErrorComprobante] = useState("");

  const [comprobante, setComprobante] = useState<
    DispensationReceiptResponse["comprobante"] | null
  >(null);

  const [recuperandoEntrega, setRecuperandoEntrega] = useState(
    () => !isReadOnlyAdministrator && pendingDispensation() !== null,
  );

  const [recoveryMessage, setRecoveryMessage] = useState("");

  const registroEnProceso = useRef(false);

  const ocupado = loading || validando || confirmando || generandoComprobante;

  useEffect(() => {
    if (isReadOnlyAdministrator) return;

    let activo = true;

    async function cargarBodegas() {
      try {
        const data = await getInventoryWarehouses();

        if (!activo) return;

        setBodegas(data.filter((bodega) => bodega.permiteDispensacion));
      } catch (err) {
        if (!activo) return;

        setErrorBodegas(
          err instanceof Error
            ? err.message
            : "No fue posible consultar las bodegas.",
        );
      } finally {
        if (activo) {
          setCargandoBodegas(false);
        }
      }
    }

    void cargarBodegas();

    return () => {
      activo = false;
    };
  }, [isReadOnlyAdministrator]);

  function limpiarValidacion() {
    setValidacion(null);
    setDatosValidados(null);
    setErrorValidacion("");
    setErrorRegistro("");
  }

  function limpiarSeleccion() {
    setSeleccion(null);
    setModalAbierto(false);
    setBodegaId("");
    setCantidad("");
    limpiarValidacion();
  }

  function limpiarRegistro() {
    setDispensacionConfirmada(null);
    setComprobante(null);
    setErrorComprobante("");
    setErrorRegistro("");
  }

  function cerrarModal() {
    if (ocupado) return;

    setModalAbierto(false);

    if (recuperandoEntrega) return;

    limpiarSeleccion();
  }

  function cambiarSeccion(next: DispensationSection) {
    if (ocupado) return;

    if (isReadOnlyAdministrator && next === "operation") return;

    if (!recuperandoEntrega) {
      limpiarSeleccion();
    }

    setModalAbierto(false);
    setSection(next);
  }

  function nuevaConsulta() {
    if (ocupado || recuperandoEntrega) return;

    setFiltrosConsulta({
      numeroDocumento: "",
      nombre: "",
      numeroIngreso: "",
      formulacionId: "",
    });
    setCoincidencias([]);
    setResultado(null);
    setError("");
    setRecoveryMessage("");

    limpiarSeleccion();
    limpiarRegistro();
  }

  function actualizarFiltroConsulta(
    field: keyof typeof filtrosConsulta,
    value: string,
  ) {
    setFiltrosConsulta((current) => ({ ...current, [field]: value }));
    setCoincidencias([]);
    setError("");
    setResultado(null);
    setRecoveryMessage("");
    limpiarSeleccion();
    limpiarRegistro();
  }

  function criteriosConsulta(): DispensationSearchFilters {
    const formulacionId = Number(filtrosConsulta.formulacionId);
    return {
      numeroDocumento: filtrosConsulta.numeroDocumento.trim() || undefined,
      nombre: filtrosConsulta.nombre.trim() || undefined,
      numeroIngreso: filtrosConsulta.numeroIngreso.trim() || undefined,
      formulacionId:
        Number.isSafeInteger(formulacionId) && formulacionId > 0
          ? formulacionId
          : undefined,
    };
  }

  async function cargarPaciente(
    candidate: DispensationSearchCandidate,
    filters = criteriosConsulta(),
  ) {
    setLoading(true);
    setError("");
    setResultado(null);
    setRecoveryMessage("");
    limpiarSeleccion();
    limpiarRegistro();

    try {
      const data = await getPatientMedications(candidate.numeroDocumento, {
        numeroIngreso: filters.numeroIngreso,
        formulacionId: filters.formulacionId,
      });
      setResultado(data);
      setCoincidencias([]);
      setFiltrosConsulta((current) => ({
        ...current,
        numeroDocumento: candidate.numeroDocumento,
      }));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible consultar las formulaciones del paciente.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function buscarPaciente(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isReadOnlyAdministrator || recuperandoEntrega || ocupado) {
      return;
    }

    const filters = criteriosConsulta();
    if (
      !filters.numeroDocumento &&
      !filters.nombre &&
      !filters.numeroIngreso &&
      !filters.formulacionId
    ) {
      setError("Ingresa al menos un criterio para consultar pacientes.");
      return;
    }

    if (
      filtrosConsulta.formulacionId.trim() &&
      !filters.formulacionId
    ) {
      setError("El número de formulación debe ser un entero positivo.");
      return;
    }

    setLoading(true);
    setError("");
    setResultado(null);
    setCoincidencias([]);
    setRecoveryMessage("");

    limpiarSeleccion();
    limpiarRegistro();

    try {
      const response = await searchDispensationPatients(filters);

      if (response.total === 0) {
        setError("No se encontraron pacientes con los criterios indicados.");
      } else if (response.total === 1) {
        await cargarPaciente(response.items[0], filters);
      } else {
        setCoincidencias(response.items);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible consultar las formulaciones del paciente.",
      );
    } finally {
      setLoading(false);
    }
  }

  function seleccionarMedicamento(
    formulacion: DispensationFormulation,
    medicamento: DispensationMedication,
  ) {
    if (
      isReadOnlyAdministrator ||
      ocupado ||
      recuperandoEntrega ||
      !resultado ||
      medicamento.cantidadPendiente <= 0
    ) {
      return;
    }

    limpiarValidacion();
    limpiarRegistro();

    setSeleccion({
      formulacion,
      medicamento,
    });

    setCantidad(String(medicamento.cantidadPendiente));
    setBodegaId("");
    setModalAbierto(true);
  }

  async function validarMedicamento(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      isReadOnlyAdministrator ||
      recuperandoEntrega ||
      !resultado ||
      !seleccion ||
      ocupado ||
      dispensacionConfirmada
    ) {
      return;
    }

    limpiarValidacion();

    const cantidadNumerica = Number(cantidad);
    const bodegaNumerica = Number(bodegaId);

    if (
      !Number.isSafeInteger(cantidadNumerica) ||
      cantidadNumerica < 1 ||
      cantidadNumerica > seleccion.medicamento.cantidadPendiente
    ) {
      setErrorValidacion(
        "La cantidad debe ser un número entero entre 1 y la cantidad pendiente.",
      );

      return;
    }

    if (
      !Number.isSafeInteger(bodegaNumerica) ||
      bodegaNumerica < 1 ||
      !bodegas.some((bodega) => bodega.id === bodegaNumerica)
    ) {
      setErrorValidacion("Debes seleccionar una bodega válida.");

      return;
    }

    const solicitud: ValidateDispensationRequest = {
      numeroDocumento: resultado.paciente.numeroDocumento,
      formulacionId: seleccion.formulacion.formulacionId,
      detalleFormulacionId: seleccion.medicamento.detalleFormulacionId,
      cantidad: cantidadNumerica,
      bodegaId: bodegaNumerica,
    };

    setValidando(true);

    try {
      const data = await validateDispensation(solicitud);

      if (!data.valida) {
        setErrorValidacion(data.mensaje || "La dispensación no fue validada.");

        return;
      }

      if (
        data.paciente.id !== resultado.paciente.id ||
        data.paciente.numeroDocumento !== solicitud.numeroDocumento ||
        data.formulacion.id !== solicitud.formulacionId ||
        data.medicamento.detalleFormulacionId !==
          solicitud.detalleFormulacionId ||
        data.inventario.bodegaId !== solicitud.bodegaId ||
        data.medicamento.cantidadAValidar !== solicitud.cantidad
      ) {
        throw new Error(
          "La respuesta de validación no corresponde al medicamento seleccionado. Consulta nuevamente antes de continuar.",
        );
      }

      setValidacion(data);
      setDatosValidados(solicitud);
    } catch (err) {
      setErrorValidacion(
        err instanceof Error
          ? err.message
          : "No fue posible validar la dispensación.",
      );
    } finally {
      setValidando(false);
    }
  }

  async function confirmarDispensacion() {
    if (
      isReadOnlyAdministrator ||
      recuperandoEntrega ||
      !resultado ||
      !seleccion ||
      !validacion?.valida ||
      !datosValidados ||
      ocupado ||
      registroEnProceso.current ||
      dispensacionConfirmada
    ) {
      return;
    }

    if (
      datosValidados.numeroDocumento !== resultado.paciente.numeroDocumento ||
      datosValidados.formulacionId !== seleccion.formulacion.formulacionId ||
      datosValidados.detalleFormulacionId !==
        seleccion.medicamento.detalleFormulacionId ||
      datosValidados.cantidad !== Number(cantidad) ||
      datosValidados.bodegaId !== Number(bodegaId)
    ) {
      limpiarValidacion();

      setErrorValidacion(
        "Los datos de la entrega cambiaron. Debes validar nuevamente.",
      );

      return;
    }

    const confirmado = window.confirm(
      `¿Confirmas la dispensación de ${datosValidados.cantidad} unidad(es) de ${seleccion.medicamento.medicamento} al paciente ${resultado.paciente.nombres} ${resultado.paciente.apellidos}?\n\nEsta operación registrará la entrega y descontará las existencias del inventario.`,
    );

    if (!confirmado) return;

    registroEnProceso.current = true;

    setConfirmando(true);
    setErrorRegistro("");

    try {
      const respuesta: CreateDispensationResponse =
        await createDispensation(datosValidados);

      if (!respuesta.registrada) {
        throw new Error(
          respuesta.mensaje || "No se confirmó el registro de la dispensación.",
        );
      }

      const registro = respuesta.dispensacion;

      if (!Number.isInteger(registro.id) || registro.id <= 0) {
        throw new Error(
          "El servidor respondió sin un identificador válido. Verifica el historial antes de intentar nuevamente.",
        );
      }

      setDispensacionConfirmada({
        id: registro.id,
        numeroDispensacion: registro.numeroDispensacion,
        fechaDispensacion: registro.fechaDispensacion,
        estado: registro.estado,
        medicamento: seleccion.medicamento.medicamento,
        concentracion: seleccion.medicamento.concentracion,
        cantidad: datosValidados.cantidad,
        bodega: validacion.inventario.bodega,
      });

      setValidacion(null);
      setDatosValidados(null);
      setRecuperandoEntrega(false);

      try {
        setResultado(
          await getPatientMedications(resultado.paciente.numeroDocumento),
        );
      } catch {
        setResultado(null);

        setError(
          "Entrega confirmada. Consulta nuevamente al paciente para obtener los saldos actuales.",
        );
      }
    } catch (err) {
      setErrorRegistro(
        err instanceof Error
          ? err.message
          : "No fue posible registrar la dispensación. Verifica el resultado antes de volver a intentar.",
      );

      setRecuperandoEntrega(pendingDispensation() !== null);
    } finally {
      registroEnProceso.current = false;
      setConfirmando(false);
    }
  }

  async function generarComprobante() {
    if (isReadOnlyAdministrator || !dispensacionConfirmada || ocupado || comprobante) {
      return;
    }

    setGenerandoComprobante(true);
    setErrorComprobante("");

    try {
      const respuesta: DispensationReceiptResponse =
        await generateDispensationReceipt(dispensacionConfirmada.id);

      if (!respuesta.generado) {
        throw new Error(
          respuesta.mensaje || "No fue posible generar el comprobante.",
        );
      }

      setComprobante(respuesta.comprobante);
    } catch (err) {
      setErrorComprobante(
        err instanceof Error
          ? err.message
          : "No fue posible generar el comprobante.",
      );
    } finally {
      setGenerandoComprobante(false);
    }
  }

  async function recuperarEntregaPendiente() {
    if (isReadOnlyAdministrator || ocupado || registroEnProceso.current) {
      return;
    }

    registroEnProceso.current = true;

    setConfirmando(true);
    setErrorRegistro("");
    setRecoveryMessage("");

    try {
      const respuesta = await recoverDispensation();

      if (
        !respuesta?.registrada ||
        !Number.isInteger(respuesta.dispensacion?.id) ||
        respuesta.dispensacion.id <= 0
      ) {
        setRecuperandoEntrega(true);

        setRecoveryMessage(
          "No se obtuvo una entrega confirmada. Verifica el historial antes de registrar otra operación.",
        );

        return;
      }

      setDispensacionConfirmada({
        id: respuesta.dispensacion.id,
        numeroDispensacion: respuesta.dispensacion.numeroDispensacion,
        fechaDispensacion: respuesta.dispensacion.fechaDispensacion,
        estado: respuesta.dispensacion.estado,
        medicamento: "Entrega recuperada",
        concentracion: "",
        cantidad: 0,
        bodega: "Consulta el historial para ver el detalle",
      });

      setRecuperandoEntrega(false);
      setResultado(null);
      limpiarSeleccion();

      setRecoveryMessage(
        "La entrega anterior fue recuperada sin realizar un nuevo descuento.",
      );

      setSection("history");
    } catch (err) {
      setErrorRegistro(
        err instanceof Error
          ? err.message
          : "No fue posible recuperar la entrega pendiente.",
      );
    } finally {
      registroEnProceso.current = false;
      setConfirmando(false);
    }
  }

  return (
    <main className="inventory-page">
      <header className="inventory-header">
        <div>
          <span className="inventory-section-label">
            SISTEMA 007 / DISPENSACIÓN
          </span>

          <h1>Dispensación de medicamentos</h1>

          <p>
            Consulta formulaciones, registra entregas y administra los
            comprobantes de dispensación.
          </p>
        </div>

        <button
          type="button"
          className="inventory-back-button"
          onClick={() => navigate("/dashboard")}
          disabled={ocupado}
        >
          <ArrowLeft size={16} />
          Volver al panel
        </button>
      </header>

      {!isReadOnlyAdministrator && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
            margin: "16px 0",
          }}
        >
          <button
            type="button"
            aria-pressed={activeSection === "operation"}
            onClick={() => cambiarSeccion("operation")}
            disabled={ocupado}
            style={
              activeSection === "operation"
                ? secondaryButtonStyle
                : neutralButtonStyle
            }
          >
            <Pill size={16} />
            Dispensar medicamentos
          </button>

          <button
            type="button"
            aria-pressed={activeSection === "history"}
            onClick={() => cambiarSeccion("history")}
            disabled={ocupado}
            style={
              activeSection === "history"
                ? secondaryButtonStyle
                : neutralButtonStyle
            }
          >
            <History size={16} />
            Historial y soportes
          </button>
        </div>
      )}

      {isReadOnlyAdministrator && (
        <div
          className="inventory-message"
          role="status"
          style={{ marginTop: 0 }}
        >
          Modo de supervisión administrativa: puedes consultar dispensaciones y
          comprobantes. El registro de entregas requiere un profesional
          farmacéutico autorizado.
        </div>
      )}

      {recoveryMessage && (
        <div className="inventory-message" role="status">
          {recoveryMessage}
        </div>
      )}

      {!isReadOnlyAdministrator && recuperandoEntrega && (
        <div style={noticeStyle} role="status">
          <strong>Entrega pendiente de recuperación</strong>

          <p>
            Existe una operación cuya respuesta anterior no se confirmó.
            Recupérala antes de registrar otra entrega.
          </p>

          <button
            type="button"
            style={secondaryButtonStyle}
            disabled={ocupado}
            onClick={() => void recuperarEntregaPendiente()}
          >
            {confirmando ? "Recuperando entrega..." : "Recuperar entrega"}
          </button>

          {errorRegistro && <p role="alert">{errorRegistro}</p>}
        </div>
      )}

      {activeSection === "history" && (
        <DispensationDocuments
          confirmedId={dispensacionConfirmada?.id}
          readOnly={isReadOnlyAdministrator}
        />
      )}

      {!isReadOnlyAdministrator && activeSection === "operation" && (
        <section className="inventory-content">
          <div className="inventory-toolbar">
            <div>
              <h2>Dispensar medicamentos</h2>

              <span>
                Consulta al paciente y registra la entrega de sus medicamentos
                formulados.
              </span>
            </div>
          </div>

          <form
            onSubmit={buscarPaciente}
            className="dispensation-patient-search dispensation-patient-search--advanced"
          >
              <div className="dispensation-patient-search__field">
                <label htmlFor="numeroDocumento" style={labelStyle}>
                  Número de documento
                </label>

                <input
                  id="numeroDocumento"
                  type="text"
                  value={filtrosConsulta.numeroDocumento}
                  onChange={(event) =>
                    actualizarFiltroConsulta("numeroDocumento", event.target.value)
                  }
                  placeholder="Documento del paciente"
                  autoComplete="off"
                  disabled={ocupado || recuperandoEntrega}
                  style={fieldStyle}
                />
              </div>

              <div className="dispensation-patient-search__field">
                <label htmlFor="nombrePaciente" style={labelStyle}>
                  Nombre o apellido
                </label>
                <input
                  id="nombrePaciente"
                  type="search"
                  value={filtrosConsulta.nombre}
                  onChange={(event) =>
                    actualizarFiltroConsulta("nombre", event.target.value)
                  }
                  placeholder="Nombre o apellido"
                  autoComplete="off"
                  disabled={ocupado || recuperandoEntrega}
                  style={fieldStyle}
                />
              </div>

              <div className="dispensation-patient-search__field">
                <label htmlFor="numeroIngreso" style={labelStyle}>
                  Número de ingreso
                </label>
                <input
                  id="numeroIngreso"
                  type="text"
                  value={filtrosConsulta.numeroIngreso}
                  onChange={(event) =>
                    actualizarFiltroConsulta("numeroIngreso", event.target.value)
                  }
                  placeholder="Ej. 00007"
                  autoComplete="off"
                  disabled={ocupado || recuperandoEntrega}
                  style={fieldStyle}
                />
              </div>

              <div className="dispensation-patient-search__field">
                <label htmlFor="numeroFormulacion" style={labelStyle}>
                  Número de formulación
                </label>
                <input
                  id="numeroFormulacion"
                  type="text"
                  inputMode="numeric"
                  value={filtrosConsulta.formulacionId}
                  onChange={(event) =>
                    actualizarFiltroConsulta("formulacionId", event.target.value)
                  }
                  placeholder="Ej. 13"
                  autoComplete="off"
                  disabled={ocupado || recuperandoEntrega}
                  style={fieldStyle}
                />
              </div>

              <button
                type="submit"
                className="dispensation-patient-search__button"
                style={secondaryButtonStyle}
                disabled={ocupado || recuperandoEntrega}
              >
                <Search size={15} />

                {loading ? "Consultando..." : "Buscar paciente"}
              </button>

              <button
                type="button"
                className="dispensation-patient-search__button"
                style={neutralButtonStyle}
                onClick={nuevaConsulta}
                disabled={ocupado || recuperandoEntrega}
              >
                Limpiar consulta
              </button>
          </form>

          {error && (
            <div className="inventory-message" role="alert">
              {error}
            </div>
          )}

          {coincidencias.length > 1 && !loading && (
            <section className="dispensation-search-results" aria-live="polite">
              <h3>Coincidencias de pacientes</h3>
              <p>Selecciona el paciente para consultar sus formulaciones vigentes.</p>
              <div className="dispensation-search-results__list">
                {coincidencias.map((candidate) => (
                  <button
                    type="button"
                    key={candidate.id}
                    className="dispensation-search-results__item"
                    onClick={() => void cargarPaciente(candidate)}
                    disabled={ocupado || recuperandoEntrega}
                  >
                    <strong>{candidate.nombres} {candidate.apellidos}</strong>
                    <span>{candidate.tipoDocumento} {candidate.numeroDocumento}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {!resultado && !loading && !error && coincidencias.length === 0 && (
            <div
              style={{
                ...cardStyle,
                borderStyle: "dashed",
                padding: 28,
                textAlign: "center",
                color: "var(--s007-muted)",
              }}
            >
              <Search size={25} />

              <h3
                style={{
                  ...headingStyle,
                  fontSize: 14,
                  marginTop: 8,
                }}
              >
                Consulta de formulaciones
              </h3>

              <p>
                Busca por documento, nombre, ingreso o formulación para consultar
                formulaciones médicas vigentes.
              </p>
            </div>
          )}

          {resultado && (
            <>
              <section style={cardStyle}>
                <h2 style={headingStyle}>Información del paciente</h2>

                <div style={gridStyle}>
                  <DataField label="Nombre completo">
                    {resultado.paciente.nombres} {resultado.paciente.apellidos}
                  </DataField>

                  <DataField label="Documento">
                    {resultado.paciente.tipoDocumento}{" "}
                    {resultado.paciente.numeroDocumento}
                  </DataField>

                  <DataField label="Formulaciones vigentes">
                    {resultado.totalFormulacionesVigentes}
                  </DataField>

                  <DataField label="Medicamentos formulados">
                    {resultado.totalMedicamentos}
                  </DataField>
                </div>

                {resultado.informacionClinica.alergias && (
                  <div style={noticeStyle} role="status">
                    <strong>Alergias registradas:</strong>{" "}
                    {resultado.informacionClinica.alergias}
                  </div>
                )}
              </section>

              <section style={{ marginTop: 20 }}>
                <h2 style={headingStyle}>Formulaciones médicas vigentes</h2>

                {resultado.formulacionesVigentes.length === 0 ? (
                  <div className="inventory-message">
                    El paciente no tiene formulaciones vigentes para
                    dispensación.
                  </div>
                ) : (
                  resultado.formulacionesVigentes.map((formulacion) => (
                    <article key={formulacion.formulacionId} style={cardStyle}>
                      <h3 style={headingStyle}>
                        Formulación #{formulacion.formulacionId}
                      </h3>

                      <div style={gridStyle}>
                        <DataField label="Ingreso clínico">
                          {formulacion.atencion.numeroIngreso}
                        </DataField>

                        <DataField label="Profesional">
                          {formulacion.atencion.profesional.nombre}
                        </DataField>

                        <DataField label="Fecha de formulación">
                          {formatDate(formulacion.fechaFormulacion)}
                        </DataField>

                        <DataField label="Vigente hasta">
                          {formatDate(formulacion.fechaFinVigencia)}
                        </DataField>

                        <DataField label="Estado">
                          {formulacion.estado}
                        </DataField>
                      </div>

                      <p style={{ margin: "14px 0 6px" }}>
                        <strong>Diagnóstico:</strong>{" "}
                        {formulacion.diagnostico
                          ? `${formulacion.diagnostico.nombre} (${formulacion.diagnostico.codigoCie10 ?? "Sin CIE-10"})`
                          : "No registrado"}
                      </p>

                      {formulacion.indicaciones && (
                        <p>
                          <strong>Indicaciones:</strong>{" "}
                          {formulacion.indicaciones}
                        </p>
                      )}

                      <div
                        className="inventory-table-container"
                        style={{
                          overflowX: "auto",
                          marginTop: 12,
                          background: "var(--s007-surface)",
                        }}
                      >
                        <table
                          className="inventory-table"
                          style={{
                            width: "100%",
                            minWidth: 950,
                            tableLayout: "auto",
                          }}
                        >
                          <thead>
                            <tr>
                              <th>Medicamento</th>
                              <th>Concentración</th>
                              <th>Forma farmacéutica</th>
                              <th>Posología</th>
                              <th>Formulada</th>
                              <th>Entregada</th>
                              <th>Pendiente</th>
                              <th>Acción</th>
                            </tr>
                          </thead>

                          <tbody>
                            {formulacion.medicamentos.map((medicamento) => (
                              <tr key={medicamento.detalleFormulacionId}>
                                <td
                                  style={{
                                    ...tableCellStyle,
                                    minWidth: 135,
                                  }}
                                >
                                  <strong>{medicamento.medicamento}</strong>

                                  <small
                                    style={{
                                      display: "block",
                                      color: "var(--s007-muted)",
                                    }}
                                  >
                                    Vía:{" "}
                                    {medicamento.viaAdministracion ||
                                      "No registrada"}
                                  </small>
                                </td>

                                <td style={tableCellStyle}>
                                  {medicamento.concentracion || "No registrada"}
                                </td>

                                <td style={tableCellStyle}>
                                  {medicamento.formaFarmaceutica}
                                </td>

                                <td
                                  style={{
                                    ...tableCellStyle,
                                    minWidth: 145,
                                  }}
                                >
                                  <div>Dosis: {medicamento.dosis}</div>

                                  <div>
                                    Frecuencia: {medicamento.frecuencia}
                                  </div>

                                  <div>Duración: {medicamento.duracion}</div>
                                </td>

                                <td style={numberCellStyle}>
                                  {medicamento.cantidadFormulada}
                                </td>

                                <td style={numberCellStyle}>
                                  {medicamento.cantidadEntregada}
                                </td>

                                <td style={numberCellStyle}>
                                  <strong>
                                    {medicamento.cantidadPendiente}
                                  </strong>
                                </td>

                                <td style={tableCellStyle}>
                                  {medicamento.cantidadPendiente <= 0 ? (
                                    <span
                                      className="dispensation-documents__tag dispensation-documents__tag--delivery-confirmada"
                                      style={{
                                        gap: 5,
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      <CheckCircle2 size={14} />
                                      Entrega completa
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      style={secondaryButtonStyle}
                                      disabled={ocupado || recuperandoEntrega}
                                      onClick={() =>
                                        seleccionarMedicamento(
                                          formulacion,
                                          medicamento,
                                        )
                                      }
                                    >
                                      <Pill size={14} />
                                      Dispensar
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </article>
                  ))
                )}
              </section>
            </>
          )}

          {dispensacionConfirmada && !modalAbierto && (
            <section
              style={{
                ...cardStyle,
                borderLeft: "3px solid #249b69",
              }}
            >
              <h3 style={headingStyle}>Última entrega registrada</h3>

              <div style={gridStyle}>
                <DataField label="Número de dispensación">
                  {dispensacionConfirmada.numeroDispensacion}
                </DataField>

                <DataField label="Estado">
                  {dispensacionConfirmada.estado}
                </DataField>

                <DataField label="Medicamento">
                  {dispensacionConfirmada.medicamento}{" "}
                  {dispensacionConfirmada.concentracion}
                </DataField>
              </div>

              <div style={actionsStyle}>
                <button
                  type="button"
                  style={secondaryButtonStyle}
                  onClick={() => setModalAbierto(true)}
                  disabled={ocupado}
                >
                  <FileText size={15} />
                  Ver entrega y comprobante
                </button>

                <button
                  type="button"
                  style={neutralButtonStyle}
                  onClick={() => cambiarSeccion("history")}
                  disabled={ocupado}
                >
                  <History size={15} />
                  Ir al historial
                </button>
              </div>
            </section>
          )}
        </section>
      )}

      {!isReadOnlyAdministrator &&
        modalAbierto &&
        (seleccion || dispensacionConfirmada) && (
          <DispensationModal
            title={
              dispensacionConfirmada
                ? "Entrega registrada"
                : "Dispensar medicamento"
            }
            subtitle={
              dispensacionConfirmada
                ? dispensacionConfirmada.numeroDispensacion
                : `Formulación #${seleccion?.formulacion.formulacionId} · Ingreso ${seleccion?.formulacion.atencion.numeroIngreso}`
            }
            busy={ocupado}
            onClose={cerrarModal}
          >
            {!dispensacionConfirmada && seleccion && resultado && (
              <>
                <h3
                  style={{
                    ...headingStyle,
                    fontSize: 15,
                  }}
                >
                  {seleccion.medicamento.medicamento}{" "}
                  {seleccion.medicamento.concentracion}
                </h3>

                <div style={gridStyle}>
                  <DataField label="Paciente">
                    {resultado.paciente.nombres} {resultado.paciente.apellidos}
                  </DataField>

                  <DataField label="Documento">
                    {resultado.paciente.numeroDocumento}
                  </DataField>

                  <DataField label="Forma farmacéutica">
                    {seleccion.medicamento.formaFarmaceutica}
                  </DataField>

                  <DataField label="Vía de administración">
                    {seleccion.medicamento.viaAdministracion || "No registrada"}
                  </DataField>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 8,
                    marginTop: 16,
                  }}
                >
                  <QuantityCard
                    label="Formuladas"
                    value={seleccion.medicamento.cantidadFormulada}
                  />

                  <QuantityCard
                    label="Entregadas"
                    value={seleccion.medicamento.cantidadEntregada}
                  />

                  <QuantityCard
                    label="Pendientes"
                    value={seleccion.medicamento.cantidadPendiente}
                    pending
                  />
                </div>

                <form onSubmit={validarMedicamento} style={{ marginTop: 18 }}>
                  <div style={gridStyle}>
                    <div>
                      <label htmlFor="bodegaId" style={labelStyle}>
                        Bodega de dispensación
                      </label>

                      <select
                        id="bodegaId"
                        value={bodegaId}
                        onChange={(event) => {
                          setBodegaId(event.target.value);
                          limpiarValidacion();
                        }}
                        style={fieldStyle}
                        disabled={ocupado || recuperandoEntrega}
                        required
                      >
                        <option value="">Seleccione una bodega</option>

                        {bodegas.map((bodega) => (
                          <option key={bodega.id} value={bodega.id}>
                            {getWarehouseLabel(bodega)}
                          </option>
                        ))}
                      </select>

                      {cargandoBodegas && <p>Consultando bodegas...</p>}

                      {errorBodegas && <p role="alert">{errorBodegas}</p>}

                      {!cargandoBodegas &&
                        !errorBodegas &&
                        bodegas.length === 0 && (
                          <p>No hay bodegas habilitadas para dispensación.</p>
                        )}
                    </div>

                    <div>
                      <label htmlFor="cantidad" style={labelStyle}>
                        Cantidad a dispensar
                      </label>

                      <input
                        id="cantidad"
                        type="number"
                        min={1}
                        max={seleccion.medicamento.cantidadPendiente}
                        step={1}
                        value={cantidad}
                        onChange={(event) => {
                          setCantidad(event.target.value);
                          limpiarValidacion();
                        }}
                        style={fieldStyle}
                        disabled={ocupado || recuperandoEntrega}
                        required
                      />
                    </div>
                  </div>

                  <div style={actionsStyle}>
                    <button
                      type="button"
                      style={neutralButtonStyle}
                      onClick={cerrarModal}
                      disabled={ocupado}
                    >
                      Cancelar
                    </button>

                    <button
                      type="submit"
                      style={secondaryButtonStyle}
                      disabled={
                        ocupado ||
                        recuperandoEntrega ||
                        !bodegaId ||
                        !cantidad ||
                        cargandoBodegas ||
                        Boolean(errorBodegas)
                      }
                    >
                      {validando
                        ? "Validando existencias..."
                        : "Validar disponibilidad"}
                    </button>
                  </div>
                </form>

                {errorValidacion && (
                  <div className="inventory-message" role="alert">
                    {errorValidacion}
                  </div>
                )}

                {validacion && (
                  <section style={cardStyle}>
                    <h3 style={headingStyle}>Resultado de la validación</h3>

                    <div
                      style={{
                        ...noticeStyle,
                        borderLeftColor: "#249b69",
                        marginBottom: 14,
                      }}
                    >
                      {validacion.mensaje}
                    </div>

                    <div style={gridStyle}>
                      <DataField label="Bodega">
                        {validacion.inventario.bodega}
                      </DataField>

                      <DataField label="Sede">
                        {validacion.inventario.sede}
                      </DataField>

                      <DataField label="Existencias disponibles">
                        {validacion.inventario.stockDisponible}
                      </DataField>

                      <DataField label="Cantidad solicitada">
                        {validacion.medicamento.cantidadAValidar}
                      </DataField>
                    </div>

                    <h4
                      style={{
                        ...headingStyle,
                        fontSize: 14,
                        marginTop: 18,
                      }}
                    >
                      Lotes sugeridos para dispensación
                    </h4>

                    <div
                      className="inventory-table-container"
                      style={{ overflowX: "auto" }}
                    >
                      <table
                        className="inventory-table"
                        style={{
                          width: "100%",
                          minWidth: 540,
                          tableLayout: "auto",
                        }}
                      >
                        <thead>
                          <tr>
                            <th>Lote</th>
                            <th>Vencimiento</th>
                            <th>Disponible</th>
                            <th>Cantidad sugerida</th>
                          </tr>
                        </thead>

                        <tbody>
                          {validacion.inventario.lotesSugeridos.map((lote) => (
                            <tr key={lote.existenciaId}>
                              <td style={tableCellStyle}>{lote.numeroLote}</td>

                              <td style={tableCellStyle}>
                                {formatDate(lote.fechaVencimiento)}
                              </td>

                              <td style={numberCellStyle}>
                                {lote.cantidadDisponible}
                              </td>

                              <td style={numberCellStyle}>
                                {lote.cantidadSugerida}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div style={noticeStyle}>
                      <strong>Confirmación de entrega</strong>

                      <p>
                        Al confirmar se registrará la dispensación y se
                        descontarán las unidades entregadas del inventario.
                      </p>

                      <p>
                        Verifica el paciente, medicamento, cantidad y bodega
                        antes de continuar.
                      </p>
                    </div>

                    <div style={actionsStyle}>
                      <button
                        type="button"
                        style={primaryButtonStyle}
                        onClick={() => void confirmarDispensacion()}
                        disabled={
                          ocupado || recuperandoEntrega || !datosValidados
                        }
                      >
                        {confirmando
                          ? "Registrando dispensación..."
                          : "Confirmar dispensación"}
                      </button>
                    </div>
                  </section>
                )}

                {errorRegistro && (
                  <div className="inventory-message" role="alert">
                    {errorRegistro}
                  </div>
                )}

                {recuperandoEntrega && (
                  <div style={noticeStyle}>
                    <p>
                      La operación requiere recuperación antes de continuar.
                    </p>

                    <button
                      type="button"
                      style={secondaryButtonStyle}
                      onClick={() => void recuperarEntregaPendiente()}
                      disabled={ocupado}
                    >
                      Recuperar entrega
                    </button>
                  </div>
                )}
              </>
            )}

            {dispensacionConfirmada && (
              <>
                <div
                  style={{
                    ...noticeStyle,
                    borderLeftColor: "#249b69",
                    marginTop: 0,
                  }}
                  role="status"
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <CheckCircle2 size={20} color="#249b69" />

                    <strong>Dispensación registrada correctamente</strong>
                  </div>

                  <p>
                    La entrega fue confirmada por el servidor y quedó registrada
                    en el historial.
                  </p>
                </div>

                <div
                  style={{
                    ...gridStyle,
                    marginTop: 16,
                  }}
                >
                  <DataField label="Número de dispensación">
                    {dispensacionConfirmada.numeroDispensacion}
                  </DataField>

                  <DataField label="Fecha">
                    {formatDate(dispensacionConfirmada.fechaDispensacion)}
                  </DataField>

                  <DataField label="Estado">
                    {dispensacionConfirmada.estado}
                  </DataField>

                  <DataField label="Medicamento">
                    {dispensacionConfirmada.medicamento}{" "}
                    {dispensacionConfirmada.concentracion}
                  </DataField>

                  {dispensacionConfirmada.cantidad > 0 && (
                    <DataField label="Cantidad entregada">
                      {dispensacionConfirmada.cantidad}
                    </DataField>
                  )}

                  <DataField label="Bodega">
                    {dispensacionConfirmada.bodega}
                  </DataField>
                </div>

                <div style={actionsStyle}>
                  {!comprobante && (
                    <button
                      type="button"
                      style={secondaryButtonStyle}
                      onClick={() => void generarComprobante()}
                      disabled={ocupado}
                    >
                      <FileText size={16} />

                      {generandoComprobante
                        ? "Generando comprobante..."
                        : "Generar comprobante"}
                    </button>
                  )}

                  <button
                    type="button"
                    style={primaryButtonStyle}
                    onClick={() => cambiarSeccion("history")}
                    disabled={ocupado}
                  >
                    <History size={16} />
                    Gestionar comprobante y soporte
                  </button>
                </div>

                {errorComprobante && (
                  <div className="inventory-message" role="alert">
                    {errorComprobante}
                  </div>
                )}
              </>
            )}

            {comprobante && (
              <section style={cardStyle}>
                <h3 style={headingStyle}>Comprobante de dispensación</h3>

                <div style={gridStyle}>
                  <DataField label="Número de comprobante">
                    {comprobante.numeroComprobante}
                  </DataField>

                  <DataField label="Fecha">
                    {formatDate(comprobante.fechaComprobante)}
                  </DataField>

                  <DataField label="Número de dispensación">
                    {comprobante.numeroDispensacion}
                  </DataField>

                  <DataField label="Paciente">
                    {comprobante.paciente.nombres}{" "}
                    {comprobante.paciente.apellidos}
                  </DataField>

                  <DataField label="Documento">
                    {comprobante.paciente.tipoDocumento}{" "}
                    {comprobante.paciente.numeroDocumento}
                  </DataField>

                  <DataField label="Sede">{comprobante.sede}</DataField>

                  <DataField label="Bodega">{comprobante.bodega}</DataField>

                  <DataField label="Responsable">
                    {comprobante.dispensadoPor.nombre}
                  </DataField>
                </div>

                <h4
                  style={{
                    ...headingStyle,
                    fontSize: 14,
                    marginTop: 18,
                  }}
                >
                  Medicamentos entregados
                </h4>

                <div
                  className="inventory-table-container"
                  style={{ overflowX: "auto" }}
                >
                  <table
                    className="inventory-table"
                    style={{
                      width: "100%",
                      minWidth: 650,
                      tableLayout: "auto",
                    }}
                  >
                    <thead>
                      <tr>
                        <th>Medicamento</th>
                        <th>Concentración</th>
                        <th>Cantidad</th>
                        <th>Lote</th>
                        <th>Vencimiento</th>
                      </tr>
                    </thead>

                    <tbody>
                      {comprobante.medicamentos.map((medicamento, index) => (
                        <tr key={`${medicamento.numeroLote}-${index}`}>
                          <td style={tableCellStyle}>
                            {medicamento.medicamento}
                          </td>

                          <td style={tableCellStyle}>
                            {medicamento.concentracion}
                          </td>

                          <td style={numberCellStyle}>
                            {medicamento.cantidadEntregada}
                          </td>

                          <td style={tableCellStyle}>
                            {medicamento.numeroLote}
                          </td>

                          <td style={tableCellStyle}>
                            {formatDate(medicamento.fechaVencimiento)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div
                  style={{
                    ...noticeStyle,
                    borderLeftColor: "#249b69",
                  }}
                >
                  <strong>Comprobante generado</strong>

                  <p>
                    El comprobante quedó registrado. Desde Historial y soportes
                    podrás consultar el documento y gestionar la firma o el
                    soporte de recepción.
                  </p>
                </div>

                <div style={actionsStyle}>
                  <button
                    type="button"
                    style={secondaryButtonStyle}
                    onClick={() => cambiarSeccion("history")}
                    disabled={ocupado}
                  >
                    <FileText size={16} />
                    Ir al comprobante y soporte
                  </button>
                </div>
              </section>
            )}
          </DispensationModal>
        )}
    </main>
  );
}

export default Dispensations;

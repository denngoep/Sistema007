import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { getClinicalHistoryByPatient } from "../services/clinical-history.service";

import {
  getActiveDiagnosesByPatient,
  getActiveFormulationsByPatient,
} from "../services/formulations.service";

import type {
  ClinicalHistoryResponse,
  ClinicalAttention,
} from "../services/clinical-history.service";

import type {
  FormulationMedication,
  PatientDiagnosis,
} from "../services/formulations.service";

import ClinicalAttentionForm from "../components/clinical/ClinicalAttentionForm";
import ClinicalDetailModal from "../components/clinical/ClinicalDetailModal";

import { canRegisterClinicalAttention } from "../validation/clinical-access";

import "../styles/ClinicalHistory.css";

// INTERFACES

interface FormulationDiagnosis {
  id: number;
  nombre: string;
  codigoCie10: string | null;
  tipo: string;
  requiereEsquema: boolean;
}

interface FormulationClinicalAttention {
  id: number;
  numeroIngreso: string;
  fechaAtencion: string;
  profesional: {
    id: number;
    nombre: string;
    rol: string;
  };
}

interface ActiveFormulation {
  id: number;
  atencionClinicaId: number;
  diagnosticoPacienteId: number | null;
  fechaFormulacion: string;
  vigenciaMeses: number;
  indicaciones: string | null;
  estado: string;
  fechaVencimiento: string;

  diagnosticoPaciente: FormulationDiagnosis | null;

  medicamentos: Array<
    FormulationMedication & {
      id: number;
      formulacionId: number;
    }
  >;

  atencionClinica: FormulationClinicalAttention;
}

interface ActiveFormulationsResponse {
  paciente: {
    id: number;
    tipoDocumento: string;
    numeroDocumento: string;
    nombres: string;
    apellidos: string;
    activo: boolean;
  };

  totalFormulacionesVigentes: number;
  formulaciones: ActiveFormulation[];
}

type DetailTab = "summary" | "vitals" | "prescriptions";

type PrescriptionDetail = {
  id: number;
  fechaFormulacion: string;
  vigenciaMeses: number;
  indicaciones?: string | null;
  estado: string;
  fechaVencimiento?: string;
  diagnosticoPaciente?: {
    codigoCie10: string | null;
    nombre: string;
  } | null;

  medicamentos: Array<{
    id: number;
    medicamento: string;
    concentracion?: string | null;
    formaFarmaceutica?: string | null;
    dosis: string;
    frecuencia: string;
    duracion?: string | null;
    cantidad: number;
    viaAdministracion?: string | null;
    observaciones?: string | null;
  }>;
};

// FUNCIONES AUXILIARES

const formatDate = (date?: string | null) => {
  if (!date) {
    return "No registrada";
  }

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("es-CO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
  });
};

const formatRole = (role?: string | null) => {
  const roles: Record<string, string> = {
    ADMINISTRADOR: "Administrador",
    MEDICO: "Médico",
    ENFERMERO: "Enfermería",
    AUXILIAR_ENFERMERIA: "Auxiliar de enfermería",
    RECEPCION_ADMISIONES: "Recepción y admisiones",
    REGENTE_FARMACIA: "Regente de farmacia",
    AUXILIAR_FARMACIA: "Auxiliar de farmacia",
    QUIMICO_FARMACEUTICO: "Químico farmacéutico",
  };

  return role ? roles[role] || role : "No registrado";
};

const calculateAge = (birthDate: string) => {
  const birth = new Date(birthDate);
  const today = new Date();

  if (Number.isNaN(birth.getTime()) || birth.getTime() > today.getTime()) {
    return null;
  }

  let age = today.getFullYear() - birth.getUTCFullYear();

  const monthDifference = today.getMonth() - birth.getUTCMonth();

  if (
    monthDifference < 0 ||
    (monthDifference === 0 && today.getDate() < birth.getUTCDate())
  ) {
    age--;
  }

  return age >= 0 ? age : null;
};

const calculateImc = (
  peso?: string | number | null,
  talla?: string | number | null,
) => {
  if (peso == null || talla == null) {
    return null;
  }

  const weight = Number(peso);
  const height = Number(talla) / 100;

  if (
    !Number.isFinite(weight) ||
    !Number.isFinite(height) ||
    weight <= 0 ||
    height <= 0
  ) {
    return null;
  }

  return (weight / (height * height)).toFixed(2);
};

const formatMeasurement = (
  value: string | number | null | undefined,
  unit: string,
) => {
  if (value === null || value === undefined || value === "") {
    return "No registrado";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "No registrado";
  }

  return `${number.toLocaleString("es-CO", {
    maximumFractionDigits: 2,
  })} ${unit}`;
};

const formatDiagnosisType = (type?: string) => {
  const types: Record<string, string> = {
    AGUDO: "Agudo",
    CRONICO: "Crónico",
    OTRO: "Otro",
  };

  return type ? types[type] || type : "";
};

// CAMPO DE INFORMACIÓN CLÍNICA

function ClinicalDataField({
  label,
  value,
  fullWidth = false,
}: {
  label: string;
  value?: string | null;
  fullWidth?: boolean;
}) {
  return (
    <div
      className={
        fullWidth ? "clinical-modal-data full-width" : "clinical-modal-data"
      }
    >
      <span>{label}</span>

      <p>{value || "No registrado"}</p>
    </div>
  );
}

// DETALLE DE FORMULACIÓN MÉDICA

function PrescriptionDetailContent({
  formulation,
}: {
  formulation: PrescriptionDetail;
}) {
  return (
    <article className="clinical-modal-prescription">
      <h3>Formulación #{formulation.id}</h3>

      <div className="clinical-modal-prescription-meta">
        <div>
          <span>Fecha de formulación</span>

          <strong>{formatDate(formulation.fechaFormulacion)}</strong>
        </div>

        <div>
          <span>Vigencia</span>

          <strong>
            {formulation.vigenciaMeses}{" "}
            {formulation.vigenciaMeses === 1 ? "mes" : "meses"}
          </strong>
        </div>

        <div>
          <span>Estado registrado</span>

          <strong>{formulation.estado}</strong>
        </div>

        {formulation.fechaVencimiento && (
          <div>
            <span>Fecha de vencimiento</span>

            <strong>{formatDate(formulation.fechaVencimiento)}</strong>
          </div>
        )}
      </div>

      <div className="clinical-modal-grid" style={{ marginBottom: "14px" }}>
        {formulation.diagnosticoPaciente && (
          <div className="clinical-modal-diagnosis">
            <span>Diagnóstico asociado</span>

            <strong>
              {formulation.diagnosticoPaciente.codigoCie10
                ? `${formulation.diagnosticoPaciente.codigoCie10} — `
                : ""}

              {formulation.diagnosticoPaciente.nombre}
            </strong>
          </div>
        )}

        <ClinicalDataField
          label="Indicaciones generales"
          value={formulation.indicaciones || "Sin indicaciones registradas"}
          fullWidth
        />
      </div>

      {formulation.medicamentos.length === 0 ? (
        <div className="clinical-modal-empty">
          No hay medicamentos registrados en esta formulación.
        </div>
      ) : (
        <div className="clinical-modal-table-wrapper">
          <table className="clinical-modal-table">
            <thead>
              <tr>
                <th>Medicamento</th>
                <th>Dosis</th>
                <th>Frecuencia</th>
                <th>Duración</th>
                <th>Cantidad</th>
                <th>Vía</th>
                <th>Observaciones</th>
              </tr>
            </thead>

            <tbody>
              {formulation.medicamentos.map((medication) => (
                <tr key={medication.id}>
                  <td>
                    <strong>{medication.medicamento}</strong>

                    <small>
                      {medication.concentracion || ""}

                      {medication.formaFarmaceutica
                        ? ` · ${medication.formaFarmaceutica}`
                        : ""}
                    </small>
                  </td>

                  <td>{medication.dosis}</td>

                  <td>{medication.frecuencia}</td>

                  <td>{medication.duracion || "—"}</td>

                  <td>{medication.cantidad}</td>

                  <td>{medication.viaAdministracion || "—"}</td>

                  <td>{medication.observaciones || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

// CONTENIDO DE LA CONSULTA DE ATENCIÓN CLÍNICA

function ClinicalAttentionDetail({
  attention,
}: {
  attention: ClinicalAttention;
}) {
  const [activeTab, setActiveTab] = useState<DetailTab>("summary");

  const associatedDiagnoses = attention.diagnosticosPaciente ?? [];

  const associatedFormulations = attention.formulaciones ?? [];

  const formulationDiagnosis = associatedFormulations.find(
    (formulation) => formulation.diagnosticoPaciente,
  )?.diagnosticoPaciente;

  const imc = calculateImc(attention.peso, attention.talla);

  const bloodPressure =
    attention.presionSistolica != null && attention.presionDiastolica != null
      ? `${attention.presionSistolica}/${attention.presionDiastolica} mmHg`
      : "No registrada";

  const vitalSigns = [
    {
      label: "Presión arterial",
      value: bloodPressure,
    },
    {
      label: "Frecuencia cardíaca",
      value: formatMeasurement(attention.frecuenciaCardiaca, "lpm"),
    },
    {
      label: "Frecuencia respiratoria",
      value: formatMeasurement(attention.frecuenciaRespiratoria, "rpm"),
    },
    {
      label: "Temperatura corporal",
      value: formatMeasurement(attention.temperatura, "°C"),
    },
    {
      label: "Saturación de oxígeno",
      value: formatMeasurement(attention.saturacionOxigeno, "%"),
    },
    {
      label: "Peso corporal",
      value: formatMeasurement(attention.peso, "kg"),
    },
    {
      label: "Talla",
      value: formatMeasurement(attention.talla, "cm"),
    },
    {
      label: "Índice de masa corporal",
      value: imc ? `${imc} kg/m²` : "No calculado",
      highlight: true,
    },
  ];

  const tabs: {
    id: DetailTab;
    label: string;
  }[] = [
    {
      id: "summary",
      label: "Resumen clínico",
    },
    {
      id: "vitals",
      label: "Signos vitales",
    },
    {
      id: "prescriptions",
      label: `Formulaciones (${associatedFormulations.length})`,
    },
  ];

  return (
    <>
      {/* NAVEGACIÓN */}

      <nav
        className="clinical-modal-tabs"
        aria-label="Detalle de la atención clínica"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={
              activeTab === tab.id
                ? "clinical-modal-tab active"
                : "clinical-modal-tab"
            }
            aria-pressed={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* RESUMEN CLÍNICO */}

      {activeTab === "summary" && (
        <div className="clinical-modal-grid">
          <ClinicalDataField
            label="Motivo de consulta"
            value={attention.motivoConsulta}
          />

          <ClinicalDataField
            label="Enfermedad actual"
            value={attention.enfermedadActual}
          />

          <ClinicalDataField
            label="Examen físico"
            value={attention.examenFisico}
          />

          <ClinicalDataField
            label="Evolución clínica"
            value={attention.evolucion}
          />

          <div className="clinical-modal-diagnosis">
            <span>Diagnóstico clínico</span>

            {associatedDiagnoses.length > 0 ? (
              associatedDiagnoses.map((diagnosis) => (
                <div key={diagnosis.id}>
                  <strong>
                    {diagnosis.codigoCie10 ? `${diagnosis.codigoCie10} — ` : ""}

                    {diagnosis.nombre}
                  </strong>

                  {diagnosis.tipo && (
                    <p>Tipo: {formatDiagnosisType(diagnosis.tipo)}</p>
                  )}

                  {diagnosis.observaciones && <p>{diagnosis.observaciones}</p>}
                </div>
              ))
            ) : (
              <strong>
                {formulationDiagnosis?.codigoCie10
                  ? `${formulationDiagnosis.codigoCie10} — `
                  : ""}

                {attention.diagnostico ||
                  formulationDiagnosis?.nombre ||
                  "No registrado"}
              </strong>
            )}
          </div>

          <ClinicalDataField
            label="Plan de manejo"
            value={attention.planManejo}
          />

          <ClinicalDataField
            label="Observaciones finales"
            value={attention.observaciones || "Sin observaciones registradas"}
          />
        </div>
      )}

      {/* SIGNOS VITALES */}

      {activeTab === "vitals" && (
        <div className="clinical-modal-vitals">
          {vitalSigns.map((vital) => (
            <div
              key={vital.label}
              className={
                vital.highlight
                  ? "clinical-modal-vital imc"
                  : "clinical-modal-vital"
              }
            >
              <span>{vital.label}</span>

              <strong>{vital.value}</strong>

              {vital.highlight && (
                <span>Calculado a partir del peso y la talla.</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* FORMULACIONES ASOCIADAS */}

      {activeTab === "prescriptions" && (
        <div className="clinical-modal-prescriptions">
          {associatedFormulations.length === 0 ? (
            <div className="clinical-modal-empty">
              Esta atención no tiene formulaciones médicas asociadas.
            </div>
          ) : (
            associatedFormulations.map((formulation) => (
              <PrescriptionDetailContent
                key={formulation.id}
                formulation={formulation}
              />
            ))
          )}
        </div>
      )}
    </>
  );
}

// PÁGINA PRINCIPAL

function ClinicalHistory() {
  const navigate = useNavigate();
  const { patientId } = useParams();

  const canRegisterAttention = canRegisterClinicalAttention(
    localStorage.getItem("user"),
  );

  const [data, setData] = useState<ClinicalHistoryResponse | null>(null);

  const [formulations, setFormulations] =
    useState<ActiveFormulationsResponse | null>(null);

  const [patientDiagnoses, setPatientDiagnoses] = useState<PatientDiagnosis[]>(
    [],
  );

  // VENTANAS DE CONSULTA

  const [selectedAttention, setSelectedAttention] =
    useState<ClinicalAttention | null>(null);

  const [selectedFormulation, setSelectedFormulation] =
    useState<ActiveFormulation | null>(null);

  // ESTADOS GENERALES

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showAttentionForm, setShowAttentionForm] = useState(false);

  const [attentionSuccess, setAttentionSuccess] = useState("");

  // CONSULTAR HISTORIA CLÍNICA

  const loadClinicalHistory = useCallback(async () => {
    const id = Number(patientId);

    if (!patientId || !Number.isSafeInteger(id) || id < 1) {
      setError("El paciente seleccionado no es válido");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [clinicalHistoryResponse, formulationsResponse, diagnosesResponse] =
        await Promise.all([
          getClinicalHistoryByPatient(id),
          getActiveFormulationsByPatient(id),
          getActiveDiagnosesByPatient(id),
        ]);

      setData(clinicalHistoryResponse);
      setFormulations(formulationsResponse);
      setPatientDiagnoses(diagnosesResponse.diagnosticos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible consultar la historia clínica",
      );
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowAttentionForm(false);
      setAttentionSuccess("");
      setSelectedAttention(null);
      setSelectedFormulation(null);

      void loadClinicalHistory();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadClinicalHistory]);

  // ABRIR NUEVA ATENCIÓN

  const handleOpenAttentionForm = () => {
    if (!canRegisterAttention || !data?.paciente.activo) {
      return;
    }

    setAttentionSuccess("");
    setShowAttentionForm(true);
  };

  // CANCELAR ATENCIÓN

  const handleCancelAttention = () => {
    setShowAttentionForm(false);
  };

  // ATENCIÓN REGISTRADA CORRECTAMENTE

  const handleAttentionSuccess = async (message: string) => {
    setAttentionSuccess(message);
    setShowAttentionForm(false);

    await loadClinicalHistory();
  };

  // ABRIR DETALLE DE ATENCIÓN

  const openAttentionDetail = (attention: ClinicalAttention) => {
    setSelectedFormulation(null);
    setSelectedAttention(attention);
  };

  // ABRIR DETALLE DE FORMULACIÓN

  const openFormulationDetail = (formulation: ActiveFormulation) => {
    setSelectedAttention(null);
    setSelectedFormulation(formulation);
  };

  // ESTADO DE CARGA

  if (loading) {
    return (
      <main className="clinical-history-page">
        <section className="clinical-history-state">
          <span className="clinical-history-section-label">Sistema007</span>

          <h2>Historia clínica</h2>

          <p>Consultando información del paciente...</p>
        </section>
      </main>
    );
  }

  // ESTADO DE ERROR

  if (error || !data) {
    return (
      <main className="clinical-history-page">
        <section className="clinical-history-state">
          <span className="clinical-history-section-label">Sistema007</span>

          <h2>Historia clínica</h2>

          {attentionSuccess && (
            <div className="clinical-history-success" role="status">
              {attentionSuccess}
            </div>
          )}

          <p className="clinical-history-error">
            {error || "No se encontró la historia clínica"}
          </p>

          <button type="button" onClick={() => void loadClinicalHistory()}>
            Reintentar consulta
          </button>

          <button type="button" onClick={() => navigate("/clinical-history")}>
            Volver a historias clínicas
          </button>
        </section>
      </main>
    );
  }

  const { paciente, historiaClinica } = data;

  const activeFormulations = formulations?.formulaciones ?? [];

  const clinicalAttentions = historiaClinica.atenciones ?? [];

  const age = calculateAge(paciente.fechaNacimiento);

  const canCreateAttention = canRegisterAttention && paciente.activo;

  const patientName = `${paciente.nombres} ${paciente.apellidos}`;

  const documentNumber = `${paciente.tipoDocumento} ${paciente.numeroDocumento}`;

  return (
    <main className="clinical-history-page">
      {/* ENCABEZADO */}

      <header className="clinical-history-header">
        <div>
          <span className="clinical-history-section-label">Sistema007</span>

          <h1>Historia clínica</h1>

          <p>Gestión de la información clínica del paciente.</p>
        </div>

        <button
          type="button"
          className="clinical-history-back"
          onClick={() => {
            if (
              showAttentionForm &&
              !window.confirm(
                "Hay una atención en edición. ¿Desea salir sin guardar?",
              )
            ) {
              return;
            }

            navigate("/clinical-history");
          }}
        >
          Volver a historias clínicas
        </button>
      </header>

      <section className="clinical-history-content">
        {/* INFORMACIÓN DEL PACIENTE */}

        <div className="clinical-history-summary">
          <div>
            <span>Historia clínica</span>

            <strong>HC-{historiaClinica.id}</strong>
          </div>

          <div>
            <span>Paciente</span>

            <strong>{patientName}</strong>
          </div>

          <div>
            <span>Documento</span>

            <strong>{documentNumber}</strong>
          </div>

          <div>
            <span>Fecha de nacimiento</span>

            <strong>{formatDate(paciente.fechaNacimiento)}</strong>

            {age !== null && <small>{age} años</small>}
          </div>
        </div>

        {!paciente.activo && (
          <div className="clinical-history-info">
            El paciente se encuentra inactivo. Su historia clínica permanece
            disponible para consulta, pero no se pueden registrar nuevas
            atenciones.
          </div>
        )}

        <div className="clinical-history-sections">
          {/* DATOS GENERALES */}

          <article className="clinical-history-card">
            <div className="clinical-history-card-header">
              <div>
                <span>Información clínica</span>

                <h2>Datos generales</h2>
              </div>
            </div>

            <div className="clinical-history-general-data">
              <div>
                <span>Grupo sanguíneo</span>

                <strong>
                  {historiaClinica.grupoSanguineo || "No registrado"}
                </strong>
              </div>

              <div>
                <span>Alergias</span>

                <p>
                  {historiaClinica.alergias || "Sin información registrada"}
                </p>
              </div>

              <div>
                <span>Antecedentes</span>

                <p>
                  {historiaClinica.antecedentes ||
                    "Sin antecedentes registrados"}
                </p>
              </div>

              <div>
                <span>Diagnósticos activos</span>

                {patientDiagnoses.length > 0 ? (
                  patientDiagnoses.map((diagnosis) => (
                    <p key={diagnosis.id}>
                      {diagnosis.codigoCie10
                        ? `${diagnosis.codigoCie10} — `
                        : ""}

                      {diagnosis.nombre}
                    </p>
                  ))
                ) : (
                  <p>No hay diagnósticos activos registrados.</p>
                )}
              </div>

              {historiaClinica.diagnosticos && (
                <div>
                  <span>Información diagnóstica previa</span>

                  <p>{historiaClinica.diagnosticos}</p>
                </div>
              )}

              <div>
                <span>Observaciones</span>

                <p>
                  {historiaClinica.observaciones ||
                    "Sin observaciones registradas"}
                </p>
              </div>
            </div>
          </article>

          {/* ATENCIONES CLÍNICAS */}

          <article className="clinical-history-card">
            <div className="clinical-history-card-header">
              <div>
                <span>Consulta médica</span>

                <h2>Atenciones clínicas</h2>
              </div>

              {canCreateAttention && !showAttentionForm && (
                <button
                  type="button"
                  className="clinical-history-action-button"
                  onClick={handleOpenAttentionForm}
                >
                  + Nueva atención
                </button>
              )}
            </div>

            {attentionSuccess && (
              <div className="clinical-history-success" role="status">
                {attentionSuccess}
              </div>
            )}

            {canCreateAttention && showAttentionForm && (
              <ClinicalAttentionForm
                key={paciente.id}
                data={data}
                patientDiagnoses={patientDiagnoses}
                onCancel={handleCancelAttention}
                onSuccess={handleAttentionSuccess}
              />
            )}

            {/* HISTORIAL DE ATENCIONES */}

            {clinicalAttentions.length === 0 ? (
              <div className="clinical-history-empty">
                <strong>Sin atenciones registradas</strong>

                <p>
                  El paciente todavía no tiene atenciones clínicas registradas.
                </p>
              </div>
            ) : (
              <div className="clinical-history-attentions">
                {clinicalAttentions.map((attention) => (
                  <div
                    key={attention.id}
                    className="clinical-history-attention"
                  >
                    <div>
                      <span>Ingreso</span>

                      <strong>{attention.numeroIngreso}</strong>
                    </div>

                    <div>
                      <span>Fecha</span>

                      <strong>{formatDate(attention.fechaAtencion)}</strong>
                    </div>

                    <div>
                      <span>Profesional</span>

                      <strong>{attention.profesional.nombre}</strong>
                    </div>

                    <div>
                      <span>Rol</span>

                      <strong>{formatRole(attention.profesional.rol)}</strong>
                    </div>

                    <button
                      type="button"
                      className="clinical-history-detail-button"
                      aria-haspopup="dialog"
                      onClick={() => openAttentionDetail(attention)}
                    >
                      Ver detalle
                    </button>
                  </div>
                ))}
              </div>
            )}
          </article>

          {/* FORMULACIONES VIGENTES */}

          <article className="clinical-history-card">
            <div className="clinical-history-card-header">
              <div>
                <span>Tratamiento</span>

                <h2>Formulaciones vigentes</h2>
              </div>

              <div className="clinical-history-card-actions">
                <strong className="clinical-history-count">
                  {formulations?.totalFormulacionesVigentes ?? 0}
                </strong>
              </div>
            </div>

            {activeFormulations.length === 0 ? (
              <div className="clinical-history-empty">
                <strong>Sin formulaciones vigentes</strong>

                <p>
                  Actualmente el paciente no tiene formulaciones vigentes
                  registradas.
                </p>
              </div>
            ) : (
              <div className="clinical-history-formulations">
                {activeFormulations.map((formulation) => {
                  const medicationNames = formulation.medicamentos
                    .map(
                      (medication) =>
                        `${medication.medicamento}${
                          medication.concentracion
                            ? ` ${medication.concentracion}`
                            : ""
                        }`,
                    )
                    .join(", ");

                  return (
                    <div
                      key={formulation.id}
                      className="clinical-history-formulation"
                    >
                      <div className="clinical-history-formulation-summary">
                        <div className="clinical-history-formulation-main">
                          <span>Formulación #{formulation.id}</span>

                          <strong>
                            {medicationNames || "Sin medicamentos registrados"}
                          </strong>

                          <p>
                            {formulation.diagnosticoPaciente?.codigoCie10
                              ? `${formulation.diagnosticoPaciente.codigoCie10} — ${formulation.diagnosticoPaciente.nombre}`
                              : formulation.diagnosticoPaciente?.nombre ||
                                "Sin diagnóstico asociado"}
                          </p>
                        </div>

                        <div className="clinical-history-formulation-meta">
                          <div>
                            <span>Ingreso</span>

                            <strong>
                              {formulation.atencionClinica.numeroIngreso}
                            </strong>
                          </div>

                          <div>
                            <span>Fecha</span>

                            <strong>
                              {formatDate(formulation.fechaFormulacion)}
                            </strong>
                          </div>

                          <div>
                            <span>Vigencia</span>

                            <strong>
                              {formulation.vigenciaMeses}{" "}
                              {formulation.vigenciaMeses === 1
                                ? "mes"
                                : "meses"}
                            </strong>
                          </div>

                          <div>
                            <span>Estado</span>

                            <strong className="clinical-history-status">
                              {formulation.estado}
                            </strong>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="clinical-history-detail-button"
                          aria-haspopup="dialog"
                          onClick={() => openFormulationDetail(formulation)}
                        >
                          Ver detalle
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </div>
      </section>

      {/* VENTANA DE CONSULTA DE ATENCIÓN CLÍNICA */}

      {selectedAttention && (
        <ClinicalDetailModal
          key={`attention-${selectedAttention.id}`}
          title="Detalle de atención clínica"
          subtitle={`Atención del ${formatDate(
            selectedAttention.fechaAtencion,
          )}`}
          patientName={patientName}
          documentNumber={documentNumber}
          admissionNumber={selectedAttention.numeroIngreso}
          professionalName={selectedAttention.profesional.nombre}
          onClose={() => setSelectedAttention(null)}
        >
          <ClinicalAttentionDetail attention={selectedAttention} />
        </ClinicalDetailModal>
      )}

      {/* VENTANA DE CONSULTA DE FORMULACIÓN */}

      {selectedFormulation && (
        <ClinicalDetailModal
          key={`formulation-${selectedFormulation.id}`}
          title="Detalle de formulación médica"
          subtitle={`Formulación #${selectedFormulation.id} · ${formatDate(
            selectedFormulation.fechaFormulacion,
          )}`}
          patientName={patientName}
          documentNumber={documentNumber}
          admissionNumber={selectedFormulation.atencionClinica.numeroIngreso}
          professionalName={
            selectedFormulation.atencionClinica.profesional.nombre
          }
          onClose={() => setSelectedFormulation(null)}
        >
          <PrescriptionDetailContent formulation={selectedFormulation} />
        </ClinicalDetailModal>
      )}
    </main>
  );
}

export default ClinicalHistory;

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { createClinicalEncounter } from "../../services/clinical-history.service";

import type {
  ClinicalHistoryResponse,
  CreateClinicalAttentionRequest,
  CreateClinicalEncounterRequest,
} from "../../services/clinical-history.service";

import {
  searchCatalogDiagnoses,
  searchCatalogMedications,
} from "../../services/formulations.service";

import type {
  CatalogDiagnosis,
  CatalogMedication,
  PatientDiagnosis,
  FormulationMedication,
  CreateFormulationData,
} from "../../services/formulations.service";

import {
  calculateMedicationQuantity,
  parseStructuredMedicationRegimen,
  validateMedication,
} from "../../validation/medication-validation";
import { canRegisterClinicalAttention } from "../../validation/clinical-access";

import "../../styles/ClinicalAttentionForm.css";

interface Props {
  data: ClinicalHistoryResponse;
  patientDiagnoses: PatientDiagnosis[];
  onCancel: () => void;
  onSuccess: (message: string) => void | Promise<void>;
}

type DiagnosisType = "AGUDO" | "CRONICO" | "OTRO";

type ClinicalTab =
  | "valuation"
  | "vitals"
  | "diagnosis"
  | "prescription"
  | "plan";

interface MedicationDraft {
  medicamento: string;
  concentracion: string;
  formaFarmaceutica: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  cantidad: string;
  viaAdministracion: string;
  observaciones: string;
}

interface StructuredRegimenDraft {
  dosisValor: string;
  dosisUnidad: string;
  frecuenciaValor: string;
  frecuenciaUnidad: string;
  duracionValor: string;
  duracionUnidad: string;
}

const tabs: { id: ClinicalTab; label: string }[] = [
  { id: "valuation", label: "Valoración clínica" },
  { id: "vitals", label: "Signos vitales" },
  { id: "diagnosis", label: "Diagnóstico" },
  { id: "prescription", label: "Formulación" },
  { id: "plan", label: "Plan de manejo" },
];

const emptyMedication = (): MedicationDraft => ({
  medicamento: "",
  concentracion: "",
  formaFarmaceutica: "",
  dosis: "",
  frecuencia: "",
  duracion: "",
  cantidad: "",
  viaAdministracion: "",
  observaciones: "",
});

const emptyStructuredRegimen = (): StructuredRegimenDraft => ({
  dosisValor: "",
  dosisUnidad: "mg",
  frecuenciaValor: "",
  frecuenciaUnidad: "horas",
  duracionValor: "",
  duracionUnidad: "días",
});

const formatStructuredRegimen = (
  regimen: StructuredRegimenDraft,
): Pick<MedicationDraft, "dosis" | "frecuencia" | "duracion"> => ({
  dosis:
    regimen.dosisValor.trim() && regimen.dosisUnidad
      ? `${regimen.dosisValor.trim()} ${regimen.dosisUnidad}`
      : "",
  frecuencia:
    regimen.frecuenciaValor.trim() && regimen.frecuenciaUnidad
      ? `cada ${regimen.frecuenciaValor.trim()} ${regimen.frecuenciaUnidad}`
      : "",
  duracion:
    regimen.duracionValor.trim() && regimen.duracionUnidad
      ? `${regimen.duracionValor.trim()} ${regimen.duracionUnidad}`
      : "",
});

const normalizeCode = (code?: string | null) =>
  (code ?? "").trim().replace(/\./g, "").toUpperCase();

const optionalNumber = (value: string) =>
  value.trim() === "" ? undefined : Number(value);

function ClinicalAttentionForm({
  data,
  patientDiagnoses,
  onCancel,
  onSuccess,
}: Props) {
  const [activeTab, setActiveTab] = useState<ClinicalTab>("valuation");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // VALORACIÓN CLÍNICA

  const [motivoConsulta, setMotivoConsulta] = useState("");
  const [enfermedadActual, setEnfermedadActual] = useState("");
  const [examenFisico, setExamenFisico] = useState("");
  const [evolucion, setEvolucion] = useState("");

  // SIGNOS VITALES

  const [presionSistolica, setPresionSistolica] = useState("");
  const [presionDiastolica, setPresionDiastolica] = useState("");
  const [frecuenciaCardiaca, setFrecuenciaCardiaca] = useState("");
  const [frecuenciaRespiratoria, setFrecuenciaRespiratoria] = useState("");

  const [temperatura, setTemperatura] = useState("");
  const [saturacionOxigeno, setSaturacionOxigeno] = useState("");
  const [peso, setPeso] = useState("");
  const [talla, setTalla] = useState("");

  // DIAGNÓSTICOS

  const [existingDiagnosisId, setExistingDiagnosisId] = useState("");

  const [diagnosisSearch, setDiagnosisSearch] = useState("");

  const [diagnosisResults, setDiagnosisResults] = useState<CatalogDiagnosis[]>(
    [],
  );

  const [searchingDiagnoses, setSearchingDiagnoses] = useState(false);

  const [diagnosisSearchError, setDiagnosisSearchError] = useState("");

  const [selectedDiagnosis, setSelectedDiagnosis] =
    useState<CatalogDiagnosis | null>(null);

  const [diagnosisType, setDiagnosisType] = useState<DiagnosisType>("AGUDO");

  const [requiresScheme, setRequiresScheme] = useState(false);

  const [diagnosisObservations, setDiagnosisObservations] = useState("");

  // FORMULACIÓN

  const [includePrescription, setIncludePrescription] = useState(false);

  const [vigenciaMeses, setVigenciaMeses] = useState("1");
  const [indicaciones, setIndicaciones] = useState("");

  const [medicationSearch, setMedicationSearch] = useState("");

  const [medicationResults, setMedicationResults] = useState<
    CatalogMedication[]
  >([]);

  const [searchingMedications, setSearchingMedications] = useState(false);

  const [medicationSearchError, setMedicationSearchError] = useState("");

  const [medicationDraft, setMedicationDraft] =
    useState<MedicationDraft>(emptyMedication);
  const [structuredRegimen, setStructuredRegimen] =
    useState<StructuredRegimenDraft>(emptyStructuredRegimen);
  const [usesStructuredRegimen, setUsesStructuredRegimen] = useState(true);
  const [quantityManuallyEdited, setQuantityManuallyEdited] =
    useState(false);

  const [selectedMedication, setSelectedMedication] =
    useState<CatalogMedication | null>(null);

  const [medicationSource, setMedicationSource] = useState<{
    medicamentoId?: number;
    catalogoIumId?: number;
  }>({});

  const [manualMedication, setManualMedication] = useState(false);

  const [medications, setMedications] = useState<FormulationMedication[]>([]);

  const [editingMedicationIndex, setEditingMedicationIndex] = useState<
    number | null
  >(null);

  const [medicationError, setMedicationError] = useState("");

  const calculatedMedicationQuantity = calculateMedicationQuantity(
    medicationDraft,
    indicaciones,
  );
  const hasCompleteRegimen = [
    medicationDraft.dosis,
    medicationDraft.frecuencia,
    medicationDraft.duracion,
  ].every((value) => value.trim());
  const enteredQuantity = Number(medicationDraft.cantidad);
  const manualQuantityDiffers =
    quantityManuallyEdited &&
    calculatedMedicationQuantity !== undefined &&
    medicationDraft.cantidad.trim() !== "" &&
    enteredQuantity !== calculatedMedicationQuantity;

  // PLAN DE MANEJO

  const [planManejo, setPlanManejo] = useState("");
  const [observaciones, setObservaciones] = useState("");

  // PERMISOS

  const canRegister = canRegisterClinicalAttention(
    localStorage.getItem("user"),
  );

  // CALCULAR IMC

  const weight = Number(peso);
  const height = Number(talla) / 100;

  const imc =
    Number.isFinite(weight) &&
    Number.isFinite(height) &&
    weight > 0 &&
    height > 0
      ? (weight / (height * height)).toFixed(2)
      : null;

  // BÚSQUEDA CIE-10

  useEffect(() => {
    const term = diagnosisSearch.trim();
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setDiagnosisResults([]);
      setDiagnosisSearchError("");

      if (term.length < 2) {
        setSearchingDiagnoses(false);
        return;
      }

      setSearchingDiagnoses(true);

      try {
        const results = await searchCatalogDiagnoses(term, controller.signal);

        if (!controller.signal.aborted) {
          setDiagnosisResults(results);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setDiagnosisSearchError(
            err instanceof Error
              ? err.message
              : "No fue posible consultar el catálogo CIE-10",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingDiagnoses(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [diagnosisSearch]);

  // BÚSQUEDA DE MEDICAMENTOS

  useEffect(() => {
    const term = medicationSearch.trim();
    const controller = new AbortController();

    const timer = window.setTimeout(async () => {
      setMedicationResults([]);
      setMedicationSearchError("");

      if (term.length < 2 || !includePrescription) {
        setSearchingMedications(false);
        return;
      }

      setSearchingMedications(true);

      try {
        const results = await searchCatalogMedications(term, controller.signal);

        if (!controller.signal.aborted) {
          setMedicationResults(results);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setMedicationSearchError(
            err instanceof Error
              ? err.message
              : "No fue posible consultar los medicamentos",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingMedications(false);
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [medicationSearch, includePrescription]);

  // SELECCIONAR DIAGNÓSTICO OFICIAL

  const selectDiagnosis = (diagnosis: CatalogDiagnosis) => {
    const existing = patientDiagnoses.find(
      (item) =>
        normalizeCode(item.codigoCie10) === normalizeCode(diagnosis.codigo),
    );

    setError("");
    setDiagnosisSearch("");
    setDiagnosisResults([]);
    setSearchingDiagnoses(false);

    if (existing) {
      setExistingDiagnosisId(String(existing.id));
      setSelectedDiagnosis(null);
      return;
    }

    setExistingDiagnosisId("");
    setSelectedDiagnosis(diagnosis);
    setDiagnosisType("AGUDO");
    setRequiresScheme(false);
    setDiagnosisObservations("");
  };

  // SELECCIONAR MEDICAMENTO DEL CATÁLOGO

  const selectMedication = (medication: CatalogMedication) => {
    setSelectedMedication(medication);
    setManualMedication(false);
    setQuantityManuallyEdited(false);
    setUsesStructuredRegimen(true);
    setStructuredRegimen(emptyStructuredRegimen());
    setMedicationSource({
      medicamentoId: medication.medicamentoId ?? undefined,
      catalogoIumId: medication.catalogoIumId ?? undefined,
    });

    setMedicationDraft({
      ...emptyMedication(),
      medicamento: medication.nombre,
      concentracion: medication.concentracion ?? "",
      formaFarmaceutica: medication.formaFarmaceutica ?? "",
      viaAdministracion: medication.viaAdministracion ?? "",
    });

    setMedicationSearch("");
    setMedicationResults([]);
    setSearchingMedications(false);
    setMedicationError("");
    setEditingMedicationIndex(null);
  };

  const updateMedicationDraft = (
    field: keyof MedicationDraft,
    value: string,
  ) => {
    const isQuantity = field === "cantidad";
    const nextManualOverride = isQuantity
      ? value.trim() !== ""
      : quantityManuallyEdited;

    if (isQuantity) {
      setQuantityManuallyEdited(nextManualOverride);
    }

    setMedicationDraft((current) => {
      const next = { ...current, [field]: value };

      if (nextManualOverride) return next;

      const calculated = calculateMedicationQuantity(next, indicaciones);
      if (calculated !== undefined) {
        return { ...next, cantidad: String(calculated) };
      }

      return [
        "dosis",
        "frecuencia",
        "duracion",
        "concentracion",
        "formaFarmaceutica",
        "observaciones",
      ].includes(field)
        ? { ...next, cantidad: "" }
        : next;
    });
  };

  const updateStructuredRegimen = (
    field: keyof StructuredRegimenDraft,
    value: string,
  ) => {
    setStructuredRegimen((current) => {
      const nextRegimen = { ...current, [field]: value };
      const formatted = formatStructuredRegimen(nextRegimen);

      setMedicationDraft((currentMedication) => {
        const nextMedication = { ...currentMedication, ...formatted };
        if (quantityManuallyEdited) return nextMedication;

        const calculated = calculateMedicationQuantity(
          nextMedication,
          indicaciones,
        );
        return {
          ...nextMedication,
          cantidad: calculated === undefined ? "" : String(calculated),
        };
      });

      return nextRegimen;
    });
  };

  const useStructuredRegimen = () => {
    const parsed = parseStructuredMedicationRegimen(medicationDraft);
    setUsesStructuredRegimen(true);
    setStructuredRegimen(parsed ?? emptyStructuredRegimen());
  };

  const updateIndicaciones = (value: string) => {
    setIndicaciones(value);

    if (quantityManuallyEdited) return;

    setMedicationDraft((current) => {
      const calculated = calculateMedicationQuantity(current, value);
      return {
        ...current,
        cantidad: calculated === undefined ? "" : String(calculated),
      };
    });
  };

  const resetMedicationDraft = () => {
    setMedicationDraft(emptyMedication());
    setStructuredRegimen(emptyStructuredRegimen());
    setUsesStructuredRegimen(true);
    setQuantityManuallyEdited(false);
    setSelectedMedication(null);
    setMedicationSource({});
    setManualMedication(false);
    setEditingMedicationIndex(null);
    setMedicationError("");
    setMedicationSearch("");
    setMedicationResults([]);
    setSearchingMedications(false);
  };

  // AGREGAR O ACTUALIZAR MEDICAMENTO

  const saveMedication = () => {
    setMedicationError("");

    const quantity = Number(medicationDraft.cantidad);

    if (selectedMedication?.origen === "IUM_SISPRO") {
      const pending = selectedMedication.camposPendientesConfirmacion ?? [];
      const requiredFields: Array<[string, string, string]> = [
        ["principioActivo", "medicamento", "medicamento"],
        ["concentracion", "concentracion", "concentración"],
        ["formaFarmaceutica", "formaFarmaceutica", "forma farmacéutica"],
        ["viaAdministracion", "viaAdministracion", "vía de administración"],
      ];
      const missing = requiredFields
        .filter(([catalogField, draftField]) =>
          pending.includes(catalogField) &&
          !medicationDraft[draftField as keyof MedicationDraft].trim(),
        )
        .map(([, , label]) => label);

      if (missing.length) {
        setMedicationError(
          `El catálogo IUM no confirma ${missing.join(", ")}. El médico debe verificar y completar este dato antes de guardar la formulación.`,
        );
        return;
      }
    }

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setMedicationError(
        "La cantidad debe ser un número entero mayor que cero.",
      );
      return;
    }

    const medication: FormulationMedication = {
      ...medicationSource,
      medicamento: medicationDraft.medicamento.trim(),
      concentracion: medicationDraft.concentracion.trim() || undefined,
      formaFarmaceutica: medicationDraft.formaFarmaceutica.trim() || undefined,
      dosis: medicationDraft.dosis.trim(),
      frecuencia: medicationDraft.frecuencia.trim(),
      duracion: medicationDraft.duracion.trim() || undefined,
      cantidad: quantity,
      viaAdministracion: medicationDraft.viaAdministracion.trim() || undefined,
      observaciones: medicationDraft.observaciones.trim() || undefined,
    };

    if (
      !medication.medicamento ||
      !medication.dosis ||
      !medication.frecuencia ||
      !medication.duracion
    ) {
      setMedicationError(
        "Completa el medicamento, la dosis, la frecuencia y la duración.",
      );
      return;
    }

    const validation = validateMedication(medication, indicaciones);

    if (validation.errors.length) {
      setMedicationError(validation.errors.join(" "));
      return;
    }

    setMedications((current) =>
      editingMedicationIndex === null
        ? [...current, medication]
        : current.map((item, index) =>
            index === editingMedicationIndex ? medication : item,
          ),
    );

    resetMedicationDraft();
  };

  // EDITAR MEDICAMENTO AGREGADO

  const editMedication = (index: number) => {
    const medication = medications[index];

    setSelectedMedication(null);
    setMedicationSource({
      medicamentoId: medication.medicamentoId,
      catalogoIumId: medication.catalogoIumId,
    });
    setManualMedication(true);
    setEditingMedicationIndex(index);
    setMedicationError("");
    setMedicationSearch("");
    setMedicationResults([]);
    setQuantityManuallyEdited(true);
    const parsedRegimen = parseStructuredMedicationRegimen(medication);
    setUsesStructuredRegimen(Boolean(parsedRegimen));
    setStructuredRegimen(parsedRegimen ?? emptyStructuredRegimen());

    setMedicationDraft({
      medicamento: medication.medicamento,
      concentracion: medication.concentracion ?? "",
      formaFarmaceutica: medication.formaFarmaceutica ?? "",
      dosis: medication.dosis,
      frecuencia: medication.frecuencia,
      duracion: medication.duracion ?? "",
      cantidad: String(medication.cantidad),
      viaAdministracion: medication.viaAdministracion ?? "",
      observaciones: medication.observaciones ?? "",
    });
  };

  const removeMedication = (index: number) => {
    setMedications((current) =>
      current.filter((_, itemIndex) => itemIndex !== index),
    );

    resetMedicationDraft();
  };

  // VALIDACIONES

  const fail = (message: string, tab: ClinicalTab) => {
    setError(message);
    setActiveTab(tab);
  };

  // GUARDAR ATENCIÓN CLÍNICA

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (saving) return;

    setError("");

    if (!canRegister || !data.paciente.activo) {
      setError("No está autorizado para registrar esta atención clínica.");
      return;
    }

    if (!motivoConsulta.trim() || !evolucion.trim()) {
      fail(
        "Registra el motivo de consulta y la evolución clínica.",
        "valuation",
      );
      return;
    }

    const existingDiagnosis = patientDiagnoses.find(
      (item) => String(item.id) === existingDiagnosisId,
    );

    if (!existingDiagnosis && !selectedDiagnosis) {
      fail(
        "Selecciona un diagnóstico existente o uno del catálogo CIE-10.",
        "diagnosis",
      );
      return;
    }

    const vitalValues = [
      {
        label: "Presión sistólica",
        value: presionSistolica,
        min: 1,
        max: 400,
        integer: true,
      },
      {
        label: "Presión diastólica",
        value: presionDiastolica,
        min: 1,
        max: 300,
        integer: true,
      },
      {
        label: "Frecuencia cardíaca",
        value: frecuenciaCardiaca,
        min: 0,
        max: 400,
        integer: true,
      },
      {
        label: "Frecuencia respiratoria",
        value: frecuenciaRespiratoria,
        min: 0,
        max: 200,
        integer: true,
      },
      {
        label: "Temperatura",
        value: temperatura,
        min: 0,
        max: 60,
        integer: false,
      },
      {
        label: "Saturación de oxígeno",
        value: saturacionOxigeno,
        min: 0,
        max: 100,
        integer: false,
      },
      {
        label: "Peso",
        value: peso,
        min: 0.01,
        max: 1000,
        integer: false,
      },
      {
        label: "Talla",
        value: talla,
        min: 0.01,
        max: 300,
        integer: false,
      },
    ];

    for (const field of vitalValues) {
      if (!field.value.trim()) continue;

      const value = Number(field.value);

      if (
        !Number.isFinite(value) ||
        value < field.min ||
        value > field.max ||
        (field.integer && !Number.isInteger(value)) ||
        (!field.integer &&
          Math.abs(value * 100 - Math.round(value * 100)) > 0.000001)
      ) {
        fail(`${field.label}: revisa el valor ingresado.`, "vitals");
        return;
      }
    }

    if (
      Boolean(presionSistolica.trim()) !== Boolean(presionDiastolica.trim())
    ) {
      fail("Registra ambos valores de la presión arterial.", "vitals");
      return;
    }

    if (
      presionSistolica.trim() &&
      presionDiastolica.trim() &&
      Number(presionSistolica) < Number(presionDiastolica)
    ) {
      fail(
        "La presión sistólica no puede ser inferior a la diastólica.",
        "vitals",
      );
      return;
    }

    const vigencia = Number(vigenciaMeses);

    if (includePrescription) {
      if (
        selectedMedication ||
        manualMedication ||
        editingMedicationIndex !== null
      ) {
        fail(
          "Agrega o cancela el medicamento que estás editando.",
          "prescription",
        );
        return;
      }

      if (!Number.isSafeInteger(vigencia) || vigencia < 1) {
        fail("La vigencia debe ser mínimo de un mes.", "prescription");
        return;
      }

      if (!medications.length) {
        fail(
          "Agrega al menos un medicamento a la formulación.",
          "prescription",
        );
        return;
      }

      const validations = medications.map((medication, index) => {
        const result = validateMedication(medication, indicaciones);

        return {
          errors: result.errors.map(
            (message) => `Medicamento ${index + 1}: ${message}`,
          ),

          warnings: result.warnings.map(
            (message) => `Medicamento ${index + 1}: ${message}`,
          ),
        };
      });

      const errors = validations.flatMap((result) => result.errors);

      if (errors.length) {
        fail(errors.join(" "), "prescription");
        return;
      }

      const warnings = validations.flatMap((result) => result.warnings);

      if (
        warnings.length &&
        !window.confirm(
          `${warnings.join("\n\n")}\n\n¿Ha revisado la pauta y desea continuar con los valores prescritos?`,
        )
      ) {
        return;
      }
    }

    // CONSTRUIR INFORMACIÓN BASE DE LA ATENCIÓN

    const attentionData: CreateClinicalAttentionRequest = {
      pacienteId: data.paciente.id,

      motivoConsulta: motivoConsulta.trim(),

      enfermedadActual: enfermedadActual.trim() || undefined,

      evolucion: evolucion.trim(),

      examenFisico: examenFisico.trim() || undefined,

      diagnostico: existingDiagnosis?.nombre ?? selectedDiagnosis?.nombre ?? "",

      planManejo: planManejo.trim() || undefined,

      observaciones: observaciones.trim() || undefined,

      presionSistolica: optionalNumber(presionSistolica),

      presionDiastolica: optionalNumber(presionDiastolica),

      frecuenciaCardiaca: optionalNumber(frecuenciaCardiaca),

      frecuenciaRespiratoria: optionalNumber(frecuenciaRespiratoria),

      temperatura: optionalNumber(temperatura),

      saturacionOxigeno: optionalNumber(saturacionOxigeno),

      peso: optionalNumber(peso),

      talla: optionalNumber(talla),
    };

    // CONSTRUIR FORMULACIÓN OPCIONAL

    const prescriptionData:
      | Omit<
          CreateFormulationData,
          "atencionClinicaId" | "diagnosticoPacienteId"
        >
      | undefined = includePrescription
      ? {
          vigenciaMeses: vigencia,
          indicaciones: indicaciones.trim() || undefined,
          medicamentos: medications,
        }
      : undefined;

    // CONSTRUIR SOLICITUD SEGÚN EL TIPO DE DIAGNÓSTICO

    let payload: CreateClinicalEncounterRequest;

    if (existingDiagnosis) {
      payload = {
        ...attentionData,

        diagnosticoPacienteId: existingDiagnosis.id,

        ...(prescriptionData ? { formulacion: prescriptionData } : {}),
      };
    } else if (selectedDiagnosis) {
      payload = {
        ...attentionData,

        nuevoDiagnostico: {
          codigoCie10: selectedDiagnosis.codigo,
          nombre: selectedDiagnosis.nombre,
          tipo: diagnosisType,
          requiereEsquema: requiresScheme,
          observaciones: diagnosisObservations.trim() || undefined,
        },

        ...(prescriptionData ? { formulacion: prescriptionData } : {}),
      };
    } else {
      fail("Debe seleccionar un diagnóstico válido.", "diagnosis");
      return;
    }

    // ENVIAR REGISTRO INTEGRAL AL BACKEND

    setSaving(true);

    let successMessage: string;

    try {
      const response = await createClinicalEncounter(payload);

      successMessage = `${response.message}. Ingreso ${response.numeroIngreso}`;

      if (response.formulacion?.advertenciasValidacion?.length) {
        successMessage += ` — Advertencias: ${response.formulacion.advertenciasValidacion.join("; ")}`;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No fue posible registrar la atención clínica.",
      );

      setSaving(false);
      return;
    }

    try {
      await onSuccess(successMessage);
    } finally {
      setSaving(false);
    }
  };

  const currentTabIndex = tabs.findIndex((tab) => tab.id === activeTab);

  const existingDiagnosis = patientDiagnoses.find(
    (item) => String(item.id) === existingDiagnosisId,
  );

  return (
    <form className="medical-attention-form" onSubmit={handleSubmit} noValidate>
      <div className="medical-attention-heading">
        <div>
          <span className="medical-eyebrow">Consulta médica</span>

          <h3>Nueva atención clínica</h3>

          <p>El número de ingreso se generará automáticamente al guardar.</p>
        </div>

        <span className="medical-draft-status">En edición</span>
      </div>

      <div className="medical-patient-context">
        <div>
          <span>Paciente</span>

          <strong>
            {data.paciente.nombres} {data.paciente.apellidos}
          </strong>
        </div>

        <div>
          <span>Historia clínica</span>

          <strong>HC-{data.historiaClinica.id}</strong>
        </div>

        <div>
          <span>Alergias registradas</span>

          <strong>
            {data.historiaClinica.alergias || "Sin información registrada"}
          </strong>
        </div>
      </div>

      <fieldset disabled={saving || !canRegister}>
        <nav
          className="medical-attention-tabs"
          aria-label="Secciones de atención clínica"
        >
          {tabs.map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              className={
                activeTab === tab.id ? "medical-tab active" : "medical-tab"
              }
              aria-current={activeTab === tab.id ? "step" : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{index + 1}</span>

              {tab.label}
            </button>
          ))}
        </nav>

        <div className="medical-tab-content">
          {activeTab === "valuation" && (
            <section className="medical-section">
              <h4>Valoración clínica</h4>

              <p>Registra los hallazgos y la evaluación del paciente.</p>

              <div className="medical-grid">
                <label className="medical-field full-width">
                  Motivo de consulta *
                  <textarea
                    rows={3}
                    maxLength={191}
                    value={motivoConsulta}
                    onChange={(event) => setMotivoConsulta(event.target.value)}
                    placeholder="Motivo principal de consulta"
                  />
                </label>

                <label className="medical-field full-width">
                  Enfermedad actual
                  <textarea
                    rows={4}
                    maxLength={10000}
                    value={enfermedadActual}
                    onChange={(event) =>
                      setEnfermedadActual(event.target.value)
                    }
                    placeholder="Inicio, síntomas y antecedentes relacionados"
                  />
                </label>

                <label className="medical-field full-width">
                  Examen físico
                  <textarea
                    rows={4}
                    maxLength={10000}
                    value={examenFisico}
                    onChange={(event) => setExamenFisico(event.target.value)}
                    placeholder="Hallazgos del examen físico"
                  />
                </label>

                <label className="medical-field full-width">
                  Evolución clínica *
                  <textarea
                    rows={3}
                    maxLength={191}
                    value={evolucion}
                    onChange={(event) => setEvolucion(event.target.value)}
                    placeholder="Evolución y valoración clínica"
                  />
                </label>
              </div>
            </section>
          )}

          {activeTab === "vitals" && (
            <section className="medical-section">
              <h4>Signos vitales</h4>

              <p>
                Registra únicamente los valores medidos durante la atención.
              </p>

              <div className="medical-vitals-grid">
                {[
                  {
                    label: "Presión sistólica",
                    unit: "mmHg",
                    value: presionSistolica,
                    setter: setPresionSistolica,
                    step: "1",
                  },
                  {
                    label: "Presión diastólica",
                    unit: "mmHg",
                    value: presionDiastolica,
                    setter: setPresionDiastolica,
                    step: "1",
                  },
                  {
                    label: "Frecuencia cardíaca",
                    unit: "lpm",
                    value: frecuenciaCardiaca,
                    setter: setFrecuenciaCardiaca,
                    step: "1",
                  },
                  {
                    label: "Frecuencia respiratoria",
                    unit: "rpm",
                    value: frecuenciaRespiratoria,
                    setter: setFrecuenciaRespiratoria,
                    step: "1",
                  },
                  {
                    label: "Temperatura",
                    unit: "°C",
                    value: temperatura,
                    setter: setTemperatura,
                    step: "0.01",
                  },
                  {
                    label: "Saturación de oxígeno",
                    unit: "%",
                    value: saturacionOxigeno,
                    setter: setSaturacionOxigeno,
                    step: "0.01",
                  },
                  {
                    label: "Peso",
                    unit: "kg",
                    value: peso,
                    setter: setPeso,
                    step: "0.01",
                  },
                  {
                    label: "Talla",
                    unit: "cm",
                    value: talla,
                    setter: setTalla,
                    step: "0.01",
                  },
                ].map((field) => (
                  <label className="medical-field" key={field.label}>
                    {field.label}

                    <div className="medical-input-unit">
                      <input
                        type="number"
                        min="0"
                        step={field.step}
                        value={field.value}
                        placeholder="—"
                        onChange={(event) => field.setter(event.target.value)}
                      />

                      <span>{field.unit}</span>
                    </div>
                  </label>
                ))}

                <div className="medical-imc-card">
                  <span>Índice de masa corporal</span>

                  <strong>{imc ?? "—"}</strong>

                  <small>kg/m² · Calculado automáticamente</small>
                </div>
              </div>
            </section>
          )}

          {activeTab === "diagnosis" && (
            <section className="medical-section">
              <h4>Diagnóstico clínico</h4>

              <p>
                Selecciona un diagnóstico activo o consulta el catálogo oficial
                CIE-10.
              </p>

              <div className="medical-grid">
                <label className="medical-field full-width">
                  Diagnósticos existentes del paciente
                  <select
                    value={existingDiagnosisId}
                    onChange={(event) => {
                      setExistingDiagnosisId(event.target.value);
                      setSelectedDiagnosis(null);
                      setDiagnosisSearch("");
                      setDiagnosisResults([]);
                    }}
                  >
                    <option value="">Seleccionar diagnóstico existente</option>

                    {patientDiagnoses.map((diagnosis) => (
                      <option key={diagnosis.id} value={diagnosis.id}>
                        {diagnosis.codigoCie10
                          ? `${diagnosis.codigoCie10} — `
                          : ""}

                        {diagnosis.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="medical-field full-width">
                  <label htmlFor="medical-cie10-search">
                    Buscar nuevo diagnóstico CIE-10
                  </label>

                  <input
                    id="medical-cie10-search"
                    type="search"
                    maxLength={100}
                    value={diagnosisSearch}
                    placeholder="Buscar por código o nombre del diagnóstico"
                    onChange={(event) => {
                      setDiagnosisSearch(event.target.value);
                      setDiagnosisResults([]);
                      setDiagnosisSearchError("");

                      setSearchingDiagnoses(
                        event.target.value.trim().length >= 2,
                      );
                    }}
                  />

                  <small>Fuente: catálogo oficial SISPRO.</small>

                  {searchingDiagnoses && <p>Consultando diagnósticos...</p>}

                  {diagnosisSearchError && (
                    <p className="medical-error">{diagnosisSearchError}</p>
                  )}

                  {diagnosisResults.length > 0 && (
                    <div className="medical-search-results">
                      {diagnosisResults.map((diagnosis) => (
                        <button
                          type="button"
                          key={diagnosis.id}
                          onClick={() => selectDiagnosis(diagnosis)}
                        >
                          <strong>{diagnosis.codigo}</strong>

                          <span>{diagnosis.nombre}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {!searchingDiagnoses &&
                    !diagnosisSearchError &&
                    diagnosisSearch.trim().length >= 2 &&
                    diagnosisResults.length === 0 && (
                      <small>No se encontraron coincidencias.</small>
                    )}
                </div>

                {existingDiagnosis && (
                  <div className="medical-selected full-width">
                    <span>Diagnóstico existente seleccionado</span>

                    <strong>
                      {existingDiagnosis.codigoCie10
                        ? `${existingDiagnosis.codigoCie10} — `
                        : ""}

                      {existingDiagnosis.nombre}
                    </strong>

                    <button
                      type="button"
                      onClick={() => setExistingDiagnosisId("")}
                    >
                      Quitar
                    </button>
                  </div>
                )}

                {selectedDiagnosis && (
                  <>
                    <div className="medical-selected full-width">
                      <span>Nuevo diagnóstico seleccionado</span>

                      <strong>
                        {selectedDiagnosis.codigo} — {selectedDiagnosis.nombre}
                      </strong>

                      <button
                        type="button"
                        onClick={() => setSelectedDiagnosis(null)}
                      >
                        Quitar
                      </button>
                    </div>

                    <label className="medical-field">
                      Tipo de diagnóstico
                      <select
                        value={diagnosisType}
                        onChange={(event) =>
                          setDiagnosisType(event.target.value as DiagnosisType)
                        }
                      >
                        <option value="AGUDO">Agudo</option>

                        <option value="CRONICO">Crónico</option>

                        <option value="OTRO">Otro</option>
                      </select>
                    </label>

                    <label className="medical-checkbox">
                      <input
                        type="checkbox"
                        checked={requiresScheme}
                        onChange={(event) =>
                          setRequiresScheme(event.target.checked)
                        }
                      />
                      Requiere esquema de tratamiento
                    </label>

                    <label className="medical-field full-width">
                      Observaciones del diagnóstico
                      <textarea
                        rows={3}
                        maxLength={191}
                        value={diagnosisObservations}
                        onChange={(event) =>
                          setDiagnosisObservations(event.target.value)
                        }
                      />
                    </label>
                  </>
                )}
              </div>
            </section>
          )}

          {activeTab === "prescription" && (
            <section className="medical-section">
              <h4>Formulación médica</h4>

              <p>
                La formulación es opcional y quedará asociada al ingreso de esta
                atención.
              </p>

              <label className="medical-checkbox">
                <input
                  type="checkbox"
                  checked={includePrescription}
                  onChange={(event) => {
                    if (
                      !event.target.checked &&
                      (medications.length > 0 ||
                        selectedMedication ||
                        manualMedication) &&
                      !window.confirm(
                        "¿Desea retirar la formulación de esta atención?",
                      )
                    ) {
                      return;
                    }

                    setIncludePrescription(event.target.checked);
                  }}
                />
                Registrar formulación de medicamentos
              </label>

              {includePrescription ? (
                <>
                  <div className="medical-grid">
                    <label className="medical-field">
                      Vigencia en meses
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={vigenciaMeses}
                        onChange={(event) =>
                          setVigenciaMeses(event.target.value)
                        }
                      />
                    </label>

                    <label className="medical-field">
                      Indicaciones generales
                      <input
                        maxLength={191}
                        value={indicaciones}
                        onChange={(event) =>
                          updateIndicaciones(event.target.value)
                        }
                      />
                    </label>

                    {!selectedMedication && !manualMedication && (
                      <div className="medical-field full-width">
                        <label htmlFor="medical-medication-search">
                          Buscar medicamento
                        </label>

                        <input
                          id="medical-medication-search"
                          type="search"
                          maxLength={100}
                          value={medicationSearch}
                          placeholder="Nombre, concentración o forma farmacéutica"
                          onChange={(event) => {
                            setMedicationSearch(event.target.value);

                            setMedicationResults([]);
                            setMedicationSearchError("");

                            setSearchingMedications(
                              event.target.value.trim().length >= 2,
                            );
                          }}
                        />

                        {searchingMedications && (
                          <p>Consultando medicamentos...</p>
                        )}

                        {medicationSearchError && (
                          <p className="medical-error">
                            {medicationSearchError}
                          </p>
                        )}

                        {medicationResults.length > 0 && (
                          <div className="medical-search-results">
                            {medicationResults.map((medication) => (
                              <button
                                type="button"
                                key={`${medication.origen}-${medication.id}`}
                                onClick={() => selectMedication(medication)}
                              >
                                <strong>{medication.nombre}</strong>

                                <span>
                                  {medication.concentracion ?? "Concentración no declarada"} ·{" "}
                                  {medication.formaFarmaceutica ?? "Forma farmacéutica no declarada"}
                                  {medication.origen === "IUM_SISPRO" && (
                                    <> · IUM {medication.codigoIumNivelI}</>
                                  )}
                                </span>

                                {medication.origen === "IUM_SISPRO" &&
                                  medication.camposPendientesConfirmacion?.length ? (
                                    <small>
                                      Requiere confirmación clínica de datos farmacológicos.
                                    </small>
                                  ) : null}
                              </button>
                            ))}
                          </div>
                        )}

                        {!searchingMedications &&
                          !medicationSearchError &&
                          medicationSearch.trim().length >= 2 &&
                          medicationResults.length === 0 && (
                            <small>No se encontraron medicamentos.</small>
                          )}

                        <button
                          type="button"
                          className="medical-secondary-button"
                          onClick={() => {
                            resetMedicationDraft();
                            setManualMedication(true);
                          }}
                        >
                          Registrar medicamento no catalogado
                        </button>
                      </div>
                    )}
                  </div>

                  {(selectedMedication || manualMedication) && (
                    <div className="medical-medication-editor">
                      <h5>
                        {editingMedicationIndex === null
                          ? "Agregar medicamento"
                          : "Editar medicamento"}
                      </h5>

                      <div className="medical-grid">
                        {[
                          {
                            key: "medicamento",
                            label: "Medicamento *",
                          },
                          {
                            key: "concentracion",
                            label: "Concentración",
                          },
                          {
                            key: "formaFarmaceutica",
                            label: "Forma farmacéutica",
                          },
                          {
                            key: "viaAdministracion",
                            label: "Vía de administración",
                          },
                        ].map((field) => (
                          <label className="medical-field" key={field.key}>
                            {field.label}

                            <input
                              type={
                                field.key === "cantidad" ? "number" : "text"
                              }
                              min={field.key === "cantidad" ? "1" : undefined}
                              step={field.key === "cantidad" ? "1" : undefined}
                              maxLength={191}
                              readOnly={
                                Boolean(selectedMedication) &&
                                [
                                  "medicamento",
                                  "concentracion",
                                  "formaFarmaceutica",
                                ].includes(field.key) &&
                                !(
                                  selectedMedication?.origen === "IUM_SISPRO" &&
                                  selectedMedication.camposPendientesConfirmacion?.includes(
                                    field.key === "medicamento"
                                      ? "principioActivo"
                                      : field.key,
                                  )
                                )
                              }
                              value={
                                medicationDraft[
                                  field.key as keyof MedicationDraft
                                ]
                              }
                              onChange={(event) =>
                                updateMedicationDraft(
                                  field.key as keyof MedicationDraft,
                                  event.target.value,
                                )
                              }
                            />
                          </label>
                        ))}

                        {usesStructuredRegimen ? (
                          <>
                            <label className="medical-field">
                              Dosis prescrita *
                              <span className="medical-inline-fields">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={structuredRegimen.dosisValor}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "dosisValor",
                                      event.target.value,
                                    )
                                  }
                                />
                                <select
                                  value={structuredRegimen.dosisUnidad}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "dosisUnidad",
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="mg">mg</option>
                                  <option value="mcg">mcg</option>
                                  <option value="g">g</option>
                                  <option value="ml">ml</option>
                                  <option value="UI">UI</option>
                                  <option value="tabletas">Tabletas</option>
                                  <option value="comprimidos">Comprimidos</option>
                                  <option value="cápsulas">Cápsulas</option>
                                  <option value="ampollas">Ampollas</option>
                                  <option value="viales">Viales</option>
                                </select>
                              </span>
                            </label>

                            <label className="medical-field">
                              Frecuencia *
                              <span className="medical-inline-fields">
                                <span className="medical-inline-prefix">Cada</span>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={structuredRegimen.frecuenciaValor}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "frecuenciaValor",
                                      event.target.value,
                                    )
                                  }
                                />
                                <select
                                  value={structuredRegimen.frecuenciaUnidad}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "frecuenciaUnidad",
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="horas">horas</option>
                                  <option value="días">días</option>
                                </select>
                              </span>
                            </label>

                            <label className="medical-field">
                              Duración del tratamiento *
                              <span className="medical-inline-fields">
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={structuredRegimen.duracionValor}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "duracionValor",
                                      event.target.value,
                                    )
                                  }
                                />
                                <select
                                  value={structuredRegimen.duracionUnidad}
                                  onChange={(event) =>
                                    updateStructuredRegimen(
                                      "duracionUnidad",
                                      event.target.value,
                                    )
                                  }
                                >
                                  <option value="días">días</option>
                                  <option value="semanas">semanas</option>
                                </select>
                              </span>
                            </label>
                          </>
                        ) : (
                          <>
                            {[
                              { key: "dosis", label: "Dosis *" },
                              { key: "frecuencia", label: "Frecuencia *" },
                              { key: "duracion", label: "Duración *" },
                            ].map((field) => (
                              <label className="medical-field" key={field.key}>
                                {field.label}
                                <input
                                  maxLength={191}
                                  value={
                                    medicationDraft[
                                      field.key as keyof MedicationDraft
                                    ]
                                  }
                                  onChange={(event) =>
                                    updateMedicationDraft(
                                      field.key as keyof MedicationDraft,
                                      event.target.value,
                                    )
                                  }
                                />
                              </label>
                            ))}
                          </>
                        )}

                        <label className="medical-field">
                          Cantidad total para dispensar *
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={medicationDraft.cantidad}
                            onChange={(event) =>
                              updateMedicationDraft("cantidad", event.target.value)
                            }
                          />
                        </label>

                        <div className="medical-regimen-mode" role="group" aria-label="Modalidad de pauta">
                          <span className="medical-regimen-mode__label">
                            Modalidad de pauta
                          </span>
                          <div className="medical-regimen-mode__selector">
                            <button
                              type="button"
                              className={`medical-regimen-mode__option${usesStructuredRegimen ? " is-active" : ""}`}
                              aria-pressed={usesStructuredRegimen}
                              onClick={useStructuredRegimen}
                            >
                              Pauta estructurada
                            </button>
                            <button
                              type="button"
                              className={`medical-regimen-mode__option${!usesStructuredRegimen ? " is-active" : ""}`}
                              aria-pressed={!usesStructuredRegimen}
                              onClick={() => setUsesStructuredRegimen(false)}
                            >
                              Pauta libre
                            </button>
                          </div>
                          <small>
                            La vigencia de la formulación se configura por separado y no reemplaza la duración.
                          </small>
                        </div>

                        <label className="medical-field full-width">
                          Observaciones
                          <textarea
                            rows={2}
                            maxLength={191}
                            value={medicationDraft.observaciones}
                            onChange={(event) =>
                              updateMedicationDraft(
                                "observaciones",
                                event.target.value,
                              )
                            }
                          />
                        </label>
                      </div>

                      <div className="medical-quantity-calculation" aria-live="polite">
                        {calculatedMedicationQuantity !== undefined ? (
                          <p className="medical-quantity-calculation__result">
                            Cantidad total para dispensar calculada: {calculatedMedicationQuantity} unidades.
                            {quantityManuallyEdited
                              ? " Se conserva la cantidad ingresada manualmente."
                              : " Se actualiza según dosis, frecuencia y duración."}
                          </p>
                        ) : (
                          hasCompleteRegimen && (
                            <p className="medical-quantity-calculation__notice">
                              Esta pauta requiere cantidad manual: falta una concentración o presentación inequívoca, o la conversión produciría fracciones. No se redondean gotas, frascos ni otras equivalencias. La vigencia no sustituye la duración.
                            </p>
                          )
                        )}

                        {manualQuantityDiffers && (
                          <p className="medical-quantity-calculation__warning" role="alert">
                            La cantidad manual ({medicationDraft.cantidad}) difiere de la calculada ({calculatedMedicationQuantity}). Revise la pauta antes de agregar el medicamento.
                          </p>
                        )}
                      </div>

                      {medicationError && (
                        <p className="medical-error" role="alert">
                          {medicationError}
                        </p>
                      )}

                      <div className="medical-actions">
                        <button
                          type="button"
                          className="medical-secondary-button"
                          onClick={resetMedicationDraft}
                        >
                          Cancelar medicamento
                        </button>

                        <button
                          type="button"
                          className="medical-primary-button"
                          onClick={saveMedication}
                        >
                          {editingMedicationIndex === null
                            ? "Agregar a formulación"
                            : "Actualizar medicamento"}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="medical-medications-list">
                    <h5>Medicamentos formulados ({medications.length})</h5>

                    {medications.length === 0 ? (
                      <p className="medical-empty">
                        No hay medicamentos agregados.
                      </p>
                    ) : (
                      <div className="medical-table-wrapper">
                        <table className="medical-table">
                          <thead>
                            <tr>
                              <th>Medicamento</th>
                              <th>Dosis</th>
                              <th>Frecuencia</th>
                              <th>Duración</th>
                              <th>Cantidad</th>
                              <th>Acciones</th>
                            </tr>
                          </thead>

                          <tbody>
                            {medications.map((medication, index) => (
                              <tr key={index}>
                                <td>
                                  <strong>{medication.medicamento}</strong>

                                  <small>
                                    {medication.concentracion}{" "}
                                    {medication.formaFarmaceutica}
                                  </small>
                                </td>

                                <td>{medication.dosis}</td>

                                <td>{medication.frecuencia}</td>

                                <td>{medication.duracion || "—"}</td>

                                <td>{medication.cantidad}</td>

                                <td>
                                  <div className="medical-row-actions">
                                    <button
                                      type="button"
                                      disabled={
                                        Boolean(selectedMedication) ||
                                        manualMedication
                                      }
                                      onClick={() => editMedication(index)}
                                    >
                                      Editar
                                    </button>

                                    <button
                                      type="button"
                                      disabled={
                                        Boolean(selectedMedication) ||
                                        manualMedication
                                      }
                                      onClick={() => removeMedication(index)}
                                    >
                                      Eliminar
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="medical-empty">
                  La atención se registrará sin formulación médica.
                </div>
              )}
            </section>
          )}

          {activeTab === "plan" && (
            <section className="medical-section">
              <h4>Plan de manejo</h4>

              <p>
                Documenta las recomendaciones, indicaciones y seguimiento
                definido por el profesional.
              </p>

              <div className="medical-grid">
                <label className="medical-field full-width">
                  Plan de manejo
                  <textarea
                    rows={6}
                    maxLength={10000}
                    value={planManejo}
                    onChange={(event) => setPlanManejo(event.target.value)}
                    placeholder="Conducta médica, recomendaciones y seguimiento"
                  />
                </label>

                <label className="medical-field full-width">
                  Observaciones finales
                  <textarea
                    rows={3}
                    maxLength={191}
                    value={observaciones}
                    onChange={(event) => setObservaciones(event.target.value)}
                  />
                </label>
              </div>

              <div className="medical-review">
                <h5>Resumen de la atención</h5>

                <div>
                  <span>Motivo de consulta</span>

                  <strong>{motivoConsulta || "Pendiente"}</strong>
                </div>

                <div>
                  <span>Diagnóstico</span>

                  <strong>
                    {existingDiagnosis?.nombre ??
                      selectedDiagnosis?.nombre ??
                      "Pendiente"}
                  </strong>
                </div>

                <div>
                  <span>Formulación</span>

                  <strong>
                    {includePrescription
                      ? `${medications.length} medicamento(s)`
                      : "Sin formulación"}
                  </strong>
                </div>
              </div>
            </section>
          )}
        </div>

        {error && (
          <div className="medical-error" role="alert">
            {error}
          </div>
        )}

        <div className="medical-footer">
          <button
            type="button"
            className="medical-secondary-button"
            onClick={() => {
              if (
                window.confirm(
                  "¿Desea cancelar la atención? Los datos no guardados se perderán.",
                )
              ) {
                onCancel();
              }
            }}
          >
            Cancelar
          </button>

          <div className="medical-navigation">
            {currentTabIndex > 0 && (
              <button
                type="button"
                className="medical-secondary-button"
                onClick={() => setActiveTab(tabs[currentTabIndex - 1].id)}
              >
                Anterior
              </button>
            )}

            {currentTabIndex < tabs.length - 1 ? (
              <button
                type="button"
                className="medical-primary-button"
                onClick={() => setActiveTab(tabs[currentTabIndex + 1].id)}
              >
                Siguiente
              </button>
            ) : (
              <button
                type="submit"
                className="medical-primary-button"
                disabled={saving}
              >
                {saving ? "Guardando atención..." : "Guardar atención clínica"}
              </button>
            )}
          </div>
        </div>
      </fieldset>
    </form>
  );
}

export default ClinicalAttentionForm;

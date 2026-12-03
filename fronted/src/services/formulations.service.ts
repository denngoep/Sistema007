export interface FormulationMedication {
  medicamentoId?: number;
  catalogoIumId?: number;
  medicamento: string;
  concentracion?: string;
  formaFarmaceutica?: string;
  dosis: string;
  frecuencia: string;
  duracion?: string;
  cantidad: number;
  viaAdministracion?: string;
  observaciones?: string;
}

export interface CreateFormulationData {
  atencionClinicaId: number;
  diagnosticoPacienteId?: number;
  vigenciaMeses: number;
  indicaciones?: string;
  medicamentos: FormulationMedication[];
}

// CATÁLOGO OFICIAL CIE-10

export interface CatalogDiagnosis {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  aplicaSexo: string | null;
  edadMinima: string | null;
  edadMaxima: string | null;
  fuente: string;
}

export interface CatalogDiagnosesResponse {
  totalResultados: number;
  diagnosticos: CatalogDiagnosis[];
}

// CATÁLOGO DE MEDICAMENTOS

export interface CatalogMedication {
  id: number;
  medicamentoId: number | null;
  catalogoIumId: number | null;
  nombre: string;
  concentracion: string | null;
  formaFarmaceutica: string | null;
  viaAdministracion: string | null;
  origen: "INTERNO" | "IUM_SISPRO";
  codigoIumNivelI: string | null;
  presentacionFuente: string | null;
  camposPendientesConfirmacion?: string[];
}

export interface CatalogMedicationsResponse {
  totalResultados: number;
  medicamentos: CatalogMedication[];
}

// DIAGNÓSTICOS DEL PACIENTE

export interface PatientDiagnosis {
  id: number;
  historiaClinicaId: number;
  atencionClinicaId: number | null;
  nombre: string;
  codigoCie10: string | null;
  tipo: string;
  requiereEsquema: boolean;
  fechaDiagnostico: string;
  observaciones: string | null;
  activo: boolean;
}

export interface CreatePatientDiagnosisData {
  pacienteId: number;
  atencionClinicaId?: number;
  nombre: string;
  codigoCie10: string;
  tipo: "AGUDO" | "CRONICO" | "OTRO";
  requiereEsquema?: boolean;
  observaciones?: string;
}

export interface CreatePatientDiagnosisResponse {
  message: string;
  diagnostico: PatientDiagnosis;
}

export interface ActiveDiagnosesResponse {
  paciente: {
    id: number;
    tipoDocumento: string;
    numeroDocumento: string;
    nombres: string;
    apellidos: string;
    activo: boolean;
  };

  totalDiagnosticos: number;
  diagnosticos: PatientDiagnosis[];
}

// CONFIGURACIÓN DE LA API

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");

// SOLICITUDES AUTENTICADAS

async function authenticatedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const token = localStorage.getItem("token");

  if (!token) {
    throw new Error(
      "Debes iniciar sesión para acceder a la información clínica",
    );
  }

  const headers = new Headers(init.headers);

  headers.set("Authorization", `Bearer ${token}`);

  return fetch(input, {
    ...init,
    headers,
  });
}

// PROCESAR RESPUESTAS DEL BACKEND

async function getResponseData(response: Response) {
  const data = await response.json();

  if (!response.ok) {
    const message = data.message;

    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : message || "Ocurrió un error al procesar la solicitud",
    );
  }

  return data;
}

// BUSCAR DIAGNÓSTICOS EN EL CATÁLOGO OFICIAL CIE-10

export async function searchCatalogDiagnoses(
  search: string,
  signal?: AbortSignal,
): Promise<CatalogDiagnosis[]> {
  const term = search.trim();

  if (term.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    search: term,
  });

  const response = await authenticatedFetch(
    `${API_URL}/formulations/catalog/cie10?${params.toString()}`,
    {
      method: "GET",
      signal,
    },
  );

  const data: CatalogDiagnosesResponse = await getResponseData(response);

  if (!Array.isArray(data?.diagnosticos)) {
    throw new Error(
      "La respuesta del catálogo CIE-10 no tiene el formato esperado",
    );
  }

  return data.diagnosticos;
}

// BUSCAR MEDICAMENTOS EN EL CATÁLOGO

export async function searchCatalogMedications(
  search: string,
  signal?: AbortSignal,
): Promise<CatalogMedication[]> {
  const term = search.trim();

  if (term.length < 2) {
    return [];
  }

  const params = new URLSearchParams({
    search: term,
  });

  const response = await authenticatedFetch(
    `${API_URL}/formulations/catalog/medications?${params.toString()}`,
    {
      method: "GET",
      signal,
    },
  );

  const data: CatalogMedicationsResponse = await getResponseData(response);

  if (!Array.isArray(data?.medicamentos)) {
    throw new Error(
      "La respuesta del catálogo de medicamentos no tiene el formato esperado",
    );
  }

  return data.medicamentos;
}

// REGISTRAR FORMULACIÓN MÉDICA

export async function createFormulation(formulation: CreateFormulationData) {
  const response = await authenticatedFetch(`${API_URL}/formulations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(formulation),
  });

  return getResponseData(response);
}

// REGISTRAR DIAGNÓSTICO DEL PACIENTE

export async function createPatientDiagnosis(
  diagnosis: CreatePatientDiagnosisData,
): Promise<CreatePatientDiagnosisResponse> {
  const response = await authenticatedFetch(
    `${API_URL}/formulations/diagnoses`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(diagnosis),
    },
  );

  return getResponseData(response);
}

// CONSULTAR DIAGNÓSTICOS ACTIVOS DEL PACIENTE

export async function getActiveDiagnosesByPatient(
  patientId: number,
): Promise<ActiveDiagnosesResponse> {
  const response = await authenticatedFetch(
    `${API_URL}/formulations/patient/${patientId}/diagnoses`,
  );

  return getResponseData(response);
}

// CONSULTAR FORMULACIONES VIGENTES DEL PACIENTE

export async function getActiveFormulationsByPatient(patientId: number) {
  const response = await authenticatedFetch(
    `${API_URL}/formulations/patient/${patientId}/active`,
  );

  return getResponseData(response);
}

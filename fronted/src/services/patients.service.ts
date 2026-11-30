export interface Patient {
  id: number;
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  telefono: string | null;
  correo: string | null;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientPage {
  patients: Patient[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PatientSearchFilters {
  search?: string;
  numeroIngreso?: string;
  numeroDocumento?: string;
  nombre?: string;
  estado?: string;
  page: number;
  limit: number;
}

export interface CreatePatientRequest {
  tipoDocumento: string;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  fechaNacimiento: string;
  telefono?: string;
  correo?: string;
}

export interface CreatePatientResponse {
  message: string;
  patient: Patient;
}

export interface UpdatePatientRequest {
  tipoDocumento?: string;
  numeroDocumento?: string;
  nombres?: string;
  apellidos?: string;
  fechaNacimiento?: string;
  telefono?: string;
  correo?: string;
}

export interface UpdatePatientResponse {
  message: string;
  patient: Patient;
}

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/$/, "");

// AUTENTICACIÓN

function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");

  if (!token) {
    throw new Error("No hay una sesión activa. Inicia sesión nuevamente.");
  }

  return {
    Authorization: `Bearer ${token}`,
  };
}

// PROCESAMIENTO DE RESPUESTAS

async function getResponseData(response: Response) {
  const data = await response.json();

  if (!response.ok) {
    const message = data.message;

    if (response.status === 401) {
      throw new Error(
        "Tu sesión no es válida o ha expirado. Inicia sesión nuevamente.",
      );
    }

    if (response.status === 403) {
      throw new Error(
        Array.isArray(message)
          ? message.join(", ")
          : message || "No tienes permisos para realizar esta consulta.",
      );
    }

    throw new Error(
      Array.isArray(message)
        ? message.join(", ")
        : message || "Ocurrió un error al procesar la solicitud.",
    );
  }

  return data;
}

// CONSULTA GENERAL DE PACIENTES

export async function getPatients(): Promise<Patient[]> {
  const response = await fetch(`${API_URL}/patients`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  return getResponseData(response);
}

// BÚSQUEDA PAGINADA Y FILTROS

export async function searchPatients(
  filters: PatientSearchFilters,
): Promise<PatientPage> {
  const query = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }

    const normalizedValue = String(value).trim();

    if (normalizedValue !== "") {
      query.set(key, normalizedValue);
    }
  });

  const response = await fetch(
    `${API_URL}/patients/search?${query.toString()}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
      cache: "no-store",
    },
  );

  return getResponseData(response);
}

// REGISTRAR PACIENTE

export async function createPatient(
  patientData: CreatePatientRequest,
): Promise<CreatePatientResponse> {
  const response = await fetch(`${API_URL}/patients`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(patientData),
  });

  return getResponseData(response);
}

// ACTUALIZAR PACIENTE

export async function updatePatient(
  id: number,
  patientData: UpdatePatientRequest,
): Promise<UpdatePatientResponse> {
  const response = await fetch(`${API_URL}/patients/${id}`, {
    method: "PATCH",
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(patientData),
  });

  return getResponseData(response);
}

import type { UserRole } from "./users.service";

export interface LoginRequest {
  nombreUsuario: string;
  password: string;
  captchaToken: string;
}

export interface LoginUser {
  id: number;
  nombre: string;
  nombreUsuario?: string | null;
  email: string;
  rol: UserRole;
  roles?: UserRole[];
  activo: boolean;
  debeCambiarPassword?: boolean;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token: string;
  user: LoginUser;
}

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(/\/$/, "");

const connectionMessage =
  "No fue posible conectar con el servicio de autenticación. Verifica que el backend esté iniciado e intenta nuevamente.";

export async function loginUser(
  credentials: LoginRequest,
): Promise<LoginResponse> {
  try {
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(credentials),
  });

  const data = await response.json();

  if (!response.ok) {
    const message = Array.isArray(data.message)
      ? data.message.join(", ")
      : data.message || "No fue posible iniciar sesión";

    throw new Error(message);
  }

    return data;
  } catch (error) {
    if (
      error instanceof TypeError &&
      /fetch|network/i.test(error.message)
    ) {
      throw new Error(connectionMessage, { cause: error });
    }

    throw error;
  }
}

export async function changeTemporaryPassword(passwordActual: string, nuevaPassword: string) {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API_URL}/api/auth/change-temporary-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token ?? ""}` },
    body: JSON.stringify({ passwordActual, nuevaPassword }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof data?.message === "string" ? data.message : "No fue posible actualizar la contraseña");
  return data as { success: boolean; message: string };
}

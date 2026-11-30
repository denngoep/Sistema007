import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useUserManagement } from "../components/user-management-context";
import { createUser, PERMISSION_MODULES } from "../services/users.service";
import type { PermissionKey, UserRole } from "../services/users.service";
import "../styles/CreateUser.css";

const usernameFromName = (value: string): string => {
  const parts = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return "";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 12);
  }

  const firstName = parts[0];

  const firstSurname =
    parts.length >= 4 ? parts[parts.length - 2] : parts[parts.length - 1];

  const secondSurname = parts.length >= 4 ? parts[parts.length - 1] : "";

  return (
    firstName.slice(0, 3) + firstSurname.slice(0, 3) + secondSurname.slice(0, 1)
  );
};

export default function CreateUser() {
  const permissions = useUserManagement();
  const navigate = useNavigate();

  const [nombre, setNombre] = useState("");
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [servicioId, setServicioId] = useState("");

  const [roles, setRoles] = useState<UserRole[]>([]);

  const [restricted, setRestricted] = useState<PermissionKey[]>([]);

  const [manualUsername, setManualUsername] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const toggle = <T,>(value: T, current: T[], set: (next: T[]) => void) => {
    set(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const updateName = (value: string) => {
    setNombre(value);

    if (!manualUsername) {
      setNombreUsuario(usernameFromName(value));
    }
  };

  const updateUsername = (value: string) => {
    const normalized = value
      .toUpperCase()
      .replace(/[^A-Z0-9.]/g, "")
      .slice(0, 64);

    if (!normalized) {
      setManualUsername(false);
      setNombreUsuario(usernameFromName(nombre));
      return;
    }

    setManualUsername(true);
    setNombreUsuario(normalized);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!roles.length) {
      setError("Selecciona al menos un rol autorizado.");
      return;
    }

    setLoading(true);

    try {
      const response = await createUser({
        nombre: nombre.trim(),

        nombreUsuario: manualUsername ? nombreUsuario.trim() : undefined,

        correo: correo.trim(),
        password,
        rol: roles[0],
        roles,
        permisosRestringidos: restricted,

        ...(permissions.isAdmin && servicioId
          ? { servicioId: Number(servicioId) }
          : {}),
      });

      setMessage(
        `${response.message} El usuario deberá cambiar su contraseña en el primer acceso.`,
      );

      setNombre("");
      setNombreUsuario("");
      setCorreo("");
      setPassword("");
      setServicioId("");
      setRoles([]);
      setRestricted([]);
      setManualUsername(false);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible registrar el usuario.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="create-user-page">
      <header className="create-user-header">
        <div>
          <h1>Registrar usuario</h1>

          <p>Información personal, institucional y de acceso.</p>
        </div>

        <button
          type="button"
          className="create-user-back"
          onClick={() => navigate("/users")}
        >
          Volver a usuarios
        </button>
      </header>

      <section className="create-user-content">
        <div className="create-user-card">
          <form onSubmit={submit} className="user-form-grid">
            {/* INFORMACIÓN PERSONAL */}

            <section className="user-form-section">
              <h2>Información personal</h2>

              <label className="create-user-field">
                Nombre completo
                <input
                  value={nombre}
                  onChange={(event) => updateName(event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>

              <label className="create-user-field">
                Correo electrónico
                <input
                  type="email"
                  value={correo}
                  onChange={(event) => setCorreo(event.target.value)}
                  autoComplete="off"
                  required
                />
              </label>
            </section>

            {/* CREDENCIALES DE ACCESO */}

            <section className="user-form-section">
              <h2>Credenciales de acceso</h2>

              <label className="create-user-field">
                Nombre de usuario
                <input
                  value={nombreUsuario}
                  onChange={(event) => updateUsername(event.target.value)}
                  placeholder="Se genera automáticamente"
                  pattern="[A-Za-z0-9.]+"
                  maxLength={64}
                  autoComplete="off"
                />
              </label>

              <label className="create-user-field">
                Contraseña temporal
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  autoComplete="new-password"
                  required
                />
              </label>
            </section>

            {/* INFORMACIÓN INSTITUCIONAL */}

            <section className="user-form-section">
              <h2>Información institucional</h2>

              {permissions.isAdmin ? (
                <label className="create-user-field">
                  Servicio principal
                  <select
                    value={servicioId}
                    onChange={(event) => setServicioId(event.target.value)}
                  >
                    <option value="">Sin asignar</option>

                    {permissions.services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>{permissions.servicio?.nombre}</p>
              )}

              <div className="user-role-list">
                <strong>Roles asignados</strong>

                {permissions.allowedRoles.map((role) => (
                  <label className="user-checkbox" key={role}>
                    <input
                      type="checkbox"
                      checked={roles.includes(role)}
                      onChange={() => toggle(role, roles, setRoles)}
                    />

                    {role.replaceAll("_", " ")}
                  </label>
                ))}
              </div>
            </section>

            {/* PERMISOS ESPECÍFICOS */}

            <section className="user-form-section">
              <h2>Permisos específicos</h2>

              <p className="user-form-help">
                Los roles heredan permisos. Marca solo restricciones
                adicionales.
              </p>

              <div className="user-permission-grid">
                {Object.entries(PERMISSION_MODULES).map(([module, list]) => (
                  <fieldset key={module}>
                    <legend>{module}</legend>

                    {list.map((item) => (
                      <label className="user-checkbox" key={item.key}>
                        <input
                          type="checkbox"
                          checked={restricted.includes(item.key)}
                          onChange={() =>
                            toggle(item.key, restricted, setRestricted)
                          }
                        />
                        Restringir: {item.label}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </section>

            {/* MENSAJES */}

            {message && (
              <div className="create-user-success user-form-message">
                {message}
              </div>
            )}

            {error && (
              <div className="create-user-error user-form-message">{error}</div>
            )}

            {/* ACCIONES */}

            <div className="create-user-actions user-form-actions">
              <button
                type="button"
                className="create-user-cancel"
                onClick={() => navigate("/users")}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="create-user-submit"
                disabled={loading}
              >
                {loading ? "Registrando..." : "Registrar usuario"}
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

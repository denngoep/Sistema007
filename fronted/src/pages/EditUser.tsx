import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

import { useUserManagement } from "../components/user-management-context";

import {
  getUser,
  updateUser,
  PERMISSION_MODULES,
} from "../services/users.service";

import type { PermissionKey, User, UserRole } from "../services/users.service";

import "../styles/EditUser.css";

const usernameFromName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 64);

export default function EditUser() {
  const { id } = useParams();
  const navigate = useNavigate();
  const permissions = useUserManagement();

  const [user, setUser] = useState<User>();
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [restricted, setRestricted] = useState<PermissionKey[]>([]);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [manual, setManual] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    getUser(Number(id))
      .then((value) => {
        if (!active) return;

        setUser(value);
        setNombre(value.nombre);
        setCorreo(value.correo);
        setNombreUsuario(value.nombreUsuario ?? "");

        // Conservar el rol principal y los roles adicionales.
        const assignedRoles = [
          ...new Set([
            value.rol,
            ...(value.roles ?? []).map((item) => item.rol),
          ]),
        ];

        setRoles(assignedRoles);

        setRestricted(
          (value.permisos ?? [])
            .filter((item) => !item.permitido)
            .map((item) => item.permiso),
        );
      })
      .catch(() => {
        if (active) {
          setError("Usuario no encontrado o fuera de alcance.");
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  const toggle = <T,>(value: T, current: T[], set: (next: T[]) => void) => {
    set(
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );
  };

  const changeName = (value: string) => {
    setNombre(value);

    if (!manual) {
      setNombreUsuario(usernameFromName(value));
    }
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    if (!user || !roles.length) {
      setError("Selecciona al menos un rol.");
      return;
    }

    if (password && password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    setLoading(true);

    try {
      const primaryRole = roles.includes(user.rol) ? user.rol : roles[0];

      const response = await updateUser(user.id, {
        nombre,
        correo,
        nombreUsuario,
        rol: primaryRole,
        roles,
        permisosRestringidos: restricted,
        ...(password ? { password } : {}),
      });

      setMessage(response.message);
      setPassword("");
      setShowPassword(false);
      setUser(response.user);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "No fue posible actualizar el usuario.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!user) {
    return (
      <main className="edit-user-page">
        <p>{error || "Consultando usuario..."}</p>
      </main>
    );
  }

  return (
    <main className="edit-user-page">
      <header className="edit-user-header">
        <div>
          <h1>Editar usuario</h1>
          <p>Roles y restricciones de acceso.</p>
        </div>

        <button
          type="button"
          className="edit-user-back"
          onClick={() => navigate("/users")}
        >
          Volver a usuarios
        </button>
      </header>

      <section className="edit-user-content">
        <div className="edit-user-card">
          <form onSubmit={submit} className="user-form-grid">
            {/* INFORMACIÓN PERSONAL */}

            <section className="user-form-section">
              <h2>Información personal</h2>

              <label className="edit-user-field">
                Nombre completo
                <input
                  value={nombre}
                  onChange={(e) => changeName(e.target.value)}
                  required
                />
              </label>

              <label className="edit-user-field">
                Correo electrónico
                <input
                  type="email"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  readOnly={!permissions.isAdmin}
                  required
                />
              </label>
            </section>

            {/* CREDENCIALES */}

            <section className="user-form-section">
              <h2>Credenciales</h2>

              <label className="edit-user-field">
                Nombre de usuario
                <input
                  value={nombreUsuario}
                  onFocus={() => setManual(true)}
                  onChange={(e) => {
                    setManual(true);
                    setNombreUsuario(e.target.value.toUpperCase());
                  }}
                  pattern="[A-Za-z0-9.]+"
                  required
                />
              </label>

              <div className="edit-user-field">
                <label htmlFor="edit-user-password">Nueva contraseña</label>

                <div className="edit-user-password-wrapper">
                  <input
                    id="edit-user-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Conservar si se deja vacía"
                  />

                  <button
                    type="button"
                    className="edit-user-password-toggle"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                    aria-pressed={showPassword}
                    title={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>
            </section>

            {/* ROLES */}

            <section className="user-form-section">
              <h2>Roles</h2>

              <div className="user-role-list">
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

            {/* RESTRICCIONES INDIVIDUALES */}

            <section className="user-form-section">
              <h2>Restricciones individuales</h2>

              <p className="user-form-help">
                No conceden privilegios; únicamente limitan permisos heredados.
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
              <div className="edit-user-success user-form-message">
                {message}
              </div>
            )}

            {error && (
              <div className="edit-user-error user-form-message">{error}</div>
            )}

            {/* ACCIONES */}

            <div className="edit-user-actions user-form-actions">
              <button
                type="button"
                className="edit-user-cancel"
                onClick={() => navigate("/users")}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="edit-user-submit"
                disabled={loading}
              >
                {loading ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

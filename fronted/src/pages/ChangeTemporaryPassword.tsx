import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldCheck, LockKeyhole } from "lucide-react";
import { changeTemporaryPassword } from "../services/auth.service";
import "../styles/ChangeTemporaryPassword.css";

export default function ChangeTemporaryPassword() {
  const navigate = useNavigate();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading || success) return;

    setMessage("");
    setSuccess(false);

    if (next.length < 8) {
      setMessage("La nueva contraseña debe tener mínimo 8 caracteres.");
      return;
    }

    if (current === next) {
      setMessage(
        "La nueva contraseña debe ser diferente a la contraseña temporal.",
      );
      return;
    }

    if (next !== confirmation) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);

    try {
      const result = await changeTemporaryPassword(current, next);

      const raw = localStorage.getItem("user");

      if (raw) {
        const user = JSON.parse(raw) as {
          debeCambiarPassword?: boolean;
        };

        user.debeCambiarPassword = false;

        localStorage.setItem("user", JSON.stringify(user));
      }

      setSuccess(true);
      setMessage(result.message);

      setCurrent("");
      setNext("");
      setConfirmation("");

      navigate("/dashboard", { replace: true });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No fue posible actualizar la contraseña.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="temporary-password-page">
      <section className="temporary-password-card">
        <div className="temporary-password-brand">
          <div className="temporary-password-brand-icon">S</div>

          <div>
            <h1>
              Sistema<span>007</span>
            </h1>

            <p>Gestión clínica y farmacia</p>
          </div>
        </div>

        <div className="temporary-password-header">
          <div className="temporary-password-security-icon">
            <ShieldCheck size={32} strokeWidth={1.7} />
          </div>

          <h2>Actualiza tu contraseña</h2>

          <p>
            Por tu seguridad, debes cambiar la contraseña temporal antes de
            acceder al sistema.
          </p>
        </div>

        <form className="temporary-password-form" onSubmit={submit}>
          <div className="temporary-password-field">
            <label htmlFor="current-password">Contraseña temporal</label>

            <div className="temporary-password-input">
              <LockKeyhole size={18} />

              <input
                id="current-password"
                type={showCurrent ? "text" : "password"}
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                placeholder="Ingresa tu contraseña actual"
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="temporary-password-toggle"
                aria-label={
                  showCurrent
                    ? "Ocultar contraseña temporal"
                    : "Mostrar contraseña temporal"
                }
                onClick={() => setShowCurrent(!showCurrent)}
              >
                {showCurrent ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <div className="temporary-password-field">
            <label htmlFor="new-password">Nueva contraseña</label>

            <div className="temporary-password-input">
              <LockKeyhole size={18} />

              <input
                id="new-password"
                type={showNext ? "text" : "password"}
                value={next}
                onChange={(event) => setNext(event.target.value)}
                placeholder="Crea una nueva contraseña"
                autoComplete="new-password"
                minLength={8}
                required
              />

              <button
                type="button"
                className="temporary-password-toggle"
                aria-label={
                  showNext
                    ? "Ocultar nueva contraseña"
                    : "Mostrar nueva contraseña"
                }
                onClick={() => setShowNext(!showNext)}
              >
                {showNext ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <div className="temporary-password-field">
            <label htmlFor="confirm-password">Confirmar nueva contraseña</label>

            <div className="temporary-password-input">
              <LockKeyhole size={18} />

              <input
                id="confirm-password"
                type={showConfirmation ? "text" : "password"}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                placeholder="Repite la nueva contraseña"
                autoComplete="new-password"
                minLength={8}
                required
              />

              <button
                type="button"
                className="temporary-password-toggle"
                aria-label={
                  showConfirmation
                    ? "Ocultar confirmación"
                    : "Mostrar confirmación"
                }
                onClick={() => setShowConfirmation(!showConfirmation)}
              >
                {showConfirmation ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <div className="temporary-password-requirements">
            <ShieldCheck size={19} />

            <div>
              <strong>Requisitos de seguridad</strong>

              <p>
                Mínimo 8 caracteres y debe ser diferente a tu contraseña
                temporal.
              </p>
            </div>
          </div>

          {message && (
            <div
              role={success ? "status" : "alert"}
              className={
                success
                  ? "temporary-password-message success"
                  : "temporary-password-message error"
              }
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            className="temporary-password-submit"
            disabled={loading || success}
          >
            {loading ? "Actualizando contraseña..." : "Actualizar contraseña"}
          </button>
        </form>

        <footer className="temporary-password-footer">
          <LockKeyhole size={13} />
          Acceso seguro · Sistema 007
        </footer>
      </section>
    </main>
  );
}

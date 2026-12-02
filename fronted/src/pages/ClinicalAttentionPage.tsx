import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";

import ClinicalAttentionForm from "../components/clinical/ClinicalAttentionForm";
import { getClinicalHistoryByPatient } from "../services/clinical-history.service";
import { getActiveDiagnosesByPatient } from "../services/formulations.service";
import type { ClinicalHistoryResponse } from "../services/clinical-history.service";
import type { PatientDiagnosis } from "../services/formulations.service";
import { canRegisterClinicalAttention } from "../validation/clinical-access";

import "../styles/ClinicalAttentionPage.css";

function ClinicalAttentionPage() {
  const navigate = useNavigate();
  const { patientId } = useParams();
  const [data, setData] = useState<ClinicalHistoryResponse | null>(null);
  const [patientDiagnoses, setPatientDiagnoses] = useState<PatientDiagnosis[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const canRegisterAttention = canRegisterClinicalAttention(
    localStorage.getItem("user"),
  );

  const loadAttentionContext = useCallback(async () => {
    const id = Number(patientId);

    if (!patientId || !Number.isSafeInteger(id) || id < 1) {
      setError("El paciente seleccionado no es válido.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const [history, diagnoses] = await Promise.all([
        getClinicalHistoryByPatient(id),
        getActiveDiagnosesByPatient(id),
      ]);
      setData(history);
      setPatientDiagnoses(diagnoses.diagnosticos);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No fue posible preparar la nueva atención clínica.",
      );
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAttentionContext();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAttentionContext]);

  const backToHistory = () => {
    navigate(`/clinical-history/patient/${patientId}`);
  };

  if (loading) {
    return (
      <main className="clinical-attention-page">
        <section className="clinical-attention-page__state">
          <span>Sistema007</span>
          <h1>Nueva atención clínica</h1>
          <p>Preparando la información del paciente...</p>
        </section>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="clinical-attention-page">
        <section className="clinical-attention-page__state">
          <span>Sistema007</span>
          <h1>Nueva atención clínica</h1>
          <p className="clinical-attention-page__error">
            {error || "No se encontró la historia clínica solicitada."}
          </p>
          <div className="clinical-attention-page__state-actions">
            <button type="button" onClick={() => void loadAttentionContext()}>
              Reintentar
            </button>
            <button type="button" onClick={backToHistory}>
              Volver a la historia clínica
            </button>
          </div>
        </section>
      </main>
    );
  }

  const patientName = `${data.paciente.nombres} ${data.paciente.apellidos}`;

  return (
    <main className="clinical-attention-page">
      <header className="clinical-attention-page__header">
        <div>
          <span>Sistema007 · Atención clínica</span>
          <h1>Nueva atención clínica</h1>
          <p>
            {patientName} · {data.paciente.tipoDocumento} {data.paciente.numeroDocumento}
          </p>
        </div>
        <button
          type="button"
          className="clinical-attention-page__back"
          onClick={backToHistory}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Volver a la historia clínica
        </button>
      </header>

      {!canRegisterAttention || !data.paciente.activo ? (
        <section className="clinical-attention-page__state">
          <h2>No es posible registrar una nueva atención</h2>
          <p>
            {!data.paciente.activo
              ? "El paciente se encuentra inactivo."
              : "Su perfil no está autorizado para registrar atenciones clínicas."}
          </p>
        </section>
      ) : (
        <ClinicalAttentionForm
          key={data.paciente.id}
          data={data}
          patientDiagnoses={patientDiagnoses}
          onCancel={backToHistory}
          onSuccess={(message) => {
            navigate(`/clinical-history/patient/${patientId}`, {
              state: { attentionSuccess: message },
            });
          }}
        />
      )}
    </main>
  );
}

export default ClinicalAttentionPage;

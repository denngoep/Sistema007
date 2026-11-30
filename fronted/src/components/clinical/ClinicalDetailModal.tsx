import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

import "../../styles/ClinicalDetailModal.css";

interface ClinicalDetailModalProps {
  title: string;
  subtitle?: string;
  patientName: string;
  documentNumber: string;
  admissionNumber: string;
  professionalName: string;
  children: ReactNode;
  onClose: () => void;
}

function ClinicalDetailModal({
  title,
  subtitle,
  patientName,
  documentNumber,
  admissionNumber,
  professionalName,
  children,
  onClose,
}: ClinicalDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;

      previousFocus?.focus();
    };
  }, []);

  return createPortal(
    <dialog
      ref={dialogRef}
      className="clinical-detail-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="clinical-modal-container">
        {/* ENCABEZADO */}

        <header className="clinical-modal-header">
          <div className="clinical-modal-heading">
            <span className="clinical-modal-eyebrow">
              SISTEMA 007 · ATENCIÓN CLÍNICA
            </span>

            <h2 id={titleId}>{title}</h2>

            {subtitle && <p>{subtitle}</p>}
          </div>

          <button
            type="button"
            className="clinical-modal-close"
            aria-label="Cerrar consulta"
            title="Cerrar consulta"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        {/* INFORMACIÓN DEL PACIENTE */}

        <section className="clinical-modal-patient">
          <div>
            <span>Paciente</span>
            <strong>{patientName}</strong>
          </div>

          <div>
            <span>Documento</span>
            <strong>{documentNumber}</strong>
          </div>

          <div>
            <span>Número de ingreso</span>
            <strong>{admissionNumber}</strong>
          </div>

          <div>
            <span>Profesional</span>
            <strong>{professionalName}</strong>
          </div>
        </section>

        {/* CONTENIDO DE LA CONSULTA */}

        <div className="clinical-modal-body">{children}</div>

        {/* PIE DE LA VENTANA */}

        <footer className="clinical-modal-footer">
          <span>Consulta de información clínica · Solo lectura</span>

          <button
            type="button"
            className="clinical-modal-close-button"
            onClick={onClose}
          >
            Cerrar consulta
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}

export default ClinicalDetailModal;

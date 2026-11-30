-- Ampliar la capacidad de almacenamiento de los
-- diagnósticos oficiales del catálogo CIE-10.

ALTER TABLE `atenciones_clinicas`
    MODIFY `diagnostico` VARCHAR(500) NULL;

ALTER TABLE `diagnosticos_paciente`
    MODIFY `nombre` VARCHAR(500) NOT NULL;
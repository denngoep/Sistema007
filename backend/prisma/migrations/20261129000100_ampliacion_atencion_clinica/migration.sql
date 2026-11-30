-- Ampliación del registro de atención clínica.
-- Conservación de los registros históricos.

ALTER TABLE `atenciones_clinicas`
    ADD COLUMN `enfermedadActual` TEXT NULL,
    ADD COLUMN `examenFisico` TEXT NULL,
    ADD COLUMN `frecuenciaCardiaca` INTEGER NULL,
    ADD COLUMN `frecuenciaRespiratoria` INTEGER NULL,
    ADD COLUMN `peso` DECIMAL(6, 2) NULL,
    ADD COLUMN `planManejo` TEXT NULL,
    ADD COLUMN `presionDiastolica` INTEGER NULL,
    ADD COLUMN `presionSistolica` INTEGER NULL,
    ADD COLUMN `saturacionOxigeno` DECIMAL(5, 2) NULL,
    ADD COLUMN `talla` DECIMAL(5, 2) NULL,
    ADD COLUMN `temperatura` DECIMAL(4, 2) NULL;
-- Catálogo oficial IUM de SISPRO. Operación aditiva: no modifica datos ni
-- relaciones existentes de medicamentos, inventario, formulaciones o dispensación.

CREATE TABLE `catalogo_medicamentos_ium` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `codigoIumNivelI` VARCHAR(32) NOT NULL,
    `principioActivo` VARCHAR(1000) NULL,
    `codigoPrincipioActivo` VARCHAR(500) NULL,
    `concentracion` VARCHAR(191) NULL,
    `formaFarmaceutica` VARCHAR(500) NULL,
    `codigoFormaFarmaceutica` VARCHAR(100) NULL,
    `viaAdministracion` VARCHAR(100) NULL,
    `presentacionFuente` TEXT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `registrosFuente` INTEGER NOT NULL,
    `registrosActivosFuente` INTEGER NOT NULL,
    `inconsistenciasFuente` JSON NULL,
    `fechaActualizacionFuente` VARCHAR(64) NULL,
    `fuente` VARCHAR(191) NOT NULL DEFAULT 'SISPRO',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `catalogo_medicamentos_ium_codigo_key`(`codigoIumNivelI`),
    INDEX `catalogo_medicamentos_ium_principio_idx`(`principioActivo`(191)),
    INDEX `catalogo_medicamentos_ium_forma_idx`(`formaFarmaceutica`),
    INDEX `catalogo_medicamentos_ium_activo_idx`(`activo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Catálogo oficial de diagnósticos CIE-10.
-- Fuente: SISPRO - Ministerio de Salud de Colombia.

CREATE TABLE `catalogo_cie10` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `codigo` VARCHAR(10) NOT NULL,
    `nombre` VARCHAR(500) NOT NULL,
    `descripcion` TEXT NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `aplicaSexo` VARCHAR(10) NULL,
    `edadMinima` VARCHAR(20) NULL,
    `edadMaxima` VARCHAR(20) NULL,
    `fuente` VARCHAR(191) NOT NULL DEFAULT 'SISPRO',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `catalogo_cie10_codigo_key`(`codigo`),
    INDEX `catalogo_cie10_nombre_idx`(`nombre`),
    INDEX `catalogo_cie10_activo_idx`(`activo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
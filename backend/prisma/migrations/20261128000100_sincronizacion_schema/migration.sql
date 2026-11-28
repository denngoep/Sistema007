-- DropForeignKey
ALTER TABLE `correcciones_detalle_recepcion` DROP FOREIGN KEY `fk_corr_rec_det`;

-- DropForeignKey
ALTER TABLE `correcciones_detalle_recepcion` DROP FOREIGN KEY `fk_corr_rec_resp`;

-- DropForeignKey
ALTER TABLE `detalles_dispensacion` DROP FOREIGN KEY `detalles_dispensacion_dispensacionId_fkey`;

-- DropIndex
DROP INDEX `detalles_dispensacion_dispensacionId_detalleFormulacionId_key` ON `detalles_dispensacion`;

-- AlterTable
ALTER TABLE `actas_recepcion` ADD COLUMN `bodegaDestinoId` INTEGER NULL;

-- AlterTable
ALTER TABLE `bodegas` ADD COLUMN `tipo` ENUM('GENERAL', 'SATELITE', 'NO_CONFORMES') NOT NULL DEFAULT 'GENERAL',
    MODIFY `codigo` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `dispensaciones` ADD COLUMN `fechaCargaSoporte` DATETIME(3) NULL,
    ADD COLUMN `soporteFirmado` VARCHAR(191) NULL,
    ADD COLUMN `tipoFirma` ENUM('DIGITAL', 'MANUAL') NULL;

-- AlterTable
ALTER TABLE `movimientos_inventario` MODIFY `tipo` ENUM('INGRESO', 'TRASLADO', 'AJUSTE_ENTRADA', 'AJUSTE_SALIDA', 'DISPENSACION', 'DEVOLUCION_PROVEEDOR') NOT NULL;

-- AlterTable
ALTER TABLE `productos_inventario` MODIFY `tipo` ENUM('MEDICAMENTO', 'INSUMO', 'DISPOSITIVO_MEDICO') NOT NULL;

-- AlterTable
ALTER TABLE `reevaluaciones_tecnicas_recepcion` ADD COLUMN `humedadAnterior` DOUBLE NULL,
    ADD COLUMN `humedadNueva` DOUBLE NULL,
    ADD COLUMN `observacionesAnteriores` VARCHAR(191) NULL,
    ADD COLUMN `observacionesNuevas` VARCHAR(191) NULL,
    ADD COLUMN `temperaturaAnterior` DOUBLE NULL,
    ADD COLUMN `temperaturaNueva` DOUBLE NULL,
    ADD COLUMN `tipoCambio` ENUM('REEVALUACION', 'CORRECCION_DOCUMENTAL') NOT NULL DEFAULT 'REEVALUACION';

-- CreateTable
CREATE TABLE `gestiones_no_conformes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `detalleActaRecepcionId` INTEGER NULL,
    `loteId` INTEGER NULL,
    `bodegaOrigenId` INTEGER NULL,
    `bodegaId` INTEGER NULL,
    `cantidad` INTEGER NOT NULL,
    `origen` ENUM('RECEPCION', 'ALMACENAMIENTO', 'VENCIMIENTO') NOT NULL DEFAULT 'RECEPCION',
    `estado` ENUM('PENDIENTE', 'EN_CUSTODIA', 'DEVUELTO_PROVEEDOR', 'REINTEGRADO') NOT NULL DEFAULT 'PENDIENTE',
    `motivo` VARCHAR(191) NULL,
    `disposicion` ENUM('DEVOLUCION_PROVEEDOR', 'CAMBIO_FISICO') NULL,
    `observaciones` VARCHAR(191) NULL,
    `fechaIngresoCustodia` DATETIME(3) NULL,
    `fechaCierre` DATETIME(3) NULL,
    `responsableId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `gestiones_no_conformes_detalleActaRecepcionId_key`(`detalleActaRecepcionId`),
    INDEX `gestiones_no_conformes_loteId_idx`(`loteId`),
    INDEX `gestiones_no_conformes_bodegaOrigenId_idx`(`bodegaOrigenId`),
    INDEX `gestiones_no_conformes_bodegaId_idx`(`bodegaId`),
    INDEX `gestiones_no_conformes_estado_idx`(`estado`),
    INDEX `gestiones_no_conformes_origen_idx`(`origen`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `recuperaciones_password` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuarioId` INTEGER NOT NULL,
    `codigoHash` VARCHAR(191) NOT NULL,
    `fechaExpiracion` DATETIME(3) NOT NULL,
    `intentosFallidos` INTEGER NOT NULL DEFAULT 0,
    `utilizado` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `recuperaciones_password_usuarioId_createdAt_idx`(`usuarioId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `actas_recepcion_bodegaDestinoId_idx` ON `actas_recepcion`(`bodegaDestinoId`);

-- CreateIndex
CREATE UNIQUE INDEX `detalles_dispensacion_dispensacionId_detalleFormulacionId_lo_key` ON `detalles_dispensacion`(`dispensacionId`, `detalleFormulacionId`, `loteId`);

-- AddForeignKey

-- AddForeignKey
ALTER TABLE `actas_recepcion` ADD CONSTRAINT `actas_recepcion_bodegaDestinoId_fkey` FOREIGN KEY (`bodegaDestinoId`) REFERENCES `bodegas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gestiones_no_conformes` ADD CONSTRAINT `gestiones_no_conformes_detalleActaRecepcionId_fkey` FOREIGN KEY (`detalleActaRecepcionId`) REFERENCES `detalles_acta_recepcion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gestiones_no_conformes` ADD CONSTRAINT `gestiones_no_conformes_loteId_fkey` FOREIGN KEY (`loteId`) REFERENCES `lotes_inventario`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gestiones_no_conformes` ADD CONSTRAINT `gestiones_no_conformes_bodegaOrigenId_fkey` FOREIGN KEY (`bodegaOrigenId`) REFERENCES `bodegas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gestiones_no_conformes` ADD CONSTRAINT `gestiones_no_conformes_bodegaId_fkey` FOREIGN KEY (`bodegaId`) REFERENCES `bodegas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `gestiones_no_conformes` ADD CONSTRAINT `gestiones_no_conformes_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `usuarios`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `recuperaciones_password` ADD CONSTRAINT `recuperaciones_password_usuarioId_fkey` FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `correcciones_detalle_recepcion` ADD CONSTRAINT `correcciones_detalle_recepcion_detalleActaRecepcionId_fkey` FOREIGN KEY (`detalleActaRecepcionId`) REFERENCES `detalles_acta_recepcion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `correcciones_detalle_recepcion` ADD CONSTRAINT `correcciones_detalle_recepcion_responsableId_fkey` FOREIGN KEY (`responsableId`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- RenameIndex
ALTER TABLE `correcciones_detalle_recepcion` RENAME INDEX `idx_corr_rec_det` TO `correcciones_detalle_recepcion_detalleActaRecepcionId_idx`;

-- RenameIndex
ALTER TABLE `correcciones_detalle_recepcion` RENAME INDEX `idx_corr_rec_resp` TO `correcciones_detalle_recepcion_responsableId_idx`;

-- RestoreForeignKey
ALTER TABLE `detalles_dispensacion`
ADD CONSTRAINT `detalles_dispensacion_dispensacionId_fkey`
FOREIGN KEY (`dispensacionId`)
REFERENCES `dispensaciones`(`id`)
ON DELETE CASCADE ON UPDATE CASCADE;

-- Configuración aditiva de umbrales por producto y bodega.
-- Las filas existentes de inventario no se modifican; una alerta se calcula
-- solamente para combinaciones que el personal autorizado configure.
CREATE TABLE `configuraciones_stock_minimo` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `productoInventarioId` INTEGER NOT NULL,
  `bodegaId` INTEGER NOT NULL,
  `stockMinimo` INTEGER NOT NULL,
  `activo` BOOLEAN NOT NULL DEFAULT true,
  `configuradoPorId` INTEGER NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `configuraciones_stock_minimo_productoInventarioId_bodegaId_key`(`productoInventarioId`, `bodegaId`),
  INDEX `configuraciones_stock_minimo_bodegaId_idx`(`bodegaId`),
  INDEX `configuraciones_stock_minimo_productoInventarioId_idx`(`productoInventarioId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `configuraciones_stock_minimo`
  ADD CONSTRAINT `configuraciones_stock_minimo_productoInventarioId_fkey`
  FOREIGN KEY (`productoInventarioId`) REFERENCES `productos_inventario`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `configuraciones_stock_minimo`
  ADD CONSTRAINT `configuraciones_stock_minimo_bodegaId_fkey`
  FOREIGN KEY (`bodegaId`) REFERENCES `bodegas`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `configuraciones_stock_minimo`
  ADD CONSTRAINT `configuraciones_stock_minimo_configuradoPorId_fkey`
  FOREIGN KEY (`configuradoPorId`) REFERENCES `usuarios`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

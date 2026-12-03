-- Enlace farmacológico aditivo entre IUM, formulación e inventario.
-- No altera registros, existencias, lotes, formulaciones ni documentos existentes.

ALTER TABLE `medicamentos`
  ADD COLUMN `catalogoIumId` INTEGER NULL;

ALTER TABLE `detalles_formulacion`
  ADD COLUMN `medicamentoId` INTEGER NULL,
  ADD COLUMN `catalogoIumId` INTEGER NULL;

CREATE INDEX `medicamentos_catalogoIumId_idx`
  ON `medicamentos`(`catalogoIumId`);

CREATE INDEX `detalles_formulacion_medicamentoId_idx`
  ON `detalles_formulacion`(`medicamentoId`);

CREATE INDEX `detalles_formulacion_catalogoIumId_idx`
  ON `detalles_formulacion`(`catalogoIumId`);

ALTER TABLE `medicamentos`
  ADD CONSTRAINT `medicamentos_catalogoIumId_fkey`
  FOREIGN KEY (`catalogoIumId`)
  REFERENCES `catalogo_medicamentos_ium`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `detalles_formulacion`
  ADD CONSTRAINT `detalles_formulacion_medicamentoId_fkey`
  FOREIGN KEY (`medicamentoId`)
  REFERENCES `medicamentos`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `detalles_formulacion`
  ADD CONSTRAINT `detalles_formulacion_catalogoIumId_fkey`
  FOREIGN KEY (`catalogoIumId`)
  REFERENCES `catalogo_medicamentos_ium`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

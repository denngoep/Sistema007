-- Ampliación aditiva de identidad y autorización.
-- No elimina columnas, no altera contraseñas ni modifica registros existentes.

ALTER TABLE `usuarios`
  ADD COLUMN `nombreUsuario` VARCHAR(64) NULL,
  ADD COLUMN `debeCambiarPassword` BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX `usuarios_nombreUsuario_key` ON `usuarios`(`nombreUsuario`);

CREATE TABLE `usuarios_roles` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `usuarioId` INTEGER NOT NULL,
  `rol` ENUM('ADMINISTRADOR','MEDICO','ENFERMERO','AUXILIAR_ENFERMERIA','RECEPCION_ADMISIONES','REGENTE_FARMACIA','AUXILIAR_FARMACIA','QUIMICO_FARMACEUTICO') NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `usuarios_roles_usuarioId_rol_key`(`usuarioId`, `rol`),
  INDEX `usuarios_roles_rol_idx`(`rol`),
  CONSTRAINT `usuarios_roles_usuarioId_fkey`
    FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `usuarios_permisos` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `usuarioId` INTEGER NOT NULL,
  `permiso` VARCHAR(100) NOT NULL,
  `permitido` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `usuarios_permisos_usuarioId_permiso_key`(`usuarioId`, `permiso`),
  INDEX `usuarios_permisos_permiso_idx`(`permiso`),
  CONSTRAINT `usuarios_permisos_usuarioId_fkey`
    FOREIGN KEY (`usuarioId`) REFERENCES `usuarios`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

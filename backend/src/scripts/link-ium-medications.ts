import 'dotenv/config';

import { getDatabaseConfig } from '../config/database.config';
import { matchesPharmacologicalIdentity } from '../catalogs/pharmacological-identity';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Recupera únicamente asociaciones IUM inequívocas de medicamentos clínicos
 * históricos. Por defecto es un diagnóstico: no modifica registros. La
 * escritura exige --apply y se limita a una base MySQL local.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const config = getDatabaseConfig();

  if (!['localhost', '127.0.0.1'].includes(config.host)) {
    throw new Error(
      'La recuperación de asociaciones IUM solo se permite en una base local.',
    );
  }

  const prisma = new PrismaService();
  try {
    await prisma.$connect();

    const [medications, catalog, formulationDetails] = await Promise.all([
      prisma.medicamento.findMany({
        where: { activo: true },
        select: {
          id: true,
          nombre: true,
          concentracion: true,
          formaFarmaceutica: true,
          viaAdministracion: true,
          catalogoIumId: true,
        },
      }),
      prisma.catalogoMedicamentosIUM.findMany({
        where: { activo: true },
        select: {
          id: true,
          principioActivo: true,
          concentracion: true,
          formaFarmaceutica: true,
          viaAdministracion: true,
        },
      }),
      prisma.detalleFormulacion.findMany({
        where: { medicamentoId: null, catalogoIumId: null },
        select: {
          id: true,
          medicamento: true,
          concentracion: true,
          formaFarmaceutica: true,
          viaAdministracion: true,
        },
      }),
    ]);

    const safeLinks = medications
      .filter((medication) => medication.catalogoIumId === null)
      .flatMap((medication) => {
      const candidates = catalog.filter((item) =>
        matchesPharmacologicalIdentity(medication, {
          nombre: item.principioActivo,
          concentracion: item.concentracion,
          formaFarmaceutica: item.formaFarmaceutica,
          viaAdministracion: item.viaAdministracion,
        }),
      );
        return candidates.length === 1
          ? [{ medicamentoId: medication.id, catalogoIumId: candidates[0].id }]
          : [];
      });

    const medicationCatalogById = new Map(
      safeLinks.map((link) => [link.medicamentoId, link.catalogoIumId]),
    );
    const safeDetailLinks = formulationDetails.flatMap((detail) => {
      const candidates = medications.filter((medication) =>
        matchesPharmacologicalIdentity(
          {
            nombre: detail.medicamento,
            concentracion: detail.concentracion,
            formaFarmaceutica: detail.formaFarmaceutica,
            viaAdministracion: detail.viaAdministracion,
          },
          medication,
        ),
      );
      if (candidates.length !== 1) return [];
      const medication = candidates[0];
      return [
        {
          detalleId: detail.id,
          medicamentoId: medication.id,
          catalogoIumId:
            medication.catalogoIumId ??
            medicationCatalogById.get(medication.id) ??
            null,
        },
      ];
    });

    const unlinkedMedicationCount = medications.filter(
      (medication) => medication.catalogoIumId === null,
    ).length;
    const unresolved = unlinkedMedicationCount - safeLinks.length;
    const unresolvedDetails = formulationDetails.length - safeDetailLinks.length;
    if (apply && (safeLinks.length || safeDetailLinks.length)) {
      await prisma.$transaction(
        [
          ...safeLinks.map((link) =>
            prisma.medicamento.updateMany({
              where: { id: link.medicamentoId, catalogoIumId: null },
              data: { catalogoIumId: link.catalogoIumId },
            }),
          ),
          ...safeDetailLinks.map((link) =>
            prisma.detalleFormulacion.updateMany({
              where: {
                id: link.detalleId,
                medicamentoId: null,
                catalogoIumId: null,
              },
              data: {
                medicamentoId: link.medicamentoId,
                catalogoIumId: link.catalogoIumId,
              },
            }),
          ),
        ],
      );
    }

    console.info(
      JSON.stringify({
        mode: apply ? 'APPLIED' : 'DRY_RUN',
        eligibleForSafeLink: safeLinks.length,
        unresolvedOrAmbiguous: unresolved,
        formulationDetailsEligibleForSafeLink: safeDetailLinks.length,
        formulationDetailsUnresolvedOrAmbiguous: unresolvedDetails,
      }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error
      ? error.message
      : 'No fue posible recuperar las asociaciones IUM.',
  );
  process.exitCode = 1;
});

import 'dotenv/config';
import ExcelJS from 'exceljs';
import { resolve } from 'node:path';

import { getDatabaseConfig } from '../config/database.config';
import {
  buildIumCatalogRecords,
  type IumSourceRow,
} from '../catalogs/ium-catalog.parser';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const expectedHeaders: Record<number, string> = {
  1: 'Tabla',
  2: 'Codigo',
  3: 'Nombre',
  5: 'Habilitado',
  9: 'Extra_I:IUMNivel_I',
  10: 'Extra_II:PrincipioActivo',
  11: 'Extra_III:CodigoPrincipioActivo',
  12: 'Extra_IV:FormaFarmaceutica',
  13: 'Extra_V:CodigoFormaFarmaceutica',
  21: 'Fecha_Actualizacion',
};

function getCellText(row: ExcelJS.Row, column: number) {
  return row.getCell(column).text.trim();
}

async function main() {
  const config = getDatabaseConfig();

  if (
    !['localhost', '127.0.0.1'].includes(config.host) ||
    config.database !== 'sistema007' ||
    config.port !== 3307
  ) {
    throw new Error(
      'La importación IUM solo está autorizada en la base local sistema007:3307.',
    );
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(
    resolve(process.cwd(), 'prisma/catalogos/ium.xlsx'),
  );

  const worksheet = workbook.getWorksheet('Table');
  if (!worksheet)
    throw new Error('No se encontró la hoja Table del archivo IUM.');

  for (const [column, expected] of Object.entries(expectedHeaders)) {
    const actual = getCellText(worksheet.getRow(1), Number(column));
    if (actual !== expected) {
      throw new Error(
        `Encabezado IUM inválido en columna ${column}: ${actual}.`,
      );
    }
  }

  const rows: IumSourceRow[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    rows.push({
      codigo: getCellText(row, 2),
      nombre: getCellText(row, 3),
      habilitado: getCellText(row, 5),
      iumNivelI: getCellText(row, 9),
      principioActivo: getCellText(row, 10),
      codigoPrincipioActivo: getCellText(row, 11),
      formaFarmaceutica: getCellText(row, 12),
      codigoFormaFarmaceutica: getCellText(row, 13),
      fechaActualizacion: getCellText(row, 21),
    });
  });

  if (rows.length !== 34643) {
    throw new Error(
      `Se esperaban 34643 registros IUM y se encontraron ${rows.length}.`,
    );
  }

  const catalog = buildIumCatalogRecords(rows);
  const activeRows = rows.filter(
    (row) => row.habilitado.trim().toUpperCase() === 'SI',
  );
  if (
    activeRows.length !== 34642 ||
    catalog.filter((record) => record.activo).length !== 5185
  ) {
    throw new Error('Los conteos oficiales del catálogo IUM no coinciden.');
  }

  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    const batchSize = 150;
    for (let offset = 0; offset < catalog.length; offset += batchSize) {
      await prisma.$transaction(
        catalog.slice(offset, offset + batchSize).map((record) => {
          const data = {
            ...record,
            inconsistenciasFuente:
              record.inconsistenciasFuente ?? Prisma.JsonNull,
          };

          return prisma.catalogoMedicamentosIUM.upsert({
            where: { codigoIumNivelI: record.codigoIumNivelI },
            create: data,
            update: data,
          });
        }),
        { timeout: 60000 },
      );
    }

    console.log({
      registrosFuente: rows.length,
      registrosActivosFuente: activeRows.length,
      codigosIumNivelI: catalog.length,
      catalogoPersistido: await prisma.catalogoMedicamentosIUM.count(),
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

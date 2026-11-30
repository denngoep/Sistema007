import 'dotenv/config';
import ExcelJS from 'exceljs';
import { resolve } from 'node:path';

import { PrismaService } from '../prisma/prisma.service';
import { getDatabaseConfig } from '../config/database.config';

async function main() {
  const config = getDatabaseConfig();

  // Protección para ejecutar inicialmente
  // la importación solo en la base de datos local.

  if (
    !['localhost', '127.0.0.1'].includes(config.host) ||
    config.database !== 'sistema007' ||
    config.port !== 3307
  ) {
    throw new Error(
      'La importación solo está autorizada en la base de datos local sistema007.',
    );
  }

  const filePath = resolve(process.cwd(), 'prisma/catalogos/cie10.xlsx');

  const workbook = new ExcelJS.Workbook();

  console.log('Leyendo catálogo oficial CIE-10...');

  await workbook.xlsx.readFile(filePath);

  const worksheet = workbook.getWorksheet('Table');

  if (!worksheet) {
    throw new Error('No se encontró la hoja Table en el archivo Excel.');
  }

  // VALIDAR ENCABEZADOS

  const expectedHeaders: Record<number, string> = {
    2: 'Codigo',
    3: 'Nombre',
    4: 'Descripcion',
    5: 'Habilitado',
    9: 'Extra_I:AplicaASexo',
    10: 'Extra_II:EdadMinima',
    11: 'Extra_III:EdadMaxima',
  };

  for (const [column, expected] of Object.entries(expectedHeaders)) {
    const actual = worksheet.getRow(1).getCell(Number(column)).text.trim();

    if (actual !== expected) {
      throw new Error(
        `Encabezado incorrecto: ${actual}. Se esperaba ${expected}.`,
      );
    }
  }

  // PREPARAR REGISTROS

  const records: {
    codigo: string;
    nombre: string;
    descripcion: string | null;
    activo: boolean;
    aplicaSexo: string | null;
    edadMinima: string | null;
    edadMaxima: string | null;
    fuente: string;
  }[] = [];

  const codes = new Set<string>();

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;

    const codigo = row.getCell(2).text.trim();
    const nombre = row.getCell(3).text.trim();

    const descripcion = row.getCell(4).text.trim() || null;

    const estado = row.getCell(5).text.trim().toUpperCase();

    const aplicaSexo = row.getCell(9).text.trim() || null;

    const edadMinima = row.getCell(10).text.trim() || null;

    const edadMaxima = row.getCell(11).text.trim() || null;

    if (!codigo || !nombre) {
      throw new Error(`Registro incompleto en la fila ${rowNumber}.`);
    }

    if (codes.has(codigo.toUpperCase())) {
      throw new Error(`Código duplicado: ${codigo}.`);
    }

    if (!['SI', 'NO'].includes(estado)) {
      throw new Error(`Estado inválido en la fila ${rowNumber}.`);
    }

    if (
      codigo.length > 10 ||
      nombre.length > 500 ||
      (aplicaSexo?.length ?? 0) > 10 ||
      (edadMinima?.length ?? 0) > 20 ||
      (edadMaxima?.length ?? 0) > 20
    ) {
      throw new Error(`Longitud inválida en la fila ${rowNumber}.`);
    }

    codes.add(codigo.toUpperCase());

    records.push({
      codigo,
      nombre,
      descripcion,
      activo: estado === 'SI',
      aplicaSexo,
      edadMinima,
      edadMaxima,
      fuente: 'SISPRO',
    });
  });

  if (records.length !== 12634) {
    throw new Error(
      `Se esperaban 12634 registros y se encontraron ${records.length}.`,
    );
  }

  console.log(`Registros validados: ${records.length}`);

  const prisma = new PrismaService();

  try {
    await prisma.$connect();

    console.log(`Base de datos: ${config.database}`);

    const before = await prisma.catalogoCie10.count();

    console.log(`Registros antes de importar: ${before}`);

    // IMPORTAR POR LOTES

    const batchSize = 200;

    for (let offset = 0; offset < records.length; offset += batchSize) {
      const batch = records.slice(offset, offset + batchSize);

      await prisma.$transaction(
        batch.map((record) =>
          prisma.catalogoCie10.upsert({
            where: {
              codigo: record.codigo,
            },
            create: record,
            update: {
              nombre: record.nombre,
              descripcion: record.descripcion,
              activo: record.activo,
              aplicaSexo: record.aplicaSexo,
              edadMinima: record.edadMinima,
              edadMaxima: record.edadMaxima,
              fuente: record.fuente,
            },
          }),
        ),
        {
          timeout: 60000,
        },
      );

      console.log(
        `Procesados: ${Math.min(
          offset + batchSize,
          records.length,
        )}/${records.length}`,
      );
    }

    // VERIFICACIÓN FINAL

    const total = await prisma.catalogoCie10.count();

    const activos = await prisma.catalogoCie10.count({
      where: {
        activo: true,
      },
    });

    const inactivos = await prisma.catalogoCie10.count({
      where: {
        activo: false,
      },
    });

    console.log('\nIMPORTACIÓN FINALIZADA');

    console.log({
      registrosProcesados: records.length,
      totalCatalogo: total,
      diagnosticosActivos: activos,
      diagnosticosInactivos: inactivos,
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Error durante la importación:',
    error instanceof Error ? error.message : error,
  );

  process.exitCode = 1;
});

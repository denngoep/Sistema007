import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const navy = rgb(6 / 255, 43 / 255, 85 / 255);
const turquoise = rgb(0 / 255, 174 / 255, 188 / 255);
const ink = rgb(23 / 255, 50 / 255, 77 / 255);
const muted = rgb(91 / 255, 112 / 255, 128 / 255);

export type TechnicalReceiptPdf = {
  numeroActa: string;
  version: number;
  proveedor?: string | null;
  factura?: string | null;
  fechaRecepcion: string;
  sede?: string | null;
  bodega?: string | null;
  responsable: string;
  estado: string;
  observaciones?: string | null;
  productos: Array<{
    codigo?: string | null;
    descripcion: string;
    lote: string;
    vencimiento: string;
    cantidad: number;
    invima?: string | null;
    resultado: string;
    temperatura?: number | null;
    humedad?: number | null;
    observaciones?: string | null;
  }>;
};

export async function createInventoryReceiptPdf(
  data: TechnicalReceiptPdf,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo: Awaited<ReturnType<PDFDocument['embedPng']>> | undefined;
  const logoPath = [
    join(
      process.cwd(),
      'src',
      'dispensations',
      'assets',
      'logo-sistema007.png',
    ),
    join(
      process.cwd(),
      'dist',
      'dispensations',
      'assets',
      'logo-sistema007.png',
    ),
  ].find(existsSync);
  if (logoPath) logo = await pdf.embedPng(readFileSync(logoPath));
  let page!: ReturnType<PDFDocument['addPage']>;
  let y = 0;
  let number = 0;
  const addPage = () => {
    page = pdf.addPage([595.28, 841.89]);
    number++;
    y = 590;
    page.drawRectangle({
      x: 0,
      y: 835,
      width: 595.28,
      height: 6,
      color: turquoise,
    });
    page.drawRectangle({ x: 42, y: 690, width: 511, height: 88, color: navy });
    if (logo) page.drawImage(logo, { x: 58, y: 707, width: 54, height: 54 });
    page.drawText('SISTEMA 007', {
      x: 126,
      y: 745,
      size: 11,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText('ACTA DE RECEPCIÓN TÉCNICA', {
      x: 126,
      y: 720,
      size: 15,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      `${data.numeroActa} · Versión ${data.version} · Página ${number}`,
      { x: 328, y: 745, size: 8, font: regular, color: rgb(1, 1, 1) },
    );
    if (number === 1) {
      const info = [
        `Proveedor: ${data.proveedor ?? 'No registrado'}`,
        `Factura: ${data.factura ?? 'No registrada'}`,
        `Recepción: ${data.fechaRecepcion}`,
        `Sede / bodega: ${[data.sede, data.bodega].filter(Boolean).join(' / ') || 'No registrada'}`,
        `Responsable: ${data.responsable}`,
        `Estado: ${data.estado}`,
      ];
      info.forEach((line, i) =>
        page.drawText(line, {
          x: 42 + (i % 2) * 258,
          y: 670 - Math.floor(i / 2) * 15,
          size: 8.5,
          font: regular,
          color: ink,
        }),
      );
    }
    page.drawRectangle({
      x: 42,
      y: 610,
      width: 511,
      height: 17,
      color: turquoise,
    });
    [
      ['CÓDIGO', 47],
      ['PRODUCTO', 100],
      ['LOTE', 220],
      ['VENCE', 278],
      ['CANT.', 340],
      ['INVIMA', 385],
      ['RESULTADO', 445],
    ].forEach(([t, x]) =>
      page.drawText(String(t), {
        x: Number(x),
        y: 616,
        size: 7,
        font: bold,
        color: rgb(1, 1, 1),
      }),
    );
  };
  addPage();
  for (const item of data.productos) {
    if (y < 118) addPage();
    const extra =
      item.temperatura != null || item.humedad != null || item.observaciones
        ? 15
        : 0;
    page.drawRectangle({
      x: 42,
      y: y - 14 - extra,
      width: 511,
      height: 18 + extra,
      color: rgb(244 / 255, 247 / 255, 250 / 255),
    });
    const cells: [string, number][] = [
      [item.codigo ?? '—', 47],
      [item.descripcion, 100],
      [item.lote, 220],
      [item.vencimiento, 278],
      [String(item.cantidad), 340],
      [item.invima ?? '—', 385],
      [item.resultado, 445],
    ];
    cells.forEach(([text, x]) =>
      page.drawText(text.slice(0, 20), {
        x,
        y: y - 2,
        size: 7,
        font: regular,
        color: ink,
      }),
    );
    if (extra)
      page.drawText(
        `T: ${item.temperatura ?? '—'} °C · H: ${item.humedad ?? '—'} % · ${item.observaciones ?? ''}`.slice(
          0,
          105,
        ),
        { x: 47, y: y - 14, size: 6.5, font: regular, color: muted },
      );
    y -= 20 + extra;
  }
  if (data.observaciones)
    page.drawText(`Observaciones: ${data.observaciones}`.slice(0, 120), {
      x: 42,
      y: y - 12,
      size: 8,
      font: regular,
      color: ink,
    });
  page.drawLine({
    start: { x: 42, y: 62 },
    end: { x: 240, y: 62 },
    thickness: 0.6,
    color: turquoise,
  });
  page.drawLine({
    start: { x: 355, y: 62 },
    end: { x: 553, y: 62 },
    thickness: 0.6,
    color: turquoise,
  });
  page.drawText('Elaboró / responsable', {
    x: 88,
    y: 48,
    size: 8,
    font: regular,
    color: muted,
  });
  page.drawText('Recibió / verificó', {
    x: 416,
    y: 48,
    size: 8,
    font: regular,
    color: muted,
  });
  return Buffer.from(await pdf.save());
}

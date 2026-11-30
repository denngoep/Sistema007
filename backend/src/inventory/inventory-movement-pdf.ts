import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const navy = rgb(6 / 255, 43 / 255, 85 / 255);
const turquoise = rgb(0 / 255, 174 / 255, 188 / 255);
const ink = rgb(23 / 255, 50 / 255, 77 / 255);
const muted = rgb(101 / 255, 123 / 255, 138 / 255);

export type InventoryMovementReceiptSnapshot = {
  numero: string;
  tipo: string;
  fecha: string;
  sedeOrigen?: string | null;
  bodegaOrigen?: string | null;
  sedeDestino?: string | null;
  bodegaDestino?: string | null;
  producto: string;
  codigoInterno: string | number;
  lote: string;
  vencimiento: string;
  cantidad: number;
  responsable: string;
  motivo?: string | null;
  referencia?: string | null;
};

function label(type: string) {
  return (
    (
      {
        INGRESO: 'Ingreso por recepción',
        TRASLADO: 'Traslado entre bodegas',
        AJUSTE_ENTRADA: 'Ajuste de entrada',
        AJUSTE_SALIDA: 'Ajuste de salida',
        DEVOLUCION_PROVEEDOR: 'Devolución a proveedor',
      } as Record<string, string>
    )[type] ?? type
  );
}

function wrap(value: string, max = 86) {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else current = next;
  }
  if (current) lines.push(current);
  return lines;
}

function systemLogoBytes() {
  const candidates = [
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
  ];
  const file = candidates.find((candidate) => existsSync(candidate));
  return file ? readFileSync(file) : undefined;
}

export async function createInventoryMovementPdf(
  snapshot: InventoryMovementReceiptSnapshot,
): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBytes = systemLogoBytes();
  const logo = logoBytes ? await pdf.embedPng(logoBytes) : undefined;
  const margin = 42;
  const width = 511;
  let y = 775;

  page.drawRectangle({
    x: 0,
    y: 835,
    width: 595.28,
    height: 6,
    color: turquoise,
  });
  page.drawRectangle({ x: margin, y: 694, width, height: 78, color: navy });
  if (logo)
    page.drawImage(logo, { x: margin + 18, y: 708, width: 46, height: 46 });
  page.drawText('SISTEMA 007', {
    x: margin + (logo ? 76 : 18),
    y: 745,
    size: 11,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText('COMPROBANTE DE MOVIMIENTO DE INVENTARIO', {
    x: margin + (logo ? 76 : 18),
    y: 720,
    size: 15,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`N.º ${snapshot.numero}`, {
    x: 420,
    y: 745,
    size: 9,
    font: regular,
    color: rgb(1, 1, 1),
  });
  y = 665;
  const line = (title: string, value?: string | number | null) => {
    if (value === undefined || value === null || value === '') return;
    page.drawText(title, { x: margin, y, size: 8, font: bold, color: muted });
    const values = wrap(String(value));
    values.forEach((row, index) =>
      page.drawText(row, {
        x: 160,
        y: y - index * 14,
        size: 9.5,
        font: regular,
        color: ink,
      }),
    );
    y -= Math.max(22, values.length * 14 + 8);
  };
  line('TIPO', label(snapshot.tipo));
  line('FECHA Y HORA', snapshot.fecha);
  line(
    'SEDE / BODEGA ORIGEN',
    [snapshot.sedeOrigen, snapshot.bodegaOrigen].filter(Boolean).join(' — '),
  );
  line(
    'SEDE / BODEGA DESTINO',
    [snapshot.sedeDestino, snapshot.bodegaDestino].filter(Boolean).join(' — '),
  );
  page.drawRectangle({
    x: margin,
    y: y - 104,
    width,
    height: 96,
    color: rgb(244 / 255, 247 / 255, 250 / 255),
  });
  y -= 25;
  line('PRODUCTO', snapshot.producto);
  line('CÓDIGO / LOTE', `${snapshot.codigoInterno} / ${snapshot.lote}`);
  line(
    'VENCIMIENTO / CANTIDAD',
    `${snapshot.vencimiento} / ${snapshot.cantidad}`,
  );
  line('RESPONSABLE', snapshot.responsable);
  line('MOTIVO', snapshot.motivo);
  line('REFERENCIA', snapshot.referencia);
  page.drawLine({
    start: { x: margin, y: 86 },
    end: { x: margin + width, y: 86 },
    thickness: 0.6,
    color: turquoise,
  });
  page.drawText(
    'Documento generado y almacenado de forma privada por Sistema 007.',
    { x: margin, y: 66, size: 8, font: regular, color: muted },
  );
  return Buffer.from(await pdf.save());
}

/** Un solo archivo, paginado por lote, para una operación con varios movimientos. */
export async function createInventoryOperationPdf(
  snapshots: InventoryMovementReceiptSnapshot[],
): Promise<Buffer> {
  if (!snapshots.length)
    throw new Error('La operación no tiene movimientos para documentar');
  if (snapshots.length === 1) return createInventoryMovementPdf(snapshots[0]);
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBytes = systemLogoBytes();
  const logo = logoBytes ? await pdf.embedPng(logoBytes) : undefined;
  const totalEntrada = snapshots
    .filter((item) => item.tipo === 'AJUSTE_ENTRADA')
    .reduce((sum, item) => sum + item.cantidad, 0);
  const totalSalida = snapshots
    .filter((item) => item.tipo === 'AJUSTE_SALIDA')
    .reduce((sum, item) => sum + item.cantidad, 0);
  let pageNumber = 0;
  let page!: ReturnType<PDFDocument['addPage']>;
  let y = 0;
  const addPage = () => {
    page = pdf.addPage([595.28, 841.89]);
    pageNumber += 1;
    y = 760;
    page.drawRectangle({
      x: 0,
      y: 835,
      width: 595.28,
      height: 6,
      color: turquoise,
    });
    page.drawRectangle({ x: 42, y: 694, width: 511, height: 68, color: navy });
    if (logo) page.drawImage(logo, { x: 58, y: 706, width: 40, height: 40 });
    page.drawText('SISTEMA 007', {
      x: logo ? 108 : 58,
      y: 738,
      size: 11,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText('COMPROBANTE DE MOVIMIENTO DE INVENTARIO', {
      x: logo ? 108 : 58,
      y: 716,
      size: 13,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText(`N.º ${snapshots[0].numero}  ·  Página ${pageNumber}`, {
      x: 393,
      y: 738,
      size: 8,
      font: regular,
      color: rgb(1, 1, 1),
    });
    page.drawText(`${label(snapshots[0].tipo)} · ${snapshots[0].fecha}`, {
      x: 42,
      y: 675,
      size: 9,
      font: regular,
      color: ink,
    });
    page.drawText(`Responsable: ${snapshots[0].responsable}`, {
      x: 42,
      y: 660,
      size: 9,
      font: regular,
      color: ink,
    });
    page.drawText(
      [snapshots[0].bodegaOrigen, snapshots[0].bodegaDestino]
        .filter(Boolean)
        .join(' → ') || 'Bodega no aplica',
      { x: 42, y: 645, size: 9, font: regular, color: ink },
    );
    page.drawRectangle({
      x: 42,
      y: 615,
      width: 511,
      height: 18,
      color: turquoise,
    });
    [
      ['CÓDIGO', 47],
      ['PRODUCTO', 105],
      ['LOTE', 265],
      ['VENCIMIENTO', 330],
      ['CANT.', 425],
      ['TIPO', 475],
    ].forEach(([text, x]) =>
      page.drawText(String(text), {
        x: Number(x),
        y: 621,
        size: 7.5,
        font: bold,
        color: rgb(1, 1, 1),
      }),
    );
    y = 604;
  };
  addPage();
  for (const item of snapshots) {
    if (y < 95) addPage();
    page.drawRectangle({
      x: 42,
      y: y - 13,
      width: 511,
      height: 17,
      color:
        pageNumber % 2 ? rgb(244 / 255, 247 / 255, 250 / 255) : rgb(1, 1, 1),
    });
    const cells = [
      [String(item.codigoInterno), 47],
      [item.producto, 105],
      [item.lote, 265],
      [item.vencimiento, 330],
      [String(item.cantidad), 425],
      [label(item.tipo), 475],
    ] as const;
    cells.forEach(([text, x]) =>
      page.drawText(String(text).slice(0, 28), {
        x,
        y: y - 2,
        size: 7.2,
        font: regular,
        color: ink,
      }),
    );
    y -= 18;
  }
  page.drawText(
    `Total unidades: ${snapshots.reduce((sum, item) => sum + item.cantidad, 0)}${totalEntrada || totalSalida ? ` · Entradas: ${totalEntrada} · Salidas: ${totalSalida}` : ''}`,
    { x: 42, y: y - 12, size: 9, font: bold, color: ink },
  );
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
  page.drawText('Responsable de la operación', {
    x: 76,
    y: 48,
    size: 8,
    font: regular,
    color: muted,
  });
  page.drawText('Recibe / verifica', {
    x: 416,
    y: 48,
    size: 8,
    font: regular,
    color: muted,
  });
  return Buffer.from(await pdf.save());
}

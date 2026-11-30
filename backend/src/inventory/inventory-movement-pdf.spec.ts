import { PDFDocument } from 'pdf-lib';
import {
  createInventoryMovementPdf,
  createInventoryOperationPdf,
} from './inventory-movement-pdf';

describe('createInventoryMovementPdf', () => {
  it('genera un PDF institucional legible para un movimiento no dispensado', async () => {
    const bytes = await createInventoryMovementPdf({
      numero: 'MOV-00000001',
      tipo: 'AJUSTE_SALIDA',
      fecha: '23 de noviembre de 2026, 10:00',
      sedeOrigen: 'Sede principal',
      bodegaOrigen: 'Bodega central',
      producto: 'Metformina 500 mg tableta',
      codigoInterno: 1001,
      lote: 'L-100',
      vencimiento: '31 de diciembre de 2027',
      cantidad: 3,
      responsable: 'Profesional de farmacia',
      motivo: 'Diferencia de conteo físico',
    });

    const document = await PDFDocument.load(bytes);
    expect(document.getPageCount()).toBe(1);
    expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });
});

it('consolida varios lotes en un único PDF paginado', async () => {
  const base = {
    numero: 'TR-001',
    tipo: 'TRASLADO',
    fecha: '23 de noviembre de 2026, 10:00',
    codigoInterno: 1,
    vencimiento: '31 de diciembre de 2027',
    cantidad: 2,
    responsable: 'Farmacia',
  };
  const bytes = await createInventoryOperationPdf([
    { ...base, producto: 'Producto A', lote: 'A' },
    { ...base, producto: 'Producto B', lote: 'B' },
  ]);
  expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
});

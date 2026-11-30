import { PDFDocument } from 'pdf-lib';
import { createInventoryReceiptPdf } from './inventory-receipt-pdf';
describe('createInventoryReceiptPdf', () => {
  it('genera un acta técnica multiproducto', async () => {
    const bytes = await createInventoryReceiptPdf({
      numeroActa: 'ACT-1',
      version: 1,
      fechaRecepcion: '28/11/2026',
      responsable: 'Farmacia',
      estado: 'APROBADA',
      productos: [
        {
          descripcion: 'Producto',
          lote: 'L1',
          vencimiento: '2027',
          cantidad: 2,
          resultado: 'CONFORME',
        },
      ],
    });
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

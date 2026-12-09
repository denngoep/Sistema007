import { BadRequestException } from '@nestjs/common';

jest.mock('../generated/prisma/client', () => ({
  PrismaClient: class PrismaClient {},
  TipoProductoInventario: {},
  TipoBodega: {},
  ResultadoVerificacionIngreso: {},
}));

import { InventoryService } from './inventory.service';

describe('InventoryService alerts', () => {
  const repository = {
    findStockMinimumConfigurations: jest.fn(),
    findOperationalExpirationBatches: jest.fn(),
    findProductById: jest.fn(),
    findWarehouseById: jest.fn(),
    upsertStockMinimum: jest.fn(),
  };

  const service = new InventoryService(
    repository as never,
    {} as never,
    {} as never,
    {} as never,
  );

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
    jest.clearAllMocks();
  });

  afterEach(() => jest.useRealTimers());

  it('clasifica bajo stock, agotados y los rangos de vencimiento sin contar existencias no aptas', async () => {
    repository.findStockMinimumConfigurations.mockResolvedValue([
      {
        id: 1,
        stockMinimo: 10,
        bodegaId: 1,
        productoInventario: {
          id: 11,
          codigoInterno: 101,
          descripcion: 'Medicamento con bajo stock',
          lotes: [
            { id: 1, existencias: [{ bodegaId: 1, cantidad: 8 }] },
            { id: 2, existencias: [{ bodegaId: 2, cantidad: 90 }] },
          ],
        },
        bodega: { id: 1, nombre: 'Principal', sede: { id: 1, nombre: 'Sede' } },
      },
      {
        id: 2,
        stockMinimo: 5,
        bodegaId: 1,
        productoInventario: {
          id: 12,
          codigoInterno: 102,
          descripcion: 'Medicamento agotado',
          lotes: [],
        },
        bodega: { id: 1, nombre: 'Principal', sede: { id: 1, nombre: 'Sede' } },
      },
    ]);
    repository.findOperationalExpirationBatches.mockResolvedValue([
      {
        id: 21,
        numeroLote: 'VENC-01',
        fechaVencimiento: new Date('2026-12-07T00:00:00.000Z'),
        productoInventario: {
          id: 11,
          codigoInterno: 101,
          descripcion: 'Vencido',
        },
        existencias: [
          {
            cantidad: 2,
            bodega: {
              id: 1,
              nombre: 'Principal',
              sede: { id: 1, nombre: 'Sede' },
            },
          },
        ],
      },
      {
        id: 22,
        numeroLote: '30-01',
        fechaVencimiento: new Date('2026-12-20T00:00:00.000Z'),
        productoInventario: {
          id: 12,
          codigoInterno: 102,
          descripcion: '30 días',
        },
        existencias: [
          {
            cantidad: 2,
            bodega: {
              id: 1,
              nombre: 'Principal',
              sede: { id: 1, nombre: 'Sede' },
            },
          },
        ],
      },
      {
        id: 23,
        numeroLote: '60-01',
        fechaVencimiento: new Date('2027-01-20T00:00:00.000Z'),
        productoInventario: {
          id: 13,
          codigoInterno: 103,
          descripcion: '60 días',
        },
        existencias: [
          {
            cantidad: 2,
            bodega: {
              id: 1,
              nombre: 'Principal',
              sede: { id: 1, nombre: 'Sede' },
            },
          },
        ],
      },
      {
        id: 24,
        numeroLote: '90-01',
        fechaVencimiento: new Date('2027-02-20T00:00:00.000Z'),
        productoInventario: {
          id: 14,
          codigoInterno: 104,
          descripcion: '90 días',
        },
        existencias: [
          {
            cantidad: 2,
            bodega: {
              id: 1,
              nombre: 'Principal',
              sede: { id: 1, nombre: 'Sede' },
            },
          },
        ],
      },
    ]);

    const result = await service.getInventoryAlerts();

    expect(result.resumen).toMatchObject({
      bajoStock: 1,
      agotados: 1,
      vencidos: 1,
      proximos30: 1,
      proximos60: 1,
      proximos90: 1,
      proximosAVencer: 3,
    });
    expect(result.bajoStock[0]).toMatchObject({
      stockApto: 8,
      stockMinimo: 10,
    });
    expect(result.agotados[0]).toMatchObject({ stockApto: 0 });
  });

  it('solo permite configurar umbrales en bodegas activas dispensables', async () => {
    repository.findProductById.mockResolvedValue({ id: 11, estado: 'ACTIVO' });
    repository.findWarehouseById.mockResolvedValue({
      id: 2,
      activa: true,
      permiteDispensacion: false,
      tipo: 'NO_CONFORMES',
      sede: { activa: true },
    });

    await expect(
      service.configureStockMinimum(
        { productoInventarioId: 11, bodegaId: 2, stockMinimo: 5 },
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.upsertStockMinimum).not.toHaveBeenCalled();
  });
});

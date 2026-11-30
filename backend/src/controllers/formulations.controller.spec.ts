import { FormulationsController } from './formulations.controller';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('FormulationsController medication catalog', () => {
  const request = { user: { sub: 7 } } as never;

  function makeController(options?: { iumError?: { code: string } }) {
    const prisma = {
      usuario: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ activo: true, rol: 'MEDICO' }),
      },
      medicamento: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 3,
            nombre: 'Medicamento interno',
            concentracion: '500 mg',
            formaFarmaceutica: 'TABLETA',
            viaAdministracion: 'ORAL',
          },
        ]),
      },
      catalogoMedicamentosIUM: {
        findMany: jest.fn().mockImplementation(() => {
          if (options?.iumError) {
            const error = Object.assign(
              new Error('Error simulado del catálogo IUM'),
              { code: options.iumError.code },
            );

            return Promise.reject(error);
          }

          return Promise.resolve([
            {
              id: 9,
              codigoIumNivelI: '1A101644',
              principioActivo: 'AMLODIPINO',
              concentracion: '10 mg/1 U',
              formaFarmaceutica: 'TABLETAS',
              viaAdministracion: 'ORAL',
              presentacionFuente: 'AMLODIPINO 10mg/1 U TABLETAS ORAL',
            },
          ]);
        }),
      },
    };

    return {
      prisma,
      controller: new FormulationsController({} as never, prisma as never),
    };
  }

  it('combina catálogo interno e IUM sin reemplazar medicamentos internos', async () => {
    const { controller } = makeController();

    const response = await controller.searchMedications(request, 'amlo');

    expect(response.medicamentos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ origen: 'INTERNO', id: 3 }),
        expect.objectContaining({
          origen: 'IUM_SISPRO',
          codigoIumNivelI: '1A101644',
          nombre: 'AMLODIPINO',
        }),
      ]),
    );
  });

  it('mantiene operativo el catálogo interno si la migración IUM aún no existe', async () => {
    const { controller } = makeController({ iumError: { code: 'P2021' } });

    const response = await controller.searchMedications(request, 'interno');

    expect(response.medicamentos).toEqual([
      expect.objectContaining({ origen: 'INTERNO', id: 3 }),
    ]);
  });
});

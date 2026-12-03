jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { DispensationsRepository } from '../repositories/dispensations.repository';

const medication = {
  id: 17,
  nombre: 'Losartan',
  concentracion: '50 mg',
  formaFarmaceutica: 'Tableta',
  viaAdministracion: 'ORAL',
  catalogoIumId: 44,
};

function repositoryWith(
  options: {
    byId?: typeof medication | null;
    linked?: typeof medication[];
    historical?: typeof medication[];
  } = {},
) {
  const prisma = {
    medicamento: {
      findFirst: jest.fn().mockResolvedValue(options.byId ?? null),
      findMany: jest
        .fn()
        .mockImplementation(({ where }: { where: { catalogoIumId?: number } }) =>
          Promise.resolve(
            where.catalogoIumId
              ? (options.linked ?? [])
              : (options.historical ?? []),
          ),
        ),
    },
  };

  return new DispensationsRepository(prisma as never);
}

describe('DispensationsRepository - resolución farmacológica', () => {
  const legacyDetail = {
    medicamento: 'LOSARTÁN',
    concentracion: '50mg/1 U',
    formaFarmaceutica: 'TABLETAS DE LIBERACIÓN NO MODIFICADA',
    viaAdministracion: 'ORAL',
  };

  it('resuelve una formulación IUM al medicamento inventariable asociado', async () => {
    const repository = repositoryWith({ linked: [medication] });

    await expect(
      repository.resolveClinicalMedication({ ...legacyDetail, catalogoIumId: 44 }),
    ).resolves.toEqual({ estado: 'RESUELTO', medicamento: medication });
  });

  it('recupera una formulación histórica solo cuando hay una coincidencia exacta única', async () => {
    const repository = repositoryWith({ historical: [medication] });

    await expect(
      repository.resolveClinicalMedication(legacyDetail),
    ).resolves.toEqual({ estado: 'RESUELTO', medicamento: medication });
  });

  it('bloquea asociaciones históricas ambiguas o incompatibles', async () => {
    const ambiguousRepository = repositoryWith({
      historical: [medication, { ...medication, id: 18 }],
    });
    await expect(
      ambiguousRepository.resolveClinicalMedication(legacyDetail),
    ).resolves.toEqual({ estado: 'AMBIGUO' });

    const incompatibleRepository = repositoryWith({
      historical: [{ ...medication, concentracion: '100 mg' }],
    });
    await expect(
      incompatibleRepository.resolveClinicalMedication(legacyDetail),
    ).resolves.toEqual({ estado: 'SIN_ASOCIACION' });
  });

  it('no degrada un identificador interno persistido a otra coincidencia', async () => {
    const repository = repositoryWith({
      byId: { ...medication, concentracion: '100 mg' },
      historical: [medication],
    });

    await expect(
      repository.resolveClinicalMedication({ ...legacyDetail, medicamentoId: 17 }),
    ).resolves.toEqual({ estado: 'SIN_ASOCIACION' });
  });
});

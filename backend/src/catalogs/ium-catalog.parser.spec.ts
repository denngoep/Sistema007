import { buildIumCatalogRecords } from './ium-catalog.parser';

describe('buildIumCatalogRecords', () => {
  const base = {
    habilitado: 'SI',
    principioActivo: 'AMLODIPINO',
    codigoPrincipioActivo: '5729',
    formaFarmaceutica: 'TABLETAS',
    codigoFormaFarmaceutica: 'COLFF001',
    fechaActualizacion: '2026-05-22 03:43:56 PM',
  };

  it('consolida presentaciones comerciales sin inventar datos clínicos', () => {
    const records = buildIumCatalogRecords([
      {
        ...base,
        codigo: 'A',
        iumNivelI: '1A101644',
        nombre: 'AMLODIPINO 10 mg/1 U TABLETAS ORAL (MARCA A) CAJA X 10',
      },
      {
        ...base,
        codigo: 'B',
        iumNivelI: '1A101644',
        nombre: 'AMLODIPINO 10mg/1 U TABLETAS ORAL (MARCA B) CAJA X 30',
      },
    ]);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      codigoIumNivelI: '1A101644',
      principioActivo: 'AMLODIPINO',
      formaFarmaceutica: 'TABLETAS',
      concentracion: '10 mg/1 U',
      viaAdministracion: 'ORAL',
      registrosFuente: 2,
      registrosActivosFuente: 2,
    });
  });

  it('marca inconsistencias en lugar de escoger datos ambiguos', () => {
    const records = buildIumCatalogRecords([
      { ...base, codigo: 'A', iumNivelI: 'X', nombre: 'A 5 MG TABLETAS ORAL' },
      {
        ...base,
        codigo: 'B',
        iumNivelI: 'X',
        nombre: 'A 10 MG TABLETAS TOPICA',
      },
    ]);

    expect(records[0].concentracion).toBeNull();
    expect(records[0].viaAdministracion).toBeNull();
    expect(records[0].inconsistenciasFuente).toMatchObject({
      concentracion: ['5 MG', '10 MG'],
      viaAdministracion: ['ORAL', 'TOPICA'],
    });
  });
});

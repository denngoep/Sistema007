import {
  matchesPharmacologicalIdentity,
  normalizeConcentration,
  normalizePharmaceuticalForm,
} from './pharmacological-identity';

describe('identidad farmacológica', () => {
  const losartanIum = {
    nombre: 'LOSARTÁN',
    concentracion: '50 mg/1 U',
    formaFarmaceutica: 'TABLETAS DE LIBERACION NO MODIFICADA',
    viaAdministracion: 'ORAL',
  };

  it('acepta la misma dosis unitaria sólida sin depender de marca o laboratorio', () => {
    expect(
      matchesPharmacologicalIdentity(losartanIum, {
        nombre: 'Losartan',
        concentracion: '50 mg',
        formaFarmaceutica: 'Tableta',
        viaAdministracion: 'oral',
      }),
    ).toBe(true);
  });

  it('rechaza concentraciones, formas o vías farmacológicas incompatibles', () => {
    expect(
      matchesPharmacologicalIdentity(losartanIum, {
        ...losartanIum,
        concentracion: '100 mg',
      }),
    ).toBe(false);

    expect(
      matchesPharmacologicalIdentity(losartanIum, {
        ...losartanIum,
        formaFarmaceutica: 'Tabletas de liberación modificada',
      }),
    ).toBe(false);

    expect(
      matchesPharmacologicalIdentity(losartanIum, {
        ...losartanIum,
        viaAdministracion: 'SUBLINGUAL',
      }),
    ).toBe(false);
  });

  it('no deduce equivalencias de concentraciones líquidas o incompletas', () => {
    expect(normalizeConcentration('10 mg/ml', 'Solución oral')).toBe(
      '10MG/ML',
    );
    expect(normalizeConcentration('10 mg', 'Solución oral')).toBe('10MG');
    expect(
      matchesPharmacologicalIdentity(
        {
          nombre: 'Medicamento de prueba',
          concentracion: '10 mg/ml',
          formaFarmaceutica: 'Solución oral',
        },
        {
          nombre: 'Medicamento de prueba',
          concentracion: '10 mg',
          formaFarmaceutica: 'Solución oral',
        },
      ),
    ).toBe(false);
  });

  it('normaliza únicamente la declaración oficial de liberación no modificada', () => {
    expect(
      normalizePharmaceuticalForm(
        'TABLETAS DE LIBERACIÓN NO MODIFICADA',
      ),
    ).toBe('TABLETA');
    expect(
      normalizePharmaceuticalForm('TABLETAS DE LIBERACIÓN MODIFICADA'),
    ).toBe('TABLETAS DE LIBERACION MODIFICADA');
  });
});

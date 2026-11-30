export type IumSourceRow = {
  codigo: string;
  nombre: string;
  habilitado: string;
  iumNivelI: string;
  principioActivo: string;
  codigoPrincipioActivo: string;
  formaFarmaceutica: string;
  codigoFormaFarmaceutica: string;
  fechaActualizacion: string;
};

export type IumCatalogRecord = {
  codigoIumNivelI: string;
  principioActivo: string | null;
  codigoPrincipioActivo: string | null;
  concentracion: string | null;
  formaFarmaceutica: string | null;
  codigoFormaFarmaceutica: string | null;
  viaAdministracion: string | null;
  presentacionFuente: string | null;
  activo: boolean;
  registrosFuente: number;
  registrosActivosFuente: number;
  inconsistenciasFuente: Record<string, string[]> | null;
  fechaActualizacionFuente: string | null;
  fuente: 'SISPRO';
};

const normalize = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('es-CO');

const normalizeComparable = (value: string) =>
  normalize(value).replace(/[\s/]/g, '');

const uniqueValues = (values: string[]) => [
  ...new Set(values.map((value) => value.trim()).filter(Boolean)),
];

/**
 * Obtiene una concentración únicamente cuando la presentación oficial la
 * declara de forma explícita. No intenta convertir unidades ni deducir datos.
 */
function extractOfficialConcentration(nombre: string): string | null {
  const match = nombre.match(
    /\b\d+(?:[.,]\d+)?\s*(?:MG|MCG|UG|G|UI|IU|U|%)(?:\s*\/\s*\d+(?:[.,]\d+)?\s*(?:ML|U|DOSIS|G))?\b/i,
  );

  return match ? match[0].replace(/\s+/g, ' ').trim() : null;
}

/**
 * La vía se conserva solo si aparece literalmente en todas las presentaciones
 * activas del IUM nivel I. El vocabulario corresponde a términos del nombre
 * oficial, sin inferir una vía a partir de la forma farmacéutica.
 */
function extractOfficialRoute(nombre: string): string | null {
  const match = nombre.match(
    /\b(ORAL|PARENTERAL|INTRAVENOSA|INTRAMUSCULAR|SUBCUTANEA|SUBCUTÁNEA|TOPICA|TÓPICA|OFTALMICA|OFTÁLMICA|OTICA|ÓTICA|NASAL|INHALATORIA|VAGINAL|RECTAL|CUTANEA|CUTÁNEA)\b/i,
  );

  return match ? normalize(match[1]) : null;
}

function resolvedValue(
  values: string[],
  comparable: (value: string) => string = normalizeComparable,
): { value: string | null; inconsistent: string[] | null } {
  const unique = uniqueValues(values);

  if (!unique.length) return { value: null, inconsistent: null };

  const comparableValues = new Set(unique.map(comparable));

  return comparableValues.size === 1
    ? { value: unique[0], inconsistent: null }
    : { value: null, inconsistent: unique };
}

function resolvedOptionalValue(
  values: Array<string | null>,
  comparable: (value: string) => string = normalizeComparable,
) {
  // Una ausencia en alguna presentación impide completar el dato clínico:
  // no se rellena a partir de otras filas del mismo IUM.
  if (values.some((value) => !value)) {
    const declared = values.filter((value): value is string => Boolean(value));
    return {
      value: null,
      inconsistent: uniqueValues([
        ...declared,
        'SIN DATO DECLARADO EN TODAS LAS PRESENTACIONES',
      ]),
    };
  }

  return resolvedValue(values as string[], comparable);
}

export function buildIumCatalogRecords(
  rows: IumSourceRow[],
): IumCatalogRecord[] {
  const groups = new Map<string, IumSourceRow[]>();

  for (const row of rows) {
    const code = row.iumNivelI.trim();

    if (
      !code ||
      !row.codigo.trim() ||
      !row.principioActivo.trim() ||
      !row.formaFarmaceutica.trim()
    ) {
      throw new Error(
        `Registro IUM incompleto: ${row.codigo || '(sin código)'}`,
      );
    }

    const group = groups.get(code) ?? [];
    group.push(row);
    groups.set(code, group);
  }

  return [...groups.entries()]
    .map(([codigoIumNivelI, records]) => {
      const activeRecords = records.filter(
        (record) => normalize(record.habilitado) === 'SI',
      );
      const sourceForClinicalFields = activeRecords.length
        ? activeRecords
        : records;

      const principle = resolvedValue(
        sourceForClinicalFields.map((record) => record.principioActivo),
      );
      const principleCode = resolvedValue(
        sourceForClinicalFields.map((record) => record.codigoPrincipioActivo),
      );
      const form = resolvedValue(
        sourceForClinicalFields.map((record) => record.formaFarmaceutica),
      );
      const formCode = resolvedValue(
        sourceForClinicalFields.map((record) => record.codigoFormaFarmaceutica),
      );
      const concentration = resolvedOptionalValue(
        sourceForClinicalFields.map((record) =>
          extractOfficialConcentration(record.nombre),
        ),
      );
      const route = resolvedOptionalValue(
        sourceForClinicalFields.map((record) =>
          extractOfficialRoute(record.nombre),
        ),
        normalize,
      );

      const inconsistenciasFuente: Record<string, string[]> = {};
      for (const [field, values] of Object.entries({
        principioActivo: principle.inconsistent,
        codigoPrincipioActivo: principleCode.inconsistent,
        formaFarmaceutica: form.inconsistent,
        codigoFormaFarmaceutica: formCode.inconsistent,
        concentracion: concentration.inconsistent,
        viaAdministracion: route.inconsistent,
      })) {
        if (values?.length) inconsistenciasFuente[field] = values;
      }

      return {
        codigoIumNivelI,
        principioActivo: principle.value,
        codigoPrincipioActivo: principleCode.value,
        concentracion: concentration.value,
        formaFarmaceutica: form.value,
        codigoFormaFarmaceutica: formCode.value,
        viaAdministracion: route.value,
        presentacionFuente: sourceForClinicalFields[0]?.nombre.trim() || null,
        activo: activeRecords.length > 0,
        registrosFuente: records.length,
        registrosActivosFuente: activeRecords.length,
        inconsistenciasFuente: Object.keys(inconsistenciasFuente).length
          ? inconsistenciasFuente
          : null,
        fechaActualizacionFuente:
          sourceForClinicalFields[0]?.fechaActualizacion.trim() || null,
        fuente: 'SISPRO' as const,
      };
    })
    .sort((a, b) => a.codigoIumNivelI.localeCompare(b.codigoIumNivelI));
}

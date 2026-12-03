/**
 * Identidad farmacológica utilizada para relacionar una formulación clínica
 * con el medicamento canónico del inventario. Nunca compara marcas,
 * laboratorios ni presentaciones comerciales: esas diferencias pertenecen al
 * producto inventariable y no modifican el medicamento prescrito.
 *
 * La normalización es deliberadamente conservadora. No convierte unidades ni
 * equipara formas farmacéuticas distintas; solo elimina diferencias de
 * codificación, mayúsculas y espacios. La única abreviatura aceptada es
 * "/1 U" para una forma sólida unitaria, que el IUM declara explícitamente.
 */
export type PharmacologicalIdentity = {
  nombre: string | null | undefined;
  concentracion: string | null | undefined;
  formaFarmaceutica: string | null | undefined;
  viaAdministracion?: string | null | undefined;
};

const UNIT_DOSE_FORMS = new Set([
  'TABLETA',
  'TABLETAS',
  'CAPSULA',
  'CAPSULAS',
  'COMPRIMIDO',
  'COMPRIMIDOS',
  'GRAGEA',
  'GRAGEAS',
  'OVULO',
  'OVULOS',
  'SUPOSITORIO',
  'SUPOSITORIOS',
]);

export function normalizePharmacologicalText(value?: string | null) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleUpperCase('es-CO')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizePharmaceuticalForm(formaFarmaceutica?: string | null) {
  const normalized = normalizePharmacologicalText(formaFarmaceutica);

  // El IUM expresa la forma de liberación no modificada explícitamente; una
  // ficha interna que diga solamente "tableta" describe la misma forma de
  // dosis. No se equiparan formulaciones de liberación modificada/prolongada.
  const immediateRelease = normalized.match(
    /^(TABLETAS?|CAPSULAS?|COMPRIMIDOS?|GRAGEAS?|OVULOS?|SUPOSITORIOS?) DE LIBERACION NO MODIFICADA$/,
  );
  return immediateRelease ? immediateRelease[1].replace(/S$/, '') : normalized;
}

function isUnitDoseForm(formaFarmaceutica?: string | null) {
  const normalized = normalizePharmaceuticalForm(formaFarmaceutica);
  return UNIT_DOSE_FORMS.has(normalized) || UNIT_DOSE_FORMS.has(`${normalized}S`);
}

/**
 * Conserva las equivalencias textuales seguras de la misma concentración.
 * Por ejemplo, "50 mg" y "50mg/1 U" únicamente se consideran iguales para
 * una forma sólida de dosis unitaria. No se hacen conversiones mg/g, mg/ml,
 * ni equivalencias de frascos o ampollas.
 */
export function normalizeConcentration(
  concentracion?: string | null,
  formaFarmaceutica?: string | null,
) {
  const normalized = normalizePharmacologicalText(concentracion)
    .replace(/[µμ]/g, 'MC')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');

  if (!normalized) return '';

  if (isUnitDoseForm(formaFarmaceutica)) {
    const unitDose = normalized.match(
      /^(\d+(?:\.\d+)?)(MCG|MG|G|UI|IU|U)\/1(?:U|UNIDAD|TAB|TABLETA|CAP|CAPSULA)$/,
    );
    if (unitDose) return `${unitDose[1]}${unitDose[2]}`;
  }

  return normalized;
}

export function hasVerifiedPharmacologicalIdentity(
  identity: PharmacologicalIdentity,
) {
  return Boolean(
    normalizePharmacologicalText(identity.nombre) &&
      normalizeConcentration(
        identity.concentracion,
        identity.formaFarmaceutica,
      ) &&
    normalizePharmaceuticalForm(identity.formaFarmaceutica),
  );
}

export function matchesPharmacologicalIdentity(
  left: PharmacologicalIdentity,
  right: PharmacologicalIdentity,
) {
  if (
    !hasVerifiedPharmacologicalIdentity(left) ||
    !hasVerifiedPharmacologicalIdentity(right)
  ) {
    return false;
  }

  if (
    normalizePharmacologicalText(left.nombre) !==
      normalizePharmacologicalText(right.nombre) ||
    normalizeConcentration(left.concentracion, left.formaFarmaceutica) !==
      normalizeConcentration(right.concentracion, right.formaFarmaceutica) ||
    normalizePharmaceuticalForm(left.formaFarmaceutica) !==
      normalizePharmaceuticalForm(right.formaFarmaceutica)
  ) {
    return false;
  }

  const leftRoute = normalizePharmacologicalText(left.viaAdministracion);
  const rightRoute = normalizePharmacologicalText(right.viaAdministracion);

  // Una vía no registrada en inventario no autoriza una inferencia. Si ambos
  // módulos la declaran, debe coincidir exactamente tras normalizar tildes.
  return !leftRoute || !rightRoute || leftRoute === rightRoute;
}

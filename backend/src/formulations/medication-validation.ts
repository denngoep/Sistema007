// Arithmetic checks only; this does not assess clinical appropriateness.
// Kept identical in both apps; parity is checked by the frontend tests.
export interface MedicationValidationInput {
  medicamento: string;
  dosis: string;
  frecuencia: string;
  duracion?: string | null;
  cantidad: number;
  concentracion?: string | null;
  formaFarmaceutica?: string | null;
  observaciones?: string | null;
}

export interface MedicationValidation {
  errors: string[];
  warnings: string[];
}

const normalize = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

type DoseKind = 'SOLID' | 'LIQUID' | 'INJECTABLE';

export type MedicationQuantityCalculationInput = Pick<
  MedicationValidationInput,
  | 'dosis'
  | 'frecuencia'
  | 'duracion'
  | 'concentracion'
  | 'formaFarmaceutica'
  | 'observaciones'
>;

type ClinicalUnit = 'mg' | 'mcg' | 'g' | 'ui';

type DoseUnit = ClinicalUnit | 'SOLID' | 'LIQUID' | 'INJECTABLE';

type ParsedDose = {
  units: number;
  unit: DoseUnit;
  kind?: DoseKind;
};

type ParsedConcentration = {
  amount: number;
  unit: ClinicalUnit;
  carrierAmount: number;
  carrier: 'SOLID' | 'LIQUID' | 'INJECTABLE' | 'GENERIC_UNIT';
};

export type StructuredMedicationRegimen = {
  dosisValor: string;
  dosisUnidad: string;
  frecuenciaValor: string;
  frecuenciaUnidad: string;
  duracionValor: string;
  duracionUnidad: string;
};

const numeric = (value: string) => Number(value.replace(',', '.'));

const normalizedUnit = (value: string): string =>
  normalize(value).replace(/[\u00b5\u03bc]/g, 'u').replace(/\./g, '');

function parsePharmaceuticalUnit(value: string): DoseUnit | undefined {
  const unit = normalizedUnit(value);
  if (/^(tabletas?|comprimidos?|capsulas?)$/.test(unit)) return 'SOLID';
  if (/^(ml|mililitros?)$/.test(unit)) return 'LIQUID';
  if (/^(ampollas?|viales?)$/.test(unit)) return 'INJECTABLE';
  if (unit === 'mg' || unit === 'g' || unit === 'mcg' || unit === 'ug') {
    return unit === 'ug' ? 'mcg' : unit;
  }
  if (/^(ui|u i)$/.test(unit)) return 'ui';
  return undefined;
}

function parseDose(value: string): ParsedDose | undefined {
  const match = normalizedUnit(value).match(
    /^(-?\d+(?:[.,]\d+)?)\s+(.+)$/,
  );
  if (!match) return undefined;

  const unit = parsePharmaceuticalUnit(match[2]);
  if (!unit) return undefined;
  const kind: DoseKind | undefined =
    unit === 'SOLID'
      ? 'SOLID'
      : unit === 'LIQUID'
        ? 'LIQUID'
        : unit === 'INJECTABLE'
          ? 'INJECTABLE'
          : undefined;
  return { units: numeric(match[1]), unit, kind };
}

function parseConcentration(value?: string | null): ParsedConcentration | undefined {
  const text = normalizedUnit(value ?? '');
  const match = text.match(
    /^(\d+(?:[.,]\d+)?)\s*(mg|mcg|ug|g|ui)\s*\/\s*(?:(\d+(?:[.,]\d+)?)\s*)?(u|unidades?|tabletas?|comprimidos?|capsulas?|ml|mililitros?|ampollas?|viales?)$/,
  );
  if (!match) return undefined;

  const unit = match[2] === 'ug' ? 'mcg' : (match[2] as ClinicalUnit);
  const carrierValue = numeric(match[3] ?? '1');
  const carrierText = match[4];
  const carrier = /^(u|unidades?)$/.test(carrierText)
    ? 'GENERIC_UNIT'
    : parsePharmaceuticalUnit(carrierText);
  if (!['SOLID', 'LIQUID', 'INJECTABLE', 'GENERIC_UNIT'].includes(carrier ?? ''))
    return undefined;

  const amount = numeric(match[1]);
  return Number.isFinite(amount) && amount > 0 && Number.isFinite(carrierValue) && carrierValue > 0
    ? {
        amount,
        unit,
        carrierAmount: carrierValue,
        carrier: carrier as ParsedConcentration['carrier'],
      }
    : undefined;
}

function toBase(value: number, unit: ClinicalUnit): number | undefined {
  if (unit === 'mg') return value;
  if (unit === 'g') return value * 1000;
  if (unit === 'mcg') return value / 1000;
  return unit === 'ui' ? value : undefined;
}

function isCompatibleForm(
  kind: DoseKind,
  formaFarmaceutica?: string | null,
): boolean {
  const form = normalize(formaFarmaceutica ?? '');

  if (kind === 'SOLID') {
    return !form || /tableta|comprimido|capsula/.test(form);
  }

  if (kind === 'LIQUID') {
    return /solucion|suspension|jarabe|elixir|liquido/.test(form);
  }

  return /ampolla|vial|inyect/.test(form);
}

function isCompatibleCarrier(
  carrier: ParsedConcentration['carrier'],
  formaFarmaceutica?: string | null,
): boolean {
  if (carrier === 'GENERIC_UNIT') {
    return Boolean(formaFarmaceutica && /tableta|comprimido|capsula|ampolla|vial|inyect/.test(normalize(formaFarmaceutica)));
  }
  return isCompatibleForm(carrier, formaFarmaceutica);
}

export function parseStructuredMedicationRegimen(
  medication: Pick<MedicationQuantityCalculationInput, 'dosis' | 'frecuencia' | 'duracion'>,
): StructuredMedicationRegimen | undefined {
  const dose = parseDose(medication.dosis);
  const originalUnit = normalize(medication.dosis).match(
    /^\d+(?:[.,]\d+)?\s+(.+)$/,
  )?.[1];
  const frequency = normalize(medication.frecuencia).match(/^cada\s+(\d+(?:[.,]\d+)?)\s+(horas?|dias?)$/);
  const duration = normalize(medication.duracion ?? '').match(/^([0-9]+(?:[.,][0-9]+)?)\s+(dias?|semanas?)$/);
  if (!dose || !frequency || !duration) return undefined;

  const doseUnit =
    dose.unit === 'SOLID'
      ? originalUnit?.startsWith('capsula')
        ? 'cápsulas'
        : originalUnit?.startsWith('comprimido')
          ? 'comprimidos'
          : 'tabletas'
      : dose.unit === 'LIQUID'
        ? 'ml'
        : dose.unit === 'INJECTABLE'
          ? originalUnit?.startsWith('vial')
            ? 'viales'
            : 'ampollas'
          : dose.unit === 'ui'
            ? 'UI'
            : dose.unit;
  return {
    dosisValor: String(dose.units),
    dosisUnidad: doseUnit,
    frecuenciaValor: frequency[1],
    frecuenciaUnidad: frequency[2].startsWith('hora') ? 'horas' : 'días',
    duracionValor: duration[1],
    duracionUnidad: duration[2].startsWith('semana') ? 'semanas' : 'días',
  };
}

/**
 * Calculates pharmaceutical units only when dose, schedule, duration and the
 * catalogued concentration/presentation make the conversion exact.
 */
export function calculateMedicationQuantity(
  medication: MedicationQuantityCalculationInput,
  indicaciones?: string | null,
): number | undefined {
  const dose = parseDose(medication.dosis);
  const frequency = normalize(medication.frecuencia);
  const hours = frequency.match(
    /^(?:cada\s+)?(-?\d+(?:[.,]\d+)?)\s*(?:horas?|h)$/,
  );
  const everyDay = frequency.match(/^cada\s+(-?\d+(?:[.,]\d+)?)\s*dias?$/);
  const times = frequency.match(/^(-?\d+)\s+veces?\s+al\s+dia$/);
  const durationText = normalize(medication.duracion ?? '');
  const unitlessDays =
    /^\d+$/.test(durationText) &&
    Number.isSafeInteger(Number(durationText)) &&
    Number(durationText) > 0
      ? Number(durationText)
      : undefined;
  const duration = durationText.match(
    /^(-?\d+(?:[.,]\d+)?)\s+(dias?|semanas?)$/,
  );
  const days = duration
    ? numeric(duration[1]) * (duration[2].startsWith('semana') ? 7 : 1)
    : unitlessDays;
  const intervalHours = hours ? numeric(hours[1]) : undefined;
  const dailyTimes = times ? numeric(times[1]) : undefined;
  const administrationsPerDay = intervalHours ? 24 / intervalHours : dailyTimes;
  const instructions = normalize(
    `${indicaciones ?? ''} ${medication.observaciones ?? ''}`,
  );
  const variable =
    /\b(segun|necesidad|prn|sos|rescate|altern\w*|escalon\w*|titul\w*|ajust\w*|suspend\w*|hasta|maxim\w*|si)\b/.test(
      instructions,
    );

  if (
    variable ||
    !dose ||
    !Number.isFinite(dose.units) ||
    dose.units <= 0 ||
    days === undefined ||
    !Number.isSafeInteger(days) ||
    (everyDay && numeric(everyDay[1]) !== 1) ||
    (!everyDay &&
      (administrationsPerDay === undefined ||
        !Number.isSafeInteger(administrationsPerDay) ||
        administrationsPerDay <= 0))
  ) {
    return undefined;
  }

  const administrations = everyDay ? days : administrationsPerDay! * days;
  let unitsPerAdministration: number | undefined;

  if (dose.kind) {
    if (!isCompatibleForm(dose.kind, medication.formaFarmaceutica)) return undefined;
    unitsPerAdministration = dose.units;
  } else {
    const concentration = parseConcentration(medication.concentracion);
    if (!concentration || !isCompatibleCarrier(concentration.carrier, medication.formaFarmaceutica)) {
      return undefined;
    }
    if (dose.unit === 'ui' && concentration.unit !== 'ui') return undefined;
    if (dose.unit !== 'ui' && concentration.unit === 'ui') return undefined;
    const doseBase = toBase(dose.units, dose.unit as ClinicalUnit);
    const concentrationBase = toBase(concentration.amount, concentration.unit);
    if (doseBase === undefined || concentrationBase === undefined || concentrationBase <= 0) {
      return undefined;
    }
    unitsPerAdministration = (doseBase * concentration.carrierAmount) / concentrationBase;
  }

  if (
    !Number.isFinite(unitsPerAdministration) ||
    unitsPerAdministration <= 0
  ) {
    return undefined;
  }

  const expected = unitsPerAdministration * administrations;
  return Number.isSafeInteger(expected) && expected > 0 ? expected : undefined;
}

export function validateMedication(
  medication: MedicationValidationInput,
  indicaciones?: string | null,
): MedicationValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const required = [
    ['medicamento', 'medicamento'],
    ['dosis', 'dosis'],
    ['frecuencia', 'frecuencia'],
    ['duracion', 'duración del tratamiento'],
  ] as const;

  for (const [key, label] of required) {
    if (typeof medication[key] !== 'string' || !medication[key]?.trim()) {
      errors.push(`Debe registrar ${label}.`);
    }
  }
  if (
    !Number.isSafeInteger(medication.cantidad) ||
    medication.cantidad < 1 ||
    medication.cantidad > 2147483647
  ) {
    errors.push(
      'La cantidad total prescrita debe ser un entero positivo válido.',
    );
  }
  if (errors.length) return { errors, warnings };

  const dose = parseDose(medication.dosis);
  const frequency = normalize(medication.frecuencia);
  const hours = frequency.match(
    /^(?:cada\s+)?(-?\d+(?:[.,]\d+)?)\s*(?:horas?|h)$/,
  );
  const everyDay = frequency.match(/^cada\s+(-?\d+(?:[.,]\d+)?)\s*dias?$/);
  const times = frequency.match(/^(-?\d+)\s+veces?\s+al\s+dia$/);
  const durationText = normalize(medication.duracion!);
  // The form expresses unitless positive integers in days.
  const unitlessDays =
    /^\d+$/.test(durationText) &&
    Number.isSafeInteger(Number(durationText)) &&
    Number(durationText) > 0
      ? Number(durationText)
      : undefined;
  const duration = durationText.match(
    /^(-?\d+(?:[.,]\d+)?)\s+(dias?|semanas?)$/,
  );
  const doseUnits = dose?.units;
  const intervalHours = hours ? numeric(hours[1]) : undefined;
  const dailyTimes = times ? numeric(times[1]) : undefined;
  const dayInterval = everyDay ? numeric(everyDay[1]) : undefined;
  const days = duration
    ? numeric(duration[1]) * (duration[2].startsWith('semana') ? 7 : 1)
    : unitlessDays;

  if (
    doseUnits !== undefined &&
    (!Number.isFinite(doseUnits) || doseUnits <= 0)
  ) {
    errors.push('La dosis expresada en unidades debe ser mayor que cero.');
  }
  if (
    (intervalHours !== undefined &&
      (!Number.isFinite(intervalHours) || intervalHours <= 0)) ||
    (dailyTimes !== undefined &&
      (!Number.isSafeInteger(dailyTimes) || dailyTimes <= 0)) ||
    (dayInterval !== undefined &&
      (!Number.isSafeInteger(dayInterval) || dayInterval <= 0))
  ) {
    errors.push(
      'El intervalo o número de administraciones debe ser mayor que cero y válido.',
    );
  }
  if (days !== undefined && (!Number.isFinite(days) || days <= 0)) {
    errors.push('La duración del tratamiento debe ser mayor que cero.');
  }
  if (errors.length) return { errors, warnings };

  // Conditional/variable instructions cannot be reduced to a fixed daily total.
  const administrations = everyDay ? 1 : intervalHours ? 24 / intervalHours : dailyTimes;
  const expected = calculateMedicationQuantity(medication, indicaciones);
  if (
    expected === undefined ||
    doseUnits === undefined ||
    days === undefined ||
    administrations === undefined
  ) {
    warnings.push(
      'No se pudo comprobar automáticamente la cantidad para esta pauta. Revise dosis, frecuencia, duración y unidad de entrega; la vigencia no sustituye la duración.',
    );
    return { errors, warnings };
  }

  if (medication.cantidad !== expected) {
    errors.push(
      `La pauta indicada corresponde aritméticamente a ${expected} unidades y la cantidad total prescrita es ${medication.cantidad}. Revise dosis, frecuencia, duración y cantidad; no se modificó ningún valor.`,
    );
  }
  return { errors, warnings };
}

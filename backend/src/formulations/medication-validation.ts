// Arithmetic checks only; this does not assess clinical appropriateness.
// Kept identical in both apps; parity is checked by the frontend tests.
export interface MedicationValidationInput {
  medicamento: string;
  dosis: string;
  frecuencia: string;
  duracion?: string | null;
  cantidad: number;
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

type ParsedDose = {
  units: number;
  kind: DoseKind;
};

export type MedicationQuantityCalculationInput = Pick<
  MedicationValidationInput,
  'dosis' | 'frecuencia' | 'duracion' | 'formaFarmaceutica' | 'observaciones'
>;

const numeric = (value: string) => Number(value.replace(',', '.'));

function parseDose(value: string): ParsedDose | undefined {
  const match = normalize(value).match(
    /^(-?\d+(?:[.,]\d+)?)\s+(tabletas?|comprimidos?|capsulas?|ml|mililitros?|ampollas?|viales?)$/,
  );

  if (!match) return undefined;

  const unit = match[2];
  const kind: DoseKind = /^(tabletas?|comprimidos?|capsulas?)$/.test(unit)
    ? 'SOLID'
    : /^(ml|mililitros?)$/.test(unit)
      ? 'LIQUID'
      : 'INJECTABLE';

  return { units: numeric(match[1]), kind };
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

/**
 * Returns a total only when the prescribed units are explicit. It deliberately
 * does not convert mg, gotas, frascos or concentrations to dispensing units.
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
  const administrations = intervalHours ? 24 / intervalHours : dailyTimes;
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
    !isCompatibleForm(dose.kind, medication.formaFarmaceutica) ||
    days === undefined ||
    !Number.isSafeInteger(days) ||
    administrations === undefined ||
    !Number.isSafeInteger(administrations) ||
    administrations <= 0
  ) {
    return undefined;
  }

  const expected = dose.units * administrations * days;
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
      (!Number.isSafeInteger(dailyTimes) || dailyTimes <= 0))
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
  const administrations = intervalHours ? 24 / intervalHours : dailyTimes;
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

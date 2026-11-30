import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

export class CreateClinicalAttentionDto {
  @IsInt()
  @Min(1)
  pacienteId!: number;

  // VALORACIÓN CLÍNICA

  @IsString()
  @Matches(/\S/, {
    message: 'El motivo de consulta es obligatorio',
  })
  @MaxLength(191)
  motivoConsulta!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  enfermedadActual?: string;

  @IsString()
  @Matches(/\S/, {
    message: 'La evolución es obligatoria',
  })
  @MaxLength(191)
  evolucion!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  examenFisico?: string;

  @IsString()
  @Matches(/\S/, {
    message: 'El diagnóstico es obligatorio',
  })
  @MaxLength(500)
  diagnostico!: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  planManejo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(191)
  observaciones?: string;

  // SIGNOS VITALES

  // Presión arterial en mmHg.

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(400)
  presionSistolica?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  presionDiastolica?: number;

  // Frecuencia cardíaca en latidos por minuto.

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(400)
  frecuenciaCardiaca?: number;

  // Frecuencia respiratoria por minuto.

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  frecuenciaRespiratoria?: number;

  // Temperatura corporal en grados Celsius.

  @IsOptional()
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0)
  @Max(60)
  temperatura?: number;

  // Saturación de oxígeno en porcentaje.

  @IsOptional()
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0)
  @Max(100)
  saturacionOxigeno?: number;

  // DATOS ANTROPOMÉTRICOS

  // Peso en kilogramos.

  @IsOptional()
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0.01)
  @Max(1000)
  peso?: number;

  // Talla en centímetros.

  @IsOptional()
  @IsNumber({
    allowNaN: false,
    allowInfinity: false,
    maxDecimalPlaces: 2,
  })
  @Min(0.01)
  @Max(300)
  talla?: number;
}

import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

import { TipoDiagnostico } from '../generated/prisma/enums';

export class CreatePatientDiagnosisContentDto {
  @IsString()
  @Matches(/\S/, {
    message: 'El nombre del diagnóstico es obligatorio',
  })
  @MaxLength(500)
  nombre!: string;

  @IsString()
  @Matches(/\S/, {
    message: 'El código CIE-10 es obligatorio',
  })
  @MaxLength(10)
  codigoCie10!: string;

  @IsEnum(TipoDiagnostico)
  tipo!: TipoDiagnostico;

  @IsBoolean()
  @IsOptional()
  requiereEsquema?: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(191)
  observaciones?: string;
}

export class CreatePatientDiagnosisDto extends CreatePatientDiagnosisContentDto {
  @IsInt()
  @Min(1)
  pacienteId!: number;

  @IsInt()
  @Min(1)
  @IsOptional()
  atencionClinicaId?: number;
}

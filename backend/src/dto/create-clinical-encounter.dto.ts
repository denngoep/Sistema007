import { Type } from 'class-transformer';

import {
  IsInt,
  IsObject,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { CreateClinicalAttentionDto } from './create-clinical-attention.dto';
import { CreateFormulationContentDto } from './create-formulation.dto';
import { CreatePatientDiagnosisContentDto } from './create-patient-diagnosis.dto';

export class CreateClinicalEncounterDto extends CreateClinicalAttentionDto {
  // Diagnóstico existente del paciente.

  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(1)
  diagnosticoPacienteId?: number;

  // Nuevo diagnóstico del paciente.

  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CreatePatientDiagnosisContentDto)
  nuevoDiagnostico?: CreatePatientDiagnosisContentDto;

  // Formulación opcional según el criterio médico.

  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CreateFormulationContentDto)
  formulacion?: CreateFormulationContentDto;
}

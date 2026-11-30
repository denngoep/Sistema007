import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { CreateClinicalEncounterDto } from '../dto/create-clinical-encounter.dto';
import { ClinicalHistoryRepository } from '../repositories/clinical-history.repository';
import { ClinicalHistoryService } from './clinical-history.service';
import { FormulationsService } from './formulations.service';

@Injectable()
export class ClinicalEncounterService {
  constructor(
    private readonly repository: ClinicalHistoryRepository,
    private readonly clinicalHistory: ClinicalHistoryService,
    private readonly formulations: FormulationsService,
  ) {}

  async create(dto: CreateClinicalEncounterDto, profesionalId: number) {
    // VALIDAR LA SELECCIÓN DEL DIAGNÓSTICO

    if (!!dto.nuevoDiagnostico === !!dto.diagnosticoPacienteId) {
      throw new BadRequestException(
        'Seleccione un diagnóstico existente o registre uno nuevo, exclusivamente.',
      );
    }

    // REINTENTAR TRANSACCIONES POR CONFLICTOS DE CONCURRENCIA

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.repository.transaction(async (tx) => {
          // VALIDAR DIAGNÓSTICO EXISTENTE DEL PACIENTE

          const existingDiagnosis = dto.diagnosticoPacienteId
            ? await this.formulations.validatePatientDiagnosis(
                dto.pacienteId,
                dto.diagnosticoPacienteId,
                tx,
              )
            : undefined;

          // VALIDAR NUEVO DIAGNÓSTICO CONTRA EL CATÁLOGO CIE-10

          const catalogDiagnosis = dto.nuevoDiagnostico
            ? await this.formulations.resolveCatalogDiagnosis(
                dto.nuevoDiagnostico.codigoCie10,
                tx,
              )
            : undefined;

          // DETERMINAR EL NOMBRE DEL DIAGNÓSTICO

          const diagnosisName =
            existingDiagnosis?.nombre ?? catalogDiagnosis?.nombre;

          if (!diagnosisName) {
            throw new BadRequestException(
              'No se pudo identificar el diagnóstico de la atención clínica',
            );
          }

          // REGISTRAR LA ATENCIÓN CLÍNICA

          const attention = await this.clinicalHistory.createClinicalAttention(
            {
              ...dto,
              diagnostico: diagnosisName,
            },
            profesionalId,
            tx,
          );

          // REGISTRAR NUEVO DIAGNÓSTICO CUANDO CORRESPONDA

          const newDiagnosis =
            dto.nuevoDiagnostico && catalogDiagnosis
              ? (
                  await this.formulations.createPatientDiagnosis(
                    {
                      ...dto.nuevoDiagnostico,
                      nombre: catalogDiagnosis.nombre,
                      codigoCie10: catalogDiagnosis.codigo,
                      pacienteId: dto.pacienteId,
                      atencionClinicaId: attention.atencionClinica.id,
                    },
                    tx,
                  )
                ).diagnostico
              : undefined;

          const diagnosticoPacienteId =
            newDiagnosis?.id ?? existingDiagnosis?.id;

          if (!diagnosticoPacienteId) {
            throw new BadRequestException(
              'No se pudo asociar el diagnóstico a la atención clínica',
            );
          }

          // REGISTRAR FORMULACIÓN ÚNICAMENTE SI FUE SOLICITADA

          const formulation = dto.formulacion
            ? await this.formulations.createFormulation(
                {
                  ...dto.formulacion,
                  atencionClinicaId: attention.atencionClinica.id,
                  diagnosticoPacienteId,
                },
                tx,
              )
            : null;

          // RESPUESTA DEL REGISTRO CLÍNICO

          return {
            ...attention,

            message: formulation
              ? 'Atención, diagnóstico y formulación registrados correctamente'
              : 'Atención y diagnóstico registrados correctamente, sin formulación',

            diagnosticoPacienteId,

            formulacion: formulation,
          };
        });
      } catch (error: unknown) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? error.code
            : undefined;

        if (code === 'P2034' && attempt < 2) {
          continue;
        }

        if (code === 'P2034' || code === 'P2002') {
          throw new ConflictException(
            'Otro registro concurrente impidió guardar la atención completa. No se guardaron cambios de esta solicitud; vuelva a intentarlo.',
          );
        }

        throw error;
      }
    }

    throw new ConflictException('No se pudo completar la transacción clínica');
  }
}

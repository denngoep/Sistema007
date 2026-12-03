import type { Prisma } from '../generated/prisma/client';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CreateFormulationDto } from '../dto/create-formulation.dto';
import { CreatePatientDiagnosisDto } from '../dto/create-patient-diagnosis.dto';
import { FormulationsRepository } from '../repositories/formulations.repository';
import { validateMedication } from '../formulations/medication-validation';
import {
  matchesPharmacologicalIdentity,
  normalizeConcentration,
  normalizePharmaceuticalForm,
  normalizePharmacologicalText,
} from '../catalogs/pharmacological-identity';
import { CreateFormulationDetailDto } from '../dto/create-formulation.dto';

@Injectable()
export class FormulationsService {
  constructor(
    private readonly formulationsRepository: FormulationsRepository,
  ) {}

  private async resolveMedicationReferences(
    detail: CreateFormulationDetailDto,
    tx?: Prisma.TransactionClient,
  ) {
    let medicamentoId = detail.medicamentoId;
    let catalogoIumId = detail.catalogoIumId;

    if (medicamentoId) {
      const medication = await this.formulationsRepository.findMedicationById(
        medicamentoId,
        tx,
      );
      if (!medication) {
        throw new BadRequestException(
          'El medicamento clínico seleccionado no existe o se encuentra inactivo',
        );
      }

      if (
        !matchesPharmacologicalIdentity(
          {
            nombre: detail.medicamento,
            concentracion: detail.concentracion,
            formaFarmaceutica: detail.formaFarmaceutica,
            viaAdministracion: detail.viaAdministracion,
          },
          medication,
        )
      ) {
        throw new BadRequestException(
          'Los datos farmacológicos no corresponden al medicamento clínico seleccionado',
        );
      }

      if (
        catalogoIumId &&
        medication.catalogoIumId &&
        medication.catalogoIumId !== catalogoIumId
      ) {
        throw new BadRequestException(
          'El medicamento clínico y el registro IUM seleccionado no corresponden entre sí',
        );
      }

      catalogoIumId ??= medication.catalogoIumId ?? undefined;
    }

    if (catalogoIumId) {
      const catalog =
        await this.formulationsRepository.findCatalogMedicationIumById(
          catalogoIumId,
          tx,
        );
      if (!catalog) {
        throw new BadRequestException(
          'El registro IUM seleccionado no existe o se encuentra inactivo',
        );
      }

      // Solo se verifican los campos que SISPRO declara de manera explícita.
      // Los campos ambiguos siguen requiriendo confirmación médica en la UI y
      // nunca se completan ni corrigen automáticamente en el backend.
      if (
        catalog.principioActivo &&
        normalizePharmacologicalText(catalog.principioActivo) !==
          normalizePharmacologicalText(detail.medicamento)
      ) {
        throw new BadRequestException(
          'El medicamento no corresponde al registro IUM seleccionado',
        );
      }

      if (
        catalog.concentracion &&
        normalizeConcentration(
          catalog.concentracion,
          catalog.formaFarmaceutica,
        ) !==
          normalizeConcentration(
            detail.concentracion,
            detail.formaFarmaceutica,
          )
      ) {
        throw new BadRequestException(
          'La concentración no corresponde al registro IUM seleccionado',
        );
      }

      if (
        catalog.formaFarmaceutica &&
        normalizePharmaceuticalForm(catalog.formaFarmaceutica) !==
          normalizePharmaceuticalForm(detail.formaFarmaceutica)
      ) {
        throw new BadRequestException(
          'La forma farmacéutica no corresponde al registro IUM seleccionado',
        );
      }

      if (
        catalog.viaAdministracion &&
        normalizePharmacologicalText(catalog.viaAdministracion) !==
          normalizePharmacologicalText(detail.viaAdministracion)
      ) {
        throw new BadRequestException(
          'La vía de administración no corresponde al registro IUM seleccionado',
        );
      }
    }

    return { ...detail, medicamentoId, catalogoIumId };
  }

  // VALIDAR DIAGNÓSTICO CONTRA EL CATÁLOGO OFICIAL CIE-10

  async resolveCatalogDiagnosis(
    codigoCie10: string,
    tx?: Prisma.TransactionClient,
  ) {
    const codigo = codigoCie10?.trim().replace(/\./g, '').toUpperCase();

    if (!codigo) {
      throw new BadRequestException('El código CIE-10 es obligatorio');
    }

    const catalogDiagnosis =
      await this.formulationsRepository.findCatalogDiagnosisByCode(codigo, tx);

    if (!catalogDiagnosis) {
      throw new BadRequestException(
        'El código CIE-10 no existe o no se encuentra habilitado en el catálogo oficial',
      );
    }

    return catalogDiagnosis;
  }

  // VALIDAR DIAGNÓSTICO EXISTENTE DEL PACIENTE

  async validatePatientDiagnosis(
    patientId: number,
    diagnosisId: number,
    tx?: Prisma.TransactionClient,
  ) {
    const patient = await this.formulationsRepository.findPatientById(
      patientId,
      tx,
    );

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    if (!patient.activo) {
      throw new BadRequestException('El paciente se encuentra inactivo');
    }

    if (!patient.historiaClinica) {
      throw new NotFoundException(
        'El paciente no tiene una historia clínica registrada',
      );
    }

    const diagnosis = await this.formulationsRepository.findDiagnosisById(
      diagnosisId,
      tx,
    );

    if (!diagnosis) {
      throw new NotFoundException('El diagnóstico indicado no existe');
    }

    if (diagnosis.historiaClinicaId !== patient.historiaClinica.id) {
      throw new BadRequestException(
        'El diagnóstico no pertenece a la historia clínica del paciente',
      );
    }

    if (!diagnosis.activo) {
      throw new BadRequestException(
        'El diagnóstico indicado no se encuentra activo',
      );
    }

    return diagnosis;
  }

  // REGISTRAR FORMULACIÓN MÉDICA

  async createFormulation(
    createFormulationDto: CreateFormulationDto,
    tx?: Prisma.TransactionClient,
  ) {
    if (
      !Array.isArray(createFormulationDto.medicamentos) ||
      !createFormulationDto.medicamentos.length
    ) {
      throw new BadRequestException(
        'La formulación debe incluir al menos un medicamento',
      );
    }

    const validations = createFormulationDto.medicamentos.map(
      (medication, index) => {
        const result = validateMedication(
          medication,
          createFormulationDto.indicaciones,
        );

        return {
          errors: result.errors.map(
            (message) => `Medicamento ${index + 1}: ${message}`,
          ),

          warnings: result.warnings.map(
            (message) => `Medicamento ${index + 1}: ${message}`,
          ),
        };
      },
    );

    const errors = validations.flatMap((result) => result.errors);

    if (errors.length) {
      throw new BadRequestException({
        message: errors,
        codigo: 'FORMULACION_INCONSISTENTE',
      });
    }

    const clinicalCare = await this.formulationsRepository.findClinicalCareById(
      createFormulationDto.atencionClinicaId,
      tx,
    );

    if (!clinicalCare) {
      throw new NotFoundException('La atención clínica indicada no existe');
    }

    if (!clinicalCare.historiaClinica.paciente.activo) {
      throw new BadRequestException('El paciente se encuentra inactivo');
    }

    if (createFormulationDto.diagnosticoPacienteId) {
      const diagnosis = await this.formulationsRepository.findDiagnosisById(
        createFormulationDto.diagnosticoPacienteId,
        tx,
      );

      if (!diagnosis) {
        throw new NotFoundException('El diagnóstico indicado no existe');
      }

      if (diagnosis.historiaClinicaId !== clinicalCare.historiaClinicaId) {
        throw new BadRequestException(
          'El diagnóstico no pertenece a la historia clínica del paciente',
        );
      }

      if (!diagnosis.activo) {
        throw new BadRequestException(
          'El diagnóstico indicado no se encuentra activo',
        );
      }

      // VALIDACIÓN DEL ESQUEMA TERAPÉUTICO

      if (diagnosis.requiereEsquema) {
        const activeScheme = diagnosis.esquemas[0];

        if (!activeScheme) {
          throw new BadRequestException(
            'El diagnóstico requiere un esquema de tratamiento activo',
          );
        }

        const formulatedMedications = createFormulationDto.medicamentos.map(
          (medication) => medication.medicamento.trim().toLowerCase(),
        );

        const authorizedMedications = activeScheme.medicamentos.map(
          (medication) => medication.medicamento.trim().toLowerCase(),
        );

        const unauthorizedMedications = formulatedMedications.filter(
          (medication) => !authorizedMedications.includes(medication),
        );

        if (unauthorizedMedications.length > 0) {
          throw new BadRequestException(
            `La formulación contiene medicamentos que no corresponden al esquema de tratamiento autorizado: ${unauthorizedMedications.join(', ')}`,
          );
        }
      }
    }

    const medications = await Promise.all(
      createFormulationDto.medicamentos.map((detail) =>
        this.resolveMedicationReferences(detail, tx),
      ),
    );

    const formulation = await this.formulationsRepository.create(
      { ...createFormulationDto, medicamentos: medications },
      tx,
    );

    return {
      ...formulation,
      advertenciasValidacion: validations.flatMap((result) => result.warnings),
    };
  }

  // REGISTRAR NUEVO DIAGNÓSTICO

  async createPatientDiagnosis(
    createPatientDiagnosisDto: CreatePatientDiagnosisDto,
    tx?: Prisma.TransactionClient,
  ) {
    const patient = await this.formulationsRepository.findPatientById(
      createPatientDiagnosisDto.pacienteId,
      tx,
    );

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    if (!patient.activo) {
      throw new BadRequestException('El paciente se encuentra inactivo');
    }

    if (!patient.historiaClinica) {
      throw new NotFoundException(
        'El paciente no tiene una historia clínica registrada',
      );
    }

    // VALIDAR ATENCIÓN CLÍNICA ASOCIADA

    if (createPatientDiagnosisDto.atencionClinicaId) {
      const clinicalCare =
        await this.formulationsRepository.findClinicalCareById(
          createPatientDiagnosisDto.atencionClinicaId,
          tx,
        );

      if (!clinicalCare) {
        throw new NotFoundException('La atención clínica indicada no existe');
      }

      if (clinicalCare.historiaClinicaId !== patient.historiaClinica.id) {
        throw new BadRequestException(
          'La atención clínica no pertenece al paciente indicado',
        );
      }
    }

    // CONSULTAR DIAGNÓSTICO OFICIAL

    const catalogDiagnosis = await this.resolveCatalogDiagnosis(
      createPatientDiagnosisDto.codigoCie10,
      tx,
    );

    const nombre = catalogDiagnosis.nombre;
    const codigoCie10 = catalogDiagnosis.codigo;

    // VALIDAR DUPLICIDAD DE DIAGNÓSTICOS ACTIVOS

    const existingDiagnosis =
      await this.formulationsRepository.findDiagnosisByCodeAndPatient(
        createPatientDiagnosisDto.pacienteId,
        codigoCie10,
        tx,
      );

    if (existingDiagnosis) {
      throw new BadRequestException(
        'El paciente ya tiene registrado un diagnóstico activo con este código CIE-10. Seleccione el diagnóstico existente.',
      );
    }

    // GUARDAR INFORMACIÓN OFICIAL DEL CATÁLOGO

    const diagnosis = await this.formulationsRepository.createPatientDiagnosis(
      patient.historiaClinica.id,
      {
        ...createPatientDiagnosisDto,
        nombre,
        codigoCie10,
      },
      tx,
    );

    return {
      message: 'Diagnóstico registrado correctamente',
      diagnostico: diagnosis,
    };
  }

  // CONSULTAR DIAGNÓSTICOS ACTIVOS

  async getActiveDiagnosesByPatient(patientId: number) {
    const patient =
      await this.formulationsRepository.findPatientById(patientId);

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const diagnoses =
      await this.formulationsRepository.findActiveDiagnosesByPatient(patientId);

    return {
      paciente: patient,
      totalDiagnosticos: diagnoses.length,
      diagnosticos: diagnoses,
    };
  }

  // CONSULTAR FORMULACIONES VIGENTES

  async getActiveFormulationsByPatient(patientId: number) {
    const patient =
      await this.formulationsRepository.findPatientById(patientId);

    if (!patient) {
      throw new NotFoundException('Paciente no encontrado');
    }

    const formulations =
      await this.formulationsRepository.findActiveFormulationsByPatient(
        patientId,
      );

    const now = new Date();

    const activeFormulations = formulations
      .map((formulation) => {
        const expirationDate = new Date(formulation.fechaFormulacion);

        expirationDate.setMonth(
          expirationDate.getMonth() + formulation.vigenciaMeses,
        );

        return {
          ...formulation,
          fechaVencimiento: expirationDate,
        };
      })
      .filter((formulation) => formulation.fechaVencimiento >= now);

    return {
      paciente: patient,
      totalFormulacionesVigentes: activeFormulations.length,
      formulaciones: activeFormulations,
    };
  }
}

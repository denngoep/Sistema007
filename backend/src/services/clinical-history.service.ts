import type { Prisma } from '../generated/prisma/client';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ClinicalHistoryRepository } from '../repositories/clinical-history.repository';
import { CreateClinicalAttentionDto } from '../dto/create-clinical-attention.dto';
import { effectiveRoles } from '../auth/authorization.policy';

@Injectable()
export class ClinicalHistoryService {
  constructor(
    private readonly clinicalHistoryRepository: ClinicalHistoryRepository,
  ) {}

  // CONSULTAR HISTORIA CLÍNICA

  async getClinicalHistoryByPatientId(pacienteId: number) {
    const clinicalHistory =
      await this.clinicalHistoryRepository.findByPatientId(pacienteId);

    if (!clinicalHistory) {
      throw new NotFoundException('Paciente no encontrado');
    }

    if (!clinicalHistory.historiaClinica) {
      throw new NotFoundException(
        'El paciente no tiene una historia clínica registrada',
      );
    }

    return clinicalHistory;
  }

  // REGISTRAR ATENCIÓN CLÍNICA

  async createClinicalAttention(
    createClinicalAttentionDto: CreateClinicalAttentionDto,
    profesionalId: number,
    tx?: Prisma.TransactionClient,
  ) {
    const {
      pacienteId,
      motivoConsulta,
      enfermedadActual,
      evolucion,
      examenFisico,
      diagnostico,
      planManejo,
      observaciones,
      presionSistolica,
      presionDiastolica,
      frecuenciaCardiaca,
      frecuenciaRespiratoria,
      temperatura,
      saturacionOxigeno,
      peso,
      talla,
    } = createClinicalAttentionDto;

    // VALIDAR PROFESIONAL AUTENTICADO

    if (!Number.isSafeInteger(profesionalId) || profesionalId <= 0) {
      throw new ForbiddenException(
        'No se pudo identificar al profesional autenticado',
      );
    }

    // VALIDAR PACIENTE

    const clinicalHistory =
      await this.clinicalHistoryRepository.findByPatientId(pacienteId, tx);

    if (!clinicalHistory) {
      throw new NotFoundException('Paciente no encontrado');
    }

    if (!clinicalHistory.historiaClinica) {
      throw new NotFoundException(
        'El paciente no tiene una historia clínica registrada',
      );
    }

    if (!clinicalHistory.paciente.activo) {
      throw new BadRequestException('El paciente se encuentra inactivo');
    }

    // VALIDAR AUTORIZACIÓN DEL MÉDICO

    const professional =
      await this.clinicalHistoryRepository.findProfessionalById(
        profesionalId,
        tx,
      );

    if (!professional) {
      throw new NotFoundException('Profesional no encontrado');
    }

    if (
      !professional.activo ||
      !effectiveRoles(professional).includes('MEDICO')
    ) {
      throw new ForbiddenException(
        'El profesional debe estar activo y autorizado como médico',
      );
    }

    // VALIDAR PRESIÓN ARTERIAL

    const hasSystolic = presionSistolica != null;
    const hasDiastolic = presionDiastolica != null;

    if (hasSystolic !== hasDiastolic) {
      throw new BadRequestException(
        'Debe registrar ambos valores de presión arterial o dejar ambos campos vacíos',
      );
    }

    if (
      presionSistolica != null &&
      presionDiastolica != null &&
      presionSistolica < presionDiastolica
    ) {
      throw new BadRequestException(
        'La presión sistólica no puede ser inferior a la presión diastólica. Verifique la medición registrada',
      );
    }

    // GENERAR CONSECUTIVO DE INGRESO

    const lastAttention =
      await this.clinicalHistoryRepository.findLastClinicalAttention(tx);

    let nextAdmissionNumber = 1;

    /*
     * Compatible con números históricos:
     *
     * ING-2026-001
     * ING-2026-002
     *
     * Y con el formato actual:
     *
     * 00003
     * 00004
     */

    if (lastAttention) {
      const match = lastAttention.numeroIngreso.match(/(\d+)$/);

      if (match) {
        const lastNumber = Number.parseInt(match[1], 10);

        if (!Number.isNaN(lastNumber)) {
          nextAdmissionNumber = lastNumber + 1;
        }
      }
    }

    const numeroIngreso = nextAdmissionNumber.toString().padStart(5, '0');

    // VALIDAR QUE EL INGRESO NO EXISTA

    const existingAttention =
      await this.clinicalHistoryRepository.findAttentionByAdmissionNumber(
        numeroIngreso,
        tx,
      );

    if (existingAttention) {
      throw new BadRequestException(
        'Ya existe una atención clínica con este número de ingreso',
      );
    }

    // REGISTRAR ATENCIÓN Y VALORACIÓN CLÍNICA

    const attention =
      await this.clinicalHistoryRepository.createClinicalAttention(
        clinicalHistory.historiaClinica.id,
        profesionalId,
        numeroIngreso,
        motivoConsulta.trim(),
        evolucion.trim(),
        diagnostico.trim(),
        observaciones?.trim() || undefined,
        tx,
        {
          enfermedadActual,
          examenFisico,
          planManejo,
          presionSistolica,
          presionDiastolica,
          frecuenciaCardiaca,
          frecuenciaRespiratoria,
          temperatura,
          saturacionOxigeno,
          peso,
          talla,
        },
      );

    return {
      message: 'Atención clínica registrada correctamente',
      numeroIngreso,
      atencionClinica: attention,
    };
  }
}

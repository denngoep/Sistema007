import type { Prisma } from '../generated/prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFormulationDto } from '../dto/create-formulation.dto';
import { CreatePatientDiagnosisDto } from '../dto/create-patient-diagnosis.dto';

@Injectable()
export class FormulationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // NORMALIZAR CÓDIGOS CIE-10

  private normalizeCie10Code(codigo: string): string {
    return codigo.trim().replace(/\./g, '').toUpperCase();
  }

  // CONSULTAR DIAGNÓSTICO EN EL CATÁLOGO OFICIAL

  findCatalogDiagnosisByCode(
    codigoCie10: string,
    tx?: Prisma.TransactionClient,
  ) {
    const codigo = this.normalizeCie10Code(codigoCie10);

    return (tx ?? this.prisma).catalogoCie10.findFirst({
      where: {
        codigo,
        activo: true,
      },
      select: {
        id: true,
        codigo: true,
        nombre: true,
        descripcion: true,
        aplicaSexo: true,
        edadMinima: true,
        edadMaxima: true,
        fuente: true,
      },
    });
  }

  findMedicationById(id: number, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).medicamento.findFirst({
      where: { id, activo: true },
      include: { catalogoIum: true },
    });
  }

  findCatalogMedicationIumById(id: number, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).catalogoMedicamentosIUM.findFirst({
      where: { id, activo: true },
    });
  }

  // CONSULTAR ATENCIÓN CLÍNICA

  findClinicalCareById(
    atencionClinicaId: number,
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).atencionClinica.findUnique({
      where: {
        id: atencionClinicaId,
      },
      include: {
        historiaClinica: {
          include: {
            paciente: true,
          },
        },
        profesional: {
          select: {
            id: true,
            nombre: true,
            correo: true,
            rol: true,
            activo: true,
          },
        },
      },
    });
  }

  // CONSULTAR DIAGNÓSTICO DEL PACIENTE

  findDiagnosisById(
    diagnosticoPacienteId: number,
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).diagnosticoPaciente.findUnique({
      where: {
        id: diagnosticoPacienteId,
      },
      include: {
        esquemas: {
          where: {
            estado: 'ACTIVO',
          },
          orderBy: {
            fechaInicio: 'desc',
          },
          take: 1,
          include: {
            medicamentos: true,
          },
        },
      },
    });
  }

  // CONSULTAR DIAGNÓSTICOS ACTIVOS

  findActiveDiagnosesByPatient(patientId: number) {
    return this.prisma.diagnosticoPaciente.findMany({
      where: {
        activo: true,
        historiaClinica: {
          pacienteId: patientId,
        },
      },
      orderBy: {
        fechaDiagnostico: 'desc',
      },
      select: {
        id: true,
        historiaClinicaId: true,
        atencionClinicaId: true,
        nombre: true,
        codigoCie10: true,
        tipo: true,
        requiereEsquema: true,
        fechaDiagnostico: true,
        observaciones: true,
        activo: true,
      },
    });
  }

  // VERIFICAR DIAGNÓSTICOS DUPLICADOS

  findDiagnosisByCodeAndPatient(
    patientId: number,
    codigoCie10: string,
    tx?: Prisma.TransactionClient,
  ) {
    const normalizedCode = this.normalizeCie10Code(codigoCie10);

    const formattedCode =
      normalizedCode.length > 3
        ? `${normalizedCode.slice(0, 3)}.${normalizedCode.slice(3)}`
        : normalizedCode;

    const possibleCodes = [...new Set([normalizedCode, formattedCode])];

    return (tx ?? this.prisma).diagnosticoPaciente.findFirst({
      where: {
        codigoCie10: {
          in: possibleCodes,
        },
        activo: true,
        historiaClinica: {
          pacienteId: patientId,
        },
      },
    });
  }

  // CONSULTAR PACIENTE

  findPatientById(patientId: number, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).paciente.findUnique({
      where: {
        id: patientId,
      },
      select: {
        id: true,
        tipoDocumento: true,
        numeroDocumento: true,
        nombres: true,
        apellidos: true,
        activo: true,
        historiaClinica: {
          select: {
            id: true,
          },
        },
      },
    });
  }

  // REGISTRAR DIAGNÓSTICO DEL PACIENTE

  createPatientDiagnosis(
    historiaClinicaId: number,
    createPatientDiagnosisDto: CreatePatientDiagnosisDto,
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).diagnosticoPaciente.create({
      data: {
        historiaClinicaId,

        atencionClinicaId: createPatientDiagnosisDto.atencionClinicaId,

        nombre: createPatientDiagnosisDto.nombre.trim(),

        codigoCie10: this.normalizeCie10Code(
          createPatientDiagnosisDto.codigoCie10,
        ),

        tipo: createPatientDiagnosisDto.tipo,

        requiereEsquema: createPatientDiagnosisDto.requiereEsquema ?? false,

        observaciones: createPatientDiagnosisDto.observaciones?.trim() || null,

        activo: true,
      },
      select: {
        id: true,
        historiaClinicaId: true,
        atencionClinicaId: true,
        nombre: true,
        codigoCie10: true,
        tipo: true,
        requiereEsquema: true,
        fechaDiagnostico: true,
        observaciones: true,
        activo: true,
      },
    });
  }

  // CONSULTAR FORMULACIONES VIGENTES

  findActiveFormulationsByPatient(patientId: number) {
    return this.prisma.formulacion.findMany({
      where: {
        estado: 'VIGENTE',
        atencionClinica: {
          historiaClinica: {
            pacienteId: patientId,
          },
        },
      },
      orderBy: {
        fechaFormulacion: 'desc',
      },
      include: {
        diagnosticoPaciente: {
          select: {
            id: true,
            nombre: true,
            codigoCie10: true,
            tipo: true,
            requiereEsquema: true,
          },
        },
        medicamentos: true,
        atencionClinica: {
          select: {
            id: true,
            numeroIngreso: true,
            fechaAtencion: true,
            profesional: {
              select: {
                id: true,
                nombre: true,
                rol: true,
              },
            },
          },
        },
      },
    });
  }

  // REGISTRAR FORMULACIÓN MÉDICA

  create(
    createFormulationDto: CreateFormulationDto,
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).formulacion.create({
      data: {
        atencionClinicaId: createFormulationDto.atencionClinicaId,

        diagnosticoPacienteId: createFormulationDto.diagnosticoPacienteId,

        vigenciaMeses: createFormulationDto.vigenciaMeses,

        indicaciones: createFormulationDto.indicaciones,

        medicamentos: {
          create: createFormulationDto.medicamentos.map((medicamento) => ({
            medicamentoId: medicamento.medicamentoId,

            catalogoIumId: medicamento.catalogoIumId,

            medicamento: medicamento.medicamento,

            concentracion: medicamento.concentracion,

            formaFarmaceutica: medicamento.formaFarmaceutica,

            dosis: medicamento.dosis,

            frecuencia: medicamento.frecuencia,

            duracion: medicamento.duracion,

            cantidad: medicamento.cantidad,

            viaAdministracion: medicamento.viaAdministracion,

            observaciones: medicamento.observaciones,
          })),
        },
      },
      include: {
        atencionClinica: {
          include: {
            historiaClinica: {
              include: {
                paciente: true,
              },
            },
            profesional: {
              select: {
                id: true,
                nombre: true,
                correo: true,
                rol: true,
                activo: true,
              },
            },
          },
        },
        diagnosticoPaciente: {
          select: {
            id: true,
            nombre: true,
            codigoCie10: true,
            tipo: true,
            requiereEsquema: true,
            activo: true,
          },
        },
        medicamentos: true,
      },
    });
  }
}

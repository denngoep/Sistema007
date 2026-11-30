import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { PatientsRepository } from '../repositories/patients.repository';
import { CreatePatientDto } from '../dto/create-patient.dto';
import { UpdatePatientDto } from '../dto/update-patient.dto';
import type { Prisma } from '../generated/prisma/client';

@Injectable()
export class PatientsService {
  constructor(private readonly patientsRepository: PatientsRepository) {}

  getPatients() {
    return this.patientsRepository.findAll();
  }

  // CONSULTA PAGINADA DE PACIENTES

  async searchPatients(
    query: Record<string, string | undefined>,
    allowClinicalSearch = false,
  ) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 10);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      ![10, 20, 25, 50].includes(limit)
    ) {
      throw new BadRequestException('Paginación no válida');
    }

    if (query.estado && !['ACTIVO', 'INACTIVO'].includes(query.estado)) {
      throw new BadRequestException('Estado no válido');
    }

    const search = query.search?.trim();
    const numeroDocumento = query.numeroDocumento?.trim();
    const nombre = query.nombre?.trim();
    const numeroIngreso = query.numeroIngreso?.trim();

    if (numeroIngreso && !allowClinicalSearch) {
      throw new BadRequestException(
        'La búsqueda por ingreso requiere acceso clínico autorizado',
      );
    }

    const conditions: Prisma.PacienteWhereInput[] = [];

    // FILTRO POR ESTADO

    if (query.estado) {
      conditions.push({
        activo: query.estado === 'ACTIVO',
      });
    }

    // BÚSQUEDA GENERAL

    if (search) {
      conditions.push({
        OR: [
          { nombres: { contains: search } },
          { apellidos: { contains: search } },
          { numeroDocumento: { contains: search } },
        ],
      });
    }

    // FILTRO POR DOCUMENTO

    if (numeroDocumento) {
      conditions.push({
        numeroDocumento: {
          contains: numeroDocumento,
        },
      });
    }

    // FILTRO POR NOMBRE Y APELLIDO

    if (nombre) {
      const palabras = nombre.split(/\s+/).filter(Boolean);

      for (const palabra of palabras) {
        conditions.push({
          OR: [
            {
              nombres: {
                contains: palabra,
              },
            },
            {
              apellidos: {
                contains: palabra,
              },
            },
          ],
        });
      }
    }

    // FILTRO POR INGRESO CLÍNICO

    if (numeroIngreso) {
      conditions.push({
        historiaClinica: {
          is: {
            atenciones: {
              some: {
                numeroIngreso: {
                  equals: numeroIngreso,
                },
              },
            },
          },
        },
      });
    }

    const where: Prisma.PacienteWhereInput =
      conditions.length > 0 ? { AND: conditions } : {};

    const [total, patients] = await this.patientsRepository.findPage(
      where,
      page,
      limit,
    );

    return {
      patients,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ACTUALIZACIÓN DE PACIENTES

  async updatePatient(id: number, updatePatientDto: UpdatePatientDto) {
    if (updatePatientDto.numeroDocumento) {
      const existingPatient = await this.patientsRepository.findByDocument(
        updatePatientDto.numeroDocumento,
      );

      if (existingPatient && existingPatient.id !== id) {
        throw new ConflictException(
          'El número de documento ya se encuentra registrado',
        );
      }
    }

    const data: {
      tipoDocumento?: string;
      numeroDocumento?: string;
      nombres?: string;
      apellidos?: string;
      fechaNacimiento?: Date;
      telefono?: string;
      correo?: string;
    } = {
      tipoDocumento: updatePatientDto.tipoDocumento,
      numeroDocumento: updatePatientDto.numeroDocumento,
      nombres: updatePatientDto.nombres,
      apellidos: updatePatientDto.apellidos,
      telefono: updatePatientDto.telefono,
      correo: updatePatientDto.correo,
    };

    if (updatePatientDto.fechaNacimiento) {
      data.fechaNacimiento = new Date(updatePatientDto.fechaNacimiento);
    }

    const patient = await this.patientsRepository.update(id, data);

    return {
      message: 'Paciente actualizado correctamente',
      patient,
    };
  }

  // REGISTRO DE PACIENTES

  async createPatient(createPatientDto: CreatePatientDto) {
    const existingPatient = await this.patientsRepository.findByDocument(
      createPatientDto.numeroDocumento,
    );

    if (existingPatient) {
      throw new ConflictException('El paciente ya se encuentra registrado');
    }

    const patient = await this.patientsRepository.create({
      tipoDocumento: createPatientDto.tipoDocumento,
      numeroDocumento: createPatientDto.numeroDocumento,
      nombres: createPatientDto.nombres,
      apellidos: createPatientDto.apellidos,
      fechaNacimiento: new Date(createPatientDto.fechaNacimiento),
      telefono: createPatientDto.telefono,
      correo: createPatientDto.correo,
    });

    return {
      message: 'Paciente registrado correctamente',
      patient,
    };
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';

import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { RolUsuario } from '../generated/prisma/enums';

import { CreateFormulationDto } from '../dto/create-formulation.dto';
import { CreatePatientDiagnosisDto } from '../dto/create-patient-diagnosis.dto';
import { FormulationsService } from '../services/formulations.service';
import { hasFunctionalTestAccess } from '../testing/functional-test-access.service';
import {
  hasAuthorizedRole,
  type PermissionKey,
} from '../auth/authorization.policy';

type AuthenticatedRequest = Request & {
  user?: { sub: number };
};

const READ_ROLES: RolUsuario[] = ['ADMINISTRADOR', 'MEDICO', 'ENFERMERO'];

const WRITE_ROLES: RolUsuario[] = ['MEDICO'];

@Controller('formulations')
@UseGuards(JwtAuthGuard)
export class FormulationsController {
  constructor(
    private readonly formulationsService: FormulationsService,
    private readonly prisma: PrismaService,
  ) {}

  // VALIDACIÓN DE ACCESO CLÍNICO

  private async requireClinicalAccess(
    request: AuthenticatedRequest,
    allowedRoles: RolUsuario[],
    permission: PermissionKey,
  ): Promise<void> {
    const usuarioId = request.user?.sub;

    if (!usuarioId || !Number.isInteger(usuarioId) || usuarioId <= 0) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: {
        id: usuarioId,
      },
      select: {
        activo: true,
        rol: true,
        roles: { select: { rol: true } },
        permisos: { select: { permiso: true, permitido: true } },
      },
    });

    if (
      !usuario?.activo ||
      (!hasAuthorizedRole(usuario, allowedRoles, permission) &&
        !(await hasFunctionalTestAccess(this.prisma, usuarioId)))
    ) {
      throw new ForbiddenException(
        'No tienes permisos para realizar esta operación clínica',
      );
    }
  }

  // CONSULTAR CATÁLOGO OFICIAL CIE-10

  @Get('catalog/cie10')
  async searchCie10(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
  ) {
    await this.requireClinicalAccess(request, READ_ROLES, 'FORMULATIONS_READ');

    if (search !== undefined && typeof search !== 'string') {
      throw new BadRequestException('El término de búsqueda no es válido');
    }

    const term = search?.trim() ?? '';

    if (term.length > 100) {
      throw new BadRequestException(
        'La búsqueda no puede superar los 100 caracteres',
      );
    }

    if (term.length < 2) {
      return {
        totalResultados: 0,
        diagnosticos: [],
      };
    }

    const words = term.split(/\s+/);

    const diagnosticos = await this.prisma.catalogoCie10.findMany({
      where: {
        activo: true,

        AND: words.map((word) => ({
          OR: [
            {
              codigo: {
                startsWith: word.replace(/\./g, '').toUpperCase(),
              },
            },
            {
              nombre: {
                contains: word,
              },
            },
            {
              descripcion: {
                contains: word,
              },
            },
          ].filter((condition) =>
            condition.codigo ? Boolean(condition.codigo.startsWith) : true,
          ),
        })),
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

      orderBy: {
        codigo: 'asc',
      },

      take: 30,
    });

    return {
      totalResultados: diagnosticos.length,
      diagnosticos,
    };
  }

  // CONSULTAR CATÁLOGO DE MEDICAMENTOS

  @Get('catalog/medications')
  async searchMedications(
    @Req() request: AuthenticatedRequest,
    @Query('search') search?: string,
  ) {
    await this.requireClinicalAccess(request, READ_ROLES, 'FORMULATIONS_READ');

    if (search !== undefined && typeof search !== 'string') {
      throw new BadRequestException('El término de búsqueda no es válido');
    }

    const term = search?.trim() ?? '';

    if (term.length > 100) {
      throw new BadRequestException(
        'La búsqueda no puede superar los 100 caracteres',
      );
    }

    if (term.length < 2) {
      return {
        totalResultados: 0,
        medicamentos: [],
      };
    }

    const words = term.split(/\s+/);

    const medicamentosInternos = await this.prisma.medicamento.findMany({
      where: {
        activo: true,

        AND: words.map((word) => ({
          OR: [
            {
              nombre: {
                contains: word,
              },
            },
            {
              concentracion: {
                contains: word,
              },
            },
            {
              formaFarmaceutica: {
                contains: word,
              },
            },
          ],
        })),
      },

      select: {
        id: true,
        nombre: true,
        concentracion: true,
        formaFarmaceutica: true,
        viaAdministracion: true,
      },

      orderBy: [
        { nombre: 'asc' },
        { concentracion: 'asc' },
        { formaFarmaceutica: 'asc' },
      ],

      take: 30,
    });

    // El catálogo IUM complementa, pero nunca sustituye, los medicamentos
    // internos vinculados con inventario y dispensación.
    const medicamentosIum = await this.prisma.catalogoMedicamentosIUM
      .findMany({
        where: {
          activo: true,
          AND: words.map((word) => ({
            OR: [
              { codigoIumNivelI: { startsWith: word.toUpperCase() } },
              { principioActivo: { contains: word } },
              { concentracion: { contains: word } },
              { formaFarmaceutica: { contains: word } },
              { presentacionFuente: { contains: word } },
            ],
          })),
        },
        select: {
          id: true,
          codigoIumNivelI: true,
          principioActivo: true,
          concentracion: true,
          formaFarmaceutica: true,
          viaAdministracion: true,
          presentacionFuente: true,
          inconsistenciasFuente: true,
        },
        orderBy: [{ principioActivo: 'asc' }, { codigoIumNivelI: 'asc' }],
        take: 30,
      })
      .catch((error: unknown) => {
        if ((error as { code?: string }).code === 'P2021') return [];
        throw error;
      });

    const medicamentos = [
      ...medicamentosInternos.map((medicamento) => ({
        ...medicamento,
        medicamentoId: medicamento.id,
        catalogoIumId: null,
        origen: 'INTERNO' as const,
        codigoIumNivelI: null,
        presentacionFuente: null,
      })),
      ...medicamentosIum.map((medicamento) => ({
        id: medicamento.id,
        medicamentoId: null,
        catalogoIumId: medicamento.id,
        nombre:
          medicamento.principioActivo ??
          medicamento.presentacionFuente ??
          'IUM sin nombre verificable',
        concentracion: medicamento.concentracion,
        formaFarmaceutica: medicamento.formaFarmaceutica,
        viaAdministracion: medicamento.viaAdministracion,
        origen: 'IUM_SISPRO' as const,
        codigoIumNivelI: medicamento.codigoIumNivelI,
        presentacionFuente: medicamento.presentacionFuente,
        camposPendientesConfirmacion:
          medicamento.inconsistenciasFuente &&
          typeof medicamento.inconsistenciasFuente === 'object' &&
          !Array.isArray(medicamento.inconsistenciasFuente)
            ? Object.keys(medicamento.inconsistenciasFuente)
            : [],
      })),
    ]
      .sort((a, b) =>
        `${a.nombre} ${a.concentracion ?? ''}`.localeCompare(
          `${b.nombre} ${b.concentracion ?? ''}`,
          'es-CO',
        ),
      )
      .slice(0, 30);

    return { totalResultados: medicamentos.length, medicamentos };
  }

  // REGISTRAR FORMULACIÓN

  @Post()
  async createFormulation(
    @Req() request: AuthenticatedRequest,
    @Body() createFormulationDto: CreateFormulationDto,
  ) {
    await this.requireClinicalAccess(
      request,
      WRITE_ROLES,
      'FORMULATIONS_WRITE',
    );

    return this.formulationsService.createFormulation(createFormulationDto);
  }

  // REGISTRAR DIAGNÓSTICO

  @Post('diagnoses')
  async createPatientDiagnosis(
    @Req() request: AuthenticatedRequest,
    @Body()
    createPatientDiagnosisDto: CreatePatientDiagnosisDto,
  ) {
    await this.requireClinicalAccess(
      request,
      WRITE_ROLES,
      'FORMULATIONS_WRITE',
    );

    return this.formulationsService.createPatientDiagnosis(
      createPatientDiagnosisDto,
    );
  }

  // CONSULTAR DIAGNÓSTICOS ACTIVOS

  @Get('patient/:patientId/diagnoses')
  async getActiveDiagnosesByPatient(
    @Req() request: AuthenticatedRequest,
    @Param('patientId', ParseIntPipe) patientId: number,
  ) {
    await this.requireClinicalAccess(request, READ_ROLES, 'FORMULATIONS_READ');

    return this.formulationsService.getActiveDiagnosesByPatient(patientId);
  }

  // CONSULTAR FORMULACIONES VIGENTES

  @Get('patient/:patientId/active')
  async getActiveFormulationsByPatient(
    @Req() request: AuthenticatedRequest,
    @Param('patientId', ParseIntPipe) patientId: number,
  ) {
    await this.requireClinicalAccess(request, READ_ROLES, 'FORMULATIONS_READ');

    return this.formulationsService.getActiveFormulationsByPatient(patientId);
  }
}

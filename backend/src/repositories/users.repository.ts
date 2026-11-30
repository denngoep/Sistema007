import type { Prisma } from '../generated/prisma/client';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { RolUsuario } from '../generated/prisma/enums';

const USER_SELECT = {
  id: true,
  nombre: true,
  nombreUsuario: true,
  correo: true,
  rol: true,
  roles: {
    select: {
      rol: true,
    },
  },
  permisos: {
    where: {
      permitido: false,
    },
    select: {
      permiso: true,
      permitido: true,
    },
  },
  servicioId: true,
  esCoordinador: true,
  servicio: {
    select: {
      id: true,
      codigo: true,
      nombre: true,
      activo: true,
    },
  },
  activo: true,
  debeCambiarPassword: true,
  intentosFallidos: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UsuarioSelect;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(work, {
      isolationLevel: 'Serializable',
    });
  }

  findActor(id: number, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).usuario.findUnique({
      where: { id },
      select: {
        id: true,
        activo: true,
        rol: true,
        roles: {
          select: {
            rol: true,
          },
        },
        permisos: {
          select: {
            permiso: true,
            permitido: true,
          },
        },
        servicioId: true,
        esCoordinador: true,
        servicio: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
            activo: true,
          },
        },
      },
    });
  }

  findService(id: number, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).servicio.findUnique({
      where: { id },
    });
  }

  listServices(tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).servicio.findMany({
      where: {
        activo: true,
      },
      orderBy: {
        codigo: 'asc',
      },
    });
  }

  countActiveAdministrators(tx: Prisma.TransactionClient) {
    return tx.usuario.count({
      where: {
        activo: true,
        OR: [
          {
            rol: RolUsuario.ADMINISTRADOR,
          },
          {
            roles: {
              some: {
                rol: RolUsuario.ADMINISTRADOR,
              },
            },
          },
        ],
      },
    });
  }

  findByEmail(correo: string, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).usuario.findUnique({
      where: {
        correo,
      },
    });
  }

  findByUsername(nombreUsuario: string, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).usuario.findFirst({
      where: {
        nombreUsuario: nombreUsuario.trim().toUpperCase(),
      },
      select: {
        id: true,
        nombreUsuario: true,
      },
    });
  }

  async replaceRolesAndRestrictions(
    usuarioId: number,
    roles: RolUsuario[],
    permisosRestringidos: string[],
    tx: Prisma.TransactionClient,
  ) {
    const uniqueRoles = [...new Set(roles)];

    const uniqueRestrictions = [...new Set(permisosRestringidos)];

    await tx.usuarioRol.deleteMany({
      where: {
        usuarioId,
      },
    });

    await tx.usuarioPermiso.deleteMany({
      where: {
        usuarioId,
      },
    });

    if (uniqueRoles.length > 0) {
      await tx.usuarioRol.createMany({
        data: uniqueRoles.map((rol) => ({
          usuarioId,
          rol,
        })),
      });
    }

    if (uniqueRestrictions.length > 0) {
      await tx.usuarioPermiso.createMany({
        data: uniqueRestrictions.map((permiso) => ({
          usuarioId,
          permiso,
          permitido: false,
        })),
      });
    }
  }

  findAll(where: Prisma.UsuarioWhereInput = {}, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).usuario.findMany({
      where,
      select: USER_SELECT,
      orderBy: {
        id: 'asc',
      },
    });
  }

  findPage(
    where: Prisma.UsuarioWhereInput,
    page: number,
    limit: number,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;

    return Promise.all([
      client.usuario.count({
        where,
      }),

      client.usuario.findMany({
        where,
        select: USER_SELECT,
        orderBy: [
          {
            id: 'asc',
          },
        ],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
  }

  update(
    id: number,
    data: {
      nombre?: string;
      nombreUsuario?: string;
      correo?: string;
      password?: string;
      rol?: RolUsuario;
      servicioId?: number | null;
      esCoordinador?: boolean;
      debeCambiarPassword?: boolean;
    },
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).usuario.update({
      where: {
        id,
      },
      data,
      select: USER_SELECT,
    });
  }

  updateStatus(id: number, activo: boolean, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).usuario.update({
      where: {
        id,
      },
      data: {
        activo,
      },
      select: USER_SELECT,
    });
  }

  create(
    nombre: string,
    nombreUsuario: string,
    correo: string,
    password: string,
    rol: RolUsuario,
    servicioId?: number,
    tx?: Prisma.TransactionClient,
  ) {
    return (tx ?? this.prisma).usuario.create({
      data: {
        nombre,
        nombreUsuario,
        correo,
        password,
        rol,
        servicioId,
        esCoordinador: false,
        debeCambiarPassword: true,
      },
      select: USER_SELECT,
    });
  }
}

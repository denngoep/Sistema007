import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { Prisma } from '../generated/prisma/client';
import { RolUsuario } from '../generated/prisma/enums';
import { UsersRepository } from '../repositories/users.repository';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UpdateUserStatusDto } from '../dto/update-user-status.dto';
import { UpdateUserScopeDto } from '../dto/update-user-scope.dto';
import {
  managementPermissions,
  requireManager,
  requireManagedTarget,
  SERVICE_ROLES,
} from '../users/user-management.policy';
import { PERMISSION_MODULES } from '../auth/authorization.policy';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  private normalizeUsername(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 64);
  }

  private usernameBase(nombre: string): string {
    const parts = nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    if (!parts.length) return '';

    if (parts.length === 1) {
      return parts[0].slice(0, 12);
    }

    const firstName = parts[0];

    const firstSurname = parts.length >= 4 ? parts[parts.length - 2] : parts[1];

    const secondSurname = parts.length >= 3 ? parts[parts.length - 1] : '';

    return (
      firstName.slice(0, 3) +
      firstSurname.slice(0, 3) +
      secondSurname.slice(0, 1)
    );
  }

  private async availableUsername(
    requested: string | undefined,
    nombre: string,
    tx: Prisma.TransactionClient,
    excludingId?: number,
  ) {
    const base = requested?.trim()
      ? this.normalizeUsername(requested)
      : this.usernameBase(nombre);

    if (!base) {
      throw new BadRequestException('Nombre de usuario inválido');
    }

    if (requested?.trim()) {
      const existing = await this.usersRepository.findByUsername(base, tx);

      if (existing && existing.id !== excludingId) {
        throw new ConflictException(
          'El nombre de usuario ya se encuentra registrado',
        );
      }

      return base;
    }

    for (let suffix = 0; suffix < 1000; suffix++) {
      const candidate = suffix
        ? `${base.slice(0, 60)}${String(suffix).padStart(2, '0')}`
        : base;

      const existing = await this.usersRepository.findByUsername(candidate, tx);

      if (!existing || existing.id === excludingId) {
        return candidate;
      }
    }

    throw new ConflictException(
      'No fue posible generar un nombre de usuario único',
    );
  }

  private effectiveRoles(user: {
    rol: RolUsuario;
    roles?: { rol: RolUsuario }[];
  }): RolUsuario[] {
    return [
      ...new Set([user.rol, ...(user.roles ?? []).map((item) => item.rol)]),
    ];
  }

  private hasAdministratorRole(roles: readonly RolUsuario[]): boolean {
    return roles.includes(RolUsuario.ADMINISTRADOR);
  }

  private sameValues(
    first: readonly string[],
    second: readonly string[],
  ): boolean {
    const a = new Set(first);
    const b = new Set(second);

    return a.size === b.size && [...a].every((value) => b.has(value));
  }

  private validateRolesAndRestrictions(
    primaryRole: RolUsuario,
    roles: RolUsuario[],
    restricted: string[] | undefined,
    allowedRoles: readonly RolUsuario[],
  ) {
    if (!roles.length) {
      throw new BadRequestException('Debes seleccionar al menos un rol');
    }

    if (!roles.includes(primaryRole)) {
      throw new BadRequestException(
        'El rol principal debe pertenecer a los roles asignados',
      );
    }

    if (
      !allowedRoles.includes(primaryRole) ||
      roles.some((role) => !allowedRoles.includes(role))
    ) {
      throw new ForbiddenException('Rol fuera del alcance autorizado');
    }

    const keys = new Set<string>(Object.values(PERMISSION_MODULES).flat());

    if ((restricted ?? []).some((permission) => !keys.has(permission))) {
      throw new BadRequestException('Permiso individual no válido');
    }
  }

  private async actor(id: number, tx?: Prisma.TransactionClient) {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new UnauthorizedException('Usuario no autenticado');
    }

    const actor = await this.usersRepository.findActor(id, tx);

    if (!actor) {
      throw new ForbiddenException('Usuario no autorizado');
    }

    if (!actor.activo) {
      throw new ForbiddenException('Usuario inactivo');
    }

    return actor;
  }

  private requireAdministrator(
    actor: Awaited<ReturnType<UsersService['actor']>>,
  ) {
    const permissions = requireManager(actor);

    if (!permissions.isAdmin) {
      throw new ForbiddenException(
        'Solo el administrador puede gestionar usuarios',
      );
    }

    return permissions;
  }

  private async transaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.usersRepository.transaction(work);
      } catch (error: unknown) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? error.code
            : undefined;

        if (code === 'P2034' && attempt < 2) {
          continue;
        }

        if (code === 'P2034') {
          throw new ConflictException(
            'El alcance cambió durante la operación. Vuelve a intentarlo.',
          );
        }

        if (code === 'P2002') {
          throw new ConflictException(
            'El correo o nombre de usuario ya se encuentra registrado',
          );
        }

        throw error;
      }
    }

    throw new ConflictException('No se pudo completar la operación');
  }

  async getPermissions(actorId: number) {
    const actor = await this.actor(actorId);
    const permissions = managementPermissions(actor);

    return {
      ...permissions,
      services: permissions.isAdmin
        ? await this.usersRepository.listServices()
        : actor.servicio?.activo
          ? [actor.servicio]
          : [],
    };
  }

  getUsers(actorId: number) {
    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      this.requireAdministrator(actor);

      return this.usersRepository.findAll({}, tx);
    });
  }

  async searchUsers(
    actorId: number,
    query: Record<string, string | undefined>,
  ) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 10);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      ![10, 20, 50].includes(limit)
    ) {
      throw new BadRequestException('Paginación no válida');
    }

    if (
      query.rol &&
      !Object.values(RolUsuario).includes(query.rol as RolUsuario)
    ) {
      throw new BadRequestException('Rol no válido');
    }

    if (query.estado && !['ACTIVO', 'INACTIVO'].includes(query.estado)) {
      throw new BadRequestException('Estado no válido');
    }

    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      this.requireAdministrator(actor);

      const search = query.search?.trim();

      const filters: Prisma.UsuarioWhereInput = {
        ...(query.estado
          ? {
              activo: query.estado === 'ACTIVO',
            }
          : {}),

        AND: [
          ...(query.rol
            ? [
                {
                  OR: [
                    {
                      rol: query.rol as RolUsuario,
                    },
                    {
                      roles: {
                        some: {
                          rol: query.rol as RolUsuario,
                        },
                      },
                    },
                  ],
                },
              ]
            : []),

          ...(search
            ? [
                {
                  OR: [
                    {
                      nombre: {
                        contains: search,
                      },
                    },
                    {
                      nombreUsuario: {
                        contains: search,
                      },
                    },
                    {
                      correo: {
                        contains: search,
                      },
                    },
                  ],
                },
              ]
            : []),
        ],
      };

      const [total, users] = await this.usersRepository.findPage(
        filters,
        page,
        limit,
        tx,
      );

      return {
        users,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    });
  }

  getUser(id: number, actorId: number) {
    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      this.requireAdministrator(actor);

      requireManagedTarget(actor, await this.usersRepository.findActor(id, tx));

      return (await this.usersRepository.findAll({ id }, tx))[0];
    });
  }

  private async validateServiceRoles(
    servicioId: number | null | undefined,
    roles: readonly RolUsuario[],
    tx: Prisma.TransactionClient,
  ) {
    if (servicioId == null) return;

    const service = await this.usersRepository.findService(servicioId, tx);

    if (
      !service?.activo ||
      roles.some((rol) => !SERVICE_ROLES[service.codigo]?.includes(rol))
    ) {
      throw new BadRequestException(
        'El servicio debe estar activo y ser compatible con todos los roles asignados',
      );
    }
  }

  async createUser(dto: CreateUserDto, actorId: number) {
    this.requireAdministrator(await this.actor(actorId));

    const password = await bcrypt.hash(dto.password, 10);

    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      const permissions = this.requireAdministrator(actor);

      const roles = [...new Set(dto.roles ?? [dto.rol])];

      const restrictions = [...new Set(dto.permisosRestringidos ?? [])];

      this.validateRolesAndRestrictions(
        dto.rol,
        roles,
        restrictions,
        permissions.allowedRoles,
      );

      await this.validateServiceRoles(dto.servicioId, roles, tx);

      if (await this.usersRepository.findByEmail(dto.correo, tx)) {
        throw new ConflictException('El correo ya se encuentra registrado');
      }

      const nombreUsuario = await this.availableUsername(
        dto.nombreUsuario,
        dto.nombre,
        tx,
      );

      const user = await this.usersRepository.create(
        dto.nombre,
        nombreUsuario,
        dto.correo,
        password,
        dto.rol,
        dto.servicioId,
        tx,
      );

      await this.usersRepository.replaceRolesAndRestrictions(
        user.id,
        roles,
        restrictions,
        tx,
      );

      const updatedUser = (
        await this.usersRepository.findAll({ id: user.id }, tx)
      )[0];

      return {
        message: 'Usuario registrado correctamente',
        user: updatedUser,
      };
    });
  }

  async updateUser(id: number, dto: UpdateUserDto, actorId: number) {
    this.requireAdministrator(await this.actor(actorId));

    const hashed = dto.password
      ? await bcrypt.hash(dto.password, 10)
      : undefined;

    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      const permissions = this.requireAdministrator(actor);

      const target = requireManagedTarget(
        actor,
        await this.usersRepository.findActor(id, tx),
      );

      const currentRoles = this.effectiveRoles(target);

      const currentRestrictions = [
        ...new Set(
          (target.permisos ?? [])
            .filter((item) => !item.permitido)
            .map((item) => item.permiso),
        ),
      ];

      const primaryRole = dto.rol ?? target.rol;

      const roles = [
        ...new Set(
          dto.roles ??
            (dto.rol && dto.rol !== target.rol
              ? [dto.rol, ...currentRoles.filter((rol) => rol !== target.rol)]
              : currentRoles),
        ),
      ];

      const restrictions = [
        ...new Set(dto.permisosRestringidos ?? currentRestrictions),
      ];

      this.validateRolesAndRestrictions(
        primaryRole,
        roles,
        restrictions,
        permissions.allowedRoles,
      );

      const rolesChanged = !this.sameValues(currentRoles, roles);

      const restrictionsChanged = !this.sameValues(
        currentRestrictions,
        restrictions,
      );

      const primaryRoleChanged = primaryRole !== target.rol;

      if (
        id === actorId &&
        (rolesChanged || restrictionsChanged || primaryRoleChanged)
      ) {
        throw new ForbiddenException(
          'No puedes modificar tus propios privilegios',
        );
      }

      if (
        target.activo &&
        this.hasAdministratorRole(currentRoles) &&
        !this.hasAdministratorRole(roles) &&
        (await this.usersRepository.countActiveAdministrators(tx)) <= 1
      ) {
        throw new ConflictException('Debe conservarse un administrador activo');
      }

      if (target.esCoordinador && (primaryRoleChanged || rolesChanged)) {
        throw new BadRequestException(
          'Retira primero la coordinación antes de cambiar los roles',
        );
      }

      if (primaryRoleChanged || rolesChanged) {
        await this.validateServiceRoles(target.servicioId, roles, tx);
      }

      if (dto.correo) {
        const existing = await this.usersRepository.findByEmail(dto.correo, tx);

        if (existing && existing.id !== id) {
          throw new ConflictException('El correo ya se encuentra registrado');
        }
      }

      const nombreUsuario = dto.nombreUsuario?.trim()
        ? await this.availableUsername(
            dto.nombreUsuario,
            dto.nombre ?? target.id.toString(),
            tx,
            id,
          )
        : undefined;

      await this.usersRepository.update(
        id,
        {
          nombre: dto.nombre,
          nombreUsuario,
          correo: dto.correo,
          rol: primaryRoleChanged ? primaryRole : undefined,
          password: hashed,
          debeCambiarPassword: hashed && id !== actorId ? true : undefined,
        },
        tx,
      );

      if (
        rolesChanged ||
        restrictionsChanged ||
        primaryRoleChanged ||
        dto.roles !== undefined ||
        dto.permisosRestringidos !== undefined
      ) {
        await this.usersRepository.replaceRolesAndRestrictions(
          id,
          roles,
          restrictions,
          tx,
        );
      }

      const user = (await this.usersRepository.findAll({ id }, tx))[0];

      return {
        message: 'Usuario actualizado correctamente',
        user,
      };
    });
  }

  updateUserStatus(id: number, dto: UpdateUserStatusDto, actorId: number) {
    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      this.requireAdministrator(actor);

      const target = requireManagedTarget(
        actor,
        await this.usersRepository.findActor(id, tx),
      );

      const roles = this.effectiveRoles(target);

      if (
        !dto.activo &&
        target.activo &&
        this.hasAdministratorRole(roles) &&
        (await this.usersRepository.countActiveAdministrators(tx)) <= 1
      ) {
        throw new ConflictException('Debe conservarse un administrador activo');
      }

      if (id === actorId && !dto.activo) {
        throw new ForbiddenException('No puedes desactivar tu propia cuenta');
      }

      const user = await this.usersRepository.updateStatus(id, dto.activo, tx);

      return {
        message: dto.activo
          ? 'Usuario activado correctamente'
          : 'Usuario desactivado correctamente',
        user,
      };
    });
  }

  updateUserScope(id: number, dto: UpdateUserScopeDto, actorId: number) {
    return this.transaction(async (tx) => {
      const actor = await this.actor(actorId, tx);

      this.requireAdministrator(actor);

      if (actorId === id) {
        throw new ForbiddenException('No puedes modificar tu propio alcance');
      }

      const target = requireManagedTarget(
        actor,
        await this.usersRepository.findActor(id, tx),
      );

      const roles = this.effectiveRoles(target);

      if (
        dto.esCoordinador &&
        (dto.servicioId === null || this.hasAdministratorRole(roles))
      ) {
        throw new BadRequestException(
          'La coordinación requiere un servicio y un usuario operativo',
        );
      }

      await this.validateServiceRoles(dto.servicioId, roles, tx);

      const user = await this.usersRepository.update(id, dto, tx);

      return {
        message: 'Alcance actualizado correctamente',
        user,
      };
    });
  }
}

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { Prisma } from '../generated/prisma/client';
import { RolUsuario } from '../generated/prisma/enums';
import request from 'supertest';
import { UsersModule } from './users.module';
import { PrismaService } from '../prisma/prisma.service';
import { AuthRepository } from '../repositories/auth.repository';
import { MailService } from '../services/mail.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class {},
}));

describe('Service coordination HTTP security (simulated database)', () => {
  let app: INestApplication<Server>;
  let jwt: JwtService;
  let token: string;

  const services = [
    { id: 1, codigo: 'ASISTENCIAL', nombre: 'Asistencial', activo: true },
    { id: 2, codigo: 'FARMACIA', nombre: 'Farmacia', activo: true },
    { id: 3, codigo: 'ADMISIONES', nombre: 'Admisiones', activo: true },
  ];

  type User = {
    id: number;
    nombre: string;
    nombreUsuario: string;
    correo: string;
    rol: RolUsuario;
    activo: boolean;
    servicioId: number | null;
    esCoordinador: boolean;
    debeCambiarPassword: boolean;
    roles: { rol: RolUsuario }[];
    permisos: { permiso: string; permitido: boolean }[];
  };

  type UserQuery = {
    where: {
      id?: number;
      correo?: string;
      nombreUsuario?: string;
    };
  };

  let users: User[];
  let revokeBeforeTransaction: boolean;
  let failCommit: boolean;
  let writes: number;

  const prisma = {
    usuario: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn(),
    servicio: {
      findMany: jest.fn(),
    },
  };

  const related = (user: User | undefined) =>
    user
      ? {
          ...user,
          servicio: services.find((s) => s.id === user.servicioId) ?? null,
        }
      : null;

  const find = (rows: User[], query: UserQuery) =>
    related(
      rows.find((u) => {
        if (query.where.id !== undefined) return u.id === query.where.id;

        if (query.where.nombreUsuario !== undefined)
          return u.nombreUsuario === query.where.nombreUsuario;

        if (query.where.correo !== undefined)
          return u.correo === query.where.correo;

        return false;
      }),
    );

  const send = (
    method: 'get' | 'post' | 'patch',
    url: string,
    body: object = {},
  ) =>
    request(app.getHttpServer())
      [method](url)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const newUser = {
    nombre: 'Nuevo',
    correo: 'nuevo@example.test',
    password: 'Test-only-long-password',
    rol: 'ENFERMERO',
  };

  const makeUser = (
    id: number,
    nombre: string,
    nombreUsuario: string,
    correo: string,
    rol: RolUsuario,
    servicioId: number | null,
    esCoordinador = false,
  ): User => ({
    id,
    nombre,
    nombreUsuario,
    correo,
    rol,
    servicioId,
    esCoordinador,
    activo: true,
    debeCambiarPassword: false,
    roles: [{ rol }],
    permisos: [],
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
        }),
        UsersModule,
      ],
    })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          JWT_SECRET: randomBytes(32).toString('hex'),
        }),
      )
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(AuthRepository)
      .useValue({})
      .overrideProvider(MailService)
      .useValue({})
      .compile();

    app = module.createNestApplication();
    app.useLogger(false);

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
    jwt = module.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    jest.clearAllMocks();

    writes = 0;
    revokeBeforeTransaction = false;
    failCommit = false;

    services.forEach((s) => {
      s.activo = true;
    });

    users = [
      makeUser(
        1,
        'Administrador',
        'ADMIN',
        'admin@example.test',
        'ADMINISTRADOR',
        null,
      ),
      makeUser(
        2,
        'Coordinador',
        'COORD',
        'coord@example.test',
        'AUXILIAR_ENFERMERIA',
        1,
        true,
      ),
      makeUser(3, 'Médico', 'MEDICO', 'medico@example.test', 'MEDICO', 1),
      makeUser(
        4,
        'Farmacia',
        'FARMACIA',
        'farmacia@example.test',
        'REGENTE_FARMACIA',
        2,
      ),
      makeUser(
        5,
        'Otro coordinador',
        'OTRO',
        'otro@example.test',
        'ENFERMERO',
        1,
        true,
      ),
      makeUser(6, 'Sin servicio', 'SINSER', 'sin@example.test', 'MEDICO', null),
    ];

    // El token incluye privilegios antiguos o manipulados.
    // La autorización debe utilizar los datos vigentes.
    token = await jwt.signAsync({
      sub: 2,
      rol: 'ADMINISTRADOR',
      servicioId: 2,
      esCoordinador: true,
    });

    prisma.usuario.findUnique.mockImplementation((query: UserQuery) =>
      Promise.resolve(find(users, query)),
    );

    prisma.usuario.findFirst.mockImplementation((query: UserQuery) =>
      Promise.resolve(find(users, query)),
    );

    prisma.servicio.findMany.mockImplementation(() =>
      Promise.resolve(services.filter((s) => s.activo)),
    );

    prisma.$transaction.mockImplementation(
      async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
        if (revokeBeforeTransaction) {
          users[0].rol = 'MEDICO';
          users[0].roles = [{ rol: 'MEDICO' }];
        }

        const rows = structuredClone(users);

        const tx = {
          usuario: {
            findUnique: (query: UserQuery) =>
              Promise.resolve(find(rows, query)),

            findFirst: (query: UserQuery) => Promise.resolve(find(rows, query)),

            findMany: ({
              where = {},
            }: {
              where?: {
                id?: number | { not: number };
                servicioId?: number;
                esCoordinador?: boolean;
                rol?: RolUsuario | { in: RolUsuario[] };
                activo?: boolean;
              };
            }) =>
              Promise.resolve(
                rows
                  .filter(
                    (u) =>
                      (typeof where.id === 'number'
                        ? u.id === where.id
                        : u.id !== where.id?.not) &&
                      (where.servicioId === undefined ||
                        u.servicioId === where.servicioId) &&
                      (where.esCoordinador === undefined ||
                        u.esCoordinador === where.esCoordinador) &&
                      (where.activo === undefined ||
                        u.activo === where.activo) &&
                      (!where.rol ||
                        (typeof where.rol === 'string'
                          ? u.rol === where.rol
                          : where.rol.in.includes(u.rol))),
                  )
                  .map(related),
              ),

            create: ({ data }: { data: User & { password: string } }) => {
              writes++;

              const { password, ...safe } = data;

              expect(password).not.toBe(newUser.password);

              const row: User = {
                ...safe,
                id: Math.max(...rows.map((u) => u.id)) + 1,
                activo: true,
                servicioId: data.servicioId ?? null,
                esCoordinador: false,
                debeCambiarPassword: true,
                roles: [],
                permisos: [],
              };

              rows.push(row);

              return Promise.resolve(related(row));
            },

            update: ({
              where,
              data,
            }: {
              where: { id: number };
              data: Partial<User>;
            }) => {
              writes++;

              const row = rows.find((u) => u.id === where.id)!;

              Object.assign(
                row,
                Object.fromEntries(
                  Object.entries(data).filter(
                    ([, value]) => value !== undefined,
                  ),
                ),
              );

              return Promise.resolve(related(row));
            },

            count: () =>
              Promise.resolve(
                rows.filter((u) => u.activo && u.rol === 'ADMINISTRADOR')
                  .length,
              ),
          },

          usuarioRol: {
            deleteMany: ({ where }: { where: { usuarioId: number } }) => {
              const user = rows.find((u) => u.id === where.usuarioId);

              const count = user?.roles.length ?? 0;

              if (user) {
                writes++;
                user.roles = [];
              }

              return Promise.resolve({ count });
            },

            createMany: ({
              data,
            }: {
              data: {
                usuarioId: number;
                rol: RolUsuario;
              }[];
            }) => {
              for (const item of data) {
                const user = rows.find((u) => u.id === item.usuarioId);

                if (user) {
                  writes++;
                  user.roles.push({ rol: item.rol });
                }
              }

              return Promise.resolve({
                count: data.length,
              });
            },
          },

          usuarioPermiso: {
            deleteMany: ({ where }: { where: { usuarioId: number } }) => {
              const user = rows.find((u) => u.id === where.usuarioId);

              const count = user?.permisos.length ?? 0;

              if (user) {
                writes++;
                user.permisos = [];
              }

              return Promise.resolve({ count });
            },

            createMany: ({
              data,
            }: {
              data: {
                usuarioId: number;
                permiso: string;
                permitido: boolean;
              }[];
            }) => {
              for (const item of data) {
                const user = rows.find((u) => u.id === item.usuarioId);

                if (user) {
                  writes++;
                  user.permisos.push({
                    permiso: item.permiso,
                    permitido: item.permitido,
                  });
                }
              }

              return Promise.resolve({
                count: data.length,
              });
            },
          },

          servicio: {
            findUnique: ({ where }: { where: { id: number } }) =>
              Promise.resolve(services.find((s) => s.id === where.id) ?? null),

            findMany: () => Promise.resolve(services.filter((s) => s.activo)),
          },
        };

        const result = await work(tx as unknown as Prisma.TransactionClient);

        if (failCommit) {
          throw new Error('Commit failed');
        }

        users = rows;

        return result;
      },
    );
  });

  it('denies access to user administration for coordinators', async () => {
    await send('get', '/users').expect(403);
    expect(writes).toBe(0);
  });

  it.each(services.map((s) => [s.id, s.codigo] as const))(
    'coordination of service %s (%s) does not grant user management',
    async (id) => {
      users[1].servicioId = id;

      const response = await send('get', '/users/permissions').expect(200);

      expect(
        (response.body as { allowedRoles: string[] }).allowedRoles,
      ).toEqual([]);

      expect(
        (response.body as { canManageUsers: boolean }).canManageUsers,
      ).toBe(false);

      await send('get', '/users').expect(403);

      users[1].esCoordinador = false;

      await send('get', '/users').expect(403);
      expect(writes).toBe(0);
    },
  );

  it.each(
    services.flatMap((service) =>
      Object.values(RolUsuario).map(
        (rol) => [service.id, service.codigo, rol] as const,
      ),
    ),
  )(
    'coordinator of service %s (%s) cannot create role %s',
    async (id, _codigo, rol) => {
      users[1].servicioId = id;

      await send('post', '/users', {
        ...newUser,
        rol,
      }).expect(403);

      expect(writes).toBe(0);
      expect(users).toHaveLength(6);
    },
  );

  it.each([1, 2, 4, 5, 6, 999])(
    'cannot read/edit/disable protected target %s',
    async (id) => {
      await send('get', `/users/${id}`).expect(403);

      await send('patch', `/users/${id}`, {
        nombre: 'No permitido',
      }).expect(403);

      await send('patch', `/users/${id}/status`, {
        activo: false,
      }).expect(403);

      expect(writes).toBe(0);
    },
  );

  it('cannot edit role/name or status even within own service', async () => {
    await send('patch', '/users/3', {
      nombre: 'Editado',
      rol: 'ENFERMERO',
    }).expect(403);

    await send('patch', '/users/3/status', {
      activo: false,
    }).expect(403);

    expect(users[2]).toMatchObject({
      nombre: 'Médico',
      rol: 'MEDICO',
      activo: true,
    });

    expect(writes).toBe(0);
  });

  it.each([
    { correo: 'changed@example.test' },
    { correo: null },
    { password: 'Another-test-password' },
    { password: null },
    { rol: 'ADMINISTRADOR' },
    { rol: 'REGENTE_FARMACIA' },
  ])('rejects forbidden field/role %#', async (payload) => {
    await send('patch', '/users/3', payload).expect(
      Object.values(payload).includes(null) ? 400 : 403,
    );

    expect(writes).toBe(0);
  });

  it.each([{ servicioId: 1 }, { servicioId: 2 }])(
    'rejects explicit service even if it matches %#',
    async (scope) => {
      await send('post', '/users', {
        ...newUser,
        ...scope,
      }).expect(403);

      expect(writes).toBe(0);
    },
  );

  it('rejects scope and coordinator injection', async () => {
    await send('post', '/users', {
      ...newUser,
      esCoordinador: true,
    }).expect(400);

    await send('patch', '/users/3', {
      servicioId: 2,
    }).expect(400);

    await send('patch', '/users/3/scope', {
      servicioId: 1,
      esCoordinador: true,
    }).expect(403);

    expect(writes).toBe(0);
  });

  it.each([
    'inactiveUser',
    'inactiveService',
    'nullService',
    'revoked',
  ] as const)('denies ineffective designation: %s', async (condition) => {
    if (condition === 'inactiveUser') users[1].activo = false;

    if (condition === 'inactiveService') services[0].activo = false;

    if (condition === 'nullService') users[1].servicioId = null;

    if (condition === 'revoked') users[1].esCoordinador = false;

    await send('get', '/users').expect(403);
    expect(writes).toBe(0);
  });

  it('rechecks administrator revocation inside transaction', async () => {
    token = await jwt.signAsync({ sub: 1 });

    revokeBeforeTransaction = true;

    await send('patch', '/users/3/status', {
      activo: false,
    }).expect(403);

    expect(writes).toBe(0);
    expect(users[2].activo).toBe(true);
  });

  it('rejects coordinator operations against another service', async () => {
    await send('patch', '/users/4/status', {
      activo: false,
    }).expect(403);

    expect(writes).toBe(0);
    expect(users[3].activo).toBe(true);
  });

  it('rolls back a failed account update', async () => {
    token = await jwt.signAsync({ sub: 1 });

    failCommit = true;

    await send('patch', '/users/3', {
      nombre: 'No guardar',
    }).expect(500);

    expect(users[2].nombre).toBe('Médico');
  });

  it('administrator lists all and explicitly assigns/revokes coordination without changing role/id', async () => {
    token = await jwt.signAsync({ sub: 1 });

    const response = await send('get', '/users').expect(200);

    expect(response.body).toHaveLength(6);

    await send('patch', '/users/6/scope', {
      servicioId: 1,
      esCoordinador: true,
    }).expect(200);

    expect(users[5]).toMatchObject({
      id: 6,
      rol: 'MEDICO',
      servicioId: 1,
      esCoordinador: true,
    });

    await send('patch', '/users/6/scope', {
      servicioId: null,
      esCoordinador: false,
    }).expect(200);
  });

  it('administrator can create an unassigned account without inferring service', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('post', '/users', newUser).expect(201);

    expect(users.at(-1)).toMatchObject({
      servicioId: null,
      esCoordinador: false,
      debeCambiarPassword: true,
      rol: 'ENFERMERO',
      roles: [{ rol: 'ENFERMERO' }],
    });

    expect(users.at(-1)?.nombreUsuario).toBeTruthy();
  });

  it('administrator persists multiple roles', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('post', '/users', {
      ...newUser,
      roles: ['ENFERMERO', 'MEDICO'],
    }).expect(201);

    expect(users.at(-1)?.roles).toEqual(
      expect.arrayContaining([{ rol: 'ENFERMERO' }, { rol: 'MEDICO' }]),
    );

    expect(users.at(-1)?.roles).toHaveLength(2);
  });

  it('administrator persists individual restrictions', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('post', '/users', {
      ...newUser,
      rol: 'MEDICO',
      roles: ['MEDICO'],
      permisosRestringidos: ['CLINICAL_WRITE'],
    }).expect(201);

    expect(users.at(-1)?.permisos).toEqual([
      {
        permiso: 'CLINICAL_WRITE',
        permitido: false,
      },
    ]);
  });

  it('coordinator cannot assign multiple roles or restrictions', async () => {
    await send('patch', '/users/3', {
      roles: ['MEDICO', 'ADMINISTRADOR'],
      permisosRestringidos: ['CLINICAL_WRITE'],
    }).expect(403);

    expect(writes).toBe(0);
  });

  it('rejects duplicate usernames', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('post', '/users', {
      ...newUser,
      nombreUsuario: 'ADMIN',
    }).expect(409);

    expect(writes).toBe(0);
    expect(users).toHaveLength(6);
  });

  it('rolls back roles and restrictions on failed account creation', async () => {
    token = await jwt.signAsync({ sub: 1 });

    failCommit = true;

    await send('post', '/users', {
      ...newUser,
      rol: 'MEDICO',
      roles: ['MEDICO', 'ENFERMERO'],
      permisosRestringidos: ['CLINICAL_WRITE'],
    }).expect(500);

    expect(users).toHaveLength(6);

    expect(users.some((u) => u.correo === newUser.correo)).toBe(false);
  });

  it('rejects incompatible, missing and inactive service assignments', async () => {
    token = await jwt.signAsync({ sub: 1 });

    for (const servicioId of [2, 999, null]) {
      await send('patch', '/users/3/scope', {
        servicioId,
        esCoordinador: true,
      }).expect(400);
    }

    services[0].activo = false;

    await send('patch', '/users/3/scope', {
      servicioId: 1,
      esCoordinador: true,
    }).expect(400);

    expect(writes).toBe(0);
  });

  it('protects own scope and last active administrator', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('patch', '/users/1/scope', {
      servicioId: null,
      esCoordinador: false,
    }).expect(403);

    await send('patch', '/users/1', {
      rol: 'MEDICO',
    }).expect(403);

    await send('patch', '/users/1/status', {
      activo: false,
    }).expect(409);

    expect(writes).toBe(0);
  });

  it('requires JWT', async () => {
    await request(app.getHttpServer()).get('/users/permissions').expect(401);
  });

  it.each([
    { nombre: null },
    { nombre: '   ' },
    { rol: null },
    { password: null },
    { correo: null },
  ])('rejects malformed update without writes %#', async (payload) => {
    await send('patch', '/users/3', payload).expect(400);
    expect(writes).toBe(0);
  });

  it.each([
    { nombre: 42 },
    { nombre: '  ' },
    { password: null },
    { servicioId: null },
  ])('rejects malformed creation without writes %#', async (payload) => {
    await send('post', '/users', {
      ...newUser,
      ...payload,
    }).expect(400);

    expect(writes).toBe(0);
  });

  it('revocation with the same administrator JWT denies every management endpoint', async () => {
    token = await jwt.signAsync({
      sub: 1,
      rol: 'ADMINISTRADOR',
    });

    await send('get', '/users').expect(200);

    users[0].rol = 'MEDICO';
    users[0].roles = [{ rol: 'MEDICO' }];

    const permissions = await send('get', '/users/permissions').expect(200);

    expect(
      (permissions.body as { canManageUsers: boolean }).canManageUsers,
    ).toBe(false);

    await send('get', '/users').expect(403);
    await send('get', '/users/3').expect(403);

    await send('post', '/users', newUser).expect(403);

    await send('patch', '/users/3', {
      nombre: 'Rechazado',
    }).expect(403);

    await send('patch', '/users/3/status', {
      activo: false,
    }).expect(403);

    await send('patch', '/users/3/scope', {
      servicioId: 1,
      esCoordinador: false,
    }).expect(403);

    expect(writes).toBe(0);
  });

  it('inactive administrator loses access with previously issued JWT', async () => {
    token = await jwt.signAsync({ sub: 1 });

    await send('get', '/users').expect(200);

    users[0].activo = false;

    await send('get', '/users').expect(403);

    await send('post', '/users', newUser).expect(403);

    expect(writes).toBe(0);
  });

  it('rejects removing coordination and self-escalation through scope requests', async () => {
    for (const id of [2, 3, 5]) {
      await send('patch', `/users/${id}/scope`, {
        servicioId: 1,
        esCoordinador: false,
      }).expect(403);

      await send('patch', `/users/${id}`, {
        esCoordinador: true,
      }).expect(400);
    }

    expect(writes).toBe(0);
  });
});

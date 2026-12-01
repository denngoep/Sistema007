import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { getJwtSecret } from './jwt.config';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }

    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: number;
        email: string;
        nombre: string;
      }>(token, {
        secret: getJwtSecret(this.configService),
        algorithms: ['HS256'],
      });

      if (!Number.isInteger(payload.sub) || payload.sub <= 0) {
        throw new UnauthorizedException('Usuario del token no válido');
      }

      // A token is not sufficient on its own: account deactivation must take
      // effect immediately instead of waiting for its expiration.
      if (this.prisma) {
        const current = await this.prisma.usuario.findUnique({
          where: { id: payload.sub },
          select: { activo: true, debeCambiarPassword: true },
        });
        if (!current?.activo) {
          throw new ForbiddenException('Usuario inactivo o bloqueado');
        }
        const requestPath = (request.originalUrl ?? request.url ?? '').split(
          '?',
          1,
        )[0];
        if (
          current.debeCambiarPassword &&
          requestPath !== '/api/auth/change-temporary-password'
        ) {
          throw new ForbiddenException(
            'Debes cambiar tu contraseña temporal para continuar',
          );
        }
      }

      (request as Request & { user: typeof payload }).user = payload;

      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException('Token inválido o vencido');
    }
  }
}

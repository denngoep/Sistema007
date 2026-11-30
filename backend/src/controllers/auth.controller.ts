import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../services/auth.service';
import { LoginDto } from '../dto/login.dto';
import { GoogleLoginDto } from '../dto/google-login.dto';
import { RequestPasswordRecoveryDto } from '../dto/request-password-recovery.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { ChangeTemporaryPasswordDto } from '../dto/change-temporary-password.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // REGISTRO DE USUARIOS
  @Post('register')
  register() {
    return this.authService.register();
  }

  // INICIO DE SESIÓN CON CORREO Y CONTRASEÑA
  @Post('login')
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  // INICIO DE SESIÓN ALTERNATIVO CON GOOGLE
  @Post('google')
  async loginWithGoogle(
    @Body() googleLoginDto: GoogleLoginDto,
  ): Promise<Awaited<ReturnType<AuthService['loginWithGoogle']>>> {
    return await this.authService.loginWithGoogle(googleLoginDto);
  }

  // SOLICITAR CÓDIGO DE RECUPERACIÓN
  @Post('forgot-password')
  forgotPassword(@Body() dto: RequestPasswordRecoveryDto) {
    return this.authService.requestPasswordRecovery(dto);
  }

  // RESTABLECER CONTRASEÑA
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('change-temporary-password')
  @UseGuards(JwtAuthGuard)
  changeTemporaryPassword(
    @Req() request: Request & { user?: { sub: number } },
    @Body() dto: ChangeTemporaryPasswordDto,
  ) {
    return this.authService.changeTemporaryPassword(
      request.user?.sub ?? 0,
      dto,
    );
  }
}

import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class LoginDto {
  @IsNotEmpty()
  @IsString()
  @Matches(/^[A-Za-z0-9.]+$/)
  nombreUsuario!: string;

  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  password!: string;

  @IsString()
  @IsNotEmpty({ message: 'Debes completar la verificación No soy un robot' })
  captchaToken!: string;
}

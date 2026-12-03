import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/** Criterios de consulta previos a una dispensación; no alteran inventario. */
export class SearchDispensationDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  numeroDocumento?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  numeroIngreso?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  formulacionId?: number;
}

import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class ConfigureInventoryStockMinimumDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  productoInventarioId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  bodegaId!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  stockMinimo!: number;
}

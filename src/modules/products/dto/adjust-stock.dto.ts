import { IsInt, IsOptional, Min, ValidateIf } from 'class-validator';

export class AdjustStockDto {
  @ValidateIf((o: AdjustStockDto) => o.quantity === undefined)
  @IsInt()
  delta?: number;

  @ValidateIf((o: AdjustStockDto) => o.delta === undefined)
  @IsInt()
  @Min(0)
  quantity?: number;
}

import { IsIn, IsOptional } from 'class-validator';
import type { SalesPeriod } from '../reports.service';

export class SalesQueryDto {
  @IsOptional()
  @IsIn(['daily', 'weekly', 'monthly'])
  period?: SalesPeriod;
}

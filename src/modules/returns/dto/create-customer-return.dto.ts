import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ReturnReason } from '@prisma/client';

export class CreateCustomerReturnDto {
  @IsString()
  orderId!: string;

  @IsString()
  orderItemId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsEnum(ReturnReason)
  @IsOptional()
  reason?: ReturnReason;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}

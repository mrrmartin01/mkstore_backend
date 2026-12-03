import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ReturnReason } from '@prisma/client';

export class CreateStoreReturnDto {
  @IsString()
  variantId!: string;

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

  /** When false (default for damaged), stock is written off and not put back for sale. */
  @IsBoolean()
  @IsOptional()
  restock?: boolean;
}

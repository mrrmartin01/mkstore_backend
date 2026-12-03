import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateOrderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  shippingName!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Transform(({ value }: { value: string }) => value.trim())
  shippingAddress!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  shippingCity!: string;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  @Transform(({ value }: { value?: string }) => value?.trim())
  shippingPhone?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  @Transform(({ value }: { value?: string }) => value?.trim().toUpperCase())
  promoCode?: string;
}

import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateProductVariantDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  @Transform(({ value }: { value?: string }) => value?.trim() || undefined)
  color?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  @Transform(({ value }: { value?: string }) => value?.trim() || undefined)
  size?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) => value.trim())
  sku!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  compareAtPrice?: number;

  @IsInt()
  @Min(0)
  @IsOptional()
  stock?: number;

  @IsString()
  @IsOptional()
  @IsUrl({}, { message: 'imageUrl must be a valid URL' })
  imageUrl?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

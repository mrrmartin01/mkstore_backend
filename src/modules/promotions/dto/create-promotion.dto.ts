import { Transform, Type } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsNumber, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { PromoType } from '@prisma/client';

export class CreatePromotionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: 'Code may only contain letters, numbers, _ and -' })
  @Transform(({ value }: { value: string }) => value.trim().toUpperCase())
  code!: string;

  @IsEnum(PromoType)
  type!: PromoType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  value!: number;
}

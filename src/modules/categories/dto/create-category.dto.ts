import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  @Transform(({ value }: { value: string }) => value.trim())
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(400)
  @Transform(({ value }: { value?: string }) => value?.trim())
  description?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

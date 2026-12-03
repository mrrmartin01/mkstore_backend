import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { CreateProductVariantDto } from './create-product-variant.dto';

export class AddProductVariantDto extends OmitType(CreateProductVariantDto, ['id'] as const) {}

export class AddProductVariantsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one variant is required' })
  @ValidateNested({ each: true })
  @Type(() => AddProductVariantDto)
  variants!: AddProductVariantDto[];
}

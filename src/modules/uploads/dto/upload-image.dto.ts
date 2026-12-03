import { Transform } from 'class-transformer';
import { IsOptional, IsUrl } from 'class-validator';

export class UploadImageDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  )
  @IsUrl({}, { message: 'url must be a valid URL' })
  url?: string;
}

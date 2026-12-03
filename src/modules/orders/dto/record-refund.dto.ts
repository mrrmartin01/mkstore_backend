import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class RecordRefundDto {
  @IsString()
  @IsOptional()
  @MaxLength(400)
  @Transform(({ value }: { value?: string }) => value?.trim() || undefined)
  note?: string;
}

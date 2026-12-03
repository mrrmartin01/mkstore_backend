import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewReturnDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsBoolean()
  @IsOptional()
  restock?: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}

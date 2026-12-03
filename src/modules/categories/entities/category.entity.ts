import { Exclude, Expose } from 'class-transformer';
import type { ProductCategory as PrismaCategory } from '@prisma/client';

@Exclude()
export class CategoryEntity {
  @Expose() id!: string;
  @Expose() name!: string;
  @Expose() description!: string | null;
  @Expose() isActive!: boolean;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(partial: PrismaCategory) {
    Object.assign(this, partial);
  }
}

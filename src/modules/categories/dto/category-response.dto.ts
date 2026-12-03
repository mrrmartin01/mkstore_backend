import { Exclude, Expose } from 'class-transformer';
import type { CategoryEntity } from '../entities/category.entity';

@Exclude()
export class CategoryResponseDto {
  @Expose() id!: string;
  @Expose() name!: string;
  @Expose() description!: string | null;
  @Expose() isActive!: boolean;
  @Expose() createdAt!: Date;
  @Expose() updatedAt!: Date;

  constructor(category: CategoryEntity) {
    Object.assign(this, {
      id: category.id,
      name: category.name,
      description: category.description,
      isActive: category.isActive,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    });
  }
}

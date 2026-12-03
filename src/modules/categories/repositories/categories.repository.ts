import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { CategoryEntity } from '../entities/category.entity';

@Injectable()
export class CategoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.ProductCategoryCreateInput): Promise<CategoryEntity> {
    const category = await this.prisma.productCategory.create({ data });
    return new CategoryEntity(category);
  }

  async findById(id: string): Promise<CategoryEntity | null> {
    const category = await this.prisma.productCategory.findUnique({ where: { id } });
    return category ? new CategoryEntity(category) : null;
  }

  async findByName(name: string): Promise<CategoryEntity | null> {
    const category = await this.prisma.productCategory.findUnique({ where: { name } });
    return category ? new CategoryEntity(category) : null;
  }

  async findMany(options?: { includeInactive?: boolean }): Promise<CategoryEntity[]> {
    const categories = await this.prisma.productCategory.findMany({
      where: options?.includeInactive ? undefined : { isActive: true },
      orderBy: { name: 'asc' },
    });
    return categories.map((c) => new CategoryEntity(c));
  }

  async update(id: string, data: Prisma.ProductCategoryUpdateInput): Promise<CategoryEntity> {
    const category = await this.prisma.productCategory.update({ where: { id }, data });
    return new CategoryEntity(category);
  }
}

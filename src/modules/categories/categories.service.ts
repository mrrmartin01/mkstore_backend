import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';
import type { CategoryEntity } from './entities/category.entity';
import { CategoriesRepository } from './repositories/categories.repository';

@Injectable()
export class CategoriesService {
  private readonly logger = new Logger(CategoriesService.name);

  constructor(private readonly categoriesRepository: CategoriesRepository) {}

  async create(dto: CreateCategoryDto): Promise<CategoryEntity> {
    const exists = await this.categoriesRepository.findByName(dto.name);
    if (exists) throw new ConflictException('Category name is already in use');

    const category = await this.categoriesRepository.create({
      name: dto.name,
      description: dto.description,
      isActive: dto.isActive ?? true,
    });
    this.logger.log(`Category created with id ${category.id}`);
    return category;
  }

  async findAll(options?: { includeInactive?: boolean }): Promise<CategoryEntity[]> {
    return this.categoriesRepository.findMany(options);
  }

  async findOne(id: string, options?: { includeInactive?: boolean }): Promise<CategoryEntity> {
    const category = await this.categoriesRepository.findById(id);
    if (!category || (!options?.includeInactive && !category.isActive)) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<CategoryEntity> {
    await this.findOne(id, { includeInactive: true });

    if (dto.name) {
      const conflict = await this.categoriesRepository.findByName(dto.name);
      if (conflict && conflict.id !== id) {
        throw new ConflictException('Category name is already in use');
      }
    }

    const category = await this.categoriesRepository.update(id, dto);
    this.logger.log(`Category updated with id ${id}`);
    return category;
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id, { includeInactive: true });
    await this.categoriesRepository.update(id, { isActive: false });
    this.logger.log(`Category deactivated with id ${id}`);
  }
}

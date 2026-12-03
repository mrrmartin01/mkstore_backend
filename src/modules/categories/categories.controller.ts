import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public } from '@core/decorators/public.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import { CATALOGUE_WRITE_ROLES, canManageCatalogue } from '@shared/permissions/roles';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CategoryResponseDto } from './dto/category-response.dto';
import { CategoriesService } from './categories.service';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCategoryDto): Promise<CategoryResponseDto> {
    const category = await this.categoriesService.create(dto);
    return new CategoryResponseDto(category);
  }

  @Public()
  @Get()
  async findAll(@CurrentUser() user?: RequestUser): Promise<CategoryResponseDto[]> {
    const includeInactive = user ? canManageCatalogue(user.role) : false;
    const categories = await this.categoriesService.findAll({ includeInactive });
    return categories.map((c) => new CategoryResponseDto(c));
  }

  @Public()
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user?: RequestUser,
  ): Promise<CategoryResponseDto> {
    const category = await this.categoriesService.findOne(id, {
      includeInactive: user ? canManageCatalogue(user.role) : false,
    });
    return new CategoryResponseDto(category);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryResponseDto> {
    const category = await this.categoriesService.update(id, dto);
    return new CategoryResponseDto(category);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.categoriesService.remove(id);
  }
}

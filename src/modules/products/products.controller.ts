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
  Query,
  UseGuards,
} from '@nestjs/common';
import { Public } from '@core/decorators/public.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import type { RequestUser } from '@shared/types/api-response.types';
import type { PaginatedResult } from '@shared/types/pagination.types';
import { CATALOGUE_WRITE_ROLES, STAFF_ROLES, canManageCatalogue } from '@shared/permissions/roles';
import { AddProductVariantsDto } from './dto/add-product-variants.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ListProductsQueryDto } from './dto/list-products-query.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { ProductResponseDto } from './dto/product-response.dto';
import {
  InventoryItemResponseDto,
  ProductFacetsResponseDto,
} from './dto/inventory-item-response.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateProductDto): Promise<ProductResponseDto> {
    const product = await this.productsService.create(dto);
    return this.productsService.toProductDto(product);
  }

  @Public()
  @Get('facets')
  async facets(): Promise<ProductFacetsResponseDto> {
    return this.productsService.getFacets();
  }

  @Get('inventory')
  @UseGuards(RolesGuard)
  @Roles(...STAFF_ROLES)
  async inventory(
    @Query() query: ListProductsQueryDto,
  ): Promise<PaginatedResult<InventoryItemResponseDto>> {
    return this.productsService.findInventory(query);
  }

  @Public()
  @Get()
  async findAll(
    @Query() query: ListProductsQueryDto,
    @CurrentUser() user?: RequestUser,
  ): Promise<PaginatedResult<ProductResponseDto>> {
    const includeInactive = user ? canManageCatalogue(user.role) : false;
    const result = await this.productsService.findAll(query, { includeInactive });
    return {
      items: result.items.map((p) => this.productsService.toProductDto(p)),
      pagination: result.pagination,
    };
  }

  @Public()
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() user?: RequestUser,
  ): Promise<ProductResponseDto> {
    const product = await this.productsService.findOne(id, {
      includeInactive: user ? canManageCatalogue(user.role) : false,
    });
    return this.productsService.toProductDto(product);
  }

  @Post(':id/variants')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  @HttpCode(HttpStatus.CREATED)
  async addVariants(
    @Param('id') id: string,
    @Body() dto: AddProductVariantsDto,
  ): Promise<ProductResponseDto> {
    const product = await this.productsService.addVariants(id, dto.variants);
    return this.productsService.toProductDto(product);
  }

  @Patch('variants/:variantId/stock')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  async adjustStock(
    @Param('variantId') variantId: string,
    @Body() dto: AdjustStockDto,
  ): Promise<ProductResponseDto> {
    const product = await this.productsService.adjustStock(variantId, dto);
    return this.productsService.toProductDto(product);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductResponseDto> {
    const product = await this.productsService.update(id, dto);
    return this.productsService.toProductDto(product);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(...CATALOGUE_WRITE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.productsService.remove(id);
  }
}

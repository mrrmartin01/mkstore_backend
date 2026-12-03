import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser } from '@core/decorators/current-user.decorator';
import { Roles } from '@core/decorators/roles.decorator';
import { RolesGuard } from '@core/guards/roles.guard';
import type { RequestUser } from '@shared/types/api-response.types';
import type { PaginationQuery } from '@shared/types/pagination.types';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';
import type { PaginatedResult } from '@shared/types/pagination.types';
import { canAdministerUsers } from '@shared/permissions/roles';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateUserDto): Promise<UserResponseDto> {
    const user = await this.usersService.create(dto);
    return new UserResponseDto(user);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async findAll(
    @Query() query: Partial<PaginationQuery> & { search?: string },
  ): Promise<PaginatedResult<UserResponseDto>> {
    const result = await this.usersService.findAll(query, query.search);
    return {
      items: result.items.map((u) => new UserResponseDto(u)),
      pagination: result.pagination,
    };
  }

  @Get('me')
  async getMe(@CurrentUser() user: RequestUser): Promise<UserResponseDto> {
    const found = await this.usersService.findOne(user.id);
    return new UserResponseDto(found);
  }

  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() requestUser: RequestUser,
  ): Promise<UserResponseDto> {
    if (!canAdministerUsers(requestUser.role) && requestUser.id !== id) {
      throw new ForbiddenException('You can only view your own profile');
    }
    const user = await this.usersService.findOne(id);
    return new UserResponseDto(user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() requestUser: RequestUser,
  ): Promise<UserResponseDto> {
    const user = await this.usersService.update(id, dto, requestUser);
    return new UserResponseDto(user);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.usersService.remove(id);
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { CreateUserDto } from './dto/create-user.dto';
import type { RegisterDto } from '@modules/auth/dto/register.dto';
import type { UpdateUserDto } from './dto/update-user.dto';
import type { UserEntity } from './entities/user.entity';
import { UsersRepository } from './repositories/users.repository';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '@shared/utils/hash.util';
import type { PaginatedResult, PaginationQuery } from '@shared/types/pagination.types';
import { normalizePaginationQuery } from '@shared/utils/pagination.util';
import { canAdministerUsers } from '@shared/permissions/roles';

@Injectable()
export class UsersService {
  constructor(private readonly usersRepository: UsersRepository) {}

  async registerCustomer(dto: RegisterDto): Promise<UserEntity> {
    return this.createAccount({
      ...dto,
      role: Role.CUSTOMER,
    });
  }

  async create(dto: CreateUserDto): Promise<UserEntity> {
    return this.createAccount(dto);
  }

  private async createAccount(dto: CreateUserDto): Promise<UserEntity> {
    const exists = await this.usersRepository.exists({ email: dto.email });
    if (exists) throw new ConflictException('Email is already registered');

    const hashed = await hashPassword(dto.password);
    return this.usersRepository.create({
      email: dto.email,
      password: hashed,
      firstName: dto.firstName,
      lastName: dto.lastName,
      role: dto.role ?? Role.CUSTOMER,
    });
  }

  async findAll(
    rawQuery: Partial<PaginationQuery>,
    search?: string,
  ): Promise<PaginatedResult<UserEntity>> {
    const query = normalizePaginationQuery(rawQuery);
    const term = search?.trim();
    const where = term
      ? {
          OR: [
            { email: { contains: term, mode: 'insensitive' as const } },
            { firstName: { contains: term, mode: 'insensitive' as const } },
            { lastName: { contains: term, mode: 'insensitive' as const } },
          ],
        }
      : undefined;
    return this.usersRepository.findMany(query, where);
  }

  async findOne(id: string): Promise<UserEntity> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.usersRepository.findByEmail(email);
  }

  async setPassword(id: string, password: string): Promise<UserEntity> {
    await this.findOne(id);
    return this.usersRepository.update(id, { password: await hashPassword(password) });
  }

  async findOrCreateGuest(params: {
    email: string;
    firstName?: string;
    lastName?: string;
    password?: string;
  }): Promise<UserEntity> {
    const existing = await this.usersRepository.findByEmail(params.email);
    if (existing) {
      if (!existing.isActive) {
        throw new ForbiddenException('This account is inactive');
      }
      if (params.password) {
        return this.setPassword(existing.id, params.password);
      }
      return existing;
    }

    return this.createAccount({
      email: params.email,
      password: params.password ?? `Gk${randomBytes(18).toString('hex')}!1`,
      firstName: params.firstName?.trim() || 'Guest',
      lastName: params.lastName?.trim() || 'Customer',
      role: Role.CUSTOMER,
    });
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    actor: { id: string; role: string },
  ): Promise<UserEntity> {
    await this.findOne(id);

    if (!canAdministerUsers(actor.role) && actor.id !== id) {
      throw new ForbiddenException('You can only update your own profile');
    }

    if (canAdministerUsers(actor.role) && actor.id === id && dto.isActive === false) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    const safeDto: UpdateUserDto = canAdministerUsers(actor.role)
      ? dto
      : {
          firstName: dto.firstName,
          lastName: dto.lastName,
          email: dto.email,
        };

    if (safeDto.email) {
      const conflict = await this.usersRepository.findByEmail(safeDto.email);
      if (conflict && conflict.id !== id) {
        throw new ConflictException('Email is already in use');
      }
    }

    return this.usersRepository.update(id, safeDto);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.usersRepository.update(id, { isActive: false });
  }
}

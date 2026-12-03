import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PromoStatus, PromoType, Role } from '@prisma/client';
import { PrismaService } from '@database/prisma/prisma.service';
import { toMoneyNumber } from '@shared/utils/money.util';
import type { CreatePromotionDto } from './dto/create-promotion.dto';

export type PromotionView = {
  id: string;
  code: string;
  type: PromoType;
  value: number;
  status: PromoStatus;
  proposedById: string;
  approvedById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePromotionDto, actor: { id: string; role: string }): Promise<PromotionView> {
    if (actor.role !== Role.ADMIN && actor.role !== Role.SALES_MANAGER) {
      throw new ForbiddenException('Insufficient permissions');
    }

    const existing = await this.prisma.promotion.findUnique({ where: { code: dto.code } });
    if (existing) throw new ConflictException('A promotion with this code already exists');

    if (dto.type === PromoType.PERCENT && dto.value > 100) {
      throw new BadRequestException('Percent promotions cannot exceed 100');
    }

    const approved = actor.role === Role.ADMIN;
    const row = await this.prisma.promotion.create({
      data: {
        code: dto.code,
        type: dto.type,
        value: dto.value,
        status: approved ? PromoStatus.APPROVED : PromoStatus.PENDING,
        proposedById: actor.id,
        approvedById: approved ? actor.id : null,
      },
    });
    return this.toView(row);
  }

  async findAll(): Promise<PromotionView[]> {
    const rows = await this.prisma.promotion.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map((row) => this.toView(row));
  }

  async approve(id: string, actor: { id: string; role: string }): Promise<PromotionView> {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException('Only an admin can approve promotions');
    }
    const existing = await this.prisma.promotion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promotion not found');
    if (existing.status === PromoStatus.APPROVED) return this.toView(existing);

    const row = await this.prisma.promotion.update({
      where: { id },
      data: { status: PromoStatus.APPROVED, approvedById: actor.id },
    });
    return this.toView(row);
  }

  async reject(id: string, actor: { id: string; role: string }): Promise<PromotionView> {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException('Only an admin can reject promotions');
    }
    const existing = await this.prisma.promotion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promotion not found');

    const row = await this.prisma.promotion.update({
      where: { id },
      data: { status: PromoStatus.REJECTED, approvedById: actor.id },
    });
    return this.toView(row);
  }

  async findApprovedByCode(code?: string): Promise<PromotionView | null> {
    const normalized = code?.trim().toUpperCase();
    if (!normalized) return null;
    const row = await this.prisma.promotion.findUnique({ where: { code: normalized } });
    if (!row || row.status !== PromoStatus.APPROVED) return null;
    return this.toView(row);
  }

  private toView(row: {
    id: string;
    code: string;
    type: PromoType;
    value: { toString(): string } | number;
    status: PromoStatus;
    proposedById: string;
    approvedById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): PromotionView {
    return {
      id: row.id,
      code: row.code,
      type: row.type,
      value: toMoneyNumber(Number(row.value)),
      status: row.status,
      proposedById: row.proposedById,
      approvedById: row.approvedById,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}

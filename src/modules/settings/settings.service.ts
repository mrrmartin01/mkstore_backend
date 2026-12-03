import { Injectable } from '@nestjs/common';
import { PrismaService } from '@database/prisma/prisma.service';
import { toMoneyNumber } from '@shared/utils/money.util';
import type { UpdateSettingsDto } from './dto/update-settings.dto';

export type StoreSettingsView = {
  id: string;
  deliveryFee: number;
  taxPercent: number;
  vatPercent: number;
  updatedAt: Date;
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<StoreSettingsView> {
    const row = await this.prisma.storeSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', deliveryFee: 0, taxPercent: 0, vatPercent: 0 },
      update: {},
    });
    return {
      id: row.id,
      deliveryFee: toMoneyNumber(row.deliveryFee),
      taxPercent: toMoneyNumber(row.taxPercent),
      vatPercent: toMoneyNumber(row.vatPercent),
      updatedAt: row.updatedAt,
    };
  }

  async update(dto: UpdateSettingsDto): Promise<StoreSettingsView> {
    const row = await this.prisma.storeSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        deliveryFee: dto.deliveryFee,
        taxPercent: dto.taxPercent,
        vatPercent: dto.vatPercent,
      },
      update: {
        deliveryFee: dto.deliveryFee,
        taxPercent: dto.taxPercent,
        vatPercent: dto.vatPercent,
      },
    });
    return {
      id: row.id,
      deliveryFee: toMoneyNumber(row.deliveryFee),
      taxPercent: toMoneyNumber(row.taxPercent),
      vatPercent: toMoneyNumber(row.vatPercent),
      updatedAt: row.updatedAt,
    };
  }
}

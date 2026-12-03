import { Prisma } from '@prisma/client';

export type MoneyInput = Prisma.Decimal | number | string;

export function toMoneyDecimal(value: MoneyInput): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(2);
}

export function toMoneyNumber(value: MoneyInput): number {
  return toMoneyDecimal(value).toNumber();
}

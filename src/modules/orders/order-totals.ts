import { toMoneyNumber } from '@shared/utils/money.util';

export type PromoLike = {
  type: 'PERCENT' | 'FIXED';
  value: number;
};

export function promoDiscount(subtotal: number, promo: PromoLike): number {
  if (promo.type === 'PERCENT') {
    return toMoneyNumber((subtotal * promo.value) / 100);
  }
  return toMoneyNumber(Math.min(subtotal, promo.value));
}

export function computeOrderTotals(input: {
  subtotal: number;
  discountAmount?: number;
  deliveryFee?: number;
  taxPercent?: number;
  vatPercent?: number;
}): {
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  taxAmount: number;
  vatAmount: number;
  totalAmount: number;
} {
  const subtotal = toMoneyNumber(input.subtotal);
  const discountAmount = toMoneyNumber(Math.min(input.discountAmount ?? 0, subtotal));
  const deliveryFee = toMoneyNumber(input.deliveryFee ?? 0);
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = toMoneyNumber((taxable * (input.taxPercent ?? 0)) / 100);
  const vatAmount = toMoneyNumber((taxable * (input.vatPercent ?? 0)) / 100);
  const totalAmount = toMoneyNumber(taxable + deliveryFee + taxAmount + vatAmount);
  return {
    subtotal,
    discountAmount,
    deliveryFee,
    taxAmount,
    vatAmount,
    totalAmount,
  };
}

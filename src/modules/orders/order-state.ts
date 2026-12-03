import { OrderStatus, PaymentStatus } from '@prisma/client';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
  CONFIRMED: [OrderStatus.FULFILLED, OrderStatus.CANCELLED],
  FULFILLED: [OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
  SHIPPED: [OrderStatus.DELIVERED],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function allowedTransitions(from: OrderStatus): OrderStatus[] {
  return ORDER_TRANSITIONS[from];
}

export function canCancelStatus(status: OrderStatus): boolean {
  return ORDER_TRANSITIONS[status].includes(OrderStatus.CANCELLED);
}

export function canCustomerCancel(status: OrderStatus, paymentStatus: PaymentStatus): boolean {
  return status === OrderStatus.PENDING && paymentStatus === PaymentStatus.UNPAID;
}

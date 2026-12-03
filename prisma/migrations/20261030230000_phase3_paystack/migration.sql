-- AlterEnum
ALTER TYPE "OrderEventType" ADD VALUE 'PAYMENT_INITIALIZED';
ALTER TYPE "OrderEventType" ADD VALUE 'PAYMENT_SUCCEEDED';
ALTER TYPE "OrderEventType" ADD VALUE 'PAYMENT_FAILED';

CREATE TYPE "PaymentProvider" AS ENUM ('PAYSTACK');
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED');

CREATE TABLE "payment_attempts" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL DEFAULT 'PAYSTACK',
    "reference" TEXT NOT NULL,
    "access_code" TEXT,
    "authorization_url" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'PENDING',
    "channel" TEXT,
    "provider_transaction_id" TEXT,
    "paid_at" TIMESTAMP(3),
    "failure_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_attempts_reference_key" ON "payment_attempts"("reference");
CREATE INDEX "payment_attempts_order_id_idx" ON "payment_attempts"("order_id");

ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

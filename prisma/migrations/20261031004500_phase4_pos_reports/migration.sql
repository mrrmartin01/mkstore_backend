CREATE TYPE "OrderChannel" AS ENUM ('ONLINE', 'POS');

ALTER TYPE "PaymentProvider" ADD VALUE 'CASH';
ALTER TYPE "PaymentProvider" ADD VALUE 'CARD';

ALTER TABLE "orders" ADD COLUMN "cashier_user_id" TEXT;
ALTER TABLE "orders" ADD COLUMN "channel" "OrderChannel" NOT NULL DEFAULT 'ONLINE';

CREATE INDEX "orders_channel_idx" ON "orders"("channel");

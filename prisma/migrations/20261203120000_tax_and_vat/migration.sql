-- AlterTable
ALTER TABLE "orders" ADD COLUMN "vat_amount" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "store_settings" ADD COLUMN "vat_percent" DECIMAL(5,2) NOT NULL DEFAULT 0;

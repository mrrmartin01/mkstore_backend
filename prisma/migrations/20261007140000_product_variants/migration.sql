-- CreateTable
CREATE TABLE "product_variants" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "color" TEXT,
    "size" TEXT,
    "sku" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "image_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- Migrate existing product price/stock/image into a default variant
INSERT INTO "product_variants" ("id", "product_id", "color", "size", "sku", "price", "stock", "image_url", "is_active", "created_at", "updated_at")
SELECT
  'migrated_' || "id",
  "id",
  NULL,
  NULL,
  NULL,
  "price",
  "stock",
  "image_url",
  "is_active",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "products";

-- Drop old cart items (product-based) before restructuring
DELETE FROM "cart_items";

-- AlterTable cart_items: product_id -> variant_id
ALTER TABLE "cart_items" DROP CONSTRAINT IF EXISTS "cart_items_product_id_fkey";
DROP INDEX IF EXISTS "cart_items_cart_id_product_id_key";
ALTER TABLE "cart_items" DROP COLUMN "product_id";
ALTER TABLE "cart_items" ADD COLUMN "variant_id" TEXT NOT NULL;
CREATE UNIQUE INDEX "cart_items_cart_id_variant_id_key" ON "cart_items"("cart_id", "variant_id");
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable order_items: add variant columns
ALTER TABLE "order_items" ADD COLUMN "variant_id" TEXT;
ALTER TABLE "order_items" ADD COLUMN "color" TEXT;
ALTER TABLE "order_items" ADD COLUMN "size" TEXT;

-- Backfill order items to migrated default variants
UPDATE "order_items" oi
SET "variant_id" = 'migrated_' || oi."product_id"
WHERE oi."variant_id" IS NULL;

ALTER TABLE "order_items" ALTER COLUMN "variant_id" SET NOT NULL;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Drop product-level price/stock (image kept as cover)
ALTER TABLE "products" DROP COLUMN "price";
ALTER TABLE "products" DROP COLUMN "stock";

-- Indexes / FKs for variants
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");
CREATE INDEX "product_variants_is_active_idx" ON "product_variants"("is_active");
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

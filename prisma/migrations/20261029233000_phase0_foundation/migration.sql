-- CreateTable
CREATE TABLE "product_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_categories_name_key" ON "product_categories"("name");

-- Default category for existing products
INSERT INTO "product_categories" ("id", "name", "description", "is_active", "created_at", "updated_at")
VALUES ('cat_uncategorised', 'Uncategorised', 'Temporary category for migrated products', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

ALTER TABLE "products" ADD COLUMN "category_id" TEXT;
UPDATE "products" SET "category_id" = 'cat_uncategorised' WHERE "category_id" IS NULL;
ALTER TABLE "products" ALTER COLUMN "category_id" SET NOT NULL;
CREATE INDEX "products_category_id_idx" ON "products"("category_id");
ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Unique required SKU
UPDATE "product_variants"
SET "sku" = 'SKU-' || "id"
WHERE "sku" IS NULL OR BTRIM("sku") = '';

WITH ranked AS (
  SELECT "id", "sku", ROW_NUMBER() OVER (PARTITION BY "sku" ORDER BY "id") AS rn
  FROM "product_variants"
)
UPDATE "product_variants" pv
SET "sku" = ranked."sku" || '-' || ranked.rn
FROM ranked
WHERE pv."id" = ranked."id" AND ranked.rn > 1;

ALTER TABLE "product_variants" ALTER COLUMN "sku" SET NOT NULL;
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- Money as exact decimals
ALTER TABLE "product_variants" ALTER COLUMN "price" TYPE DECIMAL(10,2);
ALTER TABLE "orders" ALTER COLUMN "total_amount" TYPE DECIMAL(10,2);
ALTER TABLE "order_items" ALTER COLUMN "unit_price" TYPE DECIMAL(10,2);

-- Role enum: USER -> CUSTOMER, add staff roles
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;

ALTER TYPE "Role" RENAME TO "Role_old";
CREATE TYPE "Role" AS ENUM ('ADMIN', 'SALES_MANAGER', 'CASHIER', 'CUSTOMER');

ALTER TABLE "users"
  ALTER COLUMN "role" TYPE "Role"
  USING (
    CASE
      WHEN "role"::text = 'USER' THEN 'CUSTOMER'::"Role"
      WHEN "role"::text = 'ADMIN' THEN 'ADMIN'::"Role"
      ELSE 'CUSTOMER'::"Role"
    END
  );

ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'CUSTOMER';
DROP TYPE "Role_old";

-- Ensure at least one real category exists before moving products off the placeholder.
INSERT INTO "product_categories" ("id", "name", "description", "is_active", "created_at", "updated_at")
SELECT 'cat_casual_fallback', 'Casual', 'Everyday wear', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1
  FROM "product_categories"
  WHERE lower("name") NOT IN ('uncategorised', 'uncategorized')
    AND "id" <> 'cat_uncategorised'
);

UPDATE "products" AS p
SET "category_id" = fallback.id
FROM (
  SELECT "id"
  FROM "product_categories"
  WHERE lower("name") NOT IN ('uncategorised', 'uncategorized')
    AND "id" <> 'cat_uncategorised'
  ORDER BY CASE WHEN "name" = 'Casual' THEN 0 ELSE 1 END, "name" ASC
  LIMIT 1
) AS fallback
WHERE p."category_id" IN (
  SELECT "id"
  FROM "product_categories"
  WHERE lower("name") IN ('uncategorised', 'uncategorized')
     OR "id" = 'cat_uncategorised'
);

DELETE FROM "product_categories"
WHERE lower("name") IN ('uncategorised', 'uncategorized')
   OR "id" = 'cat_uncategorised';

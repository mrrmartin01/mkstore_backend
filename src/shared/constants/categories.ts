const PLACEHOLDER_CATEGORY_NAMES = new Set(['uncategorised', 'uncategorized']);

export function isPlaceholderCategoryName(name: string): boolean {
  return PLACEHOLDER_CATEGORY_NAMES.has(name.trim().toLowerCase());
}

export function isPlaceholderCategoryId(id: string): boolean {
  return id === 'cat_uncategorised';
}

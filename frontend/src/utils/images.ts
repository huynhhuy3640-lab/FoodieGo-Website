const CATEGORY_PHOTOS: Record<number, string> = {
  1: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=720&q=82",
  2: "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=720&q=82",
  3: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=720&q=82",
  4: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=720&q=82",
  5: "https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=720&q=82",
  6: "https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?auto=format&fit=crop&w=720&q=82",
  7: "https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=720&q=82",
  8: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=720&q=82",
  9: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=720&q=82",
};

export const HERO_PHOTO = "https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1500&q=88";

export function foodPhoto(image: string, categoryId?: number): string | null {
  if (/^https?:\/\//i.test(image)) return image;
  return categoryId ? CATEGORY_PHOTOS[categoryId] ?? null : null;
}

export function categoryPhoto(categoryId: number): string | null {
  return CATEGORY_PHOTOS[categoryId] ?? null;
}

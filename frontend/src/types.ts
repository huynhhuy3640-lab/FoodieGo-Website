export type Product = {
  id: number;
  name: string;
  description: string;
  image: string;
  category_id: number;
  price: number;
  sale_price: number | null;
  stock: number;
  rating: number;
  sold: number;
  active: boolean;
};

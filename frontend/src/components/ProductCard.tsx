import type { Product } from "../types";
import { FoodImage } from "./FoodImage";
import { formatVnd } from "../utils/format";

type ProductCardProps = {
  product: Product;
  isPopular: boolean;
  disabled: boolean;
  isFavorite: boolean;
  onOpen: (id: number) => void;
  onAdd: (id: number) => void;
  onToggleFavorite: (id: number) => void;
};

export function ProductCard({ product, isPopular, disabled, isFavorite, onOpen, onAdd, onToggleFavorite }: ProductCardProps) {
  const price = product.sale_price || product.price;

  return (
    <article className="product-card">
      <button className="product-image" onClick={() => onOpen(product.id)} aria-label={`Xem ${product.name}`}>
        <FoodImage image={product.image} categoryId={product.category_id} alt={product.name} />
        {isPopular && <span className="product-tag">Được yêu thích</span>}
        <span className="image-arrow">↗</span>
      </button>
      <div className="product-details">
        <button className="product-name" onClick={() => onOpen(product.id)}>{product.name}</button>
        <p className="product-description">{product.description}</p>
        <div className="product-meta"><span>★ {product.rating.toFixed(1)}</span><span>Đã bán {product.sold}</span><span className={product.stock > 0 ? "in-stock" : "out-of-stock"}>{product.stock > 0 ? "Còn hàng" : "Hết hàng"}</span></div>
        <div className="product-buy">
          <div><b>{formatVnd(price)}</b>{product.sale_price && <del>{formatVnd(product.price)}</del>}</div>
          <div className="product-actions">
            <button className={`favorite-toggle ${isFavorite ? "is-favorite" : ""}`} aria-pressed={isFavorite} onClick={() => onToggleFavorite(product.id)} aria-label={isFavorite ? `Bỏ yêu thích ${product.name}` : `Yêu thích ${product.name}`}>♥</button>
            <button disabled={!product.stock || disabled} onClick={() => onAdd(product.id)} aria-label={`Thêm ${product.name} vào giỏ`}>+</button>
          </div>
        </div>
      </div>
    </article>
  );
}

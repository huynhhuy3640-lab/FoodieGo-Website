import { FormEvent, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ProductCard } from "./components/ProductCard";
import { FoodImage } from "./components/FoodImage";
import { ApiError, apiRequest } from "./services/api";
import type { Product } from "./types";
import { formatVnd as VND } from "./utils/format";
import { categoryPhoto, HERO_PHOTO } from "./utils/images";
import "./index.css";

type View = "shop" | "detail" | "login" | "cart" | "orders" | "admin" | "profile";
type Session = { token: string; name: string; email?: string; role: "customer" | "admin" };
type Category = { id: number; name: string };
type Cart = {
  items: { product_id: number; name: string; image: string; price: number; quantity: number; available: boolean }[];
  subtotal: number;
  shipping: number;
  discount: number;
  total: number;
};
type Order = {
  id: number;
  status: string;
  total: number;
  name: string;
  phone: string;
  address: string;
  note: string;
  created: string;
  items: { name: string; quantity: number }[];
  history: { status: string; at: string }[];
  next: string[];
};
type Stats = { revenue: number; orders: number; new_orders: number; customers: number };
type AdminUser = { id: number; email: string; name: string; role: string };

const STATUS: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  preparing: "Đang chuẩn bị",
  delivering: "Đang giao",
  delivered: "Đã giao",
  cancelled: "Đã hủy",
};
const values = (event: FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;

function App() {
  const [me, setMe] = useState<Session | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("fg") || "null") as Session | null;
    } catch {
      return null;
    }
  });
  const [view, setView] = useState<View>("shop");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("fg-favorites") || "[]");
      return Array.isArray(saved) && saved.every(Number.isInteger) ? saved as number[] : [];
    } catch {
      return [];
    }
  });
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState(0);
  const [sort, setSort] = useState("popular");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [productRequest, setProductRequest] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    try {
      return await apiRequest<T>(path, { token: me?.token, method, body });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && me) signOut();
      throw error;
    }
  }

  function run(action: () => Promise<unknown>) {
    setMessage("");
    setBusy(true);
    action()
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Đã xảy ra lỗi"))
      .finally(() => setBusy(false));
  }

  function signOut() {
    localStorage.removeItem("fg");
    setMe(null);
    setCart(null);
    setCartCount(0);
    setView("shop");
  }

  async function refreshProducts() {
    const result = await api<Product[]>(
      `/products?q=${encodeURIComponent(query.trim())}&category=${categoryId}&sort=${sort}`,
    );
    setProducts(result);
  }

  async function refreshQuote(code = coupon) {
    const result = await api<Cart>("/quote", "POST", { coupon: code });
    setCart(result);
    setCartCount(result.items.reduce((sum, item) => sum + item.quantity, 0));
    return result;
  }

  useEffect(() => {
    api<Category[]>("/categories")
      .then(setCategories)
      .catch((error: unknown) => setMessage(error instanceof Error ? error.message : "Không tải được danh mục"));
  }, []);

  useEffect(() => {
    let current = true;
    setLoadingProducts(true);
    setProductsError("");
    api<Product[]>(
      `/products?q=${encodeURIComponent(query.trim())}&category=${categoryId}&sort=${sort}`,
    )
      .then(result => {
        if (current) { setProducts(result); setLoadingProducts(false); }
      })
      .catch((error: unknown) => {
        if (current) {
          setLoadingProducts(false);
          setProductsError(error instanceof Error ? error.message : "Không tải được món ăn");
        }
      });
    return () => {
      current = false;
    };
  }, [query, categoryId, sort, productRequest]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".search-box input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (me) {
      api<Cart>("/quote", "POST", { coupon: "" })
        .then(result => setCartCount(result.items.reduce((sum, item) => sum + item.quantity, 0)))
        .catch(() => setCartCount(0));
    }
  }, [me?.token]);

  async function go(next: View) {
    setMessage("");
    setMobileMenuOpen(false);
    if (next !== "shop" && next !== "detail" && !me) {
      setAuthMode("login");
      setView("login");
      return;
    }
    try {
      if (next === "cart") {
        setCoupon("");
        await refreshQuote("");
      }
      if (next === "orders") setOrders(await api<Order[]>("/orders"));
      if (next === "profile") {
        const profile = await api<{ name: string; email: string }>("/me");
        if (me) { const updated = { ...me, name: profile.name, email: profile.email }; setMe(updated); localStorage.setItem("fg", JSON.stringify(updated)); }
      }
      if (next === "admin") {
        const [orderList, dashboard, menu, users] = await Promise.all([
          api<Order[]>("/orders"),
          api<Stats>("/admin/stats"),
          api<Product[]>("/admin/products"),
          api<AdminUser[]>("/admin/users"),
        ]);
        setOrders(orderList);
        setStats(dashboard);
        setAdminProducts(menu);
        setAdminUsers(users);
      }
      setView(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải dữ liệu");
    }
  }

  async function addToCart(id: number) {
    if (!me) {
      setAuthMode("login");
      setView("login");
      return;
    }
    try {
      const current = await api<Cart>("/quote", "POST", { coupon: "" });
      const quantity = current.items.find(item => item.product_id === id)?.quantity ?? 0;
      await api("/cart/" + id, "PUT", { quantity: quantity + 1 });
      const updated = await api<Cart>("/quote", "POST", { coupon: "" });
      setCartCount(updated.items.reduce((sum, item) => sum + item.quantity, 0));
      setMessage("Đã thêm món vào giỏ hàng");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể thêm món vào giỏ");
    }
  }

  function toggleFavorite(id: number) {
    setFavorites(current => {
      const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
      localStorage.setItem("fg-favorites", JSON.stringify(next));
      return next;
    });
  }

  async function showProduct(id: number) {
    try {
      setSelectedProduct(await api<Product>(`/products/${id}`));
      setView("detail");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không tải được chi tiết món");
    }
  }

  function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = values(event);
    run(async () => {
      const session = await api<Session>(
        authMode === "register" ? "/register" : "/login",
        "POST",
        authMode === "register"
          ? { email: data.email, password: data.password, name: data.name }
          : { email: data.email, password: data.password },
      );
      localStorage.setItem("fg", JSON.stringify(session));
      setMe(session);
      setView("shop");
      setMessage(authMode === "register" ? "Tạo tài khoản thành công. Chào mừng bạn!" : "Đăng nhập thành công");
    });
  }

  function changeQuantity(productId: number, quantity: number) {
    run(async () => {
      await api(`/cart/${productId}`, "PUT", { quantity });
      await refreshQuote();
    });
  }

  function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = values(event);
    run(async () => {
      await api("/checkout", "POST", { ...data, coupon, method: "cod" });
      setCoupon("");
      setCartCount(0);
      setOrders(await api<Order[]>("/orders"));
      setView("orders");
      setMessage("Đặt hàng thành công. Bạn thanh toán khi nhận hàng.");
    });
  }

  function saveProduct(event: FormEvent<HTMLFormElement>, product?: Product) {
    event.preventDefault();
    const data = values(event);
    run(async () => {
      await api(
        "/admin/products" + (product ? `/${product.id}` : ""),
        product ? "PUT" : "POST",
        {
          ...data,
          category_id: Number(data.category_id),
          price: Number(data.price),
          sale_price: data.sale_price ? Number(data.sale_price) : null,
          stock: Number(data.stock),
          active: data.active === "true",
        },
      );
      setAdminProducts(await api<Product[]>("/admin/products"));
      await refreshProducts();
      setMessage(product ? "Đã cập nhật món ăn" : "Đã thêm món ăn");
    });
  }

  async function updateOrder(orderId: number, status: string) {
    run(async () => {
      await api(`/orders/${orderId}/status`, "PATCH", { status });
      const [orderList, dashboard] = await Promise.all([
        api<Order[]>("/orders"),
        api<Stats>("/admin/stats"),
      ]);
      setOrders(orderList);
      setStats(dashboard);
      setMessage(`Đã cập nhật đơn #${orderId}`);
    });
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name } = values(event);
    run(async () => {
      const profile = await api<{ name: string; email: string }>("/me", "PATCH", { name });
      if (me) {
        const updated = { ...me, name: profile.name, email: profile.email };
        setMe(updated);
        localStorage.setItem("fg", JSON.stringify(updated));
      }
      setMessage("Đã cập nhật thông tin tài khoản");
    });
  }

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run(async () => {
      await api("/admin/categories", "POST", { name: categoryDraft });
      setCategoryDraft("");
      setCategories(await api<Category[]>("/categories"));
      setMessage("Đã thêm danh mục");
    });
  }

  async function removeCategory(id: number) {
    const category = categories.find(item => item.id === id);
    if (!window.confirm(`Xóa danh mục “${category?.name ?? "này"}”?`)) return;
    run(async () => {
      await api(`/admin/categories/${id}`, "DELETE");
      setCategories(await api<Category[]>("/categories"));
      setMessage("Đã xóa danh mục");
    });
  }

  async function renameCategory(category: Category) {
    const name = window.prompt("Tên danh mục", category.name)?.trim();
    if (!name || name === category.name) return;
    run(async () => {
      await api(`/admin/categories/${category.id}`, "PUT", { name });
      setCategories(await api<Category[]>("/categories"));
      setMessage("Đã đổi tên danh mục");
    });
  }

  const field = (
    name: string,
    label: string,
    defaultValue = "",
    type = "text",
    required = true,
  ) => (
    <label className="field">
      <span>{label}</span>
      <input name={name} type={type} defaultValue={defaultValue} required={required} />
    </label>
  );

  const displayedProducts = products.filter(product => {
    const price = product.sale_price || product.price;
    return (!inStockOnly || product.stock > 0)
      && (!minPrice || price >= Number(minPrice))
      && (!maxPrice || price <= Number(maxPrice));
  });

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-inner">
          <button className="brand" onClick={() => void go("shop")} aria-label="FoodieGo, về trang chủ">
            <span className="brand-mark">f</span>
            Foodie<span>Go</span>
          </button>
          <label className="search-box">
            <span aria-hidden="true">⌕</span>
            <input
              aria-label="Tìm món ăn"
              placeholder="Bạn đang thèm món gì?"
              value={query}
              onChange={event => {
                setQuery(event.target.value);
                setView("shop");
              }}
            />
            <kbd>⌘ K</kbd>
          </label>
          <nav id="primary-navigation" className={`main-nav ${mobileMenuOpen ? "mobile-nav-open" : ""}`} aria-label="Điều hướng chính">
            <button className={view === "shop" ? "nav-active" : ""} onClick={() => void go("shop")}>Khám phá</button>
            <button className={view === "orders" ? "nav-active" : ""} onClick={() => void go("orders")}>Đơn hàng</button>
            {me?.role === "admin" && <button onClick={() => void go("admin")}>Quản trị</button>}
          </nav>
          <div className="header-actions">
            <button className="cart-button" onClick={() => void go("cart")} aria-label={`Giỏ hàng, ${cartCount} món`}>
              <span aria-hidden="true">▱</span>
              <span>Giỏ hàng</span>
              {cartCount > 0 && <b>{cartCount}</b>}
            </button>
            <button className="mobile-menu-toggle" aria-expanded={mobileMenuOpen} aria-controls="primary-navigation" onClick={() => setMobileMenuOpen(open => !open)}>{mobileMenuOpen ? "Đóng" : "Menu"}</button>
            {me ? (
              <button className="account-button" onClick={() => void go("profile")} title="Tài khoản">
                <span className="avatar">{me.name.charAt(0).toUpperCase()}</span>
                <span className="account-name">{me.name}</span>
              </button>
            ) : (
              <button className="sign-in-button" onClick={() => { setAuthMode("login"); setView("login"); }}>Đăng nhập</button>
            )}
          </div>
        </div>
      </header>

      <main className="page-content">
        {message && (
          <div className="notice" role="status">
            <span>{message}</span>
            <button aria-label="Đóng thông báo" onClick={() => setMessage("")}>×</button>
          </div>
        )}

        {view === "shop" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <span className="eyebrow"><span className="live-dot" /> GIAO MÓN NGON TẬN NƠI</span>
                <h1>Món ngon đến,<br /><span>niềm vui tới.</span></h1>
                <p>Khám phá những hương vị được yêu thích nhất quanh bạn. Đặt nhanh, giao tận cửa.</p>
                <button className="primary-button hero-cta" onClick={() => document.getElementById("menu")?.scrollIntoView({ behavior: "smooth" })}>
                  Khám phá thực đơn <span aria-hidden="true">↘</span>
                </button>
                <div className="hero-proof">
                  <div className="proof-avatars"><i>☺</i><i>☺</i><i>☺</i></div>
                  <span>Món ngon được yêu thích mỗi ngày</span>
                </div>
              </div>
              <div className="hero-art" aria-label="Món ăn ngon">
                <img className="hero-food-photo" src={HERO_PHOTO} alt="Mì Ý sốt cà chua tươi" onError={event => { event.currentTarget.style.visibility = "hidden"; }} />
                <div className="floating-card rating-float"><span>★</span><div><b>Món ngon</b><small>Được yêu thích</small></div></div>
                <div className="floating-card delivery-float"><span>⚡</span><div><b>Giao tận nơi</b><small>Theo dõi đơn hàng</small></div></div>
                <span className="hero-spark spark-one">✳</span><span className="hero-spark spark-two">✦</span>
              </div>
              <div className="hero-bottom"><span>ĂN NGON MỖI NGÀY</span><span>Đặt món yêu thích · Giao tận nơi</span></div>
            </section>

            {!query && categoryId === 0 && !productsError && products.length > 0 && (
              <section className="featured-section">
                <div className="section-heading"><div><span className="section-kicker">ĐƯỢC KHÁCH HÀNG YÊU THÍCH</span><h2>Món bán chạy</h2></div><span>Chọn từ thực đơn FoodieGo</span></div>
                <div className="product-grid featured-grid">
                  {[...products].sort((first, second) => second.sold - first.sold).slice(0, 3).map((product, index) => (
                    <ProductCard key={product.id} product={product} isPopular={index === 0} disabled={busy} isFavorite={favorites.includes(product.id)} onOpen={id => void showProduct(id)} onAdd={id => void addToCart(id)} onToggleFavorite={toggleFavorite} />
                  ))}
                </div>
              </section>
            )}

            <div className="menu-layout">
              <aside className="category-sidebar" aria-label="Lọc món theo danh mục">
                <h2>DANH MỤC MÓN ĂN</h2>
                <button className={`category-sidebar-item ${categoryId === 0 ? "selected" : ""}`} aria-pressed={categoryId === 0} onClick={() => setCategoryId(0)}>
                  <span className="sidebar-category-photo fallback-photo" aria-hidden="true">🍽️</span><span>Tất cả món</span><span className="sidebar-chevron">›</span>
                </button>
                {categories.map(category => (
                  <button key={category.id} className={`category-sidebar-item ${categoryId === category.id ? "selected" : ""}`} aria-pressed={categoryId === category.id} onClick={() => setCategoryId(category.id)}>
                    <FoodImage className="sidebar-category-photo" image={categoryPhoto(category.id) ?? "🍽️"} categoryId={category.id} alt="" />
                    <span>{category.name}</span><span className="sidebar-chevron">›</span>
                  </button>
                ))}
              </aside>

            <section id="menu" className="menu-section">
              <div className="section-heading">
                <div><span className="section-kicker">THỰC ĐƠN HÔM NAY</span><h2>Chọn món bạn yêu</h2></div>
                <p>Tươi ngon mỗi ngày, giao tận cửa.</p>
              </div>
              <div className="category-row" aria-label="Lọc theo danh mục">
                {[{ id: 0, name: "Tất cả món" }, ...categories].map(category => (
                  <button
                    key={category.id}
                    className={`category-chip ${categoryId === category.id ? "selected" : ""}`}
                    onClick={() => setCategoryId(category.id)}
                  >
                    <FoodImage image={categoryPhoto(category.id) ?? "🍽️"} categoryId={category.id} alt="" />
                    <span>{category.name}</span>
                  </button>
                ))}
              </div>
              <div className="menu-toolbar">
                <span>{displayedProducts.length} món ngon đang chờ bạn</span>
                <div className="toolbar-controls">
                  <label className="price-filter"><span>Giá từ</span><input aria-label="Giá thấp nhất" type="number" min="0" value={minPrice} onChange={event => setMinPrice(event.target.value)} /><span>đến</span><input aria-label="Giá cao nhất" type="number" min="0" value={maxPrice} onChange={event => setMaxPrice(event.target.value)} /></label>
                  <label className="stock-filter"><input type="checkbox" checked={inStockOnly} onChange={event => setInStockOnly(event.target.checked)} /> Còn hàng</label>
                  <label className="sort-select"><span>Sắp xếp:</span>
                    <select value={sort} onChange={event => setSort(event.target.value)}>
                      <option value="popular">Phổ biến</option><option value="new">Mới nhất</option>
                      <option value="rating">Đánh giá cao</option><option value="price_asc">Giá thấp đến cao</option>
                      <option value="price_desc">Giá cao đến thấp</option>
                    </select>
                  </label>
                  <button className="clear-filters" onClick={() => { setQuery(""); setCategoryId(0); setMinPrice(""); setMaxPrice(""); setInStockOnly(false); setSort("popular"); }}>Xóa bộ lọc</button>
                </div>
              </div>
              {loadingProducts ? <div className="product-grid" aria-label="Đang tải thực đơn">{Array.from({ length: 8 }, (_, i) => <div className="product-skeleton" key={i}><div /><span /><span /></div>)}</div> : productsError ? (
                <div className="empty-state" role="alert"><span>!</span><h3>Chưa thể tải thực đơn</h3><p>{productsError}</p><button className="primary-button" onClick={() => setProductRequest(value => value + 1)}>Thử lại</button></div>
              ) : displayedProducts.length === 0 ? (
                <div className="empty-state"><span>⌕</span><h3>Chưa tìm thấy món phù hợp</h3><p>Thử thay đổi từ khóa hoặc danh mục nhé.</p></div>
              ) : (
                <div className="product-grid">
                  {displayedProducts.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      isPopular={index === 0 && sort === "popular"}
                      disabled={busy}
                      isFavorite={favorites.includes(product.id)}
                      onOpen={id => void showProduct(id)}
                      onAdd={id => void addToCart(id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
            </div>
            <section className="perks">
              <div><span>✳</span><b>Nguyên liệu tươi</b><small>Chọn lọc mỗi ngày</small></div>
              <div><span>⚡</span><b>Giao nhanh chóng</b><small>Theo dõi đơn hàng</small></div>
              <div><span>♡</span><b>Ngon đúng điệu</b><small>Được khách hàng tin yêu</small></div>
            </section>
          </>
        )}

        {view === "detail" && selectedProduct && (
          <section className="detail-layout">
            <button className="back-link" onClick={() => void go("shop")}>← Quay lại thực đơn</button>
            <div className="detail-card">
              <div className="detail-image">
                <FoodImage image={selectedProduct.image} categoryId={selectedProduct.category_id} alt={selectedProduct.name} loading="eager" />
              </div>
              <div className="detail-copy">
                <span className="section-kicker">{categories.find(item => item.id === selectedProduct.category_id)?.name ?? "MÓN NGON"}</span>
                <h1>{selectedProduct.name}</h1>
                <div className="product-meta"><span>★ {selectedProduct.rating.toFixed(1)}</span><span>Đã bán {selectedProduct.sold}</span><span>{selectedProduct.stock ? "Còn hàng" : "Tạm hết hàng"}</span></div>
                <p>{selectedProduct.description}</p>
                <div className="detail-price">{VND(selectedProduct.sale_price || selectedProduct.price)}{selectedProduct.sale_price && <del>{VND(selectedProduct.price)}</del>}</div>
                <button className="primary-button" disabled={!selectedProduct.stock || busy} onClick={() => void addToCart(selectedProduct.id)}>
                  {selectedProduct.stock ? "Thêm vào giỏ hàng" : "Tạm hết hàng"} <span>＋</span>
                </button>
                <div className="detail-promise">✓ Thanh toán khi nhận hàng <span>·</span> ✓ Giao tận nơi</div>
              </div>
            </div>
          </section>
        )}

        {view === "login" && (
          <section className="auth-layout">
            <div className="auth-aside"><span className="section-kicker">CHÀO MỪNG ĐẾN FOODIEGO</span><h1>Món ngon<br />luôn ở gần bạn.</h1><p>Đăng nhập để đặt món yêu thích và theo dõi đơn hàng của bạn.</p><span className="auth-emoji">🍱</span></div>
            <form className="auth-card" onSubmit={submitAuth}>
              <span className="section-kicker">{authMode === "login" ? "RẤT VUI ĐƯỢC GẶP BẠN" : "TẠO TÀI KHOẢN MỚI"}</span>
              <h2>{authMode === "login" ? "Đăng nhập" : "Tham gia FoodieGo"}</h2>
              <p>{authMode === "login" ? "Nhập thông tin để tiếp tục." : "Tạo tài khoản miễn phí chỉ trong vài giây."}</p>
              {authMode === "register" && field("name", "Họ và tên")}
              {field("email", "Địa chỉ email", "", "email")}
              {field("password", "Mật khẩu (ít nhất 8 ký tự)", "", "password")}
              <button className="primary-button auth-submit" disabled={busy}>{authMode === "login" ? "Đăng nhập" : "Tạo tài khoản"} <span>→</span></button>
              <div className="auth-switch">{authMode === "login" ? "Chưa có tài khoản?" : "Đã có tài khoản?"}
                <button type="button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>{authMode === "login" ? "Đăng ký" : "Đăng nhập"}</button>
              </div>
            </form>
          </section>
        )}

        {view === "profile" && me && (
          <section className="workspace"><div className="section-heading"><div><span className="section-kicker">TÀI KHOẢN FOODIEGO</span><h2>Thông tin cá nhân</h2></div><button className="secondary-button" onClick={signOut}>Đăng xuất</button></div><form className="panel profile-form" onSubmit={updateProfile}><label className="field"><span>Email</span><input value={me.email ?? ""} readOnly /></label>{field("name", "Họ và tên", me.name)}<button className="primary-button" disabled={busy}>Lưu thông tin</button></form></section>
        )}

        {view === "cart" && cart && (
          <section className="workspace">
            <div className="section-heading"><div><span className="section-kicker">SẮP XONG RỒI</span><h2>Giỏ hàng của bạn</h2></div><span>{cartCount} món</span></div>
            <div className="cart-layout">
              <div className="panel cart-items">
                {cart.items.length === 0 ? <div className="empty-state"><span>▱</span><h3>Giỏ hàng đang trống</h3><p>Chọn vài món ngon để bắt đầu nhé.</p><button className="primary-button" onClick={() => void go("shop")}>Khám phá thực đơn</button></div> :
                  cart.items.map(item => (
                    <div className="cart-item" key={item.product_id}>
                      <div className="cart-item-icon"><FoodImage image={item.image} alt="" /></div><div className="cart-item-name"><b>{item.name}</b><span>{VND(item.price)} / phần</span>{!item.available && <small className="error-text">Không đủ tồn kho</small>}</div>
                      <div className="quantity-control"><button aria-label="Giảm số lượng" onClick={() => changeQuantity(item.product_id, Math.max(0, item.quantity - 1))}>−</button><span>{item.quantity}</span><button aria-label="Tăng số lượng" onClick={() => changeQuantity(item.product_id, item.quantity + 1)}>+</button></div>
                      <button className="remove-item" onClick={() => changeQuantity(item.product_id, 0)}>×</button>
                    </div>
                  ))}
                {cart.items.length > 0 && (
                  <label className="coupon-control"><span>Mã ưu đãi</span><div><input value={coupon} onChange={event => setCoupon(event.target.value)} placeholder="Nhập mã giảm giá" /><button disabled={busy} onClick={() => run(async () => { await refreshQuote(coupon); setMessage("Đã cập nhật ưu đãi"); })}>Áp dụng</button></div></label>
                )}
              </div>
              <div className="panel checkout-panel">
                <h3>Thông tin giao hàng</h3>
                <form onSubmit={checkout}>
                  {field("name", "Người nhận", me?.name ?? "")}
                  {field("phone", "Số điện thoại", "", "tel")}
                  {field("address", "Địa chỉ giao hàng")}
                  {field("note", "Ghi chú cho nhà hàng", "", "text", false)}
                  <div className="payment-method"><span>Phương thức thanh toán</span><b>Thanh toán khi nhận hàng (COD)</b></div>
                  <div className="totals"><p><span>Tạm tính</span><span>{VND(cart.subtotal)}</span></p><p><span>Phí giao hàng</span><span>{cart.shipping ? VND(cart.shipping) : "Miễn phí"}</span></p><p><span>Ưu đãi</span><span className="discount-value">−{VND(cart.discount)}</span></p><p className="grand-total"><b>Tổng thanh toán</b><b>{VND(cart.total)}</b></p></div>
                  <button className="primary-button place-order" disabled={!cart.items.length || busy || cart.items.some(item => !item.available)}>Đặt hàng <span>→</span></button>
                </form>
              </div>
            </div>
          </section>
        )}

        {view === "orders" && (
          <section className="workspace">
            <div className="section-heading"><div><span className="section-kicker">LỊCH SỬ MUA HÀNG</span><h2>{me?.role === "admin" ? "Quản lý đơn hàng" : "Đơn hàng của bạn"}</h2></div><span>{orders.length} đơn hàng</span></div>
            {orders.length === 0 ? <div className="empty-state"><span>▤</span><h3>Bạn chưa có đơn hàng nào</h3><p>Những món ngon đang chờ bạn khám phá.</p><button className="primary-button" onClick={() => void go("shop")}>Đặt món ngay</button></div> :
              <div className="order-list">{orders.map(order => (
                <article className="panel order-card" key={order.id}>
                  <div className="order-header"><div><span className="section-kicker">MÃ ĐƠN #{order.id}</span><small>{new Date(order.created).toLocaleString("vi-VN")}</small></div><span className={`status-badge status-${order.status}`}>{STATUS[order.status] ?? order.status}</span></div>
                  <p className="order-items">{order.items.map(item => `${item.name} × ${item.quantity}`).join(" · ")}</p>
                  <p className="order-address">{order.name} · {order.phone}<br />{order.address}{order.note ? ` · ${order.note}` : ""}</p>
                  <div className="order-footer"><span>{order.history.map(item => STATUS[item.status] ?? item.status).join(" → ")}</span><b>{VND(order.total)}</b></div>
                  {me?.role === "admin" && <div className="order-actions">{order.next.map(status => <button key={status} disabled={busy} className={status === "cancelled" ? "secondary-button danger-button" : "secondary-button"} onClick={() => void updateOrder(order.id, status)}>{STATUS[status] ?? status}</button>)}</div>}
                </article>
              ))}</div>}
          </section>
        )}

        {view === "admin" && stats && (
          <section className="workspace">
            <div className="section-heading"><div><span className="section-kicker">TỔNG QUAN CỬA HÀNG</span><h2>Bảng điều khiển</h2></div></div>
            <div className="stats-grid"><div className="stat-card"><span>Doanh thu đã giao</span><b>{VND(stats.revenue)}</b></div><div className="stat-card"><span>Tổng đơn hàng</span><b>{stats.orders}</b></div><div className="stat-card"><span>Đơn chờ xác nhận</span><b>{stats.new_orders}</b></div><div className="stat-card"><span>Khách hàng</span><b>{stats.customers}</b></div></div>
            <div className="section-heading admin-section-heading"><div><span className="section-kicker">DANH MỤC</span><h2>Quản lý danh mục</h2></div></div>
            <form className="panel category-admin" onSubmit={addCategory}><input aria-label="Tên danh mục mới" value={categoryDraft} onChange={event => setCategoryDraft(event.target.value)} placeholder="Tên danh mục mới" required maxLength={80} /><button className="primary-button" disabled={busy}>Thêm danh mục</button><div className="category-admin-list">{categories.map(category => <div key={category.id}><span>{category.name}</span><button type="button" className="secondary-button" disabled={busy} onClick={() => void renameCategory(category)}>Đổi tên</button><button type="button" className="secondary-button danger-button" disabled={busy} onClick={() => void removeCategory(category.id)}>Xóa</button></div>)}</div></form>
            <div className="section-heading admin-section-heading"><div><span className="section-kicker">TÀI KHOẢN</span><h2>Người dùng ({adminUsers.length})</h2></div></div><div className="panel admin-users">{adminUsers.map(account => <div key={account.id}><b>{account.name}</b><span>{account.email}</span><small>{account.role === "admin" ? "Quản trị" : "Khách hàng"}</small></div>)}</div>
            <div className="section-heading admin-section-heading"><div><span className="section-kicker">THỰC ĐƠN</span><h2>Quản lý món ăn</h2></div><span>{adminProducts.length} món</span></div>
            <form className="panel admin-product-form" onSubmit={event => saveProduct(event)}>
              <h3>Thêm món mới</h3>
              {field("name", "Tên món")}
              {field("description", "Mô tả", "", "text", false)}
              {field("price", "Giá gốc (₫)", "", "number")}
              {field("sale_price", "Giá khuyến mãi (₫)", "", "number", false)}
              {field("stock", "Tồn kho", "0", "number")}
              {field("image", "Emoji hoặc URL ảnh", "🍽️")}
              <label className="field"><span>Danh mục</span><select name="category_id" required>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <input type="hidden" name="active" value="true" />
              <button className="primary-button" disabled={busy}>Thêm món ăn <span>＋</span></button>
            </form>
            <div className="admin-menu-list">{adminProducts.map(product => (
              <form key={product.id} className="panel admin-edit-form" onSubmit={event => saveProduct(event, product)}>
                <div className="admin-edit-title"><span>{product.image.startsWith("http") ? "🖼️" : product.image}</span><b>{product.name}</b><small className={product.active ? "active-label" : "inactive-label"}>{product.active ? "Đang bán" : "Đã ẩn"}</small></div>
                {field("name", "Tên món", product.name)}
                {field("description", "Mô tả", product.description, "text", false)}
                <label className="field"><span>Giá gốc</span><input name="price" type="number" min="1" defaultValue={product.price} required /></label>
                <label className="field"><span>Giá khuyến mãi</span><input name="sale_price" type="number" min="1" defaultValue={product.sale_price ?? ""} /></label>
                <label className="field"><span>Tồn kho</span><input name="stock" type="number" min="0" defaultValue={product.stock} required /></label>
                {field("image", "Emoji hoặc URL ảnh", product.image)}
                <label className="field"><span>Danh mục</span><select name="category_id" defaultValue={product.category_id}>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                <label className="field"><span>Trạng thái</span><select name="active" defaultValue={String(product.active)}><option value="true">Đang bán</option><option value="false">Ẩn món</option></select></label>
                <button className="secondary-button" disabled={busy}>Lưu thay đổi</button>
              </form>
            ))}</div>
            <div className="section-heading admin-section-heading"><div><span className="section-kicker">ĐANG XỬ LÝ</span><h2>Đơn hàng gần đây</h2></div></div>
            {orders.length === 0 ? <div className="panel empty-admin">Chưa có đơn hàng mới.</div> : <div className="order-list">{orders.map(order => (
              <article className="panel order-card" key={order.id}>
                <div className="order-header"><div><span className="section-kicker">MÃ ĐƠN #{order.id}</span><small>{new Date(order.created).toLocaleString("vi-VN")}</small></div><span className={`status-badge status-${order.status}`}>{STATUS[order.status] ?? order.status}</span></div>
                <p className="order-items">{order.items.map(item => `${item.name} × ${item.quantity}`).join(" · ")}</p>
                <p className="order-address">{order.name} · {order.phone} · {order.address}</p>
                <div className="order-footer"><span>{order.history.map(item => STATUS[item.status] ?? item.status).join(" → ")}</span><b>{VND(order.total)}</b></div>
                <div className="order-actions">{order.next.map(status => <button key={status} disabled={busy} className={status === "cancelled" ? "secondary-button danger-button" : "secondary-button"} onClick={() => void updateOrder(order.id, status)}>{STATUS[status] ?? status}</button>)}</div>
              </article>
            ))}</div>}
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner"><button className="brand footer-brand" onClick={() => void go("shop")}><span className="brand-mark">f</span>Foodie<span>Go</span></button><p>Món ngon mỗi ngày, niềm vui mỗi bữa.</p><span>© FoodieGo · Đặt món ngon, sống vui hơn.</span></div>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);

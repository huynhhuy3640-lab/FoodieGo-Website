import datetime as dt
import hashlib
import hmac
import os
import secrets

import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    create_engine,
    func,
    update,
)
from sqlalchemy.orm import declarative_base, sessionmaker, Session

load_dotenv()

URL = os.getenv("DATABASE_URL", "sqlite:///foodiego.db")
engine = create_engine(URL, connect_args={"check_same_thread": False} if URL.startswith("sqlite") else {})
SessionLocal = sessionmaker(engine)
Base = declarative_base()
SECRET = os.getenv("SECRET_KEY")
if not SECRET:
    if os.getenv("APP_ENV", "development").lower() == "production":
        raise RuntimeError("SECRET_KEY phải được cấu hình trong môi trường production")
    SECRET = secrets.token_hex(32)
def utc_now():
    return dt.datetime.now(dt.timezone.utc)


def primary_key():
    return Column(Integer, primary_key=True)


def foreign_key(table: str):
    return Column(Integer, ForeignKey(f"{table}.id"), nullable=False)

class User(Base):
    __tablename__ = "users"
    id = primary_key()
    email = Column(String, unique=True)
    name = Column(String)
    password = Column(String)
    role = Column(String, default="customer")


class Category(Base):
    __tablename__ = "categories"
    id = primary_key()
    name = Column(String, unique=True)


class Product(Base):
    __tablename__ = "products"
    id = primary_key()
    name = Column(String)
    description = Column(String, default="")
    image = Column(String, default="🍽️")
    category_id = foreign_key("categories")
    price = Column(Integer)
    sale_price = Column(Integer)
    stock = Column(Integer, default=0)
    rating = Column(Float, default=0)
    sold = Column(Integer, default=0)
    active = Column(Boolean, default=True)


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (UniqueConstraint("user_id", "product_id"),)
    id = primary_key()
    user_id = foreign_key("users")
    product_id = foreign_key("products")
    quantity = Column(Integer)


class Coupon(Base):
    __tablename__ = "coupons"
    id = primary_key()
    code = Column(String, unique=True)
    percent = Column(Integer)
    max_off = Column(Integer)
    min_total = Column(Integer)


class Order(Base):
    __tablename__ = "orders"
    id = primary_key()
    user_id = foreign_key("users")
    name = Column(String)
    phone = Column(String)
    address = Column(String)
    note = Column(String)
    subtotal = Column(Integer)
    shipping = Column(Integer)
    discount = Column(Integer)
    total = Column(Integer)
    status = Column(String, default="pending")
    created = Column(DateTime, default=utc_now)


class OrderItem(Base):
    __tablename__ = "order_items"
    id = primary_key()
    order_id = foreign_key("orders")
    product_id = foreign_key("products")
    name = Column(String)
    price = Column(Integer)
    quantity = Column(Integer)


class Payment(Base):
    __tablename__ = "payments"
    id = primary_key()
    order_id = foreign_key("orders")
    method = Column(String)
    status = Column(String, default="unpaid")
    amount = Column(Integer)


class History(Base):
    __tablename__ = "order_status_history"
    id = primary_key()
    order_id = foreign_key("orders")
    status = Column(String)
    at = Column(DateTime, default=utc_now)

ORDER_TRANSITIONS = {
    "pending": ["confirmed", "cancelled"],
    "confirmed": ["preparing", "cancelled"],
    "preparing": ["delivering", "cancelled"],
    "delivering": ["delivered", "cancelled"],
    "delivered": [],
    "cancelled": [],
}


def serialize(model):
    return {column.name: getattr(model, column.name) for column in model.__table__.columns}

def hash_pw(p, salt=None):
    salt = salt or secrets.token_hex(16)
    return salt + "$" + hashlib.scrypt(p.encode(), salt=salt.encode(), n=2**14, r=8, p=1).hex()

def db():
    with SessionLocal() as session:
        yield session
def user(authorization: str = Header(""), s: Session = Depends(db)):
    try: uid = int(jwt.decode(authorization.removeprefix("Bearer "), SECRET, algorithms=["HS256"])["sub"])
    except Exception: raise HTTPException(401, "Vui lòng đăng nhập")
    u = s.get(User, uid)
    if not u: raise HTTPException(401, "Vui lòng đăng nhập")
    return u
def admin(u: User = Depends(user)):
    if u.role != "admin": raise HTTPException(403, "Không có quyền")
    return u
def session_for(u):
    t = jwt.encode({"sub": str(u.id), "exp": utc_now() + dt.timedelta(days=1)}, SECRET, "HS256")
    return {"token": t, "name": u.name, "role": u.role}

def seed():
    Base.metadata.create_all(engine)
    with SessionLocal() as s:
        if s.query(User).first(): return
        admin_password = os.getenv("ADMIN_PASSWORD")
        if not admin_password or len(admin_password) < 12:
            raise RuntimeError("ADMIN_PASSWORD phải có ít nhất 12 ký tự và được cấu hình trước khi khởi tạo database")
        s.add(User(email="admin@foodiego.vn", name="Admin", password=hash_pw(admin_password), role="admin"))
        cats = [Category(name=n) for n in ["Cơm", "Phở và bún", "Đồ ăn nhanh", "Pizza", "Gà rán", "Ăn vặt", "Đồ uống", "Tráng miệng", "Combo"]]
        s.add_all(cats); s.flush()
        for i, name, icon, price, sale, sold in [
            (0, "Cơm tấm sườn bì chả", "🍛", 55000, 49000, 320), (1, "Phở bò tái nạm", "🍜", 60000, None, 410),
            (1, "Bún chả Hà Nội", "🥢", 55000, None, 250), (2, "Burger bò phô mai", "🍔", 69000, 59000, 180),
            (3, "Pizza hải sản", "🍕", 159000, 139000, 140), (4, "Gà rán giòn 3 miếng", "🍗", 89000, None, 290),
            (5, "Bánh tráng trộn", "🥗", 25000, None, 200), (6, "Trà đào cam sả", "🍹", 35000, 29000, 500),
            (7, "Bánh flan caramel", "🍮", 20000, None, 160), (8, "Combo gà, khoai, nước", "🍱", 129000, 99000, 230)]:
            s.add(Product(name=name, image=icon, description=f"{name} làm mới mỗi ngày.", category_id=cats[i].id,
                          price=price, sale_price=sale, sold=sold, stock=50, rating=4.5 + sold % 5 / 10))
        s.add(Coupon(code="FOODIE10", percent=10, max_off=30000, min_total=100000)); s.commit()
seed()
app = FastAPI(title="FoodieGo API")
dev_origins = "http://localhost:5173,http://127.0.0.1:5173"
allowed_origins = [x.strip() for x in os.getenv("CORS_ORIGINS", dev_origins).split(",") if x.strip()]
if os.getenv("APP_ENV", "development").lower() == "production" and not os.getenv("CORS_ORIGINS"):
    raise RuntimeError("CORS_ORIGINS phải được cấu hình trong môi trường production")
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"])

class Login(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"); password: str = Field(min_length=8, max_length=128)
class Register(Login): name: str = Field(min_length=1, max_length=80)
class Qty(BaseModel): quantity: int = Field(ge=0, le=50)
class Quote(BaseModel): coupon: str = ""
class Checkout(Quote):
    name: str = Field(min_length=2); phone: str = Field(pattern=r"^0\d{9}$"); address: str = Field(min_length=5)
    note: str = Field("", max_length=300); method: str = "cod"
class Status(BaseModel): status: str
class Profile(BaseModel): name: str = Field(min_length=1, max_length=80)
class CategoryIn(BaseModel): name: str = Field(min_length=1, max_length=80)
class ProductIn(BaseModel):
    name: str = Field(min_length=1); description: str = ""; image: str = "🍽️"; category_id: int
    price: int = Field(gt=0); sale_price: int | None = Field(None, gt=0); stock: int = Field(ge=0); active: bool = True

@app.post("/api/register")
def register(d: Register, s: Session = Depends(db)):
    email = d.email.lower()
    if s.query(User).filter_by(email=email).first(): raise HTTPException(409, "Email đã được dùng")
    u = User(email=email, name=d.name, password=hash_pw(d.password)); s.add(u); s.commit(); return session_for(u)
@app.post("/api/login")
def login(d: Login, s: Session = Depends(db)):
    u = s.query(User).filter_by(email=d.email.lower()).first()
    if not u or not hmac.compare_digest(u.password, hash_pw(d.password, u.password.split("$")[0])):
        raise HTTPException(401, "Sai email hoặc mật khẩu")
    return session_for(u)
@app.get("/api/me")
def my_profile(u=Depends(user)):
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role}
@app.patch("/api/me")
def update_profile(d: Profile, u=Depends(user), s: Session = Depends(db)):
    u.name = d.name.strip()
    if not u.name: raise HTTPException(422, "Tên không được để trống")
    s.commit()
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role}
@app.get("/api/categories")
def categories(s: Session = Depends(db)): return [serialize(c) for c in s.query(Category)]
@app.get("/api/products")
def products(q: str = "", category: int = 0, sort: str = "popular", s: Session = Depends(db)):
    r = [p for p in s.query(Product).filter_by(active=True) if q.casefold() in p.name.casefold() and category in (0, p.category_id)]
    key = {"price_asc": lambda p: p.sale_price or p.price, "price_desc": lambda p: -(p.sale_price or p.price),
           "rating": lambda p: -p.rating, "new": lambda p: -p.id}.get(sort, lambda p: -p.sold)
    return [serialize(p) for p in sorted(r, key=key)]

@app.get("/api/admin/categories")
def admin_categories(u=Depends(admin), s: Session = Depends(db)):
    return [serialize(c) for c in s.query(Category).order_by(Category.id)]
@app.post("/api/admin/categories")
def add_category(d: CategoryIn, u=Depends(admin), s: Session = Depends(db)):
    name = d.name.strip()
    if not name: raise HTTPException(422, "Tên danh mục không được để trống")
    if s.query(Category).filter(func.lower(Category.name) == name.lower()).first(): raise HTTPException(409, "Danh mục đã tồn tại")
    c = Category(name=name); s.add(c); s.commit(); return serialize(c)
@app.put("/api/admin/categories/{cid}")
def edit_category(cid: int, d: CategoryIn, u=Depends(admin), s: Session = Depends(db)):
    c = s.get(Category, cid)
    if not c: raise HTTPException(404, "Không tìm thấy danh mục")
    name = d.name.strip()
    if not name: raise HTTPException(422, "Tên danh mục không được để trống")
    if s.query(Category).filter(func.lower(Category.name) == name.lower(), Category.id != cid).first(): raise HTTPException(409, "Danh mục đã tồn tại")
    c.name = name; s.commit(); return serialize(c)
@app.delete("/api/admin/categories/{cid}")
def delete_category(cid: int, u=Depends(admin), s: Session = Depends(db)):
    c = s.get(Category, cid)
    if not c: raise HTTPException(404, "Không tìm thấy danh mục")
    if s.query(Product).filter_by(category_id=cid).first(): raise HTTPException(409, "Danh mục đang được món ăn sử dụng")
    s.delete(c); s.commit(); return {"ok": True}
@app.get("/api/admin/users")
def admin_users(u=Depends(admin), s: Session = Depends(db)):
    return [{"id": x.id, "email": x.email, "name": x.name, "role": x.role} for x in s.query(User).order_by(User.id.desc())]

@app.get("/api/products/{pid}")
def product_detail(pid: int, s: Session = Depends(db)):
    p = s.get(Product, pid)
    if not p or not p.active: raise HTTPException(404, "Không tìm thấy món")
    return serialize(p)

def quote(s, u, code):
    lines = []
    for c in s.query(CartItem).filter_by(user_id=u.id):
        p = s.get(Product, c.product_id)
        lines.append({"product_id": p.id, "name": p.name, "image": p.image, "price": p.sale_price or p.price, "quantity": c.quantity,
                      "available": p.active and p.stock >= c.quantity})
    sub = sum(l["price"] * l["quantity"] for l in lines)
    ship = 0 if not lines or sub >= 200000 else 15000
    off = 0
    if code:
        k = s.query(Coupon).filter_by(code=code.strip().upper()).first()
        if not k or sub < k.min_total: raise HTTPException(400, "Mã không hợp lệ hoặc chưa đủ giá trị đơn")
        off = min(sub * k.percent // 100, k.max_off)
    return {"items": lines, "subtotal": sub, "shipping": ship, "discount": off, "total": sub + ship - off}

@app.post("/api/quote")
def get_quote(d: Quote, u=Depends(user), s: Session = Depends(db)): return quote(s, u, d.coupon)
@app.put("/api/cart/{pid}")
def set_cart(pid: int, d: Qty, u=Depends(user), s: Session = Depends(db)):
    p = s.get(Product, pid); c = s.query(CartItem).filter_by(user_id=u.id, product_id=pid).first()
    if d.quantity == 0:
        if c: s.delete(c)
    else:
        if not p or not p.active or p.stock < d.quantity: raise HTTPException(409, "Món không đủ tồn kho")
        if c: c.quantity = d.quantity
        else: s.add(CartItem(user_id=u.id, product_id=pid, quantity=d.quantity))
    s.commit(); return {"ok": True}

@app.post("/api/checkout")
def checkout(d: Checkout, u=Depends(user), s: Session = Depends(db)):
    if d.method != "cod": raise HTTPException(400, "Chỉ hỗ trợ COD; VNPay/MoMo chưa tích hợp")
    q = quote(s, u, d.coupon)
    if not q["items"]: raise HTTPException(400, "Giỏ hàng trống")
    o = Order(user_id=u.id, **d.model_dump(include={"name", "phone", "address", "note"}), **{k: q[k] for k in ("subtotal", "shipping", "discount", "total")})
    s.add(o); s.flush()
    for l in q["items"]:
        n = l["quantity"]
        done = s.execute(update(Product).where(Product.id == l["product_id"], Product.active, Product.stock >= n)
                         .values(stock=Product.stock - n, sold=Product.sold + n))
        if done.rowcount != 1: s.rollback(); raise HTTPException(409, f'{l["name"]} không đủ tồn kho')
        s.add(OrderItem(order_id=o.id, product_id=l["product_id"], name=l["name"], price=l["price"], quantity=n))
    s.add_all([Payment(order_id=o.id, method="cod", amount=o.total), History(order_id=o.id, status="pending")])
    s.query(CartItem).filter_by(user_id=u.id).delete(); s.commit()
    return serialize(o)

@app.get("/api/orders")
def orders(u=Depends(user), s: Session = Depends(db)):
    q = s.query(Order) if u.role == "admin" else s.query(Order).filter_by(user_id=u.id)
    return [serialize(o) | {"next": ORDER_TRANSITIONS[o.status], "items": [serialize(i) for i in s.query(OrderItem).filter_by(order_id=o.id)],
            "history": [serialize(h) for h in s.query(History).filter_by(order_id=o.id)]} for o in q.order_by(Order.id.desc())]
@app.patch("/api/orders/{oid}/status")
def set_status(oid: int, d: Status, u=Depends(admin), s: Session = Depends(db)):
    o = s.get(Order, oid)
    if not o: raise HTTPException(404, "Không tìm thấy đơn")
    old = o.status
    if d.status not in ORDER_TRANSITIONS[old]: raise HTTPException(409, "Chuyển trạng thái sai quy trình")
    if s.execute(update(Order).where(Order.id == oid, Order.status == old).values(status=d.status)).rowcount != 1:
        raise HTTPException(409, "Đơn vừa thay đổi")
    if d.status == "cancelled":
        for i in s.query(OrderItem).filter_by(order_id=oid):
            s.execute(update(Product).where(Product.id == i.product_id).values(stock=Product.stock + i.quantity, sold=Product.sold - i.quantity))
    if d.status == "delivered": s.query(Payment).filter_by(order_id=oid).update({"status": "paid"})
    s.add(History(order_id=oid, status=d.status)); s.commit(); return {"status": d.status}

@app.get("/api/admin/stats")
def stats(u=Depends(admin), s: Session = Depends(db)):
    return {"revenue": s.query(func.sum(Order.total)).filter(Order.status == "delivered").scalar() or 0,
            "orders": s.query(Order).count(), "new_orders": s.query(Order).filter_by(status="pending").count(),
            "customers": s.query(User).filter_by(role="customer").count()}

@app.get("/api/admin/products")
def admin_products(u=Depends(admin), s: Session = Depends(db)):
    return [serialize(p) for p in s.query(Product).order_by(Product.id.desc())]

def check(d, s):
    if not s.get(Category, d.category_id) or (d.sale_price and d.sale_price > d.price): raise HTTPException(400, "Dữ liệu món không hợp lệ")
@app.post("/api/admin/products")
def add_product(d: ProductIn, u=Depends(admin), s: Session = Depends(db)):
    check(d, s); p = Product(**d.model_dump()); s.add(p); s.commit(); return serialize(p)
@app.put("/api/admin/products/{pid}")
def edit_product(pid: int, d: ProductIn, u=Depends(admin), s: Session = Depends(db)):
    check(d, s); p = s.get(Product, pid)
    if not p: raise HTTPException(404, "Không tìm thấy món")
    for k, v in d.model_dump().items(): setattr(p, k, v)
    s.commit(); return serialize(p)

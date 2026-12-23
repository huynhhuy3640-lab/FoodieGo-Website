import os, tempfile
os.environ["DATABASE_URL"] = "sqlite:///" + tempfile.mkdtemp() + "/t.db"
os.environ.setdefault("ADMIN_PASSWORD", "FoodieGo-Test-Admin-2026!")
from fastapi.testclient import TestClient
from main import app
c = TestClient(app)
def auth(path, **d):
    return {"Authorization": "Bearer " + c.post(path, json=d).json()["token"]}
A = auth("/api/login", email="admin@foodiego.vn", password=os.environ["ADMIN_PASSWORD"])
U = auth("/api/register", email="a@test.vn", password="matkhau123", name="An")
V = auth("/api/register", email="b@test.vn", password="matkhau123", name="Bình")
SHIP = dict(name="An", phone="0901234567", address="1 Lê Lợi, Quận 1")
stock = lambda: next(p for p in c.get("/api/products").json() if p["id"] == 1)["stock"]

def test_auth_and_roles():
    assert c.post("/api/login", json={"email": "a@test.vn", "password": "sai-mat-khau"}).status_code == 401
    assert c.get("/api/orders").status_code == 401
    assert c.get("/api/admin/stats", headers=U).status_code == 403
    assert c.get("/api/me", headers=U).json()["email"] == "a@test.vn"
    assert c.get("/api/admin/users", headers=U).status_code == 403

def test_profile_and_admin_categories():
    changed = c.patch("/api/me", headers=U, json={"name": "An Mới"})
    assert changed.status_code == 200 and changed.json()["name"] == "An Mới"
    assert c.get("/api/me", headers=U).json()["name"] == "An Mới"
    assert c.get("/api/admin/categories", headers=A).status_code == 200
    created = c.post("/api/admin/categories", headers=A, json={"name": "Món thử"})
    assert created.status_code == 200
    cid = created.json()["id"]
    assert c.put(f"/api/admin/categories/{cid}", headers=A, json={"name": "Món thử mới"}).status_code == 200
    assert c.delete(f"/api/admin/categories/{cid}", headers=A).status_code == 200
    assert c.get("/api/admin/users", headers=A).status_code == 200
def test_search_sort():
    assert len(c.get("/api/products?q=PHỞ").json()) == 1
    r = [p["sale_price"] or p["price"] for p in c.get("/api/products?sort=price_asc").json()]
    assert r == sorted(r)

def test_product_detail_and_admin_menu():
    detail = c.get("/api/products/1")
    assert detail.status_code == 200
    assert detail.json()["name"] == "Cơm tấm sườn bì chả"
    assert c.get("/api/products/999").status_code == 404
    assert c.get("/api/admin/products", headers=U).status_code == 403
    menu = c.get("/api/admin/products", headers=A)
    assert menu.status_code == 200
    assert len(menu.json()) == 10
    created = c.post("/api/admin/products", headers=A, json={
        "name": "Món kiểm thử", "description": "Món mới", "image": "🥘", "category_id": 1,
        "price": 50000, "sale_price": None, "stock": 5, "active": True,
    })
    assert created.status_code == 200
    product_id = created.json()["id"]
    assert c.get(f"/api/products/{product_id}").json()["image"] == "🥘"
    changed = created.json() | {"name": "Món đã sửa", "active": False}
    assert c.put(f"/api/admin/products/{product_id}", headers=A, json=changed).status_code == 200
    assert c.get(f"/api/products/{product_id}").status_code == 404

def test_order_flow():
    assert c.put("/api/cart/1", json={"quantity": 51}, headers=U).status_code == 422
    c.put("/api/cart/1", json={"quantity": 3}, headers=U)
    q = c.post("/api/quote", json={"coupon": "foodie10"}, headers=U).json()
    assert (q["subtotal"], q["shipping"], q["discount"], q["total"]) == (147000, 15000, 14700, 147300)
    assert q["items"][0]["image"] == "🍛"
    assert c.post("/api/checkout", json=SHIP | {"method": "momo"}, headers=U).status_code == 400
    o = c.post("/api/checkout", json=SHIP | {"coupon": "FOODIE10"}, headers=U).json()
    assert o["total"] == 147300 and stock() == 47
    assert c.get("/api/orders", headers=V).json() == []
    url = f'/api/orders/{o["id"]}/status'
    assert c.patch(url, json={"status": "confirmed"}, headers=U).status_code == 403
    assert c.patch(url, json={"status": "delivered"}, headers=A).status_code == 409
    assert c.patch(url, json={"status": "cancelled"}, headers=A).status_code == 200
    assert stock() == 50
    assert len(c.get("/api/orders", headers=U).json()[0]["history"]) == 2

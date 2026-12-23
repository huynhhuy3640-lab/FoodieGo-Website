<<<<<<< HEAD
# FoodieGo

Website đặt món full stack dùng React 18, TypeScript, Vite, FastAPI, SQLAlchemy và SQLite. Giao diện xanh đậm, cam và kem hỗ trợ tìm kiếm, danh mục, lọc giá/tồn kho, món bán chạy, yêu thích trên thiết bị, chi tiết món, tài khoản, giỏ hàng, coupon, COD, lịch sử đơn và trang admin quản lý món/danh mục/người dùng/đơn hàng.

## Chạy local trên Windows 11

Yêu cầu Python 3.10+ và Node.js LTS (npm đi kèm). Mở hai terminal trong VS Code.

1. Tạo môi trường backend và cài gói:

   ```powershell
   cd D:\foodiego\backend
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   py -m pip install -r requirements.txt
   Copy-Item ..\.env.example ..\.env
   ```

2. Sửa `D:\foodiego\.env` trước lần chạy đầu. Đặt `ADMIN_PASSWORD` dài tối thiểu 12 ký tự và thay `SECRET_KEY` bằng giá trị ngẫu nhiên dài. Mật khẩu admin được hash trước khi lưu. Đổi mật khẩu sau khi database đã seed không tự thay đổi tài khoản hiện hữu.

3. Chạy API:

   ```powershell
   cd D:\foodiego\backend
   .\.venv\Scripts\Activate.ps1
   py -m uvicorn main:app --reload
   ```

   API: http://localhost:8000 · Swagger: http://localhost:8000/docs

4. Cài/chạy frontend ở terminal thứ hai:

   ```powershell
   cd D:\foodiego\frontend
   npm install
   npm run dev
   ```

   Mở http://localhost:5173. Vite proxy chuyển `/api` sang backend port 8000.

## Cấu hình

Backend đọc `.env` ở thư mục gốc (xem [.env.example](.env.example)). `APP_ENV` mặc định là `development`; production cần `SECRET_KEY`, `ADMIN_PASSWORD` (trước seed) và `CORS_ORIGINS` với origin frontend rõ ràng, phân tách bằng dấu phẩy. Không dùng wildcard khi bật credentials. Có thể dùng `DATABASE_URL=sqlite:///foodiego.db`; URL tương đối được tính từ thư mục backend khi chạy lệnh ở đó.

SQLite tự tạo bảng và dữ liệu mẫu khi khởi động lần đầu. `create_all` không phải hệ thống migration, vì vậy cần lập kế hoạch Alembic và sao lưu/chuyển đổi dữ liệu trước các lần đổi schema production. Có thể cấu hình `DATABASE_URL=postgresql+psycopg://user:password@host:5432/foodiego`; driver psycopg nằm trong requirements. Coupon mẫu `FOODIE10` giảm 10%, tối thiểu 100.000₫, giới hạn 30.000₫. Chỉ hỗ trợ COD.

Tài khoản admin development mẫu sau khi cấu hình và seed database sạch: `admin@foodiego.vn` / giá trị `ADMIN_PASSWORD` bạn đặt trong `.env`. User có thể đăng ký từ giao diện. Không có mật khẩu admin production mặc định.

## Kiểm tra

```powershell
cd D:\foodiego\backend
py -m pytest -q
cd D:\foodiego\frontend
npm run build
```

Build frontend chạy TypeScript strict check trước Vite. Test API tạo database SQLite tạm riêng.

## Giới hạn triển khai

Thanh toán ngoài COD, upload ảnh, phân trang, rate limiting, email xác minh/khôi phục mật khẩu và migration Alembic chưa được triển khai. Cần cấu hình HTTPS, database production, origin CORS, sao lưu, giám sát và secrets manager trước khi public deployment.

Ảnh hero và ảnh minh họa theo danh mục được tải từ Unsplash; khi ảnh không tải được, giao diện hiển thị emoji thay thế. Backend hiện chưa có dữ liệu nhà hàng nên chưa có mục nhà hàng đề xuất.
=======
# FoodieGo-Website
>>>>>>> b160829e6cd3826ac18582a81f259c57fcdcb2b2

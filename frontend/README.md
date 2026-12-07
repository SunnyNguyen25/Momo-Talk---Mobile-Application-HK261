# MomoTalk FE

Ứng dụng mobile MomoTalk (thư mục `frontend/` của monorepo) được xây bằng Expo, React Native và TypeScript. Dự án đã kết nối backend FastAPI + Supabase (đăng nhập, profile, cài đặt, card và category). Phần AI Recommend vẫn là dữ liệu giả.

## Yêu cầu

- Node.js 24 LTS (khuyến nghị)
- npm

## Kết nối backend

1. Chạy backend trong thư mục `../backend` (`uvicorn app.main:app --reload --host 0.0.0.0`), xem `../backend/README.md`.
2. Sao chép `.env.example` thành `.env.local` và điền `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY` (cùng giá trị với `.env` của backend).
3. Đăng nhập bằng tài khoản đã tạo trong Supabase Auth.

## Chạy dự án

Mở Terminal và chạy:

```bash
cd frontend
npm install
npx expo start
```

Sau khi Expo khởi động, chọn một trong các cách sau:

- Nhấn `w` để chạy trên trình duyệt web.
- Nhấn `i` để mở iOS Simulator (cần cài Xcode).
- Nhấn `a` để mở Android Emulator (cần cài Android Studio).
- Quét QR bằng Expo Go để mở trên điện thoại thật.

Để chạy web trên cổng cố định 8081 và xóa cache:

```bash
npx expo start --web --clear --port 8081
```

## Kiểm tra mã nguồn

```bash
npx tsc --noEmit
npm run lint
```

## Vị trí code

Phần code cần chỉnh chủ yếu nằm trong `src/`:

| Vị trí | Nội dung |
| --- | --- |
| `src/app/` | Các màn hình và route Expo Router. |
| `src/app/board.tsx` | Parent/Child Image Board, Keyboard Board, modal Add Card và Add Category. |
| `src/app/index.tsx` | Màn hình chào mừng. |
| `src/app/login.tsx` | Màn hình đăng nhập (Supabase Auth). |
| `src/app/role.tsx` | Chọn vai trò Parent hoặc Child. |
| `src/app/profile.tsx`, `src/app/settings.tsx` | Profile và Settings. |
| `src/components/` | Component dùng chung: nền, bottom bar và UI hỗ trợ. |
| `src/components/app-background.tsx` | Nền hồng/texture dùng chung. |
| `src/components/bottom-bar.tsx` | Thanh tab dưới cùng. |
| `src/store/ui-context.tsx` | State UI: role, profile (tải từ backend `/me`) và grid size. |
| `src/services/` | `supabase.ts` (đăng nhập, lưu session), `api.ts` (gọi backend), `notify.ts` (hiện thông báo lỗi, cả trên web). |
| `src/hooks/use-board-data.ts` | Tải category và card từ backend (loading, lỗi, tải lại). |
| `src/data/mockSymbols.ts` | Dữ liệu symbol mock (hiện chưa được import ở đâu). |

## Vị trí asset

| Vị trí | Nội dung |
| --- | --- |
| `assets/figma/` | Asset được tải từ Figma: board, filter, icon và background. |
| `assets/figma/ASSET_MANIFEST.md` | Danh sách nguồn asset Figma. |
| `assets/user/` | Logo, avatar và hình minh họa role. |
| `assets/arasaac/` | Symbol ARASAAC dùng làm dữ liệu mock. |

Không dùng URL Figma ở runtime; hãy thêm asset mới vào thư mục cục bộ phù hợp rồi import bằng `require(...)`.

## Luồng đang có

- Welcome → Login → chọn Parent/Child.
- Parent Image Board: card và category lấy từ backend, filter theo category, Add Card (ảnh gợi ý ARASAAC hoặc ảnh từ thư viện) và Add Category được lưu vào backend.
- Child Image Board: chọn card từ backend để ghép câu.
- Child Keyboard Board: gõ để tìm gợi ý từ backend; AI Recommend vẫn là dữ liệu giả.
- Settings/Profile: tên, ảnh đại diện và grid size được lưu vào backend.

## Lưu ý

- AI Recommend chưa kết nối backend. Đăng ký, quên mật khẩu và đăng nhập Google/Facebook chưa có.
- Nên kiểm tra thêm trên thiết bị iOS/Android thật, nhất là safe area và bàn phím.

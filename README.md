# MomoTalk FE

Giao diện mobile MomoTalk được xây bằng Expo, React Native và TypeScript. Dự án hiện dùng dữ liệu giả (mock state), chưa kết nối backend hay lưu dữ liệu lâu dài.

## Yêu cầu

- Node.js 24 LTS (khuyến nghị)
- npm

## Chạy dự án

Mở Terminal và chạy:

```bash
cd "/Users/nguyenthanhthao/Documents/Mobile app/FE"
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
| `src/app/login.tsx` | Màn hình đăng nhập mock. |
| `src/app/role.tsx` | Chọn vai trò Parent hoặc Child. |
| `src/app/profile.tsx`, `src/app/settings.tsx` | Profile và Settings. |
| `src/components/` | Component dùng chung: nền, bottom bar và UI hỗ trợ. |
| `src/components/app-background.tsx` | Nền hồng/texture dùng chung. |
| `src/components/bottom-bar.tsx` | Thanh tab dưới cùng. |
| `src/store/ui-context.tsx` | State UI trong phiên: role, profile và grid size. |
| `src/data/mockSymbols.ts` | Dữ liệu symbol mock. |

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
- Parent Image Board: filter, chọn card, Add Card và Add Category UI/mock state.
- Child Image Board: chọn symbol để ghép câu.
- Child Keyboard Board: gõ để hiện Suggestions và AI Recommend.
- Settings/Profile: cập nhật state trong phiên.

## Lưu ý

- Add Card và Add Category hiện mới là UI/mock interaction, chưa lưu item mới vào grid.
- Chưa có authentication, backend hoặc persistence.
- Nên kiểm tra thêm trên thiết bị iOS/Android thật, nhất là safe area và bàn phím.

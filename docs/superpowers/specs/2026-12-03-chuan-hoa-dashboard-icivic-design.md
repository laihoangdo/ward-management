# Chuẩn hoá giao diện Dashboard theo phong cách VNPT iCivic Sáng + Xanh Hành chính (C1)

Ngày: 03/12/2026 · Nhánh nền: `feature/ui-page-shell` · Triển khai trên nhánh review mới (ví dụ `feature/ui-icivic-c1`)

## 1. Ý định và lý do

Trải nghiệm thực tế toàn bộ 15 màn hình và các nút tính năng bằng tài khoản cán bộ phụ trách ấp (`cskv_thanh`) trên ba cỡ màn hình **Desktop (`1440×900`)**, **Tablet (`820×1180`)** và **Mobile (`390×844`)** cho thấy hai gốc rễ khiến ứng dụng bị rối mắt, khó bảo trì và vướng thao tác trên di động:

1. **Phân mảnh kiến trúc layout và CSS:** bốn hệ style đang chạy chồng chéo lên nhau (`gis/index.css` 1.942 dòng, `roster/roster.css` 1.609 dòng, `FieldHouseMap.css` 1.059 dòng và Bootstrap 5.3.8 toàn cục) trong khi bộ chuẩn mới `shared/ui/ui.css` (350 dòng) mới chỉ phủ phần đầu trang của nhóm hồ sơ. Khoảng 10 modal/drawer được viết tự do từng file với `z-index`, chiều cao và hành vi đóng khác nhau; nhiều lớp tiện ích `!important` của Bootstrap (`p-*`, `px-*`, `<kbd>`, `h3`, `label`) đè lên Tailwind trong `/dashboard`.
2. **Che khuất và bố trí chưa hợp lý trên Mobile và Tablet:**
   - Trên **Mobile (`390×844`)**: thanh điều hướng đáy (`55px`) che một phần nút `Trang sau` ở cuối danh sách (`Nhân khẩu`, `Hộ dân`, `Giấy tờ`); modal `Vào sổ văn bản hướng dẫn` bị tràn khiến nút `Hủy`/`Lưu` chìm sau thanh đáy; các modal của `Giấy tờ & ANTT`, `Nhân khẩu`, `Cơ sở KD` vượt chiều cao màn hình; thanh đáy 6 mục chật và có nút `Thêm` trùng chức năng mở sidebar; thanh công cụ Bản đồ 3D dài `1.002px` phải cuộn ngang và chrome chiếm gần nửa chiều cao bản đồ; hộp `Công cụ bản đồ` trong tab Hộ dân đè lên la bàn MapLibre.
   - Trên **Tablet (`820×1180`)**: bảng `Nhân khẩu` 9 cột bị ép làm địa chỉ gãy 7–8 dòng/hàng với cuộn dọc lồng nhau; thanh công cụ Bản đồ 3D cắt mất các nút bên phải và cỡ chạm chỉ `34px`.
   - Trên **Desktop (`1440×900`)**: thẻ cán bộ cao ~220px ở đầu sidebar đẩy 4–5 mục menu cuối xuống khuất khỏi khung `900px` và cắt `Số hiệu`; Tổng quan chồng 3 dải banner lặp tên ấp và số hộ trước khi tới KPI; hộp `Layer & bộ lọc` trên Bản đồ 3D cắt mất phần cuối chú giải màu.

Người dùng muốn chuẩn hoá toàn bộ giao diện dashboard theo **phong cách sáng, thoáng, vào thẳng dữ liệu và thân thiện di động như VNPT iCivic**, nhưng giữ **bảng màu xanh hành chính `#1c4e3a`**, dữ liệu nghiệp vụ thật, và gom toàn bộ 15 màn hình về **một hệ khung layout duy nhất** dễ bảo trì, triển khai trên **một branch mới để review**.

## 2. Mục tiêu, ngoài phạm vi và điều cấm

### Mục tiêu

1. **Cách ly hoàn toàn CSS Bootstrap khỏi `/dashboard` (C1)** mà không phá vỡ ~35 màn hình JHipster cũ (`/`, `/admin/*`, `/entities/*`, `/roster`), chấm dứt xung đột `!important` với Tailwind 4.3.
2. **Thống nhất toàn bộ 15 màn hình về 5 khuôn layout dùng chung** trong `src/main/webapp/app/shared/ui/` (mở rộng bộ `PageHeader`, `StatTiles`, `FilterBar`, `Section`, `StatusPill`, `EmptyState` đã có bằng `AppShell`, `ResponsiveDialog`, `DetailDrawer`, `ResponsiveDataView`, `ActionMenu`).
3. **Thẩm mỹ VNPT iCivic Sáng + Xanh hành chính (`#1c4e3a`):** nền trang sáng dịu (`#f4f7f6`), sidebar trắng sáng (dark mode `#111f2c` trên `#0b1520`), thẻ phẳng có biên `1px`, vào thẳng dữ liệu không chồng 3 dải banner, hỗ trợ đầy đủ sáng/tối.
4. **Giữ đúng 2 tiện ích người dùng yêu cầu trên Header:** **đồng hồ ngày/giờ thời gian thực** (giờ từ `1024px`, thứ + ngày/tháng/năm từ `1280px`) và **nút ẩn/hiện Sidebar** (Desktop thu/mở, Tablet/Mobile drawer trượt đóng được bằng `Esc`).
5. **Chống che khuất 100% trên Mobile (`390×844`) và Tablet (`820×1180`):** mọi modal/form/bộ lọc/chi tiết đi qua một vỏ `ResponsiveDialog / BottomSheet` duy nhất nằm trên thanh đáy; thanh điều hướng đáy còn 5 mục rõ nghĩa; bảng tự gộp cột ở Tablet `640–1023px`; thanh công cụ Bản đồ 3D gom gọn không tràn ngang, cỡ chạm `≥ 44px`.
6. **Xử lý các lỗi hiển thị/thao tác cụ thể đã phát hiện khi trải nghiệm:** phím `Esc` tàng hình trong Cẩm nang, nút `Chia sẻ` trùng trên modal chụp ảnh bản đồ, hiển thị nhầm cấp bậc `Trung tá` vào ô địa bàn ở Cài đặt, thiếu placeholder tìm kiếm ở `Cơ sở KD` và `Văn bản HD`, xác nhận trước khi bấm `Đôn đốc`, thay mã kỹ thuật thô UUID/ISO ở Nhật ký & Lịch sử giấy tờ, đồng bộ nhãn/phạm vi đếm cảnh báo, và giới hạn danh sách ấp theo phạm vi quyền ở Phân quyền CAV.
7. **Code gọn và dễ bảo trì hơn:** giảm CSS trùng lặp ở `gis/index.css` và `roster/roster.css` theo từng chặng chuyển đổi, cập nhật lại `design-system/municipal-administration/MASTER.md` khớp quy ước mới.

### Ngoài phạm vi

- Không viết lại hoặc gỡ Bootstrap khỏi các màn JHipster CRUD/Admin cũ (`/admin/health`, `/admin/metrics`, `/admin/configuration`, `/admin/docs`, `/entities/*`).
- Không thay đổi API backend, lược đồ database, công thức tính toán nghiệp vụ, logic RBAC/phân quyền trên server, hay dữ liệu `badiem-houses.geojson`.
- Không thay đổi theme đăng nhập Keycloak (`localhost:9080`) trong phạm vi nhánh frontend này *(nếu muốn đồng bộ theme Keycloak `territory`, sẽ làm thành một đầu việc riêng vì thuộc cấu hình container Keycloak)*.
- Không chỉnh sửa file đang dirty ngoài phạm vi `src/main/java/com/policemanagement/com/service/rbac/KeycloakAdminClient.java`.

### Điều cấm (vi phạm coi như thất bại)

- Không thêm thư viện UI, thư viện icon, font tải online hoặc dịch vụ mạng bên ngoài (giữ React 19, TypeScript, Tailwind 4.3, Lucide, font hệ thống đọc tốt tiếng Việt).
- Không thay đổi hoặc làm hỏng renderer **MapLibre + Three.js** dùng chung một canvas, nút bật/tắt hiệu ứng Three.js, tile bản đồ/vệ tinh offline, chọn/vẽ/di chuyển nhà, sửa thuộc tính giới hạn **20 tầng / 70 m**, liên kết hộ dân, chụp ảnh PNG hay toàn màn hình.
- Không bịa số xu hướng (`+5,2%`), sparkline trang trí, hay ô icon nền màu cầu vồng trên KPI (tuân thủ `MASTER.md` và `design-taste-frontend/references/app-screens.md`).
- Không làm mất quyền, bộ lọc, xuất Excel/in, phân trang hoặc luồng nghiệp vụ hiện có; không đưa dữ liệu dân cư thật ra ngoài máy local.

## 3. Ràng buộc kỹ thuật & dự án

- **Stack hiện có:** React `19.3`, TypeScript, Vite (`vite.config.ts`), Tailwind CSS `4.3.3`, Bootstrap `5.3.8` (chỉ được import ở `app.scss` và 36 file trong `modules/administration`, `modules/home`, `shared/layout`, `entities/*`; **0 file** trong `gis/` và `roster/` import `react-bootstrap`), Lucide `1.48.0`, MapLibre `6.16.0`, Three.js `0.186.1`.
- **Hiệu năng khởi động:** giữ nguyên tách chunk lười trong `vite.config.ts` — dashboard/Tổng quan không được kéo `vendor-maplibre` hoặc `vendor-three` vào chunk khởi động (`tools/perf/startup-size.mjs` và `tools/perf/route-size.mjs` phải tiếp tục đạt). Không thêm `backdrop-filter: blur()` hay animation lặp ảnh hưởng hiệu năng WebGL.
- **Khả năng tiếp cận & ngôn ngữ:** cỡ chữ tối thiểu `12px`, `tabular-nums` cho số liệu, tương phản văn bản thông thường `≥ 4,5:1` ở cả sáng và tối, 1 thẻ `h1` duy nhất mỗi màn, nút chỉ có icon luôn có `aria-label`, form tiếp tục dùng `useFormCheck` (tóm tắt lỗi tiếng Việt được focus + `aria-invalid` + `aria-describedby`), vùng chạm `≥ 44px` và chữ ô nhập `≥ 16px` ở thiết bị cảm ứng (`pointer: coarse`), tôn trọng `prefers-reduced-motion`.
- **Quy ước nhánh Git:** làm toàn bộ trên một branch mới (tách sạch qua git worktree hoặc checkout branch mới mà không mang theo thay đổi cục bộ chưa liên quan của `KeycloakAdminClient.java`).

## 4. Các hướng tiếp cận đã cân nhắc

| Hướng | Nội dung | Đánh đổi | Kết luận |
| --- | --- | --- | --- |
| **C1 — Cách ly Bootstrap khỏi `/dashboard` + Hệ `shared/ui` v2 theo phong cách VNPT iCivic Sáng + Xanh hành chính** | Scope Bootstrap chỉ chạy ở nhánh JHipster (`!isGisDashboard`), xây bộ 5 khuôn layout + `ResponsiveDialog/DetailDrawer` trên Tailwind 4 và token `--gis-*`, cập nhật `MASTER.md` | Cần thực hiện theo 3 chặng tuần tự và kiểm thử kỹ cả `/dashboard` lẫn `/admin`/`/entities`/`/roster` sau khi scope Bootstrap; **không** thêm dependency, giải quyết tận gốc cả che khuất mobile lẫn kiến trúc bảo trì | **Người dùng đã chọn** |
| **Hướng A (chỉ mở rộng `shared/ui` mà giữ Bootstrap toàn cục)** | Mở rộng `.ui-*` tránh tên class Bootstrap nhưng vẫn để Bootstrap chạy trên `/dashboard` | Ít động vào `app.scss`, nhưng mọi component Tailwind mới vẫn liên tục dính bẫy `!important` của Bootstrap (`p-*`, `px-*`, `<kbd>`, `label`) | Loại |
| **Hướng B (vá CSS cục bộ)** | Chỉ vá padding đáy, chiều cao từng modal và thanh cuộn ngang trên cấu trúc cũ | Ra nhanh nhưng giữ nguyên 4 hệ CSS phân mảnh và sự chắp vá giữa 15 màn hình | Loại |
| **C2 (gỡ hoàn toàn Bootstrap toàn repo + thêm Radix/shadcn)** | Xoá Bootstrap khỏi `package.json`, viết lại thêm ~35 màn JHipster `/admin/*` & `/entities/*`, thêm dependency mới | Phạm vi quá lớn, rủi ro hồi quy cao, trái quy ước không thêm dependency | Loại |

Về thẩm mỹ, người dùng đã xem bản phác thảo trực tiếp 3 bảng màu trên trình duyệt và chọn **Hướng 1: Bố cục VNPT iCivic Sáng (sidebar trắng sáng, nền `#f4f7f6`) kết hợp bảng màu Xanh Hành chính (`#1c4e3a`)**, kèm yêu cầu **hiển thị lại đồng hồ ngày/giờ trên Header** và **giữ chức năng ẩn/hiện Sidebar**.

## 5. Thiết kế chi tiết

### 5.1 Cách ly Bootstrap khỏi `/dashboard` (Kỹ thuật C1)

Hiện tại `src/main/webapp/app/app.tsx` đã phân nhánh rõ ràng ở gốc ứng dụng:
- Nhánh `isGisDashboard` (`/dashboard*`, `/gis-dashboard*`) render `.gis-viewport-wrapper` (không chứa component `react-bootstrap` nào).
- Nhánh còn lại (`/`, `/admin/*`, `/entities/*`, `/roster`) render `.app-container`.

Cơ chế cách ly sạch:
1. Trong `AppContent` (`src/main/webapp/app/app.tsx`), đồng bộ class `jhipster-shell` trên `document.body` (hoặc `document.documentElement`) khi `!isGisDashboard` và gỡ bỏ ngay khi vào `isGisDashboard` (dùng `useLayoutEffect` để không nháy style khi chuyển route giữa `/` và `/dashboard`).
2. Trong `src/main/webapp/app/app.scss`:
   - Giữ các biến CSS `:root` (nếu cần) và `@import 'bootstrap-variables'`, `bootswatch/dist/flatly/variables` ở mức compile-time Sass.
   - Bọc phần sinh CSS của Bootstrap + Bootswatch và các rule toàn cục cũ (`a { color: #533f03 }`, `.shadow`, `.error`...) bên trong selector `body.jhipster-shell { ... }` (lưu ý tách riêng `:root` / `@keyframes` của Bootstrap nếu Sass sinh selector không hợp lệ, kiểm chứng thực tế bằng `vite build` và kiểm tra trực quan `/`, `/admin/health`, `/admin/metrics`, `/roster`).
   - Do Bootstrap modal/dropdown/tooltip portal vào `document.body`, việc đặt selector trên `body.jhipster-shell` đảm bảo **100% thành phần Bootstrap ở `/admin/*` và `/entities/*` tiếp tục hoạt động bình thường**, còn trong `/dashboard` không có bất kỳ rule Bootstrap nào tác động.
3. Sau khi cách ly thành công, gỡ bỏ dần các đoạn hack vá xung đột Bootstrap trong `gis/index.css` (`/* Header typography and alignment isolation from Bootstrap */`, override `.px-3 !important`, override `h3 1.75rem`, hack `<kbd>`).
4. **Biên giới CSS cho `/roster` độc lập *(quyết định kỹ thuật của agent)*:** vì route `/roster` độc lập vẫn nằm trong `body.jhipster-shell` và không nạp Tailwind (`gis/index.css` chỉ nạp trong lazy `gis/App.tsx`), toàn bộ component dùng chung trong `src/main/webapp/app/shared/ui/` (`ResponsiveDialog`, `DetailDrawer`, `ResponsiveDataView`, `ActionMenu` và các component sẵn có) tiếp tục viết bằng **class `.ui-*` tự khép kín trong `shared/ui/ui.css` (không phụ thuộc utility Tailwind)** kèm fallback token `--gis-*`. Nhờ đó `RosterPage` chạy đồng nhất ở cả chế độ nhúng trong `/dashboard` lẫn `/roster` độc lập mà không cần nhánh render kép.

### 5.2 Token màu và thẩm mỹ mới (cập nhật `MASTER.md`)

Tái sử dụng và mở rộng hệ biến `--gis-*` trong `src/main/webapp/app/gis/index.css` (không tạo hệ token song song):

| Vai trò | Light | Dark |
| --- | --- | --- |
| Primary / chữ trên primary | `#1c4e3a` / `#ffffff` | `#1c4e3a` / `#ffffff` (hover `#25634a`) |
| Nền canvas ứng dụng | `#f4f7f6` | `#0b1520` |
| Surface card & Sidebar | `#ffffff` | `#111f2c` |
| Surface phụ / hover | `#f1f5f3` | `#1b2c3a` |
| Mục Sidebar đang chọn | nền `#e8f1ec`, chữ `#153c2c`, viền trái `3px #1c4e3a` | nền `#17362b`, chữ `#a7dfbd`, viền trái `3px #a7dfbd` |
| Chữ chính / Chữ phụ | `#172c35` / `#526170` | `#edf3f7` / `#a8bac8` |
| Border card / Border control | `#dce3e6` / `#84939c` | `#2c4050` / `#607787` |
| Trạng thái (chỉ hiện khi có dữ liệu thật) | OK `#e3f3e8`/`#1c5a36`, Cảnh báo `#fff7e6`/`#92400e`, Thông tin `#e0f2fe`/`#075985`, Nguy cơ `#fde8e6`/`#9b1c12` | Đạt tương phản `≥ 4,5:1` trên nền tối |

Quy ước hình ảnh kế thừa từ `MASTER.md` + `design-taste-frontend`:
- Card phẳng (`border: 1px solid var(--gis-border)`, `border-radius: 10px`, không shadow ở trạng thái nghỉ). Shadow chỉ dùng cho overlay nổi thật (dropdown, dialog, bottom sheet, panel nổi trên bản đồ).
- Không đặt icon trong ô nền màu cầu vồng trên thẻ KPI; ngoại lệ duy nhất là logo ứng dụng ở góc trên Sidebar và 6 ô lối tắt launcher trên màn hình Tổng quan Mobile (dùng duy nhất tông xanh nhạt `--gis-selected` + icon xanh `--gis-primary`, không đa sắc cầu vồng).
- Font hệ thống (`Roboto, Inter, Arial, system-ui, sans-serif`), `font-variant-numeric: tabular-nums` cho mọi số liệu/đồng hồ/cột bảng. Cỡ chữ nhỏ nhất `12px`.

### 5.3 Vỏ ứng dụng thống nhất (`AppShell`: Sidebar, Header, Mobile Bottom Nav)

#### Sidebar (`Sidebar.tsx`)
- **Nền sáng** (`var(--gis-surface)`), viền phải `1px solid var(--gis-border)`, rộng `240px` trên Desktop (`≥ 1024px`).
- **Ẩn / hiện Sidebar (theo yêu cầu người dùng):**
  - Desktop (`≥ 1024px`): nút `PanelLeftClose` / `PanelLeftOpen` trên Header bật/tắt hoàn toàn sidebar (ghi nhớ trạng thái trong `localStorage` để không tự nhảy khi đổi tab); bỏ trạng thái thanh icon `4.5rem` hẹp gây cắt logo ở `1024–1279px` — thay bằng 2 trạng thái rõ ràng: mở đầy đủ (`240px`) hoặc ẩn gọn khi cần rộng không gian cho bảng/bản đồ.
  - Tablet & Mobile (`< 1024px`): mở dạng **drawer trượt từ trái** (`max-w-[300px]`, `z-50`, đóng bằng nút `✕`, bấm backdrop, hoặc phím **`Esc`** — khắc phục lỗi hiện tại `Esc` không đóng được drawer).
- **Giải phóng ~200px chiều cao Sidebar:** chuyển thẻ cán bộ lớn ra khỏi đỉnh sidebar desktop lên nút **Tài khoản góc phải Header**. Đỉnh sidebar chỉ còn **Logo + Tên hệ thống + Phạm vi tóm tắt (`Ấp Trung Chánh 2` hoặc tên đơn vị)**, tiếp theo là 5 nhóm menu theo đúng `workOrder` (mục Quản trị giữ viền nhấn nhẹ màu vàng hổ phách để phân biệt với việc hằng ngày), và chân sidebar là `Hướng dẫn sử dụng` + dòng trạng thái `Máy chủ trực tuyến`. Nhờ đó **toàn bộ 15 mục menu hiện rõ trên màn hình `900px` mà không bị đẩy khuất**.
- Trong Mobile/Tablet drawer (khi màn `< 768px` ẩn nút tài khoản góc phải Header), chân drawer hiển thị thẻ cán bộ gọn 2 dòng kèm nút `Đổi tài khoản` và `Đăng xuất` để vẫn có đúng **1 đường dẫn đăng xuất** rõ ràng trên mọi kích thước.

#### Header (`Header.tsx`)
Chiều cao `56px`, nền đặc `var(--gis-surface)`, viền đáy `1px solid var(--gis-border)`, bố trí gọn 1 hàng theo đúng mật độ từng breakpoint:
- **Trái:** Nút ẩn/hiện Sidebar (`≥ 1024px`) hoặc nút `☰` (`< 1024px`) · Nút **Trang chủ** dạng icon (`/` — hiện từ `sm` trở lên) · **Tiêu đề `h1` duy nhất** (đúng nhãn menu đang mở) + chấm trạng thái kết nối + chip **phạm vi địa bàn** gọn (ẩn trên `< 768px`, thay bằng phạm vi trong `PageHeader` hoặc dòng phụ).
- **Giữa (Desktop `≥ 1024px`):** Ô **Tìm kiếm nhanh** đủ rộng (`min-w-[260px] flex-1 max-w-[380px]`) để placeholder `"Tìm hộ dân: tên, số nhà, SĐT…"` không bị cắt, kèm nút `Xóa` (chỉ hiện khi có chữ) và nút **Giọng nói** (`Mic`). Dưới `1024px`, gom thành 1 nút icon `Search` mở thanh/hộp tìm kiếm sạch (bỏ tình trạng 2 nút `×` cạnh nhau).
- **Phải:**
  - Nút **Làm mới** (`Refresh`, từ `sm` trở lên)
  - Nút **Cẩm nang (`?`)** — hiện trên cả Desktop, Tablet và Mobile (hoặc nằm rõ trên header Mobile, sửa việc bị mất trên `390px`)
  - **Đồng hồ ngày/giờ thời gian thực (theo yêu cầu người dùng):** hiện giờ `HH:mm:ss` từ `1024px` (`lg`), kèm dòng thứ + ngày/tháng/năm từ `1280px` (`xl`), dùng `tabular-nums`, giữ nguyên `role="timer"`
  - Nút **Sáng / Tối** (trên Mobile đưa vào menu tài khoản hoặc giữ ở header nếu đủ chỗ — quy ước: giữ trên header từ `sm` trở lên, trên `< 640px` nằm gọn trong drawer/tài khoản để header Mobile chỉ tối đa 4 nút icon cỡ `44×44px`, không bao giờ chật!)
  - Nút **Chuông cảnh báo** (badge số chỉ hiện khi `> 0`)
  - **Nút Tài khoản cán bộ** (`≥ 768px`, dạng pill gọn: viết tắt tên/icon + tên cán bộ rút gọn + vai trò; bấm mở popover hiển thị đầy đủ: vai trò, cấp bậc + họ tên không lặp, **Số hiệu CAND đầy đủ không cắt**, địa bàn được giao, cùng các nút `Cài đặt & Tài khoản`, `Đổi tài khoản`, `Đăng xuất`).
- Mọi nút icon trên Header đạt tối thiểu `40×40px` trên chuột và `44×44px` trên Tablet/Mobile cảm ứng (`pointer: coarse` hoặc `< 1024px`).

#### Thanh điều hướng đáy Mobile (`< 768px`)
- Cố định đáy, cao `56px + env(safe-area-inset-bottom)`, `z-30`, **5 mục đều nhau** (bỏ nút thứ 6 `Thêm` trùng hamburger và gây hiểu nhầm):
  1. `Tổng quan` (`overview`)
  2. `Hộ dân` (`households`)
  3. `Bản đồ 3D` (`field-3d-map` — tự ẩn nếu tài khoản không có quyền bản đồ, fallback `area-map`)
  4. `Nhân khẩu` (`residents`)
  5. `Menu` (mở ngăn kéo Sidebar đầy đủ 15 mục + Cài đặt/Đăng xuất; khi mở drawer, `aria-expanded="true"` đồng bộ với nút `☰` ở trên)
- **Chống che khuất toàn cục:**
  - Khung cuộn `<main>` trên `< 768px` có `padding-bottom: calc(56px + 16px + env(safe-area-inset-bottom))`.
  - Bỏ chiều cao cứng `calc(100dvh - 230px)` và phân trang dính `bottom: -12px` lồng trong cuộn phụ của `.roster-workspace` trên `< 1024px` — danh sách cuộn tự nhiên theo trang chính nên nút `Trang trước / Trang sau` luôn nằm hẳn phía trên thanh điều hướng đáy, không còn cuộn dọc lồng nhau.

### 5.4 Một vỏ Overlay duy nhất (`ResponsiveDialog` & `DetailDrawer`)

Tạo 2 component dùng chung trong `src/main/webapp/app/shared/ui/` (dùng portal ra `document.body`, xếp tầng `DetailDrawer` ở `z-index: 55` và `ResponsiveDialog` ở `z-index: 60` để modal chỉnh sửa có thể mở chồng lên trên drawer mà không xung đột; phím `Esc` chỉ đóng lớp trên cùng; cả hai đều nằm **trên** header `z-20` và bottom nav `z-30`):

1. **`ResponsiveDialog`:**
   - Desktop & Tablet (`≥ 640px`): hộp thoại căn giữa (`max-width: 560px` hoặc `720px` tùy cỡ `md`/`lg`), `max-height: 86dvh`.
   - Mobile (`< 640px`): tự chuyển thành **Bottom Sheet** bám đáy (`width: 100%`, bo góc trên `16px`, `max-height: 88dvh`, đệm `env(safe-area-inset-bottom)` ở chân).
   - Cấu trúc flex 3 phần cố định: **Header dính** (tiêu đề + nút `✕` cỡ `40–44px`) · **Body cuộn độc lập** (`overflow-y: auto`, `overscroll-behavior: contain`) · **Footer dính đáy** (nút `Hủy` / `Lưu` luôn thấy và bấm được, không bao giờ bị đẩy ra ngoài `844px` hay chìm sau thanh đáy).
   - Chuẩn tiếp cận bắt buộc: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, đóng bằng `Esc` và bấm scrim (trừ khi có `preventClose`), dùng `useDialogFocus` để quản lý focus.
2. **`DetailDrawer`:**
   - Desktop & Tablet (`≥ 768px`): panel trượt từ cạnh phải (`width: min(560px, 90vw)`, toàn chiều cao `100dvh`), header dính có tiêu đề + badge trạng thái + nút `✕` cố định góc phải, body cuộn độc lập, thanh thao tác chân cố định nếu có.
   - Mobile (`< 768px`): chuyển sang Bottom Sheet `max-height: 88dvh` (hoặc sheet toàn màn hình có header dính nút `← Quay lại / Đóng`, không bao giờ đè cắt lên thanh header ứng dụng).
   - **Hai chế độ hiển thị & hỗ trợ fullscreen bản đồ *(quyết định kỹ thuật của agent)*:**
     - `mode="modal"` (mặc định cho màn danh sách): có scrim, `aria-modal="true"`, trap focus, đóng bằng `Esc`.
     - `mode="non-modal"` (dùng cho `HouseholdDetailModal` khi mở trên bản đồ 2D/3D): `aria-modal="false"`, không chặn click vào canvas bản đồ (`pointer-events: none` ngoài panel), có nút thu gọn thành thanh tiêu đề và chỉ khóa modal khi có thay đổi chưa lưu; hỗ trợ `portalContainer = document.fullscreenElement || document.body` để không bị ẩn khi Bản đồ 3D bật chế độ toàn màn hình.
     - Các chế độ tương tác trực tiếp trên bản đồ của `FieldHouseMap` (`draw`, `move`, `area`) giữ dạng bảng nổi nội bộ không chặn thao tác chạm lên canvas.

Toàn bộ các modal/drawer hiện có được chuyển sang 2 vỏ này:
- `FeatureGuideModal` (sửa phím `Esc` dùng token nền/chữ rõ tương phản; rút gọn nút danh mục trên mobile để không gãy 4 dòng)
- `VoiceSearchModal` (sửa copy khớp hình nút micro, đủ `role="dialog"`, footer gọn 1 hàng trên `390px`)
- `WarningDetailModal` (đủ `role="dialog"`; **theo quyết định 3A của người dùng:** ẩn hẳn tab `"Cảnh báo an ninh & Database"` và không gọi `/api/security-alerts` với mọi tài khoản không phải `superadmin` — bấm Chuông mở thẳng danh sách cảnh báo hộ dân / giấy tờ địa bàn; cập nhật test `WarningDetailModal.spec.tsx` theo quy ước vai trò mới)
- `HouseholdDetailModal` (sửa lỗi mép trên đè header ở `390px`)
- `AddHouseholdModal`, form thêm/sửa `Nhân khẩu`, `Đối tượng`, `Cơ sở KD` (`Sửa tên, ngành nghề, giấy phép`), `Nhà trọ`, `Giấy tờ & ANTT` (`Đăng ký hồ sơ`, `Gia hạn`, `Lịch sử`), `Văn bản hướng dẫn` (`Vào sổ`), `Nhật ký` (`+ Ghi nhật ký`)
- `Bộ lọc` trên Mobile cho toàn bộ màn hồ sơ (thay cho lưới 2 cột inline bị lệch ở `Hộ dân`)
- `MapCapturePreview` (giữ 1 nút `Chia sẻ` duy nhất ở footer, bỏ nút `Chia sẻ` trùng trên header)

### 5.5 Năm khuôn layout cho đủ 15 màn hình + Trang chủ

#### Khuôn 1 — Tổng quan (`overview`) & Trang chủ (`/`)
- **Bỏ 3 dải chồng nhau ở đầu Tổng quan:** không hiển thị `TerritoryScopeBar`, `ActiveMenuGuideBanner` và thẻ tiêu đề `Tổng quan địa bàn` lặp lại trên `OverviewTab` (tên ấp đã ở chip Header, hướng dẫn đã ở nút `?` Header).
- **Bố cục Desktop (`1440px`) theo tinh thần VNPT iCivic — vào thẳng dữ liệu:**
  - **Hàng 1 — 4 thẻ KPI phẳng đều nhau:**
    1. `Hộ dân & cơ sở` (số thật `totalCount`, dòng phụ số hộ thuộc phạm vi / cần đối soát nếu sẵn có)
    2. `Nhân khẩu` (số thật `totalResidents`, dòng phụ `TB ~X người / hộ`)
    3. `CSKD có điều kiện` (số thật `businessCount`)
    4. `Hồ sơ sắp hết hạn / Cảnh báo` — **theo quyết định 1A của người dùng (không sửa backend):** khi mở Tổng quan, gọi nhẹ thêm dữ liệu giấy tờ (`Documents` — tái dùng chung cache với tab `Giấy tờ & ANTT`, không gọi trùng khi chuyển tab) để tính đúng số hồ sơ hết hạn trong 30 ngày (`expiringCount`) cộng/tách rõ ràng với `warningCount` của hộ (đồng bộ cùng nguồn với badge `documents` và chuông Header cho tài khoản không phải `superadmin`, chấm dứt lệch `0` ở Tổng quan vs `1` ở Giấy tờ). Nếu request phụ lỗi thì vẫn hiển thị phần tổng quan chính kèm dòng trạng thái/nút thử lại cục bộ.
  - **Hàng 2 — 3 khối phân tích thật (Desktop 3 cột, Tablet 2 cột, Mobile xếp dọc):**
    1. `Biến động địa bàn` (giữ nguyên API `/api/roster/movement`, chip `Ngày / Tuần / Tháng`, biểu đồ 8 cột số thật, bấm dòng mở danh sách)
    2. `Cơ cấu nhân khẩu` (vòng mảnh / thanh tỷ lệ Nam–Nữ và Độ tuổi từ dữ liệu thật, bỏ khoảng trắng thừa giữa các dòng nhãn)
    3. `Cần chú ý & Hàng việc` (danh sách việc cần xử lý ngay hoặc 1 dòng trạng thái trung tính khi trống, đi kèm nút mở nhanh `Sơ đồ khu vực` / `Danh sách hộ` / `Giấy tờ sắp hết hạn` thay cho 2 nút trước đây ở thẻ tiêu đề lớn)
  - **Hàng 3 — 2 khối vận hành song song (Desktop 2 cột, Tablet/Mobile xếp dọc):**
    1. `Danh sách hộ cần theo dõi / nổi bật` (bảng gọn tối đa 5 dòng có mã hộ, địa chỉ thật đầy đủ và trạng thái + `Xem thêm ›`, **thay thế lưới 16 ô `"• Số"` lặp tên ấp** ở `Trạng thái địa bàn hôm nay`)
    2. `Hoạt động địa bàn gần đây` (**theo quyết định 1A:** gọi nhẹ `/api/patrol-logs?size=5` khi người dùng có quyền `logs`, hiển thị tối đa 5 dòng tóm tắt gần nhất kèm liên kết `Nhật ký ›`, lỗi cục bộ có nút thử lại không chặn trang; ẩn khối nếu không có quyền).
- **Bố cục Mobile (`390px`):**
  - 2×2 ô KPI gọn → **Lưới lối tắt 3×2 (`Truy cập nhanh`)** gồm 6 ô lớn dễ chạm (`Hộ dân`, `Nhân khẩu`, `Bản đồ 3D`, `Cơ sở KD`, `Nhà trọ`, `Giấy tờ` — tự lọc theo quyền `canOpenMenu`) → `Cần chú ý` → `Biến động địa bàn` → `Cơ cấu nhân khẩu`.
- **Trang chủ (`/`):** giữ nguyên luồng điều hướng `/dashboard` và `/dashboard?tab=field-3d-map`, đồng bộ màu nền `#f4f7f6` và card phẳng với dashboard.

#### Khuôn 2 — Hồ sơ & Danh sách (8 màn: `households`, `residents`, `subjects`, `facilities`, `boarding-houses`, `documents`, `guidance`, `logs`)
Mọi màn trong nhóm tuân theo đúng một khuôn `RecordPageLayout` (xây bằng `shared/ui`):
1. `PageHeader`: Tiêu đề ngắn (`h2` trong nội dung vì `h1` ở Header) + tổng số (định dạng thống nhất `toLocaleString('vi-VN')` ở mọi nơi, hết lệch `1.291` vs `1291`) + bộ chọn ấp (`HamletScopePicker` khi có nhiều hơn 1 ấp) + **nút hành động chính đặt cố định bên phải** (đưa `+ Thêm nhân khẩu` lên `PageHeader` cho đồng nhất với `+ Thêm hộ`, `+ Đưa vào diện quản lý`, `+ Đăng ký hồ sơ`, `+ Vào sổ văn bản`, `+ Ghi nhật ký`; riêng `Cơ sở KD` hiển thị nút điều hướng ngắn gọn `Tạo từ Hộ dân →`).
2. `SubTabs` (chỉ màn có tab con như `Hộ dân`: `Danh sách`, `Nhập Excel / đối soát`, `Tuần tra`, `Lịch sử & báo cáo` + nút `Hiện bản đồ vị trí` nằm gọn cùng hàng, bỏ khung viền thừa kéo dài ngang).
3. `StatTiles`: tối đa **4 ô đều chiều cao** (rút `Nhà trọ` từ 6 ô về 4 ô đúng quy ước `MASTER.md` mục 5.3: `Tổng nhà trọ`, `Người đang thuê`, `Chưa khai báo`, `Sắp/đã hết hạn ở`; mỗi ô bấm được để lọc, màu cảnh báo chỉ bật khi `> 0`; trên Mobile `< 640px` thành 1 hàng chip cuộn ngang).
4. `FilterBar`:
   - Desktop/Tablet: 1 hàng gọn gồm ô tìm kiếm (bổ sung placeholder rõ ràng cho `Cơ sở KD` và `Văn bản hướng dẫn`), chip lọc nhanh, nút `Bộ lọc khác` (nếu có > 2 select phụ), nút `Xuất / In`.
   - Mobile (`< 640px`): ô tìm kiếm cao `44px` chiếm trọn hàng + 1 nút `Bộ lọc` (kèm badge số bộ lọc đang bật) mở **`ResponsiveDialog` dạng Bottom Sheet** (không còn lưới inline 2 cột lệch và không chồng 2 thanh cuộn ngang cạnh nhau).
5. `ResponsiveDataView` và mô hình chi tiết (**theo quyết định 2A của người dùng**):
   - **Nhóm 6 màn hồ sơ bảng (`Hộ dân`, `Nhân khẩu`, `Đối tượng`, `Cơ sở KD`, `Nhà trọ`, `Văn bản hướng dẫn`):**
     - **Desktop (`≥ 1024px`):** bảng phẳng nằm trong 1 card trắng duy nhất (không zebra, header 12px chữ xám viết thường, số căn phải `tabular-nums`, cột địa chỉ/định danh đủ rộng, bỏ dấu middot `·` treo khi badge xuống dòng trong cột `Nguồn` của `Hộ dân`, không kéo dài khoảng trắng trống khổng lồ khi chỉ có 1–2 bản ghi).
       - `Hộ dân` (kèm chế độ xem cùng `RosterMapPane`) và `Nhân khẩu`: **giữ split-pane song song** trên Desktop (`≥ 1024px`, sửa lỗi cắt phân trang đáy khi mở bản đồ vị trí) để cán bộ đối chiếu nhanh danh sách–chi tiết.
       - `Đối tượng`, `Cơ sở KD`, `Nhà trọ`, `Văn bản hướng dẫn`: bấm dòng mở **`DetailDrawer` trượt nổi bên phải** (nút sửa/thêm con mở `ResponsiveDialog` xếp tầng phía trên).
     - **Tablet (`640–1023px`):** quy ước ẩn cột phụ (`data-priority="desktop"`) và gộp thông tin phụ xuống dòng 2 dưới cột định danh (ví dụ `Nhân khẩu` từ 9 cột còn **4 cột rộng**: `Họ tên & HSCT/Năm sinh`, `Địa chỉ`, `Diện cư trú`, `Trạng thái`; `Đối tượng` bỏ cuộn ngang thừa); bấm dòng mở `DetailDrawer` trượt nổi. Không còn tình trạng 1 dòng địa chỉ gãy 7–8 hàng hay 2 thanh cuộn dọc lồng nhau.
     - **Mobile (`< 640px`):** danh sách thẻ 2 tầng (`Dòng 1: Định danh + 1 pill trạng thái`, `Dòng 2: Địa chỉ + thông tin cốt lõi`), bấm thẻ mở `DetailDrawer` dạng Bottom Sheet.
   - **Nhóm 2 màn thẻ / dòng thời gian (`Giấy tờ & ANTT`, `Nhật ký thao tác`):** giữ cách trình bày danh sách thẻ / timeline gọn gàng phù hợp nghiệp vụ (không ép đổi sang bảng), áp đồng bộ khung `PageHeader`, `StatTiles` (Giấy tờ), `FilterBar` và `ResponsiveDialog` cho mọi thao tác (`Đăng ký`, `Gia hạn`, `Lịch sử`, `Xác nhận Đôn đốc`, `+ Ghi nhật ký`).
6. **Sửa lỗi dữ liệu & trải nghiệm cụ thể trong 8 màn:**
   - `Giấy tờ & ANTT`: thêm bước xác nhận trước khi gửi `Đôn đốc`; trong `Lịch sử` hiển thị tên cán bộ (nếu có, fallback nhãn gọn thay cho UUID dài) và ngày giờ định dạng `DD/MM/YYYY HH:mm` (giờ VN) thay cho ISO `2026-11-08T13:42:22.830Z`; bỏ nhãn trống `Chỉ đạo CSKV:` khi chưa có nội dung.
   - `Nhật ký thao tác`: tiêu đề dòng đọc theo mô tả hành động tiếng Việt thân thiện, không lặp raw UUID `custom-fd9b7519-...` ở cả tiêu đề lẫn pill (mã kỹ thuật gốc giữ nguyên bên trong phần mở rộng `Xem dữ liệu thay đổi`).
   - `Cơ sở KD` và `Nhà trọ`: sửa lỗi banner `Đang tải dữ liệu địa bàn…` kẹt sau khi dữ liệu đã hiển thị xong; nút `Đóng` ở chi tiết luôn ghim ở header `DetailDrawer`.

#### Khuôn 3 — Bản đồ & Địa bàn (`field-3d-map`, `area-map`, `areas`)
- **Bản đồ 3D (`FieldHouseMap.tsx` + `FieldHouseMap.css`):**
  - **Bảo toàn tuyệt đối** MapLibre GL + Three.js trên cùng canvas, giới hạn 20 tầng / 70 m, vẽ/di chuyển/sửa công trình, liên kết hộ, tìm đường, chụp PNG, toàn màn hình và tile offline.
  - **Thu gọn phần chrome đỉnh bản đồ:** gộp các thanh phụ để tổng phần trên canvas giảm từ `270–328px` xuống ~`110–130px`, giúp **bản đồ giữ `≥ 75%` chiều cao trên Desktop/Tablet và `≥ 70%` trên Mobile**.
  - **Tổ chức lại thanh công cụ 15 nút *(quyết định kỹ thuật của agent về offline-first và phạm vi ấp cấp xã)*:**
    - Desktop `≥ 1280px`: giữ nhóm nút gọn 1 hàng không tràn; giữ nguyên bộ chọn `Phạm vi ấp` cho tài khoản cấp xã (`admin`/`superadmin`) ngay trên thanh công cụ khi gộp gọn `.field-three-banner`.
    - Tablet & Mobile (`< 1280px`): giữ **ô tìm nhanh công trình + 4 nút offline-an toàn hay dùng nhất (`2D/3D`, `Vị trí của tôi`, `+ Vẽ nhà`, `Layer & bộ lọc`) + nút `Công cụ ▾`** mở popover/sheet chứa các nút còn lại (`Chụp ảnh PNG`, `Tắt/Bật Three.js`, `Toàn màn hình`, `Xoay/nghiêng`, `Hướng dẫn`); với `admin`/`superadmin`, bộ chọn `Phạm vi ấp` nằm gọn ngay trong thanh trên Tablet và ở đầu panel `Layer & bộ lọc` trên Mobile. Không tạo nút tắt tự động kéo tile đường phố online — giữ nguyên 3 checkbox lớp nền độc lập (`Ảnh vệ tinh`, `Bản đồ đường phố`, `Đường phố nền tối`) bên trong `Layer & bộ lọc` để bảo toàn hành vi offline-first và test hiện có. Mọi nút trên thanh đạt tối thiểu `44px` trên cảm ứng (`pointer: coarse` và `< 1024px`), chấm dứt thanh cuộn `1.002px`.
  - **Panel `Layer & bộ lọc` và `Chi tiết công trình` (`field-panel` / `HouseholdDetailModal`):**
    - Desktop: `Layer & bộ lọc` giới hạn `max-height: calc(100% - 20px)` với padding đáy đủ để chú giải màu (`Đã xác minh`, `Chưa xác minh`, `Vị trí tạm`, `Chưa có hộ`) không bị cắt.
    - Tablet & Mobile (`< 1280px`): `Layer & bộ lọc` đóng mặc định ở góc trên trái (mở bằng `ResponsiveDialog` Bottom Sheet khi bấm); khi mở hồ sơ hộ (`HouseholdDetailModal`) dùng `DetailDrawer mode="non-modal"` dạng Bottom Sheet (có đệm phải đủ cho hàng tab con để không cắt chữ `Ghi chú`), còn bảng chọn/di chuyển/vẽ của `FieldHouseMap` thu gọn tối đa để bản đồ giữ `≥ 70%` chiều cao và vẫn chạm trực tiếp lên canvas được.
  - **Bản đồ vị trí trong tab `Hộ dân` (`RosterMapPane.tsx`):** đẩy hộp `Công cụ bản đồ` sang góc đối diện hoặc tách khỏi vị trí nút la bàn MapLibre để hết đè lên nhau ở `390px`.
- **Sơ đồ khu vực (`AreaMapTab.tsx`) & Khu vực/Tuyến (`AreasTab.tsx`):**
  - Gom bộ lọc `Toàn bộ / Tổ dân phố / Hẻm` thành chip 1 hàng không cắt chữ ở `820px`; đồng bộ thẻ chỉ số không gãy 2 dòng, bỏ dấu `—` treo và hiển thị mã gọn.

#### Khuôn 4 — Quản trị & Cài đặt (`subadmin-delegation`, `superadmin-hub`, `settings`)
- **Phân quyền Cán bộ & CAV (`SubAdminDelegationTab.tsx`):**
  - Chỉ hiển thị danh sách ấp thuộc phạm vi `assignedHamlets` của người đang phân quyền khi là `sub-admin` (không liệt kê toàn bộ 51 ấp của xã); bỏ dòng `Đang tải dữ liệu địa bàn...` bị kẹt; thanh nút `Lưu cấu hình` dính gọn phía trên thanh đáy Mobile.
- **Cài đặt & Tài khoản (`SettingsTab.tsx`):**
  - Đổi nguồn hiển thị của mục `Phân quyền địa bàn được cấp` sang đúng địa bàn thực tế (`assignedWard`, `assignedHamlets` — thay vì trường `officer.permissions` đang chứa cấp bậc `Trung tá`).
  - Chỉ hiển thị mục `Đơn vị công tác` khi có dữ liệu (đúng quy ước `MASTER.md`: không hiển thị nhãn/ô trống).
  - Loại bỏ 2 control giả chưa nối backend (`Cảnh báo âm thanh hồ sơ quá hạn` và `Tần suất đồng bộ dữ liệu thực địa` đang bị disabled nhưng vẫn hiện trạng thái đã chọn gây hiểu lầm), giữ nguyên chọn Sáng/Tối và trạng thái kết nối máy chủ trung thực.
- **Trung tâm quản trị (`SuperAdminHubTab.tsx`):** giữ nguyên toàn bộ chức năng Super Admin, đồng bộ `PageHeader`, tab con 1 hàng cuộn ngang và thẻ phẳng theo token mới.

### 5.6 Lộ trình 3 chặng trên nhánh mới

Triển khai trên **một nhánh Git mới** tách sạch từ `feature/ui-page-shell` (không đụng file `KeycloakAdminClient.java`), chia thành 3 chặng có commit rõ ràng để dễ review:

1. **Chặng 1 — Nền tảng C1, Vỏ AppShell & Hệ Overlay thống nhất:**
   - Cách ly Bootstrap qua `body.jhipster-shell` (`app.tsx`, `app.scss`) + kiểm chứng `/`, `/admin/*`, `/entities/*`, `/roster`.
   - Cập nhật token sáng + xanh hành chính (`gis/index.css`, `shared/ui/ui.css`) và cập nhật `MASTER.md`.
   - Xây `ResponsiveDialog`, `DetailDrawer`, `ActionMenu` trong `shared/ui/`.
   - Cập nhật `Sidebar` (nền sáng, ẩn/hiện desktop, drawer đóng bằng `Esc`, bỏ thẻ cán bộ cao ở đỉnh), `Header` (giữ đồng hồ ngày/giờ + ẩn/hiện sidebar + nút Tài khoản popover góc phải + nút `?` trên mobile), và Mobile Bottom Nav 5 mục + đệm đáy chống che khuất.
   - Chuyển toàn bộ modal/drawer đang lỗi sang `ResponsiveDialog` / `DetailDrawer` (`FeatureGuideModal`, `VoiceSearchModal`, `WarningDetailModal`, `HouseholdDetailModal`, `AddHouseholdModal`, `DocumentsTab` modals, `GuidanceTab` modal, `LogsTab` modal, `MapCapturePreview`).
2. **Chặng 2 — Chuẩn hoá Tổng quan, 8 màn Hồ sơ & 3 màn Quản trị/Cài đặt:**
   - Dựng lại `OverviewTab` theo bố cục VNPT iCivic 3 tầng (Desktop) + lưới lối tắt `3×2` (Mobile), đồng bộ nhãn/số đếm cảnh báo, thay lưới `"• Số"`.
   - Chuẩn hoá `ResponsiveDataView` + BottomSheet `Bộ lọc` mobile cho `Hộ dân`, `Nhân khẩu` (gộp 9 → 4 cột ở Tablet `820px`, đưa `+ Thêm nhân khẩu` lên `PageHeader`), `Đối tượng`, `Cơ sở KD`, `Nhà trọ` (4 `StatTiles`), `Giấy tờ & ANTT` (xác nhận `Đôn đốc`, ngày VN/tên cán bộ), `Văn bản hướng dẫn`, `Nhật ký` (ẩn raw UUID).
   - Sửa `SettingsTab` và `SubAdminDelegationTab`; dọn các đoạn CSS cũ không còn dùng trong `gis/index.css` và `roster/roster.css`.
3. **Chặng 3 — Bản đồ 2D/3D & Nghiệm thu tổng thể:**
   - Tổ chức lại thanh công cụ Bản đồ 3D (`FieldHouseMap.tsx`/`.css`) thành 4 nút chính + `Công cụ ▾` ở `< 1280px`, cỡ chạm `44px`, `Layer & bộ lọc` không cắt chú giải và đóng mặc định `< 1280px`, sửa đè la bàn trong `RosterMapPane`, gọn `AreaMapTab` & `AreasTab`.
   - Kiểm thử hồi quy toàn bộ và chụp đối chiếu Desktop (`1440×900`), Tablet (`820×1180`), Mobile (`390×844`), Sáng/Tối.

## 6. Phần để ngỏ cho người triển khai (quyết định kỹ thuật chi tiết)

- Chi tiết tên class `.ui-*` nội bộ và cách tách sub-component trong `shared/ui/` (miễn không dùng class spacing trùng tên với Bootstrap ở những trang ngoài `/dashboard` và không làm tăng bundle khởi động).
- Thứ tự nhóm cột phụ khi gộp xuống dòng 2 trên Tablet `640–1023px` cho từng màn ngoài `Nhân khẩu` (miễn cột định danh và cột địa chỉ luôn dễ đọc, không bị ép > 3 dòng).
- Cách lưu trạng thái ẩn/hiện Sidebar trên Desktop trong `localStorage` (key đề xuất `gis.sidebar.open`, mặc định mở trên `≥ 1024px`).
- Cách trích tên hiển thị cho các sự kiện cũ trong `Nhật ký` và `Lịch sử giấy tờ` khi bản ghi chỉ lưu UUID/mã kỹ thuật (hiển thị nhãn nghiệp vụ + mã rút gọn nếu không có tên cán bộ, luôn giữ dữ liệu gốc trong phần mở rộng).

## 7. Tiêu chí nghiệm thu

- **Kiểm tra tĩnh & test tự động:** `npm run source:check` (`tsc --noEmit`), ESLint các file chạm tới 0 lỗi mới, Vitest toàn frontend không giảm số test đạt, `npm run webapp:build:prod` thành công, `node tools/perf/startup-size.mjs` và `node tools/perf/route-size.mjs ... App --forbid vendor-three,vendor-maplibre` đạt.
- **Kiểm tra hồi quy JHipster sau khi cách ly Bootstrap:** mở `/`, `/admin/health`, `/admin/metrics`, `/roster` xác nhận giao diện Bootstrap/navbar/card vẫn hiển thị bình thường, không vỡ layout.
- **Kiểm tra trình duyệt thực tế (`cskv_thanh` + `admin` nếu có) ở `1440×900`, `820×1180`, `390×844` (Sáng & Tối):**
  - 0 tràn ngang toàn trang; 0 lỗi console / lỗi API mới.
  - 0 nút phân trang hoặc footer modal bị thanh điều hướng đáy che khuất trên `390×844`.
  - Mọi modal đóng được bằng `Esc` và có `role="dialog"`; phím `Esc` trong Cẩm nang đọc rõ.
  - Bản đồ 3D: giữ `≥ 70%` chiều cao trên Mobile, `≥ 72%` trên Tablet; thanh công cụ không tràn ngang; chọn nhà, vẽ nhà, sửa tầng (giới hạn 20 tầng/70 m), bật/tắt Three.js, chụp PNG (1 nút `Chia sẻ`), toàn màn hình đều hoạt động bình thường.
  - Đồng hồ ngày/giờ hiện đúng trên Header Desktop (`≥ 1024px` giờ, `≥ 1280px` ngày) và nút ẩn/hiện Sidebar hoạt động mượt trên cả Desktop, Tablet, Mobile.

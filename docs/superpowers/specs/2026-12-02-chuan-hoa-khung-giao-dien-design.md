# Chuẩn hoá khung giao diện các màn hồ sơ — thiết kế

Ngày: 02/12/2026 · Nhánh gốc: `develop/3d-map` · Việc 1/3 của đợt cải thiện UI/UX

## 1. Ý định và lý do

App được làm dần, không theo một chuẩn nào. Kết quả là mỗi màn một kiểu, trông rối mắt, và kém xa các dashboard làm tốt, kể cả trên điện thoại. Hệ quả kéo theo: code khó sửa và khó tối ưu (các file 1.500–2.400 dòng, mỗi mảng một file CSS riêng), trang tải chưa mượt.

Người dùng chính:

- **Cán bộ quản lý ấp:** dùng máy tính tại trụ sở và điện thoại khi ra địa bàn. Họ theo dõi và rà soát địa bàn.
- **Công an viên:** chủ yếu dùng điện thoại, tra hộ dân ngoài thực địa.

App phải làm nổi bật các mảng hồ sơ: hộ dân, nhân khẩu, đối tượng, cơ sở kinh doanh, nhà trọ.

Bằng chứng hiện trạng: đo bằng `tools/e2e/ui-audit.cjs` trên app local, tài khoản admin, ngày 01/12/2026, ảnh lưu ở `target/ui-audit/admin/`. Trước dòng dữ liệu đầu tiên có ba lớp nằm chồng: tiêu đề trên header, dải "Hướng dẫn", rồi thẻ tiêu đề lớn hoặc câu thống kê dài. Dòng dữ liệu đầu nằm ở khoảng 400 px (Hộ dân), 540 px (Đối tượng, Cơ sở) và 600 px (Trung tâm quản trị) trên máy tính 1440×900. Mỗi màn dựng phần đầu theo một kiểu khác nhau.

Tham khảo bố cục: ảnh giới thiệu VNPT iCivic (hệ thống quản lý thôn, tổ dân phố). Học ba điểm: vào thẳng dữ liệu, header gọn, mọi khối theo một khuôn "tiêu đề / thao tác / nội dung". **Không** chép ô icon nền màu ở KPI, số xu hướng giả và tông xanh dương.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

**Mục tiêu**

1. Mọi màn hồ sơ và quản trị dùng chung một khung trang, dựng từ một bộ component chung.
2. Màn tra cứu ưu tiên điện thoại: ô tìm kiếm và kết quả đầu tiên thấy ngay, không phải cuộn.
3. Mỗi mảng hồ sơ có hàng 4 ô số liệu bấm được để lọc (xem §5.3).
4. Code nhỏ lại: màn nào chuyển xong thì xoá CSS cũ của màn đó, và tách các file quá lớn khi đi qua.

**Chỉ tiêu đo được** (giữ nguyên các chỉ tiêu đã ghi trong `docs/administration-design-validation.md`):

- Dòng dữ liệu đầu tiên ≤ 260 px trên máy tính 1440×900 và ≤ 340 px trên điện thoại 390×844. Đo bằng `firstDataY` của `ui-audit.cjs`, áp dụng cho các màn có bảng hoặc danh sách.
- Tràn ngang toàn trang: 0. Chữ < 12 px: không tăng. Lỗi JS/API: 0.
- Vitest: số test đạt không giảm. `tsc --noEmit` sạch.

**Ngoài phạm vi** (là việc khác, sẽ brainstorm riêng):

- **Việc 2, trang "Biến động địa bàn":** số người thuê trọ đến/đi, nhân khẩu chuyển đến/đi, hộ chưa thăm, tạm trú đăng ký mới, tính theo ngày/tuần/tháng. Phần tạm vắng đã bị loại khỏi đợt này.
- **Việc 3, tốc độ tải:** `badiem-houses.geojson` khoảng 33 MB và bundle JS.
- Dọn xung đột Bootstrap/Tailwind trên toàn app.
- Trang **Tổng quan**: để nguyên, vì việc 2 sẽ thay hoặc mở rộng nó.

**Điều cấm** (vi phạm thì coi như thất bại, dù giao diện có đẹp hơn):

- Đổi hành vi nghiệp vụ, quyền RBAC/phạm vi địa bàn, route `?tab=`, dữ liệu hoặc API ghi.
- Thêm dependency, font online hoặc thư viện icon mới. Thêm hệ style song song với token `--gis-*`.
- Đụng tới renderer bản đồ MapLibre/Three.js, canvas, các thao tác chọn/vẽ/sửa nhà, giới hạn 20 tầng / 70 m, tile offline.
- Hiển thị số liệu không có nguồn thật: xu hướng "▲ +5%" hay sparkline trang trí.
- Làm màn quen thuộc mất chức năng: mọi nút, bộ lọc, xuất Excel, phân trang hiện có vẫn phải còn, dù có thể nằm chỗ khác (ví dụ trong "Bộ lọc khác").

## 3. Ràng buộc

- Stack: React 19, TypeScript, Tailwind 4.3, Bootstrap 5.3.8 (đang chạy song song), Lucide. Token nằm ở `src/main/webapp/app/gis/index.css`.
- Mọi quy ước trong `design-system/municipal-administration/MASTER.md` vẫn có hiệu lực: không đặt icon trong ô nền màu, card phẳng, chữ ≥ 12 px, `tabular-nums` cho số, không có animation lặp, màu cảnh báo chỉ hiện khi count > 0, một `h1` mỗi màn, nút chỉ có icon thì phải có `aria-label`, form báo lỗi theo `useFormCheck`, control ≥ 44 px trên thiết bị cảm ứng.
- **Bootstrap/Tailwind:** utility spacing của Bootstrap có `!important` (`p-*`, `px-*`, `m-*`, `gap-*`…) và thắng class Tailwind cùng tên. Component mới **không được dùng** các class trùng tên đó cho spacing. Dùng class riêng có tiền tố (ví dụ `.ui-*`) trong một file CSS của bộ component, hoặc dùng utility Tailwind không trùng tên với Bootstrap. Builder tự chọn cách, nhưng phải kiểm tra bằng số đo thực tế trên trình duyệt.
- Kiểm tra theo vai trò thật: ngoài admin, phải chạy bằng một tài khoản cán bộ ấp thử, tạo và xoá qua `/api/rbac/users` như MASTER §"Kiểm tra theo vai trò thật" mô tả.
- Không đưa dữ liệu dân cư ra dịch vụ ngoài. Ảnh audit chỉ để trên máy.

## 4. Các cách đã cân nhắc

| Cách | Nội dung | Đánh đổi | Kết luận |
| --- | --- | --- | --- |
| **A. Bộ khối dùng chung, chuyển dần từng màn** | Tạo component chung trong `app/shared/ui/`, lần lượt chuyển từng màn, xoá CSS cũ khi chuyển xong | Lâu hơn, nhưng đồng bộ thật, code gọn, và việc 2 dựng thẳng trên bộ khối này | **Người dùng chọn** |
| B. Chỉ thêm class CSS chung | Gắn `.gis-page-header`, `.gis-section`… vào markup hiện có | Nhanh, ít rủi ro, nhưng markup mỗi màn vẫn tự do nên sẽ lệch lại; không giải quyết chuyện code khó sửa | Loại |
| C. Viết lại bằng thư viện component, bỏ Bootstrap | shadcn/Radix/MUI | Thêm dependency lớn, rủi ro hỏng nghiệp vụ trên toàn app cùng lúc, trái quy ước dự án | Loại |

Bố cục trang: người dùng xem bản phác trên trình duyệt và chọn **B: bản gọn có thêm hàng ô số liệu** (thay vì A: bản gọn không có ô số).

## 5. Thiết kế đã chốt

### 5.1 Header (toàn dashboard)

Header gồm: thu/mở sidebar · trang chủ dạng **icon** (mở `/`, có `aria-label`) · tiêu đề (trên điện thoại) · ô tìm kiếm kèm nút giọng nói · cập nhật · "?" mở cẩm nang · sáng/tối · chuông.

Bỏ khỏi header: nút "Trang chủ" dạng chữ và đồng hồ kèm ngày. Người dùng đã chấp nhận thay đổi này khi xem bản phác. Đây là quyết định mới, thay cho ghi chú "giữ lại" trong MASTER §"Đợt cải thiện 11/2026", nên MASTER phải được cập nhật theo.

Callback tìm kiếm, cập nhật, giọng nói, theme, chuông giữ nguyên.

### 5.2 Khung trang chung (thứ tự từ trên xuống)

```
┌ Header ─────────────────────────────────────────────────────────┐
├─────────────────────────────────────────────────────────────────┤
│ Hộ dân   [Ấp Trung Chánh 2 ▾]             [Nhập Excel] [+ Thêm hộ] │  ← PageHeader (h1 duy nhất)
│ ┌Tổng hộ──┐┌Cần đối soát┐┌Chưa thăm 30 ngày┐┌Tạm trú sắp hết hạn┐ │  ← StatTiles (bấm = lọc)
│ │ 1.321   ││ 45         ││ 87              ││ 12                │ │
│ 🔍 Địa chỉ, chủ hộ, mã…   (Nhà trọ) (Cơ sở KD) (Bộ lọc khác ▾)    │  ← FilterBar
│ ┌ Mã hộ │ Chủ hộ │ Địa chỉ │ Thành viên │ Trạng thái ┐           │  ← RecordList (bảng)
└─────────────────────────────────────────────────────────────────┘
Điện thoại: tiêu đề nằm trên header · ô tìm kiếm cao 44 px ở trên cùng ·
StatTiles thành dải chip cuộn ngang một hàng · mỗi bản ghi là thẻ hai dòng
(dòng 1: mã · tên + nhãn trạng thái; dòng 2: địa chỉ · số người) · thanh điều hướng đáy giữ nguyên.
```

- **Dải "Hướng dẫn"** (`ActiveMenuGuideBanner`) không còn hiện mặc định trên các màn này. Nội dung vẫn mở được bằng nút "?" trên header và mục "Hướng dẫn sử dụng" ở sidebar.
- **Câu thống kê dài** ("1321 hộ/nhóm địa chỉ · 5179 cá nhân · … · Chọn một ấp…") bị bỏ. Con số quan trọng chuyển vào StatTiles. Phần hướng dẫn ("chọn một ấp để thêm hộ") trở thành trạng thái của nút: khi chưa chọn ấp, nút "+ Thêm hộ" bị vô hiệu hoá và có chú thích ngắn.
- **Chọn ấp** thành chip cạnh tiêu đề, vẫn dùng `HamletScopePicker` với logic sẵn có.
- **Dải phạm vi địa bàn** (`TerritoryScopeBar`) cho công an viên và cán bộ ấp: giữ thông tin, nhưng gộp thành một dòng chip cạnh tiêu đề nếu đủ chỗ. Builder quyết định cách gộp, miễn là không làm mất thông tin ấp, vai trò, tuyến, số hộ.
- Nhãn lặp lại ở mọi dòng (ví dụ "HSCT nguồn" trên mỗi hộ) chuyển thành một cột hoặc một bộ lọc. Chỉ dòng nào khác mặc định mới hiện nhãn.

### 5.3 Ô số liệu nhanh (StatTiles) theo mảng

| Mảng | Ô 1 | Ô 2 | Ô 3 | Ô 4 | Nguồn số |
| --- | --- | --- | --- | --- | --- |
| Hộ dân | Tổng hộ | Cần đối soát chủ hộ | Chưa thăm 30 ngày | Có tạm trú sắp hết hạn | **API mới** |
| Nhân khẩu | Tổng nhân khẩu | Thường trú | Tạm trú | Tạm trú sắp hết hạn | **API mới** |
| Đối tượng | Đang quản lý | Đến hạn rà soát | Đến hạn triệu tập | Theo nhóm (AN/HS/MT…), bấm để chọn nhóm | `/api/subjects/summary` |
| Cơ sở KD | Có điều kiện ANTT | Loại khác | Giấy phép hết/sắp hết hạn | Bỏ trống, trừ khi đã có số vi phạm sẵn trong API | `/api/facilities/summary` |
| Nhà trọ | Tổng nhà trọ | Người đang thuê | Có người chưa khai báo | Có người sắp/đã hết hạn ở | `/api/boarding-houses/summary` |

Quy tắc:

- Bấm một ô sẽ áp đúng bộ lọc tương ứng của danh sách. Ô đang lọc có trạng thái "đang chọn" (`aria-pressed`). Bấm lại thì bỏ lọc.
- Ô cảnh báo (chưa xác minh, chưa thăm, sắp hết hạn, đến hạn, chưa khai báo) chỉ mang màu khi số > 0.
- Số tính theo phạm vi ấp đang chọn và quyền của người xem, giống như danh sách. Không bao giờ đếm vượt quyền.
- Ngưỡng "sắp hết hạn" và "đến hạn" của Đối tượng, Cơ sở, Nhà trọ dùng đúng các hằng số đang có ở server (`warningDays`…).
- **Tạm trú sắp hết hạn (Hộ dân, Nhân khẩu)** *(quyết định của Claude theo uỷ quyền của người dùng)*: roster chưa có hằng số nào, chỉ có `expiringDays` 7/15/30 do người dùng chọn trong bộ lọc nhân khẩu. Vì vậy dùng hằng số server **30 ngày**, cùng mức với nhà trọ và cơ sở, trả về trong summary (`warningDays: 30`). Bấm ô sẽ áp bộ lọc sắp hết hạn với 30 ngày. Bộ chọn 7/15/30 ở "Bộ lọc khác" vẫn giữ.
- **"Chưa thăm 30 ngày"** *(quyết định của Claude)*: là hộ roster trong phạm vi mà không có `household_visit.observed_at` nào trong 30 ngày, nối qua `public.household.roster_id` như `RosterPatrolService`. Hộ chưa có bản ghi đối ứng trong `public.household` cũng tính là chưa thăm, vì không thể đã được thăm. DB local ngày 02/12 có 1.321/1.321 hộ có bản ghi đối ứng, 0 lượt thăm. Ô này là **hàng việc cần làm, không phải cảnh báo**, nên dùng màu trung tính dù số > 0. Nếu không, nó sẽ luôn hiện vàng vì nhật ký thăm hộ mới có từ 11/11/2026.
- **Ô 2 của Hộ dân đổi từ "Chưa xác minh" sang "Cần đối soát chủ hộ"** *(quyết định của Claude)*: nhãn "Chưa xác minh" trong danh sách lấy từ `verification_status = 'UNVERIFIED'`. Đây là trạng thái mặc định khi nhập Excel, nên DB local có 1.273/1.321 hộ, ô sẽ vô nghĩa. Thay bằng `verification_status = 'HEAD_CONFLICT'` (45 hộ), là việc cán bộ phải xử lý thật. Nhãn "Chưa xác minh" trên từng dòng vẫn giữ.
- Danh sách cũng phải lọc được theo từng tiêu chí ô (Hộ dân: cần đối soát chủ hộ, chưa thăm 30 ngày, có tạm trú sắp hết hạn; Nhân khẩu: thường trú, tạm trú, sắp hết hạn). Tiêu chí nào chưa có thì thêm vào API danh sách, kiểm tra quyền giống như danh sách hiện tại.

### 5.4 Bộ component dùng chung

Đặt trong `src/main/webapp/app/shared/ui/`, kèm một file CSS riêng của bộ, dùng token `--gis-*` và hỗ trợ dark mode. Tên gợi ý, builder được đổi:

- `PageHeader`: `h1`, chip phạm vi tuỳ chọn, vùng nút bên phải. Trên điện thoại tiêu đề đã nằm ở header nên `h1` ẩn khỏi mắt nhưng vẫn còn cho screen reader, hoặc giữ một `h1` duy nhất theo cách builder chọn.
- `StatTiles` / `StatTile`: nhãn, số (`tabular-nums`), trạng thái cảnh báo và đang chọn, `onSelect`. Dưới 640 px thành dải chip cuộn ngang.
- `FilterBar`: ô tìm kiếm, chip lọc, "Bộ lọc khác" mở ra các select hiện có. Trên điện thoại là một hàng cuộn ngang.
- `Section`: tiêu đề nhỏ, thao tác bên phải ("Xem thêm"/nút), nội dung. Phẳng, không đổ bóng.
- `RecordList`: bảng trên máy tính, thẻ hai dòng dưới 640 px. Tái dùng hoặc thay `shared/stack-table.css`. Hàng bấm được phải dùng được bằng bàn phím.
- `StatusPill`: nhãn trạng thái nhỏ. Màu theo nghĩa, luôn kèm chữ.
- `EmptyState`: nói vì sao danh sách rỗng và bước tiếp theo (theo `.roster-empty`).
- Trạng thái tải và lỗi có nút "Thử lại" (theo mẫu đã có).

Mỗi component có test vitest cho hành vi chính: chọn/bỏ chọn ô, bàn phím, `aria-*`.

### 5.5 Thứ tự chuyển màn

1. **Nền:** bộ component, header gọn, thu dải hướng dẫn.
2. **Hộ dân → Nhân khẩu** (`roster/RosterPage.tsx` 2.368 dòng, chạy ở chế độ `embedded` trong dashboard). Tách file khi chuyển. Thêm API số đếm và các bộ lọc mới. `/roster` độc lập dùng chung code nên phải được hưởng khung mới mà không hỏng.
3. **Đối tượng → Cơ sở KD → Nhà trọ** (`subjects/`, `facilities/`, `boarding/`).
4. **Giấy tờ, Văn bản hướng dẫn, Khu vực & Tuyến, Nhật ký, Cài đặt, Phân quyền, Trung tâm quản trị:** chỉ áp `PageHeader`, `FilterBar`, `Section`, `RecordList`/`EmptyState` khi phù hợp. Không thêm ô số liệu.

Sau mỗi màn: xoá CSS cũ không còn dùng, chạy kiểm chứng (§5.7), commit riêng.

### 5.6 Giữ nguyên

- Trang Tổng quan (chờ việc 2).
- Bản đồ (Sơ đồ địa bàn, Bản đồ 3D, bản đồ trong roster): chỉ hưởng header mới. Toolbar, panel và canvas giữ nguyên.
- Khung xem chi tiết hồ sơ (pane chi tiết trong roster, drawer `HouseholdDetailModal` trên bản đồ, chi tiết đối tượng/cơ sở/nhà trọ): giữ cách mở và luồng. Chỉ đổi phần bên trong sang `Section`/`StatusPill` khi đi qua màn đó.
- Sidebar: giữ cấu trúc và thẻ cán bộ hiện có.

### 5.7 Kiểm chứng

- `tools/e2e/ui-audit.cjs` với `AUDIT_BASE_URL=http://localhost:9001`, tài khoản admin và một tài khoản cán bộ ấp thử. So sánh `report.json` với lần đo ngày 01/12/2026 (bản sao lưu ở `.superpowers/baseline-20261201/report.json`, đã ignore, không commit vì có tên cán bộ) và đối chiếu các chỉ tiêu ở §2.
- Xem ảnh chụp ở 1440 / 820 / 390 px, cả sáng và tối, cho từng màn vừa chuyển.
- `tsc --noEmit`, vitest toàn frontend, ESLint các file đã đổi, `vite build`.
- Backend (API số đếm và bộ lọc mới): test Java cho số đếm theo phạm vi quyền, bao gồm trường hợp người dùng chỉ được giao một ấp.
- Ghi kết quả vào `docs/administration-design-validation.md`, cập nhật MASTER (header, khung trang, StatTiles).

## 6. Để builder tự quyết

- Tên, API props và cách chia file của từng component. Dùng class riêng hay utility Tailwind, miễn là tránh được xung đột Bootstrap.
- Cách tách `RosterPage.tsx` và các file lớn khác khi chuyển màn.
- Hình dạng response của API số đếm cho Hộ dân/Nhân khẩu (endpoint riêng hay gộp vào danh sách).
- Cách gộp `TerritoryScopeBar` vào dòng tiêu đề.
- Thứ tự cột và cột nào ẩn trên máy tính bảng.

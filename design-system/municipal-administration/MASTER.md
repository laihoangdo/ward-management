# Giao diện điều hành hành chính địa phương

## Phạm vi

Tối ưu lớp trình bày cho ứng dụng hiện có, phù hợp sử dụng nội bộ ở xã/phường/thành phố. Đây là quy ước thiết kế của dự án, không phải bộ nhận diện chính thức hoặc chứng nhận tuân thủ.

Giữ nguyên route, API, dữ liệu, quyền theo vai trò/địa bàn và hành vi nghiệp vụ. Giữ tên đơn vị/vai trò lấy từ hồ sơ hiện có; không đổi mô hình phân quyền hay đổi tên nghiệp vụ để khớp một template.

## Hướng thiết kế đã chọn

- Trang trọng, bình tĩnh, rõ thứ bậc, ưu tiên thông tin và thao tác thường dùng.
- Tham khảo skill UI UX Pro Max: style **Accessible & Ethical**, ID `accessible-and-ethical`, trạng thái active, phù hợp Government và chi phí render thấp; kiểm chứng bằng truy vấn style `accessible ethical`.
- Tham khảo UX `keyboard focus visible`: giữ focus ring rõ trên mọi control.
- Tham khảo stack HTML/Tailwind 4.3 `responsive layout`: padding và bố cục thay đổi theo không gian khả dụng.
- Kết quả design-system tự động có phần Hero/CTA của landing page không phù hợp ứng dụng nghiệp vụ; không sử dụng phần bố cục đó. Giữ cấu trúc dashboard/sidebar/bảng/bản đồ đang có.
- Không sử dụng các gợi ý font tải từ Google hoặc thêm thư viện animation/icon. Giữ Roboto/Inter/Arial/system sans và Lucide hiện có; font phải đọc tốt tiếng Việt.

## Semantic tokens dùng chung

Nguồn thực thi: `src/main/webapp/app/gis/index.css`, mở rộng các biến `--gis-*` hiện có; không tạo theme độc lập.

| Vai trò                    | Light                 | Dark      |
| -------------------------- | --------------------- | --------- |
| Primary / chữ trên primary | `#1c4e3a` / `#ffffff` | Như light |
| Nền ứng dụng               | `#f8f9fa`             | `#0b1520` |
| Surface                    | `#ffffff`             | `#111f2c` |
| Surface phụ                | `#f1f5f3`             | `#1b2c3a` |
| Chữ chính                  | `#172c35`             | `#edf3f7` |
| Chữ phụ                    | `#526170`             | `#b0c0cb` |
| Border                     | `#cbd2d9`             | `#3b4e5b` |
| Border input               | `#84939c`             | `#718693` |
| Chữ accent                 | `#1c4e3a`             | `#a7dfbd` |

Sidebar giữ nền xanh trầm `#122e35`, surface `#1b3940`, chữ `#f1f7f5`, chữ phụ `#b9cdc9`. Mục đang chọn có nền `#e8f1ec`, chữ `#153c2c` và vạch nhấn vàng. Không dùng màu đơn độc để biểu thị lựa chọn: giữ `aria-current`, chữ và icon.

Giữ các màu cảnh báo, trạng thái hộ dân, phân quyền, biểu tượng và layer địa lý hiện có; không đồng loạt tô màu nghiệp vụ theo brand.

## Component

- **Header:** surface đặc, không backdrop blur; title có thể xuống dòng; control tìm kiếm, cập nhật, cảnh báo, giọng nói, theme và tài khoản giữ callback cũ. Điều chỉnh bố cục theo chiều rộng workspace, không chỉ viewport. Nội dung phụ thu gọn trước khi ảnh hưởng vùng thao tác chính.
- **Sidebar:** các nhóm/menu/quyền không đổi; label dài được xuống dòng; thông tin đơn vị/vị trí không bị cắt cứng. Icon dùng Lucide; thay ký tự trang trí emoji bằng vector sẵn có.
- **Tổng quan:** giữ thống kê, công thức, cảnh báo và nút điều hướng; làm rõ heading, phân cấp thẻ và label. Không thêm số liệu, badge hoặc xu hướng giả.
- **Danh sách/hồ sơ:** giữ bảng, bộ lọc, trang và thao tác; tái sử dụng token và style chung trong `shared/list/listPage.css` (style chỉ riêng Danh sách hộ dân/Quản lý nhân khẩu nằm ở `roster/roster.css`, nạp sau file chung). Màn hình danh sách–chi tiết dùng `ListDetailLayout`, phân trang dùng `ListPagination`, bộ lọc điện thoại dùng `usePhoneFilters` (đều trong `shared/list`). Không thay kích thước canvas hay cấu trúc workspace nghiệp vụ.
- **Bản đồ:** chỉ chỉnh toolbar, panel, label, form, focus và surface. Không đổi geometry, projection, renderer, event chọn nhà, quyền, giới hạn 20 tầng/70 m, lưu/liên kết hay tile offline.
- **Đăng nhập:** card gọn, nhấn brand vừa phải, copy rõ ràng; giữ nguyên luồng đăng nhập backend và link trang chủ.

## Nhịp điệu và trạng thái

- Spacing theo nhịp 4/8 px; border radius chủ yếu 6–8 px; shadow nhỏ và tĩnh.
- Chữ nội dung/bảng khoảng 14–16 px; nhãn phụ không dưới 12 px ở nội dung chính; heading trang 20–24 px. Input trên mobile 16 px.
- Control chính desktop khoảng 40–44 px; mobile ít nhất 44 px khi có thể. Không kéo giãn control bản đồ một cách làm mất chức năng trên màn hình nhỏ.
- Chuyển trạng thái ưu tiên màu/border, không nhảy layout hoặc chạy animation liên tục; tôn trọng reduced motion.
- Mục tiêu kiểm tra tương phản: chữ thông thường ít nhất 4,5:1; focus/control boundary có tương phản phù hợp. Đây không thay thế kiểm thử toàn diện bằng screen reader hoặc chứng nhận WCAG.

## Rà soát taste-skill — quy ước áp dụng cho app screen

Skill `design-taste-frontend` chạy ở chế độ `--app` (dashboard/admin), không dùng rule landing page. Kết quả đo lưu ở `target/taste-before/` và `target/taste-after/`. Quy ước rút ra, áp dụng cho mọi sửa giao diện sau này:

- **Không đặt icon trong ô nền màu.** KPI là nhãn + số; icon đi kèm thì trơn và màu chữ. Ngoại lệ duy nhất: logo brand đơn nhất ở sidebar.
- **Số liệu không dùng font mono**; dùng `tabular-nums` để canh cột.
- **Không nhãn eyebrow** (chữ hoa, tracking rộng phía trên tiêu đề); viết thường, cỡ body.
- **Card phẳng:** không shadow ở trạng thái nghỉ. Shadow chỉ cho overlay thật: menu thả, dialog, drawer, panel nổi trên bản đồ, sticky bar.
- **Cỡ chữ nhỏ nhất 12px** (đổi từ 11px trong đợt 11/2026); subline/meta 12px, dữ liệu và nhãn chính 13–14px, số KPI lớn. Không dùng `text-[11px]`.
- **Transition gọi tên thuộc tính** (`transition-colors`, `transition-[width]`), không dùng `transition-all`.
- **Không animation lặp** (ping/pulse/bounce) trong chrome; chỉ giữ trong phản hồi chức năng của modal (đang nghe, đang quét).
- **Màu cảnh báo chỉ hiện khi có cảnh báo** (ví dụ thẻ "Cảnh báo hồ sơ" về trung tính khi count = 0).
- Pattern chức năng bắt buộc giữ (remap dark mode, focus ring, neutralizer animation) phải mang comment `taste-skill-ignore` trên đúng dòng bị flag, kèm `/* prettier-ignore */` cho block CSS kết thúc bằng `{` để comment không bị prettier dịch dòng.
- Hue phân loại hành động, tuyến hẻm, cư trú và dữ liệu biểu đồ được giữ khi có nhãn/legend nhất quán; không coi mọi màu tím là trang trí. Ngoại lệ ghi tại class/config, không đổi logic hoặc giấu trạng thái để vượt lint.
- Kiểm tra Bootstrap/Tailwind trên trình duyệt thật: cỡ heading có thể bị Bootstrap ghi đè. Selector sửa phải giới hạn ở tiêu đề/tab/dialog liên quan; không reset toàn cục.
- Modal mobile: giới hạn chiều cao theo viewport, nội dung cuộn được và nút đóng/xác nhận nằm trong vùng thao tác. Callback chạy thành công không chứng minh nút thực sự nhìn thấy; smoke phải kiểm tra bounding rectangle.
- Chỉnh skill hoặc bỏ qua chỉ số đo đều không chấp nhận; nếu một WARN không sửa được thì bảo lưu bằng lý do ghi trong tài liệu kiểm thử.

## Ưu tiên người dùng tuyến cơ sở (công an viên, cán bộ ấp/xã)

Rút ra từ đợt rà soát 11/2026, áp dụng khi sửa các màn hình dùng hằng ngày:

- **Việc thường làm nằm trong màn hình đầu**, nhất là trên điện thoại 390 px: ô tìm kiếm và dòng kết quả đầu tiên của danh sách hộ/nhân khẩu phải thấy được mà không cuộn. Tab chức năng nằm một hàng, cuộn ngang trong chính nó.
- **Dưới 640 px, bảng thành danh sách dòng hai tầng**: dòng 1 là định danh (mã hộ/họ tên, dạng liên kết chữ), các trường còn lại có nhãn cột (`data-label`). Không bỏ trường, không bắt cuộn ngang trang.
- **Số liệu chính (4 KPI) luôn đứng đầu Tổng quan**, khối "Cần chú ý" ngay sau đó (đổi trong đợt 11/2026: trước đây cảnh báo đứng đầu khi có việc, làm KPI rơi xuống dưới màn hình đầu ở 900 px). Khi trống, "Cần chú ý" là một dòng trạng thái trung tính. Màu cảnh báo, nhãn đếm và bộ lọc "sắp hết hạn" chỉ mang màu khi số lượng > 0.
- **Một `h1` mỗi màn hình** (tiêu đề ở header). Nội dung nhúng trong dashboard dùng `h2` và không lồng `<main>`.
- **Không hiển thị nhãn trống**: thông tin hồ sơ (số hiệu, địa bàn) chỉ hiện khi có dữ liệu.
- Dòng phụ dưới tiêu đề nói về dữ liệu (phạm vi đang xem), không hướng dẫn cách dùng giao diện.
- Tiêu đề trong card dùng `.gis-panel-title` (16 px) và tiêu đề từng mục `.gis-item-title` (15 px) vì Bootstrap ghi đè cỡ `h3/h4` của Tailwind.
- Nút chỉ có icon luôn có `aria-label`; icon trang trí đặt `aria-hidden`.
- **Form:** không dựa vào bong bóng lỗi của trình duyệt. Khi bấm tiếp mà còn trường bắt buộc trống: tóm tắt lỗi tiếng Việt ở đầu form (được focus), mỗi trường có `aria-invalid` và dòng báo nằm ngoài `label` (nối bằng `aria-describedby`), tự xóa khi đã nhập. Áp dụng cả cho `select` bắt buộc.
- **Dải phạm vi địa bàn** của công an viên/cán bộ ấp là một dòng nền sáng: ấp, vai trò, tuyến, số hộ. Không hiện tổng nhân khẩu ở đó vì cách đếm khác giữa các màn hình; con số đó thuộc trang Tổng quan.
- **Kiểm tra theo vai trò thật:** dùng tài khoản thử có tiền tố tạo qua `/api/rbac/users` trên Keycloak/DB local, xóa bằng `DELETE /api/rbac/users/{id}` và kiểm tra còn 0 bản ghi sau khi chụp. Không xem giao diện cán bộ chỉ bằng tài khoản quản trị.
- **Cấp xã (Trưởng Công an xã):** danh sách hơn 3 ấp được giao gập sau dòng "N ấp được giao"; không để thông tin hồ sơ đẩy menu xuống dưới màn hình đầu.
- **Nhật ký:** dữ liệu JSON (hình học, bản ghi) gập trong "Xem dữ liệu thay đổi"; giá trị thường hiện đầy đủ, không cắt. Không gắn nhãn "thời gian thực" hay "mã hóa" khi dữ liệu không như vậy.
- **Nhãn trạng thái nói đúng điều dữ liệu biết:** không có cảnh báo trong dữ liệu ghi "Không có vị trí cần kiểm tra", không ghi "An toàn ANTT". Số nhân khẩu cộng theo hộ phải ghi rõ "theo hộ".
- Ô chọn trong `label` dùng `.gis-check-row` (Bootstrap làm `label` inline-block, phá `flex` của Tailwind).
- **Không đưa control ghi dữ liệu mà server luôn từ chối.** API cũ `/api/households`, `/api/residents` chỉ cho đọc (`UnifiedRosterWebConfiguration` trả 409 cho mọi lệnh ghi); với hộ TC2, sửa thông tin và cập nhật ghi chú phải dẫn sang hồ sơ hộ trong roster.
- Trang Cài đặt chỉ hiện sự thật kiểm chứng được (trạng thái kết nối); không hiện danh mục API, phiên bản hay huy hiệu "đã xác thực" không có nguồn.

## Đợt cải thiện 11/2026 (đánh giá độc lập + 5 giai đoạn)

Rút từ đánh giá Playwright 114 lượt trên backend/DB thật (bảng 1–8 trong canvas đánh giá). Quy ước mới, thay thế điều mâu thuẫn ở trên:

- **Header** giữ: thu/mở sidebar, nút **trang chủ dạng icon** (`aria-label="Về trang chủ"`, mở trang portal `/`), tiêu đề = **đúng nhãn menu đang mở**, chấm trạng thái máy chủ, tìm kiếm (kèm giọng nói), cập nhật, hướng dẫn, **đồng hồ kèm thứ/ngày/tháng/năm** (giờ từ 1024px, dòng ngày từ 1280px), giao diện sáng/tối, chuông. Không đặt lối tắt module hay tài khoản/đăng xuất trên header. (12/2026: nút "Trang chủ" thành icon; đồng hồ kèm ngày được người dùng yêu cầu giữ lại.)
- **Sidebar:** logo → **thẻ cán bộ ở đầu** (nhãn vai trò, cấp bậc + họ tên, chức vụ, số hiệu, Đổi tài khoản, địa bàn được giao, nút đăng xuất) → menu theo nhóm → "Hướng dẫn sử dụng" → chân chỉ có trạng thái máy chủ. Thứ tự trong nhóm theo công việc (`workOrder` trong `Sidebar.tsx`), không theo thứ tự lưu trên server. Mục "Quản trị và phân quyền" (Phân quyền cán bộ, Trung tâm quản trị) được làm nổi: chữ/icon vàng, viền vàng nhạt, để không lẫn với việc hằng ngày. (Bố cục thẻ cán bộ ở đầu được người dùng chọn giữ lại, 11/2026.)
- **Một đường dẫn đăng xuất** (trong thẻ cán bộ ở sidebar). Trang `/` là trang portal ("Không gian làm việc địa bàn"), giữ như cũ theo lựa chọn của người dùng, 11/2026.
- **Dải "Hướng dẫn" theo menu** ẩn được bằng nút ✕, ghi nhớ theo menu (`localStorage gis.guideBanner.hidden`); nút "?" ở header và mục sidebar vẫn mở cẩm nang.
- **Không âm thầm chuyển màn khi thiếu quyền:** hiện `.gis-denied-notice` ("Tài khoản chưa được cấp quyền mở …"), đích dự phòng luôn là Tổng quan nếu được phép. Trang `/admin` thiếu quyền có nút "Về bảng điều hành".
- **Kích thước điều khiển trong vùng làm việc:** ô nhập/select ≥ 40px, nút ≥ 36px trên chuột; mọi ô nhập/select/nút ≥ 44px và chữ nhập ≥ 16px trên thiết bị cảm ứng (`pointer: coarse`); checkbox/radio 20px. Canvas bản đồ và control MapLibre không bị ép; thanh công cụ Bản đồ 3D (ngoài canvas) ≥ 44px khi cảm ứng.
- **Nút dùng chung:** `.gis-btn-primary` / `.gis-btn-secondary`; trạng thái disabled nền sáng, chữ đủ tương phản (không làm mờ khối tối).
- **Thẻ danh sách < 640px:** bỏ ô STT, giá trị đứng ngay sau nhãn (không căn phải xa nhãn). Ngày, STT, mã không bị bẻ giữa token (`overflow-wrap: break-word`, không `anywhere`).
- **Danh sách rỗng** dùng `.roster-empty`: nói vì sao rỗng (bộ lọc hay chưa có dữ liệu) và bước tiếp theo. Bảng cấu hình trống có dòng giải thích.
- **Chip lọc trên điện thoại** là một hàng cuộn ngang, không xếp nhiều hàng. Tab con của Trung tâm quản trị là một hàng `nav` cuộn ngang.
- **Panel hồ sơ hộ trên bản đồ** (`HouseholdDetailModal` dạng drawer): đầu panel = dòng địa bàn (chỉ phần có dữ liệu) + mã hồ sơ rút gọn (đủ khi rê chuột), địa chỉ làm tiêu đề tối đa 2 dòng; "Mở hồ sơ đầy đủ" là nút chính chiếm cả hàng; các thao tác khác là lưới 4 ô bằng nhau (icon trên nhãn ngắn, ≥ 56px), không xếp nút lẫn cỡ. Tổ dân phố hiện trong "Thông tin hộ" ("Chưa có tổ dân phố" khi trống, không bịa giá trị). Điện thoại: bottom sheet 72dvh.
- **Thông báo trên Bản đồ 3D** thu về một dòng `<details>` (Three.js, chế độ chỉ xem) để bản đồ giữ phần lớn màn hình điện thoại.
- **Màn chờ đầu tiên** (`index.html`): chữ tiếng Việt + vòng xoay, sau 15 s gợi ý tải lại. Không hiển thị trang gỡ lỗi JHipster cho người dùng.
- **Không tải font online** ở bất kỳ shell nào: Bootswatch `$web-font-path: false`, cùng một stack font hệ thống cho dashboard, `/roster`, `/admin` và theme đăng nhập Keycloak.
- **Theme đăng nhập Keycloak (`territory`)** theo token sáng/xanh lá của app, không dùng nền xanh navy/nút xanh dương riêng.
- **Chữ:** tiêu đề, nút, tab viết hoa đầu câu ("Lưu cấu hình phân quyền"), giữ hoa cho tên riêng và viết tắt (CSKV, CAV, ANTT).

## Khung trang chung (12/2026)

Thiết kế: `docs/superpowers/specs/2026-12-02-chuan-hoa-khung-giao-dien-design.md`. Thay cho thẻ tiêu đề lớn, dải hướng dẫn và câu thống kê dài trước đây.

- **Bộ component** `src/main/webapp/app/shared/ui/` (`PageHeader`, `StatTiles`, `FilterBar`, `Section`, `StatusPill`, `EmptyState`) với CSS riêng tiền tố `.ui-*` trong `ui.css`. Không dùng class spacing trùng tên Bootstrap (`p-*`, `px-*`, `m-*`, `gap-*`) trong component mới; selector ô số là `.ui-stats > .ui-stat` để thắng `.roster-page button`.
- **Thứ tự mỗi màn hồ sơ:** header → `PageHeader` (tiêu đề ngắn: "Hộ dân", "Nhân khẩu", "Đối tượng", "Cơ sở kinh doanh", "Nhà trọ"; số lượng; bộ chọn ấp; nút chính bên phải) → `StatTiles` → chip lọc phụ → khung danh sách. Màn quản trị/tài liệu (Giấy tờ, Văn bản hướng dẫn, Khu vực, Nhật ký, Cài đặt, Phân quyền, Trung tâm quản trị) chỉ dùng `PageHeader`.
- **Dải "Hướng dẫn" không hiện** trên các màn trong `RECORD_SHELL_TABS` (`gis/navigation/recordShellTabs.ts`); cẩm nang mở bằng nút "?" và mục sidebar.
- **Ô số liệu (StatTiles):** bấm ô = áp đúng bộ lọc danh sách mà server đã đếm; bấm lại = bỏ lọc, về trang 1. Ô cảnh báo chỉ mang màu khi số > 0. "Chưa thăm 30 ngày" luôn trung tính (hàng việc, không phải cảnh báo; nhật ký thăm hộ mới có từ 11/2026). Ô Hộ dân thứ 2 là **"Cần đối soát chủ hộ"** (`verification_status = 'HEAD_CONFLICT'`), không dùng "Chưa xác minh" vì đó là trạng thái mặc định khi nhập Excel. Ngưỡng tạm trú sắp hết hạn của Hộ dân/Nhân khẩu là hằng số server **30 ngày**. Ô "Người đang thuê" là số, không phải bộ lọc (`selectable: false`). Có thể chọn nhiều ô độc lập (`selected` là mảng) khi bộ lọc kết hợp được (Cơ sở: nhóm + hạn giấy phép).
- **API số đếm:** `GET /api/roster/households/summary`, `GET /api/roster/residents/summary`, tham số `due=HEAD_CONFLICT|UNVISITED|TEMPORARY_EXPIRING` cho `/api/roster/households`. Số đếm và danh sách dùng chung một đoạn SQL (`RosterService.householdDueSql`) để luôn khớp; Đối tượng, Cơ sở, Nhà trọ dùng `/summary` sẵn có.
- **Dòng trong bảng:** chỉ hiện nhãn khác mặc định ("Chưa có HSCT", "Cần đối soát tên chủ hộ", "Đã xác minh"); không lặp "HSCT nguồn"/"Chưa xác minh" ở mọi dòng.
- **Điện thoại (< 640px):** ô số thành dải chip cuộn ngang trong chính nó; select lọc và nút in/xuất gập sau nút **"Bộ lọc"** (`roster/usePhoneFilters.tsx`); nút "Thêm hộ" bị khoá khi đang xem mọi ấp được ẩn.
- **Dải phạm vi địa bàn** của CAV/cán bộ ấp không hiện trên các màn dùng khung chung (`showsTerritoryBar`); tên ấp nằm ở tiêu đề, vai trò ở thẻ cán bộ sidebar. Tab con của roster và nút bản đồ chung một hàng (`.roster-toolbar`).
- **Kiểm tra:** `tools/e2e/ui-audit.cjs` có thêm `AUDIT_PAGES`, `AUDIT_THEME=dark`, `AUDIT_OUT`, trang Nhà trọ, và tự qua bước đổi mật khẩu lần đầu của tài khoản thử.

## Biến động địa bàn (12/2026)

Thiết kế: `docs/superpowers/specs/2026-12-02-bien-dong-dia-ban-design.md`.

- Khối "Biến động địa bàn" trên Tổng quan, ngay sau "Cần chú ý" (4 KPI vẫn đứng đầu). Chip **Ngày / Tuần / Tháng** (1 / 7 / 30 ngày, so với kỳ liền trước), dải 8 cột số thật (cột kỳ hiện tại đậm), mức chênh ▲/▼ màu trung tính — biến động không phải cảnh báo.
- Chỉ số đếm **người khác nhau**, nên số trên dòng luôn bằng số dòng danh sách nó mở. Nhân khẩu chuyển đến/đi theo **ngày ghi nhận** (`change_event`: `MEMBER_ADDED`; `RESIDENCE_ENDED`), không tính chuyển hộ/tách hộ/nhập ban đầu; tạm trú mới theo ngày đăng ký; thuê trọ theo ngày đến/đi trên hồ sơ thuê. Chú thích của khối luôn nói rõ cơ sở thời gian.
- Phạm vi theo bộ chọn ấp (như các màn hồ sơ). Cán bộ giao theo tuyến/hẻm thấy một dòng trung tính thay vì lỗi.
- API: `GET /api/roster/movement?period=DAY|WEEK|MONTH`, `GET /api/roster/movement/items?metric=&from=&to=&page=` (`RosterMovementService`, điều kiện SQL là chuỗi cố định). "Hộ chưa thăm" mở Hộ dân qua `?due=UNVISITED` (khóa `due` nằm trong `RECORD_QUERY_KEYS`).

## Tải trang (12/2026)

- Không để renderer bản đồ (MapLibre/Three) hay thư viện chỉ màn lười dùng nằm trong phần tải lúc khởi động: không có nhóm `vendor` gom-tất-cả trong `vite.config.ts`; route roster trong `entities/routes.tsx` tải lười. Kiểm tra bằng `node tools/perf/startup-size.mjs <build>` (thoát lỗi nếu chunk bản đồ bị tải trước) và `node tools/perf/route-size.mjs <build> App --forbid vendor-three,vendor-maplibre` (dashboard không được kéo renderer bản đồ; mọi màn bản đồ và trình soạn 3D phải là `React.lazy`).
- `/content/**` (gồm `badiem-houses.geojson`) đã được cache 1461 ngày ở prod; file GeoJSON không đổi trong đợt này.

## Chuẩn hoá VNPT iCivic Sáng + Xanh Hành chính (03/12/2026)

Áp dụng cho toàn bộ ứng dụng GIS dashboard (`#__page-root`, `.gis-login`), thay thế cấu hình sidebar xanh trầm (`#122e35`) và nền `#f8f9fa` / viền `#cbd2d9` ở các mục trên:

- **Cách ly Bootstrap (`body.jhipster-shell`):** Các rule của Bootstrap 5.3.8, Bootswatch Flatly và class legacy trong `app.scss` được scope trong `body.jhipster-shell` (chỉ `:root` custom properties giữ ở top level; base body styling đặt trên `body.jhipster-shell`). `syncShellClass` + `useLayoutEffect` trong `app.tsx` gỡ `jhipster-shell` trên `/dashboard*` và `/gis-dashboard*`, giữ nguyên trên `/`, `/admin/*`, `/entities/*`, `/roster`.
- **Nền canvas & bảng màu sáng/xanh hành chính:**
  - Light: nền canvas `--gis-background: #f4f7f6`, bề mặt `--gis-surface: #ffffff`, bề mặt phụ `--gis-surface-soft: #f1f5f3`, viền `--gis-border: #dce3e6`, viền control `--gis-control-border: #84939c`, chữ `--gis-text: #172c35`, chữ phụ `--gis-muted: #526170`, primary `--gis-primary: #1c4e3a` (hover `#153c2c`), selected `--gis-selected: #e8f1ec` / `--gis-on-selected: #153c2c`.
  - Sidebar sáng: nền `--gis-sidebar-background: #ffffff`, surface phụ `--gis-sidebar-surface: #f1f5f3`, viền `--gis-sidebar-border: #dce3e6`, chữ `--gis-sidebar-text: #172c35`, chữ phụ `--gis-sidebar-muted: #526170`, mục đang chọn `--gis-sidebar-active: #e8f1ec` / `--gis-sidebar-active-text: #153c2c`.
  - Dark (`html.dark #__page-root`): nền `#0b1520`, surface `#111f2c`, surface phụ `#1b2c3a`, viền `#2c4050`, viền control `#607787`, chữ `#edf3f7`, chữ phụ `#a8bac8`, primary `#1c4e3a` (hover `#25634a`), selected & sidebar active `#17362b` / `#a7dfbd`, sidebar đồng bộ nền tối `#111f2c` / `#1b2c3a` / `#2c4050`.
- **Header & Sidebar:** Giữ **đồng hồ kèm thứ/ngày/tháng/năm** trên header và **sidebar thu gọn được** (desktop toggle, tablet rail, mobile drawer).
- **Dialog & Drawer thống nhất:** Chuẩn hoá lớp vỏ hộp thoại và bảng chi tiết theo `ResponsiveDialog` và `DetailDrawer` dùng chung (không `backdrop-filter: blur()`, không shadow card nghỉ, cỡ chữ tối thiểu `12px`, không `transition-all`, font hệ thống và icon Lucide).

## Kiểm tra hồi quy

- Kiểm tra light/dark ở 375, 768, 1024 và 1440 px, nội dung đơn vị/label dài, không overflow toàn trang.
- Chạy `tools/e2e/ui-audit.cjs` (xem đầu file) với tài khoản cán bộ ấp và quản trị trên DB thật, so `target/ui-audit/report.json` với lần trước: chữ < 12px, điều khiển < 44px, tràn ngang, lỗi JS/API, chuyển hướng ngầm.
- Kiểm tra menu, tìm kiếm/xóa/giọng nói, refresh, theme, cảnh báo và các callback hiện có.
- Chạy lại test GIS/roster và smoke chọn nhà/bật-tắt hiệu ứng/sửa thuộc tính trên bản đồ.
- Baseline trước đợt thiết kế: 185/187 test GIS + roster đạt; hai lỗi sẵn có tại `operationalLoading.spec.ts` và `overviewDemographics.spec.ts`. Không sửa dịch vụ hoặc công thức để làm xanh test trong một phase chỉ tối ưu giao diện; báo riêng nếu vẫn còn.

## shadcn/ui + TanStack Table (12/2026)

Thiết kế: `docs/superpowers/specs/2026-12-05-chuan-hoa-fe-shadcn-tanstack-design.md`. Thay thế dần `.ui-*`, `.roster-*` và lớp `dark:` viết tay.

- **Token:** `src/main/webapp/app/shared/theme/tokens.css` (nạp ngay sau `@import 'tailwindcss'` trong `gis/index.css`), khai báo trên `:root` / `html.dark` để nội dung portal ra `<body>` cũng nhận màu. Dùng `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `border-input`, `bg-primary`, `bg-accent`, `ring-ring`; màu trạng thái `text-status-{ok|warning|danger|info|neutral}`, `bg-status-*-soft`, `border-status-*-line`. Không viết mã màu hay `text-[var(--gis-…)]` trong component mới.
- **Thư mục:** component gốc kiểu shadcn ở `shared/ui/primitives/` (tên file kebab-case: `button.tsx`, `native-select.tsx`…); pattern nghiệp vụ ở `shared/patterns/` (PascalCase: `DataTable`, `DataTablePagination`, `FilterChips`, `FormField`, `FormErrorSummary`, `EntryDialog`, `StatusBadge`); hook ở `shared/hooks/` (`useListQuery`, `useMediaQuery`).
- **Trạng thái nghiệp vụ:** nhãn và màu khai báo một lần trong `shared/status/registry.ts`, hiển thị bằng `StatusBadge`; không tự định nghĩa bảng màu trong từng màn.
- **Bảng:** `DataTable` (TanStack, phân trang server). Cột phụ `meta.priority: 'low'` ẩn dưới 1024 px; dưới 640 px mỗi dòng thành thẻ (`meta.mobile: title | meta | badge | hidden`, còn lại là dòng nhãn–giá trị). Tải lần đầu: skeleton; lỗi: thông báo + "Thử lại", giữ dữ liệu đang hiện.
- **Form:** `FormField` gắn `id`, `aria-invalid`, `aria-describedby`; dòng lỗi nằm ngoài `label`. `FormErrorSummary` ở đầu form, nhận focus khi có lỗi.
- **Menu:** `ActionMenu` chạy trên Radix `DropdownMenu`, không portal (chạy trong khung toàn màn hình bản đồ và dialog). `ResponsiveDialog`/`DetailDrawer` giữ API; chuyển sang Radix ở P3 cùng các modal cũ.
- **Không dùng:** `tw-animate-css`, `vaul`, `cmdk`, `date-fns`; không shadow ở card nghỉ (shadow chỉ cho menu/popover/dialog).
- **Overlay (P3, 12/2026):** mọi lớp nổi chạy trên Radix: `ResponsiveDialog` (có `role="alertdialog"` + `description` cho xác nhận), `DetailDrawer` (luôn là lớp Radix non-modal; chế độ modal = nền mờ riêng + `aria-modal` + giữ Tab, để đổi chế độ khi đang sửa không mount lại panel), `FullscreenDialog` (xem ảnh, xem trước bản in, ảnh chụp bản đồ, drawer menu mobile), `Popover` (tài khoản ở header). Không tự viết lớp `fixed inset-0` + `aria-modal` mới.
- **Phân trang:** chỉ `DataTablePagination` (`gis/components/Pagination` là lớp chuyển tiếp đánh số trang từ 1). **Bộ lọc:** `SelectFilter`, `FilterChips`. **Hồ sơ:** `FactList`/`Fact`, `RecordSection`, `RecordItem`, `ResidentPicker`, `EntryDialog`.
- **Bảng:** danh sách bản ghi dùng `DataTable` (cột phụ khai báo `meta.tablet` để hiện tóm tắt dưới tên ở 640–1023 px); lưới sửa trực tiếp giữ `gis-stack-table`.
- **Màu:** dùng `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `border-input`, `bg-primary`, `bg-accent`, `text-accent-text`; `--gis-*` chỉ còn là alias (khai báo cả ở `:root`/`html.dark`).
- **Route ngoài dashboard (`/roster`, `/household`):** nạp `shared/theme/standalone.css`; giữ trong `body.jhipster-shell` vì header/Card JHipster cần Bootstrap.

# Tối ưu giao diện hành chính — kết quả kiểm tra

## Phạm vi thay đổi

- Mở rộng token `--gis-*` hiện có cho light/dark, sidebar, chữ, border input và surface; không thêm theme song song.
- Header/sidebar: typography, label dài, nhóm menu, trạng thái đang chọn, icon Lucide, bố cục theo chiều rộng workspace; giữ callback cũ và các bộ lọc quyền.
- Tổng quan: heading, label thống kê, tương phản và xuống dòng trên thẻ nhỏ; giữ nguyên số liệu, công thức và điều hướng.
- Hồ sơ/danh sách: đồng bộ token CSS trong `roster.css`; không sửa logic tải, phân trang, chọn hoặc lưu.
- Bản đồ: chỉnh CSS toolbar/panel/form/focus theo theme. Không sửa `FieldHouseMap.tsx`, renderer, geometry, tile, API hoặc kiểm tra quyền.
- Đăng nhập: thay trình bày card; giữ `beginBackendLogin` và liên kết trang chủ.
- Thêm test hồi quy cho các callback Header và LoginScreen.

Thiết kế được mô tả tại `design-system/municipal-administration/MASTER.md`. Không thêm dependency, font online, dịch vụ ngoài, logo/quốc huy giả lập hoặc dữ liệu nghiệp vụ mẫu vào ứng dụng.

## Kiểm tra tự động

- TypeScript `tsc --noEmit`: đạt.
- ESLint các component thay đổi: không có lỗi; còn cảnh báo complexity sẵn có của OverviewTab.
- Build Vite production ra thư mục kiểm tra riêng trong `target/`: đạt. Có cảnh báo chunk lớn/hiệu quả dynamic import đã có, không phải lỗi build.
- Bộ test GIS + roster trước thay đổi: **185/187** đạt.
- Sau thay đổi và bổ sung 3 test: **188/190** đạt, không có lỗi mới. Hai lỗi nền vẫn là:
  - `app/gis/services/operationalLoading.spec.ts`: ánh xạ hồ sơ.
  - `app/gis/services/overviewDemographics.spec.ts`: fixture thống kê nhân khẩu.
- Không chỉnh các service/công thức này chỉ để làm xanh test trong một phase giao diện.

## Kiểm tra Chrome

Fixture tại `target/` dùng component và CSS thật, bao gồm Bootstrap + Tailwind để phát hiện xung đột cascade. Dữ liệu thống kê/tài khoản trong fixture là dữ liệu kiểm thử, không phải dữ liệu dân cư thực tế.

- 375, 768, 1024, 1440 px, mỗi kích thước kiểm tra light và dark: đạt, không tràn ngang header/toàn trang.
- Tìm kiếm dạng thu gọn, callback nhập tìm kiếm/refresh và focus input: đạt.
- Menu di động và trang đăng nhập ở 375 px, light/dark: đạt.
- Các cặp token chữ chính/phụ, primary và sidebar được kiểm tra tương phản; đồng thời đo chữ/nền **render thực tế** của menu đang chọn để bắt lỗi ghi đè Bootstrap. Các cặp kiểm tra đạt tối thiểu 4,5:1; đây không phải chứng nhận WCAG cho toàn bộ ứng dụng.
- Bản đồ với 79.109 công trình, cả light/dark: chọn nhà, sửa/lưu thuộc tính qua API adapter kiểm thử, giữ nút vẽ, bật/tắt Three.js và khôi phục native MapLibre đều đạt; chỉ một GeoJSON và một canvas, không ghi nhận lỗi render.
- API adapter chỉ dùng trong fixture; không ghi dữ liệu thử vào database thật.

Ảnh chụp và log được lưu trong `target/administration-*.png`, `target/design-*.log` (artifact kiểm thử, không phải route ứng dụng). Kiểm tra này không thay thế UAT của cán bộ trên các tài khoản/phạm vi thật hoặc đo hiệu năng GPU thực tế.

## Rà soát taste-skill (chế độ app screen)

Chạy đúng quy trình của skill `design-taste-frontend` cho màn hình nghiệp vụ: `lint.mjs --app` trên mã nguồn, `inspect.mjs --app` trên fixture component thật ở 1440/768/390 px, chấm điểm theo `references/critique.md`. Artifact: `target/taste-before/`, `target/taste-after/` (kèm `report.json`).

### Trước Review

- Lint mã nguồn: **21 FAIL / 65 WARN**.
- Inspector: FAIL `icon-chips` (8 icon nằm trong ô nền màu, 4 màu) — "tell" kinh điển của dashboard sinh tự động; WARN `micro-label` (2 nhãn eyebrow chữ hoa) và `tiny-text` (56% chữ dưới 13px). Điểm ROUND 1: 6,4 (bị trần 6,0 do FAIL).

### Các vòng sửa (tối đa 3, dừng khi đồng hồ đo pass)

- **Vòng 1 — chip icon, typography, chrome:** bỏ 2 eyebrow ("TRUNG TÂM ĐIỀU HÀNH", "THỐNG KÊ NHÂN KHẨU"); 4 thẻ KPI bỏ ô icon màu, trả về nhãn + số + icon trơn màu chữ; bỏ `font-mono` khỏi số liệu (dùng `tabular-nums`); viền/nền amber trên thẻ cảnh báo chỉ khi `warningCount > 0`; bỏ bóng card và `transition-all` ở trạng thái nghỉ; nút nhân khẩu/portal/đổi tài khoản về trung tính, mục đang chọn dùng nền thay vì màu đơn; đồng hồ bỏ mono, ngày viết thường; badge ≥ 11px, bỏ nhấp nháy trong chrome; cỡ chữ nhỏ nhất nâng 9px → 11px.
- **Vòng 2 — dọn nốt và emblem:** bỏ nốt `shadow-xs`/`shadow-inner` còn lại; `transition-all` trên biểu đồ đổi thành `transition-[width]`, hover màu đổi `transition-colors`; bóng dropdown tìm kiếm mobile và drawer sidebar chuyển xuống CSS và đánh dấu overlay thật; icon Moon bỏ indigo; emblem header bỏ ô nền xanh, trả về icon trơn; nút icon header (trang chủ, theme, chuông) bỏ nền màu nghỉ, giữ viền + hover. Detector đếm mọi icon-in-box vì Tailwind 4 trả màu `oklch` — nền nghỉ trong suốt là cách sửa trung thực, không phải lách rule.
- **Giữ có chủ đích:** logo brand đơn nhất trong sidebar (nhận diện sản phẩm, không phải chip KPI); hue phân loại biểu đồ (hồng/xanh giới tính, xanh lá/cam độ tuổi) có legend kèm theo; các remap dark mode, focus ring `#2563eb` và vô hiệu hoá animation lặp là pattern chức năng — đánh dấu `taste-skill-ignore` kèm `/* prettier-ignore */` để comment sống qua prettier.

### Sau review

- Lint mã nguồn: **0 FAIL / 0 WARN**.
- Inspector: **0 FAIL / 1 WARN**. Typefaces Roboto 100% (mono đã hết), cỡ chữ dùng mạnh 11–30px, nút chính `#1c4e3a`.
- WARN còn lại được bảo lưu: `tiny-text` 55% dưới 13px — đây là dashboard nghiệp vụ dày đặc; 11–12px chỉ còn ở subline/meta (đơn vị KPI, breadcrumb, tên ấp) đúng như rule cho phép, dữ liệu chính 14px+, số KPI 24–30px, bảng 14px. Nâng tiếp sẽ chật layout quản trị.
- Điểm ROUND 2: ~7,3 — không còn FAIL nên hết trần; chrome phẳng, màu đi trên dữ liệu và CTA; bố cục vẫn là lưới quản trị quy ước (đúng chủ đích ứng dụng nội bộ, không phải landing page).
- Hồi quy sau sửa: `tsc` sạch; eslint không lỗi; vitest GIS + roster **188/190** (đúng 2 lỗi nền đã biết); Header + LoginScreen spec đạt; field-map smoke **PASS** (79.109 công trình, chọn nhà, giữ nút vẽ, bật/tắt Three.js, khôi phục native, không lỗi render).

## Mở rộng đánh giá frontend-design — 01/11/2026

Các số **0 FAIL / 0 WARN** ở trên thuộc nhóm chrome/tổng quan đã rà soát trước đây, không đại diện toàn project.

### Đã chỉnh

- Tab Nhật ký, Sơ đồ địa bàn, Hộ dân, Nhân khẩu, Khu vực, Hồ sơ và Cài đặt: giảm nhãn in hoa, bỏ emoji trang trí trùng icon Lucide, làm phẳng nền chuyển sắc và bỏ bóng tím trên chip lưu trú.
- Giữ màu phân loại hành động, tuyến hẻm, cư trú và nhóm thống kê nhân khẩu. Ngoại lệ ghi ngay tại class/config; không đổi dữ liệu hay điều kiện lọc để làm sạch chỉ số.
- Hướng dẫn bản đồ, OCR, giọng nói: nền đặc, nút rõ hơn; OCR có tên truy cập cho nút đóng. Giữ callback, quyền, xử lý camera/OCR và luồng tìm kiếm.
- Sửa xung đột Bootstrap làm tiêu đề tab/dialog quá lớn bằng selector giới hạn phạm vi trong `index.css`.
- Hộp thoại giọng nói giới hạn chiều cao theo viewport, cuộn phần thân và cho footer xuống hàng trên màn hình nhỏ.

### Kết quả và giới hạn

- Audit tĩnh cùng phạm vi **61 file** (components GIS + index.css + roster.css): **120 FAIL / 457 WARN → 34 FAIL / 435 WARN**. Artifact: `target/taste-full-lint.json`. Đây là cải thiện từng phần, chưa phải toàn project sạch lint thiết kế; các modal quản trị/hồ sơ và một số control bản đồ còn cần rà soát.
- Fixture `.mjs` trước đó chứa `import type` không hợp lệ với JavaScript; đã bỏ import không dùng và kiểm tra bằng `node --check`. Lỗi này không phải lỗi module ứng dụng hoặc bằng chứng lỗi HMR.
- Năm tab `residents`, `households`, `documents`, `logs`, `areas`: **20/20 PASS** tại 1280×800 và 375×812 light/dark; mount, không tràn ngang trang/header, callback refresh và tương phản token/menu chọn đạt. Không suy rộng phép đo token thành tương phản của mọi nhãn dữ liệu.
- Ba modal có fixture riêng `target/administration-modal-smoke.html`: tại 1280×800 light, mount và callback đóng/áp dụng tìm kiếm đạt trước vòng sửa responsive cuối. Camera bị từ chối bằng mock và SpeechRecognition bị tắt trong fixture; không dùng camera thật, dịch vụ giọng nói hoặc ghi dữ liệu thật.
- Sau sửa responsive: ba modal **6/6 PASS tại 375×812 light/dark**, có assertion bounding rectangle của nút đóng/xác nhận, không chỉ gọi `.click()`. Đã xem lại ảnh: footer giọng nói nằm trọn màn hình và nội dung cuộn được. Không kiểm tra nhận diện giọng nói/camera thật hoặc toàn bộ trạng thái OCR trong fixture này.
- Field-map smoke chạy lại light/dark, cả với `&editor`: **PASS**, 79.109 công trình, một GeoJSON/canvas, chọn nhà, giữ control vẽ, khôi phục native và sửa/lưu thuộc tính qua API adapter giả lập (`propertiesEdited: true`), không lỗi render.
- `tsc --noEmit`: đạt. GIS + roster: **188/190**, vẫn đúng hai lỗi dịch vụ nêu trên.
- ESLint phạm vi mở rộng còn **13 lỗi unused-vars có sẵn**: OCR 11, giọng nói 2; đối chiếu bằng lint source từ `git show HEAD:<file>` qua stdin cho cùng kết quả. Không xoá state/logic nghiệp vụ chỉ để làm sạch lint trong đợt UI này.
- Chưa chạy lại inspector tự động cho toàn bộ tab/modal mở rộng. Không dùng điểm ~7,3 của vòng tổng quan trước để chấm toàn project.

## Hoàn tất xử lý 34 mục tồn đọng — 01/11/2026

Phần này cập nhật trạng thái cuối, thay cho kết luận còn 34 FAIL ở vòng phía trên.

### Phạm vi đã đóng

- **61 file GIS/CSS cùng phạm vi ban đầu:** từ 120 FAIL xuống **0 FAIL / 423 WARN**. Xử lý nốt các modal hộ dân/camera/cảnh báo, phân quyền/quản trị, control bản đồ và select.
- **Mở rộng toàn bộ `src/main/webapp/app`: 296 file, 0 FAIL / 460 WARN**, lưu tại `target/taste-project-lint.json`. Không giới hạn quét ở riêng thư mục components nữa.
- Trang chủ bỏ minh hoạ JHipster chiếm phần lớn màn hình điện thoại, bỏ nền chuyển sắc/nhãn trang trí; giữ nội dung, liên kết, kiểm tra tài khoản và điều hướng `/dashboard`/đăng nhập.
- Hai bản `SuperAdminAccessGuard` cùng được sửa trình bày; không gộp/xoá file hoặc đổi nơi import trong một đợt UI.
- Giữ có lý do: màu phân loại cư trú/hẻm, mode xoay, màu danh mục công trình và biểu đồ; nhánh `accentColor` có sẵn của SearchableSelect; scrim trung tính trên ảnh để đọc caption; URL ảnh từ xa cố ý bị từ chối trong test OCR. Ngoại lệ được ghi ngay trong source, không sửa giá trị màu dữ liệu/renderer hoặc test expectation.
- Checkbox quyền hỗ trợ Space/Enter, có role/aria-checked/nhãn. Cùng gọi handler cũ; test mới xác nhận toggle không tự gọi lưu quyền.

### Kiểm tra trực quan và tương tác

- Inspector thật cho **Nhật ký, Hub quản trị, Phân quyền và Guard**, mỗi màn hình ở **1440/768/390 px, light/dark**: **8 báo cáo, không FAIL**, không dùng `--allow`. Artifact: `target/taste-final/<tab>-<theme>/report.json` và ảnh cùng thư mục.
- Fixture bổ sung viewport meta để inspector thực sự đo mobile, không phải ảnh desktop thu nhỏ. Đã xem lại ảnh desktop/tablet/mobile sau sửa.
- Sửa phát hiện từ ảnh/inspector: tiêu đề Bootstrap quá lớn, heading quản trị thiếu tương phản, nền chọn cán bộ bán trong suốt khó đọc, ô icon quyền lặp, chữ dưới 11px, bóng trên button. Rút gọn heading dài nhưng giữ mô tả vai trò, tên quyền và điều kiện cấp quyền.
- Ba màn hình quản trị và bốn modal **hộ dân/cảnh báo/camera/thêm hộ**: **28/28 smoke PASS** ở 1440×900 và 375×812, light/dark; kiểm tra mount, tràn ngang, callback và nút đóng trong viewport. Guard còn kiểm tra callback đăng nhập quản trị. Các tab con đơn vị/tài khoản/whitelist/an ninh của Hub cũng mount PASS ở mobile.
- Trang chủ: PASS ở 375 px chưa đăng nhập và 1440 px đã đăng nhập, nút mở không gian làm việc vẫn điều hướng `/dashboard`.
- Bản đồ chạy lại light/dark với editor: **PASS**, 79.109 công trình; một GeoJSON/canvas, chọn nhà, giữ nút vẽ, sửa/lưu bằng adapter giả lập, khôi phục native; không lỗi render. Không đo/chứng nhận 60 FPS từ smoke dùng software GPU.
- Mọi fixture quản trị chặn ghi API và dùng dữ liệu tổng hợp; camera/speech bị mock, không thao tác hồ sơ thật.

### Hồi quy cuối

- TypeScript: PASS; production build: PASS tại `target/design-final-build-20261101` (cảnh báo chunk lớn/dynamic import và Vite config đã có, không sửa kiến trúc trong đợt UI).
- **Toàn frontend: 363/365 test PASS** trên 65 file; GIS/roster riêng **189/191 PASS**, gồm test bàn phím mới. Hai test lỗi vẫn ở `operationalLoading.spec.ts` và `overviewDemographics.spec.ts`, không sửa service/công thức.
- So sánh ESLint cùng cấu hình/source HEAD với bản đang sửa trên **34 file**: **95 → 91 lỗi nền, không có loại lỗi/tần suất lỗi mới**. Artifact `target/design-eslint-regression.json`. Không coi kết quả này là toàn project sạch ESLint.

### Cảnh báo còn lại và giới hạn kết luận

- Inspector còn WARN về tỷ lệ chữ 11–12px, viền panel mạnh và khoảng cách 41px ở hai khối Hub. Giữ theo mật độ danh sách/mã cấu hình, khả năng phân biệt panel dark và khoảng cách giữa mô tả với nhóm thao tác; không có chữ dưới sàn 11px ở các màn hình inspector này. Không gọi đây là chứng nhận WCAG.
- **460 WARN tĩnh không bị xoá/ẩn**: gồm mono cho mã/ID, bóng overlay, trạng thái đang quét/nghe, màu dữ liệu và cả nợ trình bày cũ như `transition-all`/blur ở phần chưa cải tổ. Đây không phải 460 lỗi chức năng, nhưng cũng không phải khẳng định mọi WARN đều lý tưởng. Đã tách rõ khỏi 0 FAIL để không báo project “hoàn hảo”.
- Kết thúc phạm vi cải thiện và kiểm tra trên; UAT với tài khoản/địa bàn thật, mọi tổ hợp dữ liệu, thiết bị camera/micro và screen reader vẫn cần môi trường kiểm thử nghiệp vụ riêng. Không đổi API, route, dữ liệu, kiểm tra RBAC/địa bàn hay thuật toán renderer.

## Rà soát bằng skill `ui-ux` (evondevKit) — 16/11/2026

Chế độ **soi** (nhánh V của skill), chấm theo hệ của dự án (`MASTER.md`, token `--gis-*`), không theo token của skill. Nguồn: đọc code; chưa chạy `probe.mjs` của skill (cần Playwright, chưa cài) và bộ smoke CDP cũ trong `target/` đã bị dọn khi build, nên phần soi ban đầu dựa trên đọc code; kiểm tra trình duyệt được làm sau bằng harness mới (mục bên dưới).

### Đã sửa (20 dòng của bảng soi)

- **Hỏng:** vùng bấm dưới 24px (nút X chip lọc, xoá tìm kiếm, đóng modal; thêm utility `.gis-hit-target`); nút chỉ có icon thiếu tên truy cập; `div` bấm được không dùng được bằng bàn phím (card hộ, dòng cảnh báo, ô hộ ở Tổng quan, bộ chọn hộ, ảnh hiện trường); lỗi tải không có lối đi tiếp (thêm nút "Thử lại" ở Cơ sở, Văn bản, Đối tượng, danh mục hành chính, hub quản trị, phân quyền); class `dark` còn dính khi rời dashboard sang `/roster`.
- **Lệch hệ:** chữ dưới 11px ở mã nguồn (nâng lên 11px, câu báo lỗi 12px; vùng đã được vá bằng CSS đổi đúng sang 12px rồi gỡ luật vá); nút chính và màu viết cứng đổi sang `var(--gis-*)` có fallback; panel bản đồ `MapLibreAreaMap.css` theo token nên có dark mode; checkbox/radio/slider lấy `accent-color` primary (class `text-*` trên checkbox trước đây không có tác dụng); `.gis-control` cho ô ngày; nút chọn tệp của roster; mẫu báo lỗi form (`useFormCheck`: tóm tắt tiếng Việt được focus, `aria-invalid`, `aria-describedby`) cho 9 form đang dựa vào bong bóng trình duyệt, cùng focus cảnh báo ở 3 form đối tượng/cơ sở; dòng "Đang tải…" ở 3 tab và route; một scrim modal `.gis-modal-scrim` không blur; bỏ blur trên panel trình soạn 3D; bo góc nút nhỏ; `transition-all` → `transition-colors`; bỏ bóng card nghỉ và pulse "Chưa lưu"; bảng dưới 640px xếp thẻ (`shared/stack-table.css`); tiêu đề Nhật ký về cỡ tiêu đề trang.
- **Shell JHipster / Gu:** navbar nền `#122e35` (như sidebar), loading bar vàng `#d4af37`; thanh cuộn mảnh theo token (`:where()` để không đè chỗ cố ý ẩn); class chết ở Sidebar thay bằng token đúng màu đang render.

### Báo nhầm đã loại khi sửa

- Kích thước control header (36px) và nút trong ô tìm kiếm header: `index.css` đã ép lên 40/44px và 26×30px — không đổi.
- `bg-blue-600` trên nút và `rounded-lg/xl/2xl` đã được remap toàn cục sang primary / 6px; các chip trạng thái, chấm, badge màu phân loại giữ nguyên.

### Kiểm tra tự động

- `tsc --noEmit`: PASS. Vitest toàn frontend: **561/561 PASS** (103 file; thêm 4 test: `useFormCheck`, bàn phím của bộ chọn hộ, Thử lại ở Cơ sở và danh mục hành chính).
- ESLint trên 40 file đã đổi, so với HEAD cùng cấu hình: 0 lỗi trước và sau, không thêm loại cảnh báo.
- Prettier: sạch trên mọi file đã đổi.
- Taste-lint `--app` toàn `src/main/webapp/app`: **212 → 174** phát hiện (`transition-all` 23→0, `glass` 11→0, `shadow` 65→62); 2 FAIL `purple` là màu dữ liệu đã có trước (`buildingTheme.ts`, `linkQuality.ts`), không thuộc đợt này.
- `vite build` production: PASS (cảnh báo chunk lớn / dynamic import đã có).

### Kiểm tra trên Chrome bằng harness CDP mới

Harness dựng lại trong `target/ui-harness/` (không commit, `/target/` đã ignore): `serve.mjs` chạy Vite bằng chính `vite.config.ts` và phục vụ fixture ở `/ui-harness/`; `main.tsx` render component thật trong shell GIS thật (Sidebar + Header) với Bootstrap + Tailwind + token; `shoot.mjs` điều khiển Chrome headless qua CDP bằng `WebSocket` sẵn có của Node, trả mọi `/api/*` bằng dữ liệu tổng hợp ngay ở tầng mạng (không gọi server thật), chụp và đo. Không thêm dependency.

- 13 cảnh (Tổng quan, Sơ đồ địa bàn, lọc, Nhật ký, modal ghi nhật ký, Cài đặt, Cơ sở, Cơ sở lỗi tải, form thêm hộ, nhóm quyền, bộ chọn hộ, danh mục lỗi tải, navbar JHipster) × 375/768/1024/1440 px × sáng/tối = **104 ảnh, 0 tràn ngang, 0 chỗ bấm dưới 24px, 0 chữ dưới 11px, 0 lỗi console**. Báo cáo `target/ui-harness/report.json`, ảnh `shots/`, xem nhanh `gallery.html`.
- Form thêm hộ bấm lưu khi trống: tóm tắt 6 trường bắt buộc nhận focus (đo `document.activeElement`).
- Lỗi phát hiện nhờ harness và đã sửa: Nhật ký tràn 84px ở 375px (hai ô lọc cùng hàng → cho xuống dòng); nút "Xóa tất cả bộ lọc" cao 21px; checkbox Cài đặt bị bóp còn 13px; logo sidebar dạng dải (768–1279px) bị ép còn 15px và icon "Về trang chủ" bị cắt nửa (Bootstrap `.px-3 { padding: 1rem !important }` trùng tên class Tailwind); đầu modal thêm hộ xanh dương sáng → primary. Hai lỗi do chính đợt này gây ra cũng bắt được và đã sửa: `useFormCheck` dùng `checkValidity()` làm bộ chọn ấp tự mở và cướp focus (đổi sang `validity.valid`), và `.gis-hit-target` (CSS ngoài layer) đè `absolute` của Tailwind làm lệch nút xoá ô tìm kiếm (chuyển vào `@layer base`).

### Ghi nhận, chưa sửa

- **Trùng tên utility Bootstrap/Tailwind:** các utility spacing của Bootstrap có `!important` (`p-*`, `px-*`, `m-*`, `gap-*`…) thắng Tailwind cùng tên trên toàn app (vd. `px-3` ra 16px thay vì 12px, `p-5` ra 48px). Bố cục hiện tại đã được chỉnh trên nền đó; sửa toàn cục cần một đợt riêng có so ảnh trước/sau.
- Chưa chạy smoke bản đồ MapLibre/Three.js (chọn nhà, vẽ, bật/tắt hiệu ứng) và chưa xem panel bản đồ (giờ theo dark mode) trên bản đồ thật — harness hiện không dựng bản đồ để tránh dùng dữ liệu công trình thật.

## Đợt cải thiện UI/UX 11/2026 — nghiệm thu một lần

Thực hiện đủ 5 giai đoạn của kế hoạch rút từ đánh giá Playwright độc lập (quy ước mới ghi tại MASTER.md, mục "Đợt cải thiện 11/2026"). Nghiệm thu một lần sau khi làm xong, trên hai nguồn:

- **Dữ liệu giả, cùng kịch bản cho bản cũ (HEAD trước đợt, git worktree) và bản mới**: 19 route × 1440/820/390 px = 57 lượt mỗi bản.
- **Backend thật trong container** (Spring Boot dev + PostGIS 18 + Keycloak 26.7.4, DB mới: 51 ấp, 0 hộ), đăng nhập form Keycloak bằng `cskv_thanh` (sub-admin, giao 1 ấp) và `admin` (superadmin): 114 lượt bằng `tools/e2e/ui-audit.cjs`. So với lượt đo cùng môi trường trước đợt.

| Chỉ số                                                 | Trước                                  | Sau                             | Chỉ tiêu          | Đạt                                             |
| ------------------------------------------------------ | -------------------------------------- | ------------------------------- | ----------------- | ----------------------------------------------- |
| Chữ < 12px (giả / thật)                                | 12,7% / 11,7%                          | 0,5% / 0,3%                     | ≤ 3%              | Đạt                                             |
| Điều khiển < 44px, mobile (giả / thật)                 | 56% / 54%                              | 13% / 23%                       | ≤ 10%             | Chưa (còn `/roster` độc lập, bản đồ)            |
| Tràn ngang toàn trang                                  | 0                                      | 0                               | 0                 | Đạt                                             |
| Lỗi JS / lỗi API (backend thật)                        | 0 / 0                                  | 0 / 0                           | 0                 | Đạt                                             |
| Điều khiển trên header (tối đa)                        | 10                                     | 7                               | ≤ 6               | Gần đạt (ô tìm kiếm + nút giọng nói tính riêng) |
| Dòng đầu danh sách hộ, desktop / tablet / mobile (giả) | 484 / 554 / 535 px                     | 385 / 436 / 470 px              | ≤ 260 / – / ≤ 340 | Chưa                                            |
| Menu thiếu quyền chuyển hướng ngầm (`cskv_thanh`)      | 3 menu, đích khác nhau theo kích thước | Có thông báo, luôn về Tổng quan | Không chuyển ngầm | Đạt                                             |
| Font online (Google Fonts)                             | Lato + Inter                           | Không                           | Không             | Đạt                                             |

Kiểm tra tự động: `tsc --noEmit` sạch; Vitest **579/579** (trước đợt cũng 579/579; 3 test cập nhật theo hành vi mới, thêm kiểm tra ẩn hướng dẫn và trang thiếu quyền); ESLint trên file đã đổi 0 lỗi, cảnh báo 15 → 13; `vite build` đạt, không còn tham chiếu `fonts.googleapis`.

Lỗi tìm thấy khi nghiệm thu và đã sửa trong đợt: bảng rỗng giữ chiều cao 177px đẩy thông báo "Chưa có hộ…" xuống dưới thanh điều hướng đáy (ẩn bảng khi `tbody:empty`); dải hướng dẫn trên điện thoại cao 3 dòng (gộp còn 1 dòng); tab Hộ dân/Nhân khẩu trùng sidebar khi nhúng trong dashboard.

Chưa đạt / chưa đo, để đợt sau: dòng dữ liệu đầu còn cao hơn chỉ tiêu (còn bộ chọn ấp, dải hướng dẫn, dòng tóm tắt, khung bộ lọc 2 hàng trước bảng); `/roster` độc lập chưa áp kích thước điều khiển mới (ngoài `#__page-root`); checkbox lớp/ô nhập trong panel bản đồ vẫn < 24px; tỷ lệ bản đồ chiếm màn hình mobile, số lần Tab tới nội dung và chế độ tối chưa đo lại; danh sách có dữ liệu thật chỉ đo được trên máy local (`tools/e2e/ui-audit.cjs`).

## Khung trang chung — 02/12/2026

Thiết kế: `docs/superpowers/specs/2026-12-02-chuan-hoa-khung-giao-dien-design.md`; kế hoạch: `docs/superpowers/plans/2026-12-02-chuan-hoa-khung-giao-dien.md`; quy ước mới ở MASTER.md, mục "Khung trang chung (12/2026)".

### Đo trên app local (backend + DB thật, `tools/e2e/ui-audit.cjs`)

Hai tài khoản: `admin` (Super Admin, xem tất cả ấp) và `uitest_cav` (công an viên thử, giao ấp Trung Chánh 2, tạo qua `/api/rbac/users`, đã xoá sau khi đo, còn 0 tài khoản `uitest_`). Baseline là lượt đo 01/12/2026 bằng `admin` (bản sao ở `.superpowers/baseline-20261201/`, không commit vì chứa tên cán bộ).

Vị trí dòng dữ liệu đầu tiên (`firstDataY`, px), trước → sau:

| Màn                | Máy tính 1440 (admin) | Điện thoại 390 (admin) | Máy tính (CAV)         | Điện thoại (CAV) |
| ------------------ | --------------------- | ---------------------- | ---------------------- | ---------------- |
| Hộ dân             | 401 → 346             | 472 → 327              | 399                    | 414              |
| Nhân khẩu          | 427 → 346             | 587 → 371              | 386                    | 410              |
| Đối tượng          | 536 → 384             | 672 → 417              | — (CAV không có quyền) | —                |
| Cơ sở KD           | 544 → 383             | 579 → 341              | 351                    | 291              |
| Nhà trọ            | (chưa đo) → 412       | (chưa đo) → 416        | 380                    | 366              |
| Trung tâm quản trị | 602 → 383             | 735 → 457              | —                      | —                |

- Tràn ngang toàn trang: **0** trên 120 lượt sáng + 120 lượt tối (2 tài khoản × 20 màn × 3 cỡ) và lượt đo lại sau sửa.
- Lỗi JS/API: **0**. Một lượt tối của CAV ghi 10 lỗi 500 tài nguyên không phải `/api`, liên tiếp đúng lúc file RosterPage đang được sửa (Vite trả 500 khi file lỗi cú pháp); đo lại 30 màn tối của CAV: 0 lỗi.
- Chỉ tiêu cũ ≤ 260 / ≤ 340 px được đặt trước khi người dùng chọn thêm hàng ô số liệu (~70 px). Điện thoại đạt ở Hộ dân/Cơ sở với admin và Cơ sở với CAV; máy tính còn trên 260 ở mọi màn. Không ép thêm bằng cách ẩn chức năng.
- Phát hiện khi đo bằng CAV và đã sửa trong đợt: dải phạm vi địa bàn lặp tên ấp đã có ở tiêu đề (ẩn trên màn dùng khung chung, giữ ở Tổng quan và bản đồ); nút "Hiện bản đồ vị trí" chiếm một hàng riêng (đưa lên cùng hàng tab con). Hộ dân của CAV trên máy tính 492 → 399.

### Kiểm tra tự động

- `tsc --noEmit`: sạch. Vitest toàn frontend: **628/628** (baseline đầu đợt 592/592; thêm 36 test). `FieldHouseMap.spec.tsx` › "names a business on its building label" fail 1 lần rồi pass 3/3 lần chạy lại; file không bị sửa trong đợt, ghi nhận là test chập chờn có sẵn.
- ESLint trên file frontend đã đổi: 0 lỗi; 3 cảnh báo có sẵn (độ phức tạp `AuthenticatedDashboard`, `RosterWorkspace`; `new Date()` khi render ở Nhật ký).
- `vite build`: đạt.
- Backend `Roster*, Facility*, Subject*, Boarding*` với `RUN_POSTGIS_PATROL_TESTS=true`: 359 chạy, 0 lỗi (45 bỏ qua theo cờ môi trường khác). `RosterSummaryPostgisTest` 4/4 trên DB local: số trên mỗi ô bằng `total` của danh sách khi bấm ô đó, phạm vi một ấp.

### Giới hạn

- Chưa kiểm tra screen reader, bàn phím toàn trình và thiết bị cảm ứng thật; chưa đo hiệu năng tải (việc 3).
- Ô "Chưa thăm 30 ngày" hiện bằng tổng số hộ vì nhật ký thăm hộ mới có từ 11/2026; ô để màu trung tính.
- Bên trong các màn quản trị vẫn dùng thẻ Tailwind riêng; chỉ phần đầu trang được chuẩn hoá.

## Biến động địa bàn và tải trang — 02/12/2026

### Tải trang (việc 3)

Đo trên bản build production (`tools/perf/startup-size.mjs`, `tools/perf/route-size.mjs`), gzip:

|                     | Trước                       | Sau                                |
| ------------------- | --------------------------- | ---------------------------------- |
| JS tải lúc mở app   | 825 KB (có MapLibre 284 KB) | **303 KB** (không có chunk bản đồ) |
| JS để vào dashboard | 814 KB                      | **741 KB** (đã gồm khối Biến động) |

Nguyên nhân: `entities/routes.tsx` import tĩnh RosterPage (kéo theo bản đồ roster và MapLibre) và nhóm `vendor` gom mọi thư viện vào chunk khởi động. GeoJSON công trình (47,9 MB, 8,2 MB khi nén) giữ nguyên; prod đã cache `/content/**`. Kiểm trên bản build production do backend :8080 phục vụ (Chrome headless, phần mềm WebGL), đăng nhập admin:

- Tổng quan không tải chunk MapLibre hay Three.js. Trước đó `App.tsx` import tĩnh `BaDiem3DMapEditor` (chỉ dành cho Super Admin) nên mọi lần đăng nhập đều tải `vendor-three`; nay trình soạn tải lười. JS để vào dashboard: 742 → **548 KB** gzip (`node tools/perf/route-size.mjs target/classes/static App --forbid vendor-three,vendor-maplibre` thoát 0).
- Tab `bando-3d` không có trong cấu hình menu hiện tại nên không mở được bằng giao diện (cả trước khi sửa); đã nạp trực tiếp chunk `BaDiem3DMapEditor-*.js` trong trình duyệt: trả về component, tự kéo `vendor-three`.
- Bản đồ 3D: có canvas MapLibre, worker `maplibre-gl-worker` 200, `badiem-houses.geojson` 200, không lỗi console.
- Bản đồ trong Hộ dân (chọn Ấp Trung Chánh 2, "Hiện bản đồ vị trí"): có canvas, `/api/roster/map` 200, worker 200, không lỗi.
- "Bản đồ số hóa khu vực" là sơ đồ dạng thẻ, không dùng MapLibre; `advanced-map` (MapLibreAreaMap) là menu ẩn, người dùng không mở được.

### Biến động địa bàn (việc 2)

- Backend: `RosterMovementTest` 4/4; `RosterMovementPostgisTest` 3/3 trên DB local (số mỗi kỳ = tổng danh sách của kỳ đó với WEEK và MONTH, ở kỳ đầu và kỳ cuối; một người thêm hai lần trong ngày chỉ đếm một; sự kiện thiếu `resident_id` bị bỏ qua). Roster backend: 366 test, 0 lỗi.
- Frontend: Vitest toàn bộ 640/640; `tsc` sạch; ESLint file đổi 0 lỗi; `vite build` đạt.
- `ui-audit.cjs` `AUDIT_PAGES=overview,households` với `admin` và `uitest_cav` (CAV thử, Ấp Trung Chánh 2; đã xoá, còn 0 tài khoản `uitest_`), sáng và tối, 1440/820/390: 24 lượt, 0 tràn ngang, 0 lỗi JS/API. Ảnh riêng của khối (CAV, máy tính sáng và điện thoại tối) xác nhận chú thích "Phạm vi: Ấp Trung Chánh 2", danh sách mở được và báo trống đúng.
- Màn Hộ dân trên điện thoại đếm 1 đoạn chữ cỡ 0px: là nhãn ô tìm kiếm ẩn khỏi mắt (vẫn đọc được bằng trình đọc màn hình) từ đợt khung trang, không phải lỗi mới.

## Chuẩn hoá Dashboard VNPT iCivic Sáng + Xanh Hành chính (C1) — 04/12/2026

Thiết kế: `docs/superpowers/specs/2026-12-03-chuan-hoa-dashboard-icivic-design.md`; kế hoạch: `docs/superpowers/plans/2026-12-03-chuan-hoa-dashboard-icivic.md`; quy ước token và vỏ ứng dụng cập nhật tại `design-system/municipal-administration/MASTER.md`. Triển khai trên nhánh `feature/ui-icivic-c1` (worktree tách biệt, không sửa backend Java, API, DB schema, GeoJSON `badiem-houses.geojson`, `gis/three/*`, hay `KeycloakAdminClient.java`, không thêm dependency/font online).

### Phạm vi đã hoàn tất (Tasks 1–9)

- **Cách ly Bootstrap (C1) & Token sáng/xanh hành chính:** `syncShellClass` (`app.tsx`) bật/tắt `body.jhipster-shell` tức thì theo route (`false` trên `/dashboard` & `/gis-dashboard`, `true` trên `/`, `/admin/*`, `/entities/*`, `/roster`); `app.scss` giới hạn toàn bộ rule Bootstrap/Bootswatch bên trong `body.jhipster-shell`; token `--gis-*` cập nhật nền `#f4f7f6` / bề mặt `#ffffff` / viền `#dce3e6` / sidebar sáng `#ffffff` / nhấn `#1c4e3a` (Dark `#0b1520` / `#111f2c` / `#2c4050`).
- **Hệ Overlay & ActionMenu tự khép kín `.ui-*` (0 Tailwind):** `overlayStack.ts`, `ResponsiveDialog` (`z-60`, tự chuyển BottomSheet `< 640px`, header/footer dính đáy), `DetailDrawer` (`z-55`, hỗ trợ `mode="modal"` và `mode="non-modal"` + `portalContainer` cho chế độ toàn màn hình bản đồ), `ActionMenu` (`z-50`), và `.ui-kbd`.
- **Vỏ AppShell, Header & Sidebar:** Sidebar sáng ẩn/hiện trên Desktop (lưu `localStorage['gis.sidebar.open']`, bỏ rail icon 72px và thẻ cán bộ ở đỉnh để đủ 15 mục trong 900px); Header giữ đồng hồ thời gian thực + ngày/thứ (`≥ 1024px` giờ, `≥ 1280px` ngày), nút `?` Cẩm nang hiển thị trên cả mobile `390px`, nút Tài khoản popover góc phải; thanh đáy Mobile 5 mục đều (`Tổng quan`, `Hộ dân`, `Bản đồ 3D`/`Sơ đồ`, `Nhân khẩu`, `Menu`).
- **Hợp nhất Modal/Drawer & Quyết định 3A:** 9 modal/drawer (`FeatureGuideModal` với `<kbd class="ui-kbd">Esc</kbd>`, `VoiceSearchModal`, `WarningDetailModal`, `HouseholdDetailModal`, `AddHouseholdModal`, `RenewDocumentDialog`, `DocumentHistoryDialog`, `MapCapturePreview` chỉ còn 1 nút `Chia sẻ`, `EntryDialog`) chuyển sang `ResponsiveDialog`/`DetailDrawer`. Non-`superadmin` ẩn hoàn toàn tab `"Cảnh báo an ninh & Database"` và không gọi `/api/security-alerts`.
- **Tổng quan VNPT iCivic 3 tầng + Mobile 3×2 + Dữ liệu thật 1A:** Bỏ 3 dải chồng trên đầu Tổng quan; 4 KPI phẳng đồng bộ số đếm với Chuông & Giấy tờ (tái dùng cache `documents`); lưới lối tắt 3×2 trên Mobile lọc theo `canNavigate`; 3 khối phân tích (`Cần chú ý`, `Biến động địa bàn`, `Cơ cấu nhân khẩu`); 2 khối vận hành (`Hộ dân nổi bật` thay lưới `"• Số"`, `Hoạt động địa bàn gần đây` 5 dòng nhật ký gần nhất cô lập lỗi + nút `Thử lại` cục bộ, lọc sạch raw UUID).
- **Hồ sơ, Quản trị, Cài đặt & Trang chủ (`/`):** `Hộ dân` & `Nhân khẩu` giữ split-pane Desktop (Quyết định 2A), gộp 9 → 4 cột rộng trên Tablet `820px`, mobile BottomSheet `Bộ lọc`, cuộn tự nhiên 1 tầng `< 1024px` hết che nút `Trang sau`, chuyển `+ Thêm nhân khẩu` lên `PageHeader`, định dạng số `vi-VN`, bỏ dấu `·` treo; 4 màn bảng (`Đối tượng`, `Cơ sở KD`, `Nhà trọ` rút đúng 4 `StatTiles`, `Văn bản hướng dẫn`) mở chi tiết bằng `DetailDrawer`; `Giấy tờ & ANTT` có 4 `StatTiles`, hộp thoại xác nhận `Đôn đốc`, ngày giờ `Asia/Ho_Chi_Minh` & nhãn cán bộ gọn; `Nhật ký` ẩn raw UUID vào chi tiết kỹ thuật; `SELF_FETCHING_TABS` chặn dải `"Đang tải dữ liệu địa bàn…"` bị kẹt; `Cài đặt` hiện đúng địa bàn thực tế, ẩn ô `Đơn vị` trống và bỏ 2 control disabled giả; `Phân quyền CAV` giới hạn danh sách ấp theo `assignedHamlets` của `sub-admin`; Trang chủ `/` đồng bộ xanh hành chính `#1c4e3a` dưới `body.jhipster-shell`.
- **Bản đồ 3D & Không gian:** Bảo toàn 100% MapLibre + Three.js, giới hạn 20 tầng/70 m, tile offline và basemap online opt-in; gộp `.field-three-banner` vào `Layer & bộ lọc`, giữ bộ chọn `Phạm vi ấp` cho cấp xã; thanh công cụ `< 1280px` gọn còn 4 nút chính + `Công cụ` (`ActionMenu`), `Layer & bộ lọc` đóng mặc định `< 1280px` và hết cắt chú giải ở `900px`; sửa đè `.roster-map-tools` với la bàn MapLibre trên `390px`; sửa tràn/cắt chip lọc `Sơ đồ khu vực` và bỏ dấu `—` treo ở `Khu vực & Tuyến`.

### Kiểm tra tự động (sau vòng sửa lỗi cuối)

- `tsc --noEmit`: **0 lỗi** (`exit 0`).
- **Vitest toàn frontend** (`vitest.cmd run` qua cấu hình fs-allow worktree): **117/117 file, 738/738 test đạt** (baseline trước đợt 640/640; thêm **+98 test mới**).
- **ESLint trên toàn bộ 89 file TS/TSX thay đổi của nhánh:** **0 lỗi** (14 cảnh báo `complexity` có sẵn trên các component lớn).
- **Prettier trên toàn bộ file thay đổi:** **100% đạt**.
- **Production build (`vite build`) & hiệu năng tải chunk:**
  - `node tools/perf/startup-size.mjs target/classes/static`: **exit 0** — `startup JS: 968 KB raw, 303 KB gzip, 6 files` (không tăng so với baseline 303 KB gzip).
  - `node tools/perf/route-size.mjs target/classes/static App --forbid vendor-three,vendor-maplibre`: **exit 0** — `App: 9 files (6 at startup), 557 KB gzip total` (không kéo `vendor-three` hay `vendor-maplibre` vào chunk khởi động/dashboard).

### Kiểm tra trình duyệt thực tế (app local + backend/Keycloak thật, tài khoản `cskv_thanh`)

Kiểm tra trực tiếp trên Vite dev server nhánh `feature/ui-icivic-c1` (`http://localhost:9010`, Keycloak `http://localhost:9080`) ở 3 kích thước **Desktop `1440×900`**, **Tablet `820×1180`**, **Mobile `390×844`** — cả **Sáng** và **Tối**:

| Hạng mục nghiệm thu                                                                                        | Kết quả đo thực tế                                                                                                                                                                                            | Trạng thái |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Tràn ngang toàn trang (`1440 / 820 / 390`, Sáng & Tối)                                                     | `0` (`scrollWidth === innerWidth` trên mọi màn kiểm tra)                                                                                                                                                      | Đạt        |
| Lỗi console JS / lỗi API ở trạng thái ổn định                                                              | `0` lỗi JS / `0` lỗi API                                                                                                                                                                                      | Đạt        |
| Cách ly Bootstrap & hồi quy JHipster (`/`, `/roster`, `/admin/health` ↔ `/dashboard`)                      | `jhipster-shell` bật đúng trên `/`, `/roster`, `/admin/health` và tắt trên `/dashboard`; nút CTA trắng trên nền `#1c4e3a` rõ tương phản                                                                       | Đạt        |
| Header Desktop (`1440×900`): đồng hồ ngày/giờ, ẩn/hiện Sidebar, popover Tài khoản, `Esc` Cẩm nang, Bell 3A | Đồng hồ + ngày rõ, toggle Sidebar 240px mượt, `<kbd class="ui-kbd">Esc</kbd>` rõ, Bell ẩn hoàn toàn tab an ninh/DB (`securityTabCount = 0`) và đồng bộ số `1` với KPI #4 & Giấy tờ                            | Đạt        |
| Phân trang Mobile (`390×844`) không bị bottom nav (`y=789`) che                                            | `Nhân khẩu` `Trang sau` đáy `763,0px < 789px`; `Hộ dân` `Trang sau` đáy `763,5px < 789px`                                                                                                                     | Đạt        |
| Footer modal dài trên Mobile (`390×844`) & đóng `Esc`                                                      | `Vào sổ văn bản`, `+ Thêm nhân khẩu`, `Bộ lọc` BottomSheet đều có nút `Hủy`/`Lưu`/`Áp dụng` đáy `832px <= 844px`, đóng sạch bằng `Esc`                                                                        | Đạt        |
| Tablet `820×1180`: `Nhân khẩu` 4 cột & `Sơ đồ khu vực` 3 nút chế độ                                        | `Nhân khẩu` 4 cột rộng + 30 `.roster-tablet-meta`, `tableRight = 781 <= 820`; cả 3 nút chế độ `Sơ đồ khu vực` nằm trọn trong khung không cắt chữ                                                              | Đạt        |
| Bản đồ 3D (`field-3d-map`): tỷ lệ canvas, `Công cụ`, Three.js, `Chia sẻ` PNG                               | Tablet `820×1180`: **79,5%** (`938/1180px`, ≥ 72%); Mobile `390×844`: **70,5%** (`595/844px`, ≥ 70%, sát đáy `1px`), `Công cụ` nằm gọn `x=189..379`; Three.js bật/tắt mượt; Chụp PNG còn đúng 1 nút `Chia sẻ` | Đạt        |
| `RosterMapPane` trên Mobile `390×844`                                                                      | `.roster-map-tools` (`x=18..152`) tách hẳn `.maplibregl-ctrl-top-right` (`x=330..369`), 0 chồng lấn                                                                                                           | Đạt        |
| Sửa lỗi nghiệp vụ: `Cài đặt`, `Phân quyền CAV`, `Tổng quan` logs, `Giấy tờ` lịch sử                        | `Cài đặt` hiện đúng `Ấp Trung Chánh 2`, ẩn `Đơn vị` trống; `Phân quyền CAV` chỉ hiện `1` ấp; `Tổng quan` & `Nhật ký` có `0` raw UUID; `Lịch sử` hiển thị `DD/MM/YYYY HH:mm` & `Cán bộ (mã …)`                 | Đạt        |

_Lưu ý phát hiện & đã sửa ngay trong vòng kiểm tra trình duyệt (commit `9fd3dbb`):_ lượt đo đầu trên Mobile `390×844` ghi nhận canvas Bản đồ 3D mới đạt 56,99% do trùng `padding-bottom: 54px` trong `FieldHouseMap.css` + `TerritoryScopeBar` + tiêu đề `.field-header-brand` lặp `h1`, raw `custom-<uuid>` trong log lưu công trình 3D trên Tổng quan, và cắt nhẹ nhãn `"Tổng quan"` trên thanh đáy Mobile / nút chế độ thứ 3 `Sơ đồ khu vực` ở `820px` — toàn bộ đã khắc phục và đo lại đạt 4/4 như bảng trên.

### Giới hạn còn lại

- Kiểm tra trực tiếp thực hiện trên tài khoản `cskv_thanh` (`sub-admin`, 1 ấp); vai trò `admin`/`superadmin` cấp xã (bộ chọn `Phạm vi ấp`, `Trung tâm quản trị` đầy đủ) được kiểm chứng bằng bộ test tự động (`FieldHouseMap.spec.tsx`, `SuperAdminHubTab.spec.tsx`, `WarningDetailModal.spec.tsx`, `SubAdminDelegationTab.spec.tsx`) nhưng chưa UAT trực tiếp bằng phiên đăng nhập `superadmin` trong đợt này.
- Chưa đo với screen reader (NVDA/VoiceOver) và cảm ứng vật lý trên thiết bị di động thật.

## 2026-12-10 · Bản đồ 3D: chiều cao thật (Việc 1)

Kết quả kiểm tra thực tế:

- `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`: 87 file, 494/494 pass.
- `npx vitest run --root . scripts/open-buildings`: 4 file, 20/20 pass (vitest root là `src/main/webapp`, nên cần `--root .`).
- `npx tsc --noEmit`: exit 0.
- `./mvnw -ntp test -Dtest=GisFieldBuildingResourceTest`: 21 test, 0 lỗi, BUILD SUCCESS.
- Kiểm tra trình duyệt (local, `cskv_thanh`, trình duyệt trong app, 1280×800): chủ đề "Nguồn chiều cao" hiện chú giải Cán bộ đã xác minh / Ước tính vệ tinh / Chưa có số liệu, phần lớn nhà TC2 màu xanh dương. Công trình `badiem-04986e9b867c51c9d551ce60` (DB đang là 6,4 m tổng hợp) hiện 8,5 m · 2 tầng "Ước tính từ vệ tinh (Google, 2023)". "Xác nhận số tầng" = 3 cho "10,5 m · 3 tầng · Cán bộ đã xác minh", giữ nguyên sau khi tải lại (API trả `heightSource` manual, `estimated` false, `levels` 3, `floorHeight` 3,5). Bật/tắt Three.js ổn, không có lỗi console. Chưa bấm lại trong trình duyệt: chụp PNG, toàn màn hình, vẽ/di chuyển (đã có test `FieldHouseMap`).

Phát hiện và trạng thái sau đợt sửa cuối (review toàn nhánh):

- Đã sửa: chữ dòng trạng thái Three.js ("nhấp nhô 1–5 tầng") và chữ trong hướng dẫn tính năng.
- Đã sửa: tiêu đề công trình bị che dựa vào `accessReason` chứ không vào `householdIds` (API trả danh sách rỗng): `linked-household-outside-scope` → "Khối nhà có hộ liên kết", `outside-territory` → "Khối nhà ngoài phạm vi quản lý".
- Đã sửa: `mergeSavedHouse` — bản ghi do người nhập (estimated false, `heightSource` manual hoặc `appearanceSource` manual) lấy `heightSource`/`heightConfidence`/`levels` chỉ từ bản ghi lưu (thiếu thì bỏ; `levels` lấy `floors` nếu có), nên không còn gửi lại `heightSource` manual kèm estimated true sau khi bỏ xác nhận trong trình sửa, và chiều cao cán bộ nhập không còn mang nhãn Google. Bảng thông tin coi chiều cao `estimated` false không có nguồn là "Cán bộ đã xác minh". API che dữ liệu nay giữ `heightSource` và `levels` (chiều cao vốn đã lộ).
- Đã sửa: ghi công "Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)" trên nguồn `houses` và `house-points`, hiện trong AttributionControl của bản đồ.
- Đã thêm: "Xác nhận số tầng" ghi "Đã xác nhận: N tầng" khi số đã xác nhận ≥ 7 (không có nút nhanh để tô).
- Còn mở: `RosterMapService.APPEARANCE_KEYS` thiếu `heightSource`.
- Cảnh báo độ phức tạp của `FieldHouseMap` (chỉ cảnh báo, không lỗi): 173.

Giới hạn đã biết: bản đồ danh sách hộ (roster) chỉ có chiều cao Google cho công trình đã xác nhận (manual, lưu trong DB); công trình chưa xác nhận vẫn dùng chiều cao tổng hợp, vì chiều cao Google chỉ nằm trong tệp tĩnh `badiem-houses.geojson`.

Kiểm tra sau đợt sửa cuối:

- `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`: 87 file, 503/503 pass.
- `npx vitest run --root . scripts/open-buildings`: 4 file, 20/20 pass.
- `npx tsc --noEmit`: exit 0. ESLint + Prettier trên các tệp đã sửa: 0 lỗi (còn cảnh báo độ phức tạp nêu trên).
- `./mvnw -ntp test -Dtest=GisFieldBuildingResourceTest -Dskip.npm -Dskip.installnodenpm`: 22 test, 0 lỗi, BUILD SUCCESS.

Hoàn tác phép thử: khôi phục công trình `badiem-04986e9b867c51c9d551ce60` trong `gis_field_building` về height 6.4, levels 2, floorHeight 3.2, heightSource `synthetic-visual-v1`, estimated true (hoặc xác nhận 2 tầng trong giao diện).

## 2026-12-10 · Bản đồ 3D: tải theo ấp và mặt đường (Việc 2)

- Frontend không tải `badiem-houses.geojson` nữa. `scripts/split-badiem-houses.mjs` (ranh ấp xuất từ DB, `boundaryVersion` pdf-20261018-v1) tách thành `content/data/houses/{mã ấp}.json` (51 file, 79.109 khối, Trung Chánh 2 = 1.639 khối / 906 KB, nén gzip 124 KB) và `index.json` (bbox, số khối, SHA-256; URL kèm `?v=` 8 ký tự). Các file này cần đăng nhập (GET/HEAD).
- `/api/gis/field-buildings/access` trả thêm `hamletIds` (rỗng với người xem toàn xã). Cán bộ một ấp tải trước ấp của mình, song song với bản ghi DB; người xem toàn xã chỉ tải theo khung nhìn khi zoom ≥ 15 (dưới mức đó hiện "Phóng to để tải khối nhà của khu vực."), tối đa 2 file cùng lúc, ưu tiên ấp gần tâm màn hình. Tìm tọa độ, nhảy tới hộ và "Chỉ đường" tải ấp đích trước; chỉ yêu cầu mới nhất được bay/chọn.
- Lớp "Mặt đường" (bật mặc định, tắt trong Layer & bộ lọc): mạng đường OSM `/api/gis/roads` (dùng chung một lần tải với chỉ đường), rộng 8 / 5 / 2,5 m theo loại đường, màu `--gis-text` #172c35, không trong suốt, nằm dưới khối nhà, trên ảnh nền.
- Đo (Chrome headless, Fast 4G 9 Mbps / 1,5 Mbps / 165 ms, CPU chậm 4×, xóa cache, `cskv_thanh`, dev server Vite không nén): thời gian tới khi thấy khối nhà **105,6 s → 49,2 s** (trung vị 3 lần). Trong 49,2 s có khoảng 44 s là tải 31 MB JavaScript chế độ dev chưa nén/chưa gộp; phần dữ liệu bản đồ (từ yêu cầu `index.json` tới khi thấy khối nhà) khoảng **4,9 s**. **Chưa đo được mục tiêu ≤ 5 giây trên bản build production**, nên không ghi là đạt; bản production nén gzip (`server.compression`) và gộp/thu nhỏ JS.
- Kiểm tra trình duyệt: TC2 hiện khối nhà và mặt đường; không có lỗi console ở lần tải mới.
- Giới hạn đã biết: file theo ấp đọc được bởi mọi người đã đăng nhập (giống file cũ; chỉ chứa hình khối, chiều cao, màu — không có hộ/chủ hộ). Khối nằm trên ranh hai ấp được xếp vào ấp có id nhỏ hơn, nên có thể hiện sau khi khung nhìn tải ấp bên cạnh. Người xem toàn xã đi khắp xã sẽ dựng lại lớp nhà và Three.js mỗi lần một ấp tới (rải rác, có giới hạn). `badiem-houses.geojson` vẫn còn trong gói tĩnh để làm nguồn cho script; có thể bỏ khỏi gói sau.

## 2026-12-11 · Bản đồ 3D: ảnh mặt tiền và giao diện điện thoại (Việc 3)

- Ảnh theo khối nhà: bảng mới `gis_building_photo` (Liquibase `20261210000000_gis_building_photo.xml`, thêm `owner_kind` `BUILDING` cho kho đính kèm). API `/api/gis/field-buildings/{id}/photos` (GET/POST/PATCH/DELETE, `/content?variant=full|thumb|rectified`, `PUT /{photoId}/rectified`) và `/api/gis/field-buildings/facade-photos`. Quyền ghi giống PUT khối nhà (địa bàn + mọi hộ đã liên kết); ngoài phạm vi → 403; mọi thao tác ghi `rbac.audit`. Ảnh đầu tiên tự là mặt tiền; xóa ảnh mặt tiền thì ảnh mới nhất còn lại thay thế. Ảnh hồ sơ hộ đã liên kết chỉ đọc.
- Bảng khối nhà: dải ảnh (mới nhất trước, nhãn "Mặt tiền", "Ảnh hồ sơ hộ"), nút "Chụp mặt tiền" (dùng lại `InspectionCameraModal`, JPEG 1280 px + bản thu nhỏ 512 px), "Dùng làm mặt tiền", "Xóa ảnh", "Cắt thẳng mặt tiền" (4 góc kéo được, phím mũi tên 1 px / Shift 10 px; tứ giác không lồi thì không cho lưu).
- 3D: cạnh tường dài ≥ 2 m gần đường nhất trong 15 m (và quay về phía đường, lệch ≤ 60°) là mặt tiền — tầng trệt cửa cuốn, tầng trên cửa sổ/lan can; mặt khác cửa sổ thưa. Mã hóa vào `aEdge`/`aFeature` sẵn có, bộ đệm đỉnh không đổi (4588 B trên fixture). Ảnh mặt tiền dán lên tường, cách 5 cm, tối đa 30 khối gần camera; `renderer.info` (40 khối tổng hợp, Chrome headless): 0 ảnh = 1 geometry / 3 texture / 2 draw call; 30 ảnh = 31 / 33 / 32; xóa ảnh về lại 1 / 3 / 2.
- Điện thoại (< 768 px): thanh công cụ một hàng (2D/3D, Vị trí của tôi, Tìm, Lớp, "…" = "Công cụ khác"), ô tìm kiếm mở bằng "Tìm", cảnh báo hộ chưa khớp thành chip có số. Đo trong trình duyệt ứng dụng (cskv_thanh, 375 × 812): bản đồ cao 647 px = **79,7 %**. Trên điện thoại, ô "Phạm vi ấp" của người xem toàn xã nằm trong bảng "Lớp", nên bản đồ vẫn ≥ 75 %. Ở 768 × 1024 giữ bố cục cũ (bản đồ 81,5 %).
- **Migration:** backend chạy profile `db-runtime` (Liquibase tắt), nên khởi động lại không tạo bảng. Đã áp riêng bằng tài khoản quản trị: `./mvnw -ntp -q -Pdev liquibase:update -Dliquibase-plugin.url=jdbc:postgresql://localhost:5433/Monolithic -Dskip.npm -Dskip.installnodenpm` (trước đó `liquibase:status` cho thấy đúng 2 changeset `20261210000000-1/-2`). **Lưu ý:** URL mặc định của plugin trong `pom.xml` là `localhost:5432`, đó là một PostgreSQL khác (24 changeset "chưa chạy"); DB của app là container `police-postgis-1` ở cổng 5433. Changeset tự GRANT SELECT/INSERT/UPDATE/DELETE cho `police_runtime`.
- Kiểm tra trình duyệt sau migration (cskv_thanh, ảnh tổng hợp do canvas tạo, không phải ảnh thật): tải ảnh lên khối đã lưu → 201, tự là mặt tiền; dải ảnh hiện thumbnail và nhãn "Mặt tiền"; lớp 3D tải bản thumb và dán lên bức tường quay ra hẻm; lưu bản cắt thẳng → 200, `facade-photos` chuyển sang `rectified`; xóa → 204, danh sách và `facade-photos` rỗng. Đã dọn: 0 dòng `gis_building_photo`, 0 tệp đính kèm `BUILDING`. Chưa thử thao tác kéo 4 góc bằng tay và camera thật.

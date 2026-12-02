# Biến động địa bàn — thiết kế

Ngày: 02/12/2026 · Nhánh: `feature/ui-page-shell` (nối tiếp việc 1) · Việc 2/3 của đợt cải thiện UI/UX

## 1. Ý định và lý do

Cán bộ quản lý ấp cần thấy địa bàn đang thay đổi thế nào theo **ngày, tuần, tháng**: người ra vào, đăng ký tạm trú mới, hộ chưa được thăm. Khi một con số **tăng/giảm bất thường**, họ rà soát đúng nhóm người/hộ đó và quyết định triển khai lực lượng. Vì vậy mỗi con số phải **bấm được ra danh sách cụ thể** của kỳ đó, không chỉ để nhìn.

Người dùng: cán bộ quản lý ấp (máy tính và điện thoại), công an viên (điện thoại), trưởng công an xã/Super Admin (xem nhiều ấp).

## 2. Mục tiêu, ngoài phạm vi, điều cấm

**Mục tiêu**

1. Khối "Biến động địa bàn" trên trang Tổng quan, ngay sau 4 KPI, với chọn kỳ Ngày / Tuần / Tháng.
2. Năm chỉ số: nhân khẩu chuyển đến, nhân khẩu chuyển đi, tạm trú đăng ký mới, người thuê trọ đến/đi, hộ chưa thăm 30 ngày.
3. Mỗi chỉ số có kỳ này, kỳ trước, mức chênh, và dải 8 kỳ gần nhất (số thật).
4. Bấm một chỉ số mở danh sách người/hộ của kỳ đang xem.

**Ngoài phạm vi:** tạm vắng (người dùng đã loại); trường "ngày chuyển thực tế" (người dùng chọn tính theo ngày ghi nhận); cảnh báo tự động/ngưỡng bất thường; xuất báo cáo (đã có ở "Lịch sử & báo cáo").

**Điều cấm**

- Đếm vượt quyền/phạm vi ấp của người xem; dùng request text trong SQL.
- Gọi một số là "ngày chuyển thực tế" khi nó là ngày ghi nhận. Trang phải ghi rõ cơ sở thời gian.
- Số/xu hướng không có nguồn dữ liệu; biểu đồ trang trí; màu cảnh báo khi không có gì bất thường.
- Đổi dữ liệu hoặc bắt cán bộ nhập thêm.

## 3. Ràng buộc

- Giữ mọi quy ước của MASTER.md và khung trang chung của việc 1 (`app/shared/ui`, token `--gis-*`, dark mode, chữ ≥ 12px, `tabular-nums`, control ≥ 44px khi cảm ứng, không thêm dependency).
- Tổng quan: 4 KPI vẫn đứng đầu (quy ước 11/2026); khối "Cần chú ý" giữ nguyên.
- Phạm vi: `RosterService.authorize(null)` + `scopeHamlets()` như các summary của việc 1 và `BoardingHouseService.summary` (chỉ số thuê trọ dùng đúng kiểm tra đó, không thêm quyền riêng) *(quyết định của Claude sau builder check)*.
- **Phạm vi theo bộ chọn ấp**, không theo ô tìm kiếm của Tổng quan; chú thích của khối ghi tên phạm vi đang xem ("Ấp Trung Chánh 2", "Tất cả ấp"…) để không lẫn với 4 KPI phía trên (vốn tính trên mọi địa bàn được giao) *(quyết định của Claude)*.
- **Cán bộ được giao theo tuyến/hẻm**: roster từ chối họ (`authorize` → 403, "cần cán bộ được giao toàn ấp"). Khối khi đó chỉ hiện một dòng trung tính "Biến động địa bàn tính cho cán bộ được giao toàn ấp." thay vì báo lỗi *(quyết định của Claude)*.
- Múi giờ ngày: `Asia/Ho_Chi_Minh` (đã đặt trong `authorize`).

## 4. Các cách đã cân nhắc

| Cách | Đánh đổi | Kết luận |
| --- | --- | --- |
| **A. Khối trên Tổng quan, dưới 4 KPI** | Cán bộ thấy ngay khi mở app; không thêm menu | **Chọn** (Claude đề xuất, người dùng giao quyết định cách làm) |
| B. Menu riêng "Biến động địa bàn" | Thêm một bước; Tổng quan vẫn chỉ có số tổng | Loại |
| C. Thay hẳn Tổng quan | Trái quy ước "4 KPI đứng đầu" người dùng đã chọn | Loại |

Cơ sở thời gian của nhân khẩu chuyển đến/đi: người dùng chọn **ngày ghi nhận** (`change_event.recorded_at`), vì 5.248/5.248 quan hệ người–hộ không có ngày chuyển thực tế.

## 5. Thiết kế đã chốt

### 5.1 Kỳ

- **Ngày:** hôm nay (00:00 → nay) so với hôm qua.
- **Tuần:** 7 ngày gần nhất (gồm hôm nay) so với 7 ngày trước đó.
- **Tháng:** 30 ngày gần nhất so với 30 ngày trước đó.
- Dải 8 kỳ: 8 khối liên tiếp cùng độ dài, kết thúc ở kỳ hiện tại.

### 5.2 Chỉ số và cách đếm (trong phạm vi ấp của người xem)

| Khoá | Nhãn | Đếm | Cơ sở thời gian | Danh sách khi bấm |
| --- | --- | --- | --- | --- |
| `MOVED_IN` | Nhân khẩu chuyển đến | số `change_event` `entity_type='household_membership'`, `operation='INSERT'`, `change_kind='MEMBER_ADDED'` | ngày ghi nhận | người được thêm: họ tên, hộ, ngày ghi nhận, cán bộ ghi |
| `MOVED_OUT` | Nhân khẩu chuyển đi | `change_event` `change_kind='RESIDENCE_ENDED'` (`residence_record`, UPDATE) | ngày ghi nhận | người: họ tên, hộ, ngày ghi nhận, lý do |
| `TEMPORARY_NEW` | Tạm trú đăng ký mới | `residence_record` `record_kind='TEMPORARY'` có `registration_date` trong kỳ | ngày đăng ký trên hồ sơ | danh sách nhân khẩu sẵn có với `kinds=TEMPORARY&registeredFrom&registeredTo` |
| `TENANT_IN` / `TENANT_OUT` | Người thuê trọ đến / đi | `boarding_tenancy.moved_in_on` / `moved_out_on` trong kỳ | ngày đến/đi trên hồ sơ thuê | người thuê: họ tên, nhà trọ, phòng, ngày |
| `UNVISITED` | Hộ chưa thăm 30 ngày | số hiện tại (như ô Hộ dân việc 1), không theo kỳ | hiện tại | mở Hộ dân với `due=UNVISITED` |

**Đếm người, không đếm bản ghi** *(quyết định của Claude)*: mỗi kỳ đếm số nhân khẩu khác nhau (`distinct` resident) cho chuyển đến, chuyển đi, tạm trú mới; số người thuê khác nhau cho thuê trọ. Như vậy số trên dòng luôn bằng số dòng của danh sách nó mở.

Chuyển hộ (`MEMBER_TRANSFER`) và tách hộ (`HOUSEHOLD_SPLIT`) trong cùng hệ thống không tính là đến/đi. Dòng nhập ban đầu (`BASELINE_IMPORT`) không tính. Thêm thành viên vẫn gồm cả người cũ nay mới nhập bổ sung — giới hạn được ghi trong chú thích của khối.

### 5.3 API

- `GET /api/roster/movement?period=DAY|WEEK|MONTH` → `{ period, timezone, buckets: [{from,to}] (8 kỳ, cũ → mới), metrics: [{ key, label, basis: 'RECORDED'|'DOCUMENT', series: number[8] }], unvisited: number, unvisitedDays: 30 }`. Chỉ số thuê trọ chỉ có mặt khi được phép. `period` ngoài 3 giá trị → 400.
- `GET /api/roster/movement/items?metric=MOVED_IN|MOVED_OUT|TEMPORARY_NEW|TENANT_IN|TENANT_OUT&from=YYYY-MM-DD&to=YYYY-MM-DD&page=N` → `{ items, total, page }`, 30 dòng/trang, mỗi dòng một người (`resident_id`/tên, hộ: id+mã+địa chỉ, ngày), không trả số định danh, không trả `actor` thô.
- Mọi điều kiện là chuỗi cố định trong code; tham số ngày parse bằng `LocalDate`.

### 5.4 Giao diện

- `Section` "Biến động địa bàn", phần phải là chip Ngày / Tuần / Tháng (`aria-pressed`) và chú thích nhỏ "theo ngày ghi nhận; tạm trú, thuê trọ theo ngày trên hồ sơ".
- Mỗi chỉ số một dòng: nhãn · số kỳ này (lớn, `tabular-nums`) · "kỳ trước N" · chênh (▲/▼ kèm số; màu trung tính, chỉ là chữ) · dải 8 cột nhỏ (SVG, cột kỳ hiện tại đậm hơn, `aria-hidden`, số liệu có trong `title`/text ẩn) · nút "Xem danh sách".
- Điện thoại: mỗi chỉ số là một thẻ hai dòng; dải cột giữ nguyên chiều rộng nhỏ.
- "Xem danh sách": `MOVED_IN/OUT`, `TEMPORARY_NEW`, `TENANT_IN/OUT` mở bảng ngay dưới khối (`Section` có tiêu đề "Nhân khẩu chuyển đến · 7 ngày gần nhất", phân trang, nút đóng) qua `/api/roster/movement/items` *(quyết định của Claude: tab Nhân khẩu chưa có ô lọc ngày đăng ký trên màn hình)*. `UNVISITED` chuyển sang Hộ dân với `due=UNVISITED` (RosterPage đọc `?due=` khi mở).
- Đang tải: "…"; lỗi: dòng báo + "Thử lại", không ảnh hưởng phần còn lại của Tổng quan.

## 6. Để builder tự quyết

Tên component/file, cách truyền bộ lọc sang tab Nhân khẩu (query `?tab=residents&...` hay state), cách vẽ dải cột, bố cục trên máy tính bảng, cột cụ thể của bảng danh sách miễn đủ thông tin ở §5.2.

## 7. Ghi nhận khi triển khai (02/12/2026)

- Thuê trọ đếm **lượt thuê** (`boarding_tenancy.id`), không gộp theo người: người thuê không có hồ sơ nhân khẩu nên không có khoá người chung; một người đổi phòng trong kỳ tính hai lượt. Số vẫn bằng danh sách.
- Danh sách chuyển đến/đi không hiện "cán bộ ghi" (không trả `actor` thô theo §5.3); hiện lý do ghi nhận.
- Điện thoại ẩn mức chênh và dải cột, chỉ giữ số kỳ này và "kỳ trước" để dòng không tràn.
- Chú thích của khối nêu phạm vi ("Phạm vi: Ấp …") theo bộ chọn ấp dùng chung; `?due=` của Hộ dân được giữ đồng bộ với ô đang chọn; nút "Hộ chưa thăm" xoá ô tìm kiếm dùng chung và chỉ hiện khi người dùng mở được Hộ dân.

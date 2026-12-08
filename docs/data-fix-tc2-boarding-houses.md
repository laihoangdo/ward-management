# Gom phòng trọ Trung Chánh 2 về một nhà trọ

Script: [`scripts/data-fix/tc2-boarding-houses.sql`](../scripts/data-fix/tc2-boarding-houses.sql) · hoàn tác: [`tc2-boarding-houses-rollback.sql`](../scripts/data-fix/tc2-boarding-houses-rollback.sql)

## Vấn đề

Khi nhập Excel, người **không có số HSCT** được gom theo nguyên chuỗi địa chỉ + người đại diện. Vì vậy cùng một nhà trọ bị tách thành nhiều "hộ tạm":
`(P.2) 91/11/17 Ấp 11`, `(P.3) 91/11/17 Ấp 11`, `(P.4) …`, `91/11/17 đường Song Hành, Ấp 62`… Menu **Quản lý nhà trọ** không thấy các nhà này vì chúng là hộ thường, không có phòng và người thuê.

## Script làm gì

- **Nhóm** = ấp cũ (theo file nguồn) + số nhà, sau khi bỏ phần ghi chú. "Ấp 11" trong sheet NOHT chính là tên cũ của Ấp 62.
- **Chỉ xử lý nhóm có dấu hiệu rõ:** ghi `nhà trọ …`, `(NT …)`, `(trọ)`, `nhà ngăn phòng cho thuê`, hoặc có số phòng (`P.4`, `P4`, `phòng 2`, `phòng số 3`, `phòng 4.3`, `(A4)`). Các địa chỉ chỉ *nghi* (≥5 người tạm trú/NOHT, không có dấu hiệu) chỉ được liệt kê trong báo cáo, không sửa.
- **Hộ có số HSCT** (thường trú, thường là gia đình chủ trọ) **giữ nguyên**. Nếu nhóm chỉ có một hộ HSCT thì chủ hộ đó được ghi là chủ trọ dự kiến.
- Một **hộ tạm** của nhóm được đổi thành nhà trọ: loại `BOARDING_HOUSE`, tên `Nhà trọ <tên trong địa chỉ>` hoặc `Nhà trọ <số nhà>`, địa chỉ đã bỏ số phòng (giữ `(ấp 6x cũ)`). Thứ tự ưu tiên chọn hộ: có dữ liệu cán bộ tạo, rồi đông người nhất.
- **Thành viên, hồ sơ cư trú, dòng nguồn** (`import_row`, `source_link`) của các hộ tạm khác chuyển sang nhà trọ.
  - Người bị lặp trong cùng nhà, hoặc đã là thành viên hộ HSCT cùng địa chỉ: xoá tư cách thành viên thừa.
- **Các hộ tạm rỗng bị xoá** (theo lựa chọn ngày 08/12/2026). Liên kết toà nhà của chúng bị xoá theo; nhà trọ chưa có liên kết thì nhận một liên kết.
  - Hộ tạm có **giấy tờ, lượt thăm, ảnh, xác nhận liên kết, công trình, nhân viên/vi phạm** thì **không xoá**, vì hệ thống cấm chuyển các dữ liệu này sang hộ khác. Các hộ này để rỗng và được liệt kê trong báo cáo để xử lý tay.
- **Phòng:** mỗi số phòng một phòng; người không rõ phòng vào phòng `Chưa rõ`. **Số người tối đa tạm tính bằng số người đang ở** (giới hạn 1–50), cần kiểm tra thực tế.
- **Lượt ở:** mỗi người một lượt.
  - Ngày đến ở và ngày khai báo lấy theo ngày đăng ký tạm trú hoặc khai báo NOHT; không có thì lấy ngày của bộ nhập.
  - Hạn ở lấy từ hồ sơ tạm trú (màn nhà trọ tự đọc).
  - Người xuất hiện ở hai nhà trọ chỉ có lượt ở tại nơi có ngày đăng ký mới nhất, và báo cáo liệt kê cặp nhà đó.
- Nhóm đã có nhà trọ/cơ sở thì bỏ qua, nên **chạy lại không đổi thêm gì**.

## Kết quả trên dữ liệu local (08/12/2026)

| | |
|---|---|
| Nhà trọ tạo | 28 |
| Hộ tạm xoá | 159 (giữ lại 0) |
| Hộ HSCT giữ nguyên | 14 |
| Phòng / lượt ở | 104 / 387 |
| Tổng hộ TC2 | 1.292 → 1.133 |
| Tư cách thành viên thừa xoá | 31 |

Cần xác minh thực tế:

- **25/9 và 25/10 (ấp 62 cũ):** 14 người có tạm trú ghi 25/9 nhưng khai báo NOHT ghi 25/10, cùng số phòng. Rất có thể là một nhà trọ.
- **21/7 QL22 (tên chủ trọ ghi trong địa chỉ):** 85/91 người không rõ phòng, nên phòng "Chưa rõ" vượt số tối đa 50 (bị cảnh báo).
- **Tên chủ trọ lấy từ địa chỉ:** "An Phú Cường" là tên nhà trọ, không phải tên người; một số chủ trọ là chủ hộ HSCT cùng địa chỉ. Sửa ở form hộ.
- **63 địa chỉ nghi** là nhà trọ (ví dụ 70/8 ấp 69 cũ: 33 hộ, 36 người tạm trú) chưa xử lý.
- **Người chưa vào hộ:** người có dòng nguồn còn chờ đối soát (REVIEW) chưa vào hộ nào nên không có trong nhà trọ, ví dụ phòng 3 của 91/11/17 thiếu 1 người.
- **Ngày đăng ký NOHT trong Excel** dạng `06/11/24` đang lưu là 11/06/2024; cần xác nhận cách đọc.
- **Màn nhà trọ hiện ngày sớm hơn 1 ngày** so với DB (11/06 → 10/06). Đây là lỗi hiển thị có từ trước.

Đã diễn tập trọn vòng trên DB local: chạy thử → diễn tập → áp dụng → chạy lại (0 thay đổi) → hoàn tác → dấu vân tay 11 bảng (hộ, thành viên, hồ sơ, dòng nguồn, liên kết, phòng, lượt ở…) **trùng khớp bản gốc** → áp dụng lại. Menu Quản lý nhà trọ hiện đủ 28 nhà, phòng và người ở.

## An toàn

- **Một transaction**, khoá ghi các bảng liên quan trong lúc chạy. Có lỗi ở bất kỳ bước nào thì không ghi gì.
- **Nhật ký:** sửa hộ, thành viên, hồ sơ cư trú đi qua trigger kiểm toán (`tc2_roster.change_event`, actor, lý do kèm `run_id`).
  - Trigger `audit_core` chặn mọi lệnh xoá hộ, nên script **tắt riêng trigger này trong transaction** để xoá hộ tạm, ghi sự kiện `DELETE` thay cho trigger, rồi bật lại. Script kiểm tra trigger đã bật lại trước khi COMMIT.
  - Trong lúc chạy, bảng `household` bị khoá ghi vài giây.
- **Sao lưu:** mọi dòng bị sửa hoặc xoá được chép vào `database_repair.tc2_boarding_house_fix` theo `run_id`.
- **Kiểm tra trước khi COMMIT:** hộ tạm đã xoá; nhà trọ đúng loại và địa chỉ; mỗi người ở có tư cách thành viên trong nhà trọ và đúng một lượt ở chưa kết thúc; số sự kiện kiểm toán khớp.

## Chạy trên production

1. Backup mới theo quy trình hiện có (`infra/vps/backup-production-local.sh`) và kiểm tra file backup. Nên chạy lúc ít người dùng.
2. Chép hai script lên máy chủ, rồi chạy trong container database (cùng cách `admin_psql` của `infra/vps/migrate-production-db.sh`). Lệnh phải chạy bằng owner `Monolithic` vì cần `ALTER TABLE … DISABLE TRIGGER`.

```bash
DB=<tên container database production>
run() { docker exec -i "$DB" bash -ec 'export PGPASSWORD="$(cat /run/secrets/database_owner)"; exec psql -X -h 127.0.0.1 -U Monolithic -d Monolithic -v ON_ERROR_STOP=1 "$@"' -- "$@"; }

# a) Chạy thử: đọc báo cáo (số nhà trọ, hộ xoá/giữ, phòng, người ở, cặp nhà chung người, địa chỉ nghi)
run -v actor='Họ tên người chạy' < tc2-boarding-houses.sql
# b) Diễn tập: ghi + kiểm tra rồi ROLLBACK
run -v actor='Họ tên người chạy' -v apply=1 -v rehearse=1 < tc2-boarding-houses.sql
# c) Áp dụng — GHI LẠI run_id in ra
run -v actor='Họ tên người chạy' -v apply=1 < tc2-boarding-houses.sql
```

3. Kiểm tra trên ứng dụng: menu **Quản lý nhà trọ** có các nhà trọ mới, phòng và người ở; **Danh sách hộ dân** không còn các nhóm `(P.x)` của nhà trọ đó.

**Production có thể khác local**, ví dụ có hộ tạm đã có giấy tờ hoặc lượt thăm, hay đã có nhà trọ do cán bộ tạo. Phải đọc báo cáo của bước (a) trước khi áp dụng.

## Hoàn tác

Script dựng lại hộ tạm, trả thành viên/hồ sơ/dòng nguồn/liên kết về hộ cũ, xoá phòng và lượt ở do lần chạy tạo, rồi trả nhà trọ về hộ thường.

**Script từ chối hoàn tác** nếu sau lần chạy đã có người sửa nhà trọ, phòng, người ở, thành viên hoặc hồ sơ của nhà trọ đó, để tránh mất phần sửa. Khi đó phải xử lý tay, hoặc restore backup.

```bash
run -v actor='Họ tên' -v run_id=<run_id> < tc2-boarding-houses-rollback.sql                              # chạy thử
run -v actor='Họ tên' -v run_id=<run_id> -v apply=1 -v rehearse=1 < tc2-boarding-houses-rollback.sql   # diễn tập
run -v actor='Họ tên' -v run_id=<run_id> -v apply=1 < tc2-boarding-houses-rollback.sql                 # hoàn tác
```

## Lưu ý sau khi chạy

- Nếu nhập lại file Excel cũ, code nhập (`RosterService.importHousehold`) sẽ tạo lại các hộ tạm theo chuỗi địa chỉ có `(P.x)`, vì logic nhập chưa đổi. Khi đó cần chạy lại script.
- Địa chỉ trong **hồ sơ cư trú** của từng người vẫn giữ nguyên số phòng (`(P.4) 91/11/17 …`). Chỉ địa chỉ của **hộ/nhà trọ** bỏ số phòng.

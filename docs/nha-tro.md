# Quản lý nhà trọ

Màn hình **Quản lý nhà trọ** (`?tab=boarding-houses`, nhóm "Công việc hằng ngày") quản lý **phòng** và **người đang thuê** của từng nhà trọ / cơ sở lưu trú.

Nhà trọ vẫn là **hộ trong roster** có loại hình `BOARDING_HOUSE`:

- Thêm nhà trọ mới ở Danh sách hộ dân, chọn loại hình "Nhà trọ / cơ sở lưu trú".
- Tên, chủ trọ, giấy phép sửa ở form hộ.
- Hồ sơ nhà trọ hiện luôn **chủ trọ, nhân viên, vi phạm, giấy tờ, ảnh** bên dưới phần phòng. Các mục này lấy từ `/api/facilities/{id}`, cùng dữ liệu với màn **Cơ sở kinh doanh & DN**. Nút "+ Nhân viên" và "+ Vi phạm" theo quyền `canManageFacilities`, tách với quyền phòng / người thuê.
- **Ảnh hiện trạng** chụp ở bản đồ 3D ("Chụp ảnh hiện trạng") được xem ở cả Danh sách hộ dân, Cơ sở kinh doanh và Quản lý nhà trọ. Các màn này chỉ xem ảnh, thêm và xoá vẫn làm trên bản đồ. Hồ sơ hộ / cơ sở trả `gis_household_id`, ảnh lấy qua `/api/gis/households/{id}/inspection-photos`. API này kiểm tra lại địa bàn.
- Hai màn mở qua lại cho cùng một hộ: nút "Mở ở Cơ sở kinh doanh" bên nhà trọ và nút "Phòng & người thuê" bên cơ sở. Liên kết dùng `?household=<id>`.

## Dữ liệu

Liquibase `20261120000000_boarding_house.xml` tạo hai bảng mới. Bảng cũ không đổi, dữ liệu cũ không bị sửa.

| Bảng               | Nội dung                                                                                                                                                                                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `boarding_room`    | Phòng của một nhà trọ: số / tên phòng (không trùng giữa các phòng đang dùng, không phân biệt hoa thường), tầng (0 = trệt), diện tích, **số người tối đa** (1–50), trạng thái `ACTIVE` / `CLOSED`, ghi chú                                                                          |
| `boarding_tenancy` | Mỗi dòng là **một lượt ở** của một người trong một phòng: nhân khẩu trong địa bàn (`resident_id`) hoặc người ngoài (họ tên, năm sinh, giới tính, ĐDCN **mã hoá** kèm lookup, SĐT, nơi thường trú, nơi làm việc), ngày đến ở, ngày khai báo, hạn ở dự kiến, ngày chuyển đi, ghi chú |

**Không xoá dữ liệu.** `police_runtime` chỉ có quyền `SELECT, INSERT, UPDATE` trên hai bảng:

- Phòng không còn dùng thì chuyển sang "Ngừng sử dụng". Chỉ làm được khi phòng không còn ai ở.
- Người rời đi thì ghi "Chuyển đi"; dòng vẫn giữ trong mục "Người đã chuyển đi".
- "Chuyển phòng" kết thúc lượt ở cũ và mở lượt mới cùng ngày, giữ ngày khai báo. Hạn ở chỉ được giữ nếu chưa qua.

**Quy tắc khi đăng ký người thuê:**

- Một người chỉ có một lượt ở chưa kết thúc. Server so theo `resident_id` hoặc theo lookup của số giấy tờ, trên mọi nhà trọ.
- Phòng vượt số người tối đa **vẫn được ghi** (ghi đúng thực tế) nhưng bị đánh dấu.
- Ngày đến ở và ngày khai báo không được ở tương lai. Hạn ở có thể ở tương lai.

## Cảnh báo (các ô lọc)

| Ô                           | Điều kiện                                                                                                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Có người chưa khai báo      | Có lượt ở chưa kết thúc mà `declared_on` trống                                                                                                                                                       |
| Có người sắp / đã hết hạn ở | Có lượt ở mà ngày hết hạn còn ≤ 30 ngày hoặc đã qua. Ngày hết hạn là ngày sớm hơn giữa "ở đến ngày" và hạn tạm trú của nhân khẩu liên kết (`residence_record` loại `TEMPORARY`, `valid_to` mới nhất) |
| Phòng vượt số người tối đa  | Có phòng đang dùng mà số người đang ở > số người tối đa                                                                                                                                              |
| Chưa khai phòng             | Nhà trọ chưa có phòng đang dùng                                                                                                                                                                      |
| Giấy phép hết / sắp hết hạn | Cùng quy tắc với màn Cơ sở kinh doanh (≤ 30 ngày)                                                                                                                                                    |

**Tìm kiếm** không phân biệt dấu và theo từng từ. Mỗi từ phải khớp tên nhà trọ, địa chỉ, chủ trọ, số giấy phép hoặc họ tên một người đang thuê. Nhập đủ số ĐDCN (9–12 chữ số) sẽ tìm ra nhà trọ người đó đang ở.

**In / xuất Excel** cho ra "Danh sách người đang lưu trú tại nhà trọ, cơ sở lưu trú" theo bộ lọc đang chọn, mỗi người một dòng, số ĐDCN luôn che. API là `/api/boarding-houses/export/print|xlsx`; cần `canExportReports`; mỗi lần xuất ghi nhật ký `list-export`.

## Phân quyền

- **Xem:** theo phạm vi roster của ấp, giống Cơ sở kinh doanh. Menu hiện cho mọi vai trò. Mỗi lần mở hồ sơ ghi `rbac_audit` (`boarding:<id>`).
- **Ghi:** thêm/sửa/ngừng phòng, đăng ký, sửa, chuyển phòng, chuyển đi người thuê. Cần quyền mới `canManageBoardingHouses` ("Quản lý nhà trọ (phòng, người thuê)"). Mỗi thao tác ghi `rbac_audit` (`boarding-room-add`, `boarding-check-in`, `boarding-move-out`…).
- **Quyền mặc định:** preset Cán bộ quản lý ấp và Trưởng công an xã có quyền này; Công an viên thì chưa. Cấp trên giao được cho công an viên ở màn Phân quyền.
- **Tài khoản đã có không tự nhận quyền mới.** Đây là cách quyền đang lưu theo từng tài khoản, giống lần thêm `canManageFacilities`. Sau khi deploy phải cấp thêm cho các tài khoản cần dùng, hoặc bấm "áp dụng mặc định" của nhóm.

## API

Base `/api/boarding-houses`. Mọi request mang `hamletId` của ấp đang chọn, do `hamletScope` tự thêm.

| Method | Đường dẫn                             | Việc                                           |
| ------ | ------------------------------------- | ---------------------------------------------- |
| GET    | `/?due=&search=&page=`                | Danh sách nhà trọ, 30 dòng / trang             |
| GET    | `/summary`                            | Số đếm cho các ô lọc, `canManage`              |
| GET    | `/{id}`                               | Phòng, người đang ở, lịch sử (ghi nhật ký đọc) |
| POST   | `/{id}/rooms`                         | Thêm phòng                                     |
| PUT    | `/{id}/rooms/{roomId}`                | Sửa / ngừng / dùng lại phòng                   |
| POST   | `/{id}/rooms/{roomId}/tenants`        | Đăng ký người thuê                             |
| PUT    | `/{id}/tenants/{tenancyId}`           | Sửa ngày khai báo, hạn ở, liên hệ, ghi chú     |
| POST   | `/{id}/tenants/{tenancyId}/move-out`  | Chuyển đi (`date`, `notes`)                    |
| POST   | `/{id}/tenants/{tenancyId}/move-room` | Chuyển phòng (`roomId`, `date`)                |

## Chưa làm

- Ghi khách lưu trú ngắn ngày theo từng đêm (sổ lưu trú) và báo cáo theo kỳ.
- Tự tạo bản ghi tạm trú (`residence_record`) khi đăng ký người thuê: hiện hai việc tách nhau, màn nhà trọ chỉ đọc hạn tạm trú của nhân khẩu liên kết.
- Hiển thị nhà trọ và số người lên bản đồ.

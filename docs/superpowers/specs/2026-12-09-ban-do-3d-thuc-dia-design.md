# Bản đồ không gian 3D thực địa: chiều cao thật, tải nhanh, ảnh thực tế (thiết kế)

Ngày: 09/12/2026 · Nhánh: `feature/field-map-3d-realism` (tách từ `feature/ui-page-shell`, **chưa commit**, để người dùng review)

## 1. Ý định và lý do

Cán bộ khu vực mang điện thoại đi tuần. Họ mở bản đồ 3D để biết mình đang đứng đâu, chọn khối nhà, được dẫn đường tới hộ, rồi xem thông tin và ảnh thực tế của hộ ngay tại chỗ. Cán bộ quản lý ấp/xã dùng cùng bản đồ trên máy tính để nắm các khối nhà của địa bàn.

"Chuẩn xác" ở đây nghĩa là: **nhìn khối nhà trên bản đồ thì nhận ra đúng căn nhà ngoài đường**, gồm nhà cao hay thấp, màu mái, nằm ở hẻm nào, mặt tiền ra sao.

Hiện trạng đã kiểm chứng (đăng nhập `cskv_thanh`, 09/12/2026):

- Luồng tuần tra đã đủ khung: GPS trực tiếp kèm hướng, chỉ đường xe máy/đi bộ trên mạng đường OSM nội bộ, chế độ tuần tra, hồ sơ hộ có Chỉ đường/Chụp ảnh/OCR/Ảnh hiện trạng.
- Chiều cao 79.109 khối nhà là **giả lập**. File hiện tại có `floorHeight: 3.2`, `heightSource:'synthetic-visual-v1'` và chiều cao 3,2/6,4/9,6/12,8 m (1–4 tầng, script `prepare-badiem-houses.mjs` đã cũ). Lúc chạy, `enrichForThree` (`app/gis/utils/threeAppearance.ts`) còn **ghi đè** chiều cao, số tầng, màu tường/mái và kiểu mái bằng giá trị theo mã băm cho mọi khối `estimated:true` không có `appearanceSource:'manual'`. Bản đồ danh sách hộ (`RosterMapPane`) cũng dùng hàm này.
- Khoảng 530 khối của ấp Trung Chánh 2 đã nạp sẵn vào DB (`liquibase/sql/tc2_drawing_household_links*.sql`) với chiều cao giả (`estimated:true`). `mergeSavedHouse` cho bản lưu trong DB ưu tiên hơn file nền. Tự liên kết hộ (`/auto-link`) cũng lưu lại chiều cao nền đang có.
- Tải chậm. Trên máy local mất khoảng 25–30 giây, vì file `badiem-houses.geojson` 48 MB (8,5 MB khi nén gzip ở production) được tải và xử lý toàn bộ, trong khi một cán bộ ấp chỉ cần khoảng 1.600 khối.
- Ở tầm phố, nhà trông giống nhau, không thấy hẻm. Cửa sổ vẽ trên mọi mặt tường.
- Lỗi nhỏ: chiều cao hiện "9.600000000000001 m"; bảng thông tin công trình hiện ID kỹ thuật làm dòng chính.

Bản làm thử ở ấp Trung Chánh 2 (1.637 khối) cho thấy:

- **Google Open Buildings 2.5D Temporal (2023)** cho chiều cao hợp lý: nhà cùng dãy cao gần nhau, cụm cao 16–19 m ở phía nam ấp.
- Ranh nhà của app và vùng có nhà theo Google **lệch nhau cố định khoảng 5,5 m về bắc và 1 m về tây**. Sau khi bù lệch: 83% diện tích nhà của app được Google xác nhận, 75% vùng Google thấy có nhà nằm trong ranh của app. Bù lệch làm 395/1.637 nhà đổi số tầng.
- Chưa biết bên nào đúng với thực địa. Người dùng có thể đo GPS ở 2–3 góc nhà để xác định. Việc này không chặn thiết kế này, vì hệ thống chỉ cần bù lệch *giữa hai nguồn*.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

Làm theo thứ tự **Việc 1 → Việc 2 → Việc 3**. Mỗi việc xong phải chạy được độc lập.

### Việc 1: Chiều cao thật

1. Thay chiều cao ngẫu nhiên của toàn xã bằng chiều cao Google 2.5D (năm 2023), có bù lệch vị trí giữa hai nguồn.
2. Thay đổi quy tắc trộn dữ liệu đã lưu (người dùng chọn): bản lưu trong DB có `estimated:true` và chưa có `heightSource:'manual'` lấy `height`, `levels`, `floorHeight`, `heightSource`, `heightConfidence` từ file nền khi trộn. Không sửa dòng nào trong DB. Tự liên kết hộ (`/auto-link`) và lưu thuộc tính khác không còn lưu chiều cao nền vào DB.
3. Mỗi khối ghi rõ nguồn chiều cao: `google-2.5d-2023`, `synthetic-visual-v1` (khi Google không có tín hiệu) hoặc `manual` (cán bộ đã xác minh). Bảng thông tin hiện nguồn này bằng lời: "Ước tính từ vệ tinh (Google, 2023)", "Chưa có số liệu", "Cán bộ đã xác minh".
4. Nút **"Xác nhận số tầng"** trong bảng khối nhà đã chọn: cán bộ chọn số tầng đúng (1–20) bằng một thao tác, chiều cao gợi ý = số tầng × 3,5 m. Lưu qua endpoint PUT có kiểm tra quyền/địa bàn sẵn có, đánh dấu `heightSource:'manual'`, `estimated:false`.
5. Sửa hai lỗi hiển thị: làm tròn chiều cao 1 chữ số thập phân; dòng chính của bảng thông tin là địa chỉ/tên hộ (nếu có), ID kỹ thuật chuyển xuống dòng phụ.

### Việc 2: Tải nhanh, đường và hẻm nổi rõ

1. Chia dữ liệu khối nhà nền thành **từng file theo ấp** (51 ấp, theo ranh ấp trong DB), kèm một file chỉ mục. Nhà không thuộc ấp nào vào nhóm "ngoài ranh ấp".
2. Khi mở bản đồ, tải trước các ấp thuộc địa bàn của người xem (`/api/gis/field-buildings/access` → `territories`). Các ấp khác tải khi khung nhìn chạm tới. Người có quyền toàn xã tải theo khung nhìn, ưu tiên các ấp ở giữa màn hình.
3. Mục tiêu đo được: cán bộ một ấp thấy khối nhà của ấp mình trong **≤ 5 giây** trên máy local ở chế độ giả lập mạng 4G nhanh của Chrome. Chỉ báo cáo con số đã đo, không tuyên bố đạt nếu chưa đo.
4. Vẽ mặt đường từ mạng đường OSM sẵn có (`/api/gis/roads`): màu nhựa tối, nằm dưới chân nhà, độ rộng theo loại đường (chính/phụ/hẻm), để ở tầm phố thấy được lối vào hẻm.

### Việc 3: Ảnh thực tế gắn với khối nhà

1. Ảnh mặt tiền cán bộ chụp được gắn với **khối nhà** (không chỉ với hộ). Khi chọn khối nhà, ảnh mới nhất hiện ngay đầu bảng thông tin. Ảnh chụp trong hồ sơ hộ đã liên kết với khối nhà cũng hiện ở đây.
2. **Mặt tiền quay ra đường**: cạnh tường gần đường nhất là mặt tiền, có tầng trệt dạng cửa cuốn và các tầng trên có cửa sổ/ban công. Các mặt còn lại trơn, chỉ có ô cửa thưa.
3. **Dán ảnh thật lên mặt tiền**: khi khối có ảnh mặt tiền được cán bộ đánh dấu "dùng làm mặt tiền", ảnh được dán lên mặt tường quay ra đường của khối đó.
4. Chỉnh giao diện điện thoại: thanh công cụ thu gọn còn một hàng, dòng cảnh báo "28 hộ/nhóm…" thu thành một biểu tượng có số. Bản đồ chiếm ít nhất 75% chiều cao màn hình 375 × 812.

### Ngoài phạm vi

- Cây xanh (để sau, không bắt buộc).
- **Màu mái từ ảnh vệ tinh offline**: người dùng chọn tắt, vì chưa rõ giấy phép của `hcm_satellite.mbtiles`. Không viết code cho phần này; `roofColor` giữ cách hiện tại. Làm lại khi giấy phép được xác nhận.
- **Ảnh Mapillary**: chưa có mạng ra ngoài từ máy chủ và chưa có mã truy cập. Không làm trong đợt này. Khi có mã, sẽ làm bằng script chạy trên máy local rồi nhập vào máy chủ nội bộ; điện thoại không bao giờ gọi Mapillary trực tiếp.
- Trải nguyên ảnh vệ tinh lên mái; mô hình 3D từ flycam; địa hình/DEM; Esri World Imagery.
- Ô vector PostGIS (`ST_AsMVT`) và đưa 79.109 nhà vào database. Lý do: chia theo ấp đạt cùng mục tiêu cho người dùng thực tế (cán bộ một ấp) mà không cần migration hay viết lại cách app giữ dữ liệu `houses`.
- Sửa lệch ảnh vệ tinh offline. Chỉ làm khi có kết quả đo GPS thực địa, và là việc riêng.

### Điều cấm (làm thì coi là thất bại dù chạy được)

- Gọi chiều cao Google là "số đo" hay "đã xác minh". Chỉ cán bộ mới tạo được trạng thái đã xác minh.
- Ghi đè chiều cao/màu mà cán bộ đã sửa tay (`appearanceSource:'manual'`, `heightSource:'manual'`) khi chạy lại script dữ liệu.
- Để điện thoại gọi trực tiếp máy chủ Meta/Mapillary hay Google lúc chạy. Mọi dữ liệu bên ngoài phải được xử lý trước và phục vụ từ máy chủ nội bộ.
- Đưa ảnh hộ dân, vị trí tuần tra hay dữ liệu hộ ra dịch vụ bên ngoài.
- Thêm thư viện/phụ thuộc mới mà chưa được duyệt; thêm OrbitControls, post-processing, shadow map, GLTF hay WebGPU.
- Thay renderer, tách canvas, khôi phục các tab viewer thử nghiệm đã bỏ; làm mất chọn nhà, lọc, sửa, vẽ/di chuyển, liên kết hộ, chụp ảnh canvas, toàn màn hình hay tải raster offline.
- Commit khi người dùng chưa review.

## 3. Ràng buộc

- Tuân theo `AGENTS.md`, `design-system/municipal-administration/MASTER.md` (bảng màu xanh hành chính, font hiện có) và `src/main/webapp/app/gis/three/README.md`.
- Giới hạn 20 tầng / 70 m ở cả frontend và API vẫn giữ nguyên. Chiều cao Google trên 70 m bị kẹp về 70 m. Bản làm thử ghi nhận chiều cao cao nhất là 62,5 m.
- Giữ RBAC và kiểm tra địa bàn: endpoint mới phải kiểm tra như `/api/gis/field-buildings/*`. File dữ liệu theo ấp yêu cầu đăng nhập như `badiem-houses.geojson` hiện nay (`SecurityConfiguration`).
- Giữ provenance: các trường `visualizationSource`, `heightSource`, `estimated`. Có thêm nguồn/giấy phép ở dòng ghi nguồn bản đồ: "Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)".
- Script xử lý dữ liệu chỉ dùng Node có sẵn; không Python/GDAL. Dữ liệu Google đọc từng phần từ kho công khai `open-buildings-temporal-data/v1` (Cloud-Optimized GeoTIFF: ô 512 px, deflate, float predictor, 3 lớp [mật độ, chiều cao, xác suất có nhà], -99 = không có dữ liệu). **Trước mỗi lần tải dữ liệu từ Internet phải báo tên/dung lượng và xin phép người dùng.**
- Tiếng Việt rõ nghĩa; điều khiển dùng được bằng bàn phím; không thêm hiệu ứng blur/animation làm nặng WebGL.

## 4. Các hướng đã cân nhắc

| Hướng | Đánh đổi | Kết luận |
|---|---|---|
| A. Dữ liệu → tốc độ → ảnh (1 → 2 → 3) | Thay đổi thấy ngay; tạo sẵn cờ "đã xác minh" để Việc 3 dùng lại; dữ liệu ổn định trước khi chia file | **Người dùng chọn** |
| B. Tốc độ trước (2 → 1 → 3) | Cán bộ bớt chê chậm sớm hơn, nhưng bản đồ vẫn giữ chiều cao giả lâu hơn và phải chia file lại sau Việc 1 | Không chọn |
| C. Tuần tra/ảnh trước | Có giá trị khi cán bộ đã dùng bản đồ; dựa trên dữ liệu chưa đúng | Không chọn |

Nguồn chiều cao/ảnh đã cân nhắc:

- Mapillary: phủ trục chính và khu lưới Mỹ Hòa 2, thiếu nhiều hẻm; ảnh nhìn từ đường, không gắn từng căn, không cho chiều cao. → Chỉ là lớp tham khảo; hoãn sang đợt sau (mục 2, ngoài phạm vi).
- hcmc.nonarkara.org: không tự tạo dữ liệu, chỉ ghép Esri + Overture + Google 2.5D. → Lấy thẳng từ nguồn gốc.
- Flycam: chính xác nhất nhưng cần thiết bị/giấy phép. → Ngoài phạm vi.

Cách tải nhanh đã cân nhắc cho Việc 2:

- Ô vector PostGIS (`ST_AsMVT`): đúng chuẩn nhưng cần migration đưa 79.109 nhà vào DB, đổi lớp Three.js sang nhận ô, và đụng mọi chỗ dùng mảng `houses`. → Không chọn.
- PMTiles: cần thư viện `pmtiles` mới. → Không chọn.
- **Chia file theo ấp, tải ấp của người xem trước**: phù hợp cách app đang giữ dữ liệu, không cần migration. → **Chọn.**

## 5. Thiết kế

### 5.1 Việc 1: dữ liệu

**Script mới `scripts/enrich-badiem-houses.mjs`** (Node, không phụ thuộc), chạy một lần và có thể chạy lại:

1. Đọc `badiem-houses.geojson`.
2. Xác định các ô GeoTIFF năm 2023 phủ ranh xã từ file chỉ mục (`v1/manifests/*_EPSG_32648_2023_06_30.json`). Ô thuộc ranh ô S2 có thể chỉ có dữ liệu một phần (-99). Lấy pixel từ ô nào có dữ liệu thật.
3. Đọc từng phần (HTTP Range) các ô 512 px nằm trong ranh xã và lưu đệm vào `target/open-buildings/` (bị bỏ qua khi commit, bị xóa khi `clean`). Chạy lại thì dùng đệm, không tải lại.
4. **Bù lệch theo từng vùng**: chia xã thành các ô khoảng 1 km. Mỗi ô tìm độ dời (dx, dy) trong khoảng ±6 m làm tỉ lệ giao/hợp (IoU) giữa ranh nhà và pixel "có nhà ≥ 0,5" lớn nhất. Nếu IoU tốt nhất không hơn IoU không dời ít nhất 0,03, hoặc ô có quá ít nhà, thì dùng độ dời trung vị của cả xã. Ghi độ dời từng ô vào báo cáo.
5. Mỗi khối: lấy các pixel có tâm nằm trong ranh nhà đã dời. Chiều cao = trung vị chiều cao của các pixel "có nhà ≥ 0,5"; nếu có dưới 4 pixel như vậy thì lấy trung vị mọi pixel có dữ liệu. Kẹp về khoảng 2,5–70 m, `levels = clamp(round(h / 3.5), 1, 20)`. Ghi thêm `heightConfidence` = tỉ lệ pixel "có nhà" (0–1). Khi tỉ lệ < 0,3 hoặc không có pixel nào thì giữ chiều cao cũ và giữ `heightSource:'synthetic-visual-v1'`.
6. Ghi các trường: `height`, `levels`, `floorHeight: 3.5`, `estimated: true`, `heightSource`, `heightConfidence`. Giữ `buildingId` và hình học không đổi. Cập nhật `visualizationProvenance` (nguồn, năm, độ dời, SHA-256 file đầu vào, phiên bản script).
7. Không bao giờ sửa bản ghi đã lưu trong DB. `mergeSavedHouse` đổi theo mục 2 của Việc 1: bản lưu ước tính lấy chiều cao từ file nền; bản ghi có `heightSource:'manual'` hoặc `appearanceSource:'manual'` vẫn ưu tiên như hiện nay. Thêm test cho quy tắc trộn mới.
8. In báo cáo: số nhà theo nguồn chiều cao, phân bố số tầng, độ dời theo vùng. Lưu báo cáo cạnh tài liệu này (`docs/ban-do-3d-du-lieu-chieu-cao.md`).

Kiểm thử script: đặt các hàm thuần (đọc IFD TIFF, giải nén + float predictor, đổi WGS84 → UTM 48N, tô ranh theo dòng quét, tìm độ dời, trung vị) trong module riêng và viết test vitest với dữ liệu tổng hợp nhỏ. Test giải mã dùng một ô TIFF 512 px tổng hợp do test tự tạo; không đưa file thật vào repo.

**Frontend**:

- `FieldHousePropertiesEditor` / bảng khối nhà đã chọn: hiện nguồn chiều cao bằng lời; hiện chiều cao làm tròn; thêm nút "Xác nhận số tầng" (nhóm nút 1–6 và ô nhập cho số lớn hơn) và gọi luồng lưu hiện có. Không đổi quyền: chỉ người có quyền sửa tọa độ và đúng địa bàn mới thấy nút này.
- **Sửa `enrichForThree`** (Claude quyết định): khối có `heightSource` là `google-2.5d-2023` hoặc `manual` giữ nguyên `height`, `levels`, `floorHeight` của dữ liệu. Các trường dữ liệu không có (màu tường, màu mái, kiểu mái) mới tiếp tục lấy giá trị theo mã băm như hiện nay, vì Google không cung cấp chúng. Bỏ giới hạn 20 m trong hàm này với khối có nguồn thật; giới hạn chung 70 m vẫn giữ. `RosterMapPane` hưởng cùng thay đổi, nhưng chỉ với khối đã xác nhận (manual, lưu trong DB); khối chưa xác nhận trên bản đồ danh sách hộ vẫn dùng chiều cao tổng hợp, vì chiều cao Google chỉ nằm trong tệp tĩnh. Test hiện có của hàm phải được cập nhật cho quy tắc mới. Không đổi shader trong Việc 1.
- Lớp lọc: thêm "Tô màu theo: nguồn chiều cao" (đã xác minh / vệ tinh / chưa có) dùng `setDisplayState` hiện có, không dựng lại hình học.

**API và lưu**: hiện `persistedHouse()` (frontend) xóa `heightSource`, `levels`, `floorHeight` trước mỗi lần PUT, và `FieldBuildingWriter` chỉ xét `appearanceSource`/`estimated`. Cần sửa **cả hai phía** để `heightSource:'manual'` (cùng `levels`) được gửi và lưu khi chiều cao do người dùng nhập. Các trường `heightSource:'google-2.5d-2023'`, `heightConfidence` chỉ là dữ liệu nền: theo quy tắc hiện có, không lưu ngầm khi lưu/tự liên kết. Giới hạn 20 tầng / 70 m giữ nguyên.

### 5.2 Việc 2: tải theo ấp và lớp đường

**Script `scripts/split-badiem-houses.mjs`** chạy sau script làm giàu dữ liệu:

- Ranh ấp lấy từ **DB** (cùng nguồn với RBAC và `/api/gis/field-buildings/boundaries`), xuất bằng truy vấn đọc trên DB local, không lấy từ file tĩnh. Nếu ranh DB đổi phiên bản, phải chạy lại script. `index.json` ghi `boundaryVersion` đã dùng. (Claude quyết định.)
- Gán mỗi khối vào ấp chứa tâm của nó. Ghi `content/data/houses/{hamletCode}.json` và `content/data/houses/_outside.json`, cùng `content/data/houses/index.json` gồm mã ấp, bbox, số khối, kích thước và SHA-256 nội dung.
- Lượng tử hóa tọa độ về 7 chữ số thập phân (≈ 1 cm) và bỏ khoảng trắng.
- Giữ `badiem-houses.geojson` làm nguồn gốc cho script, nhưng frontend không tải file này nữa.
- Cấu hình `SecurityConfiguration` (yêu cầu đăng nhập), MIME/gzip (`WebConfigurer`, `server.compression.mime-types`) và cache theo hash cho `/content/data/houses/**`.

**Frontend (`FieldHouseMap.tsx`)**:

- Thay lệnh tải một lần bằng bộ nạp theo ấp:
  1. Tải `index.json`.
  2. Tải các ấp thuộc `territories` của người xem; ẩn màn "Đang tải" khi các ấp này xong.
  3. Khi khung nhìn đổi (debounce), tải các ấp có bbox giao khung nhìn, tối đa 2 request song song.
  4. Gộp vào `houses` qua cùng `mergeSavedHouse`.
- `/api/gis/field-buildings/access` hiện trả `territories` là hình học thô, không có mã ấp. Thêm trường `hamletIds` (danh sách `hamletId` thuộc địa bàn người xem) vào response. Không suy luận từ hình học ở phía client. (Claude quyết định.)
- Bộ nạp có ba cách gọi: theo ấp (`loadHamlet(id)`), theo điểm (`loadAt(lngLat)`) và theo khung nhìn. Các chức năng đang giả định có đủ 79.109 nhà trong bộ nhớ phải gọi nạp theo yêu cầu trước khi dùng: tìm kiếm tọa độ/địa chỉ, nhảy tới khối nhà của hộ đã liên kết ở ấp khác, cảnh báo hộ chưa khớp và tự liên kết. Tự liên kết chỉ chạy trên các ấp đã nạp và ghi rõ điều đó. (Claude quyết định.)
- Mảng `houses` và mọi chức năng đang dùng nó giữ nguyên cách hoạt động: tìm kiếm, lọc, chọn, liên kết, lớp Three.js.
- Lớp Three.js nhận khối mới theo từng đợt. `field-effects.js` cần hỗ trợ **thêm** feature vào layer đang chạy mà không dựng lại toàn bộ. Nếu kiến trúc worker hiện tại không cho phép, builder được phép dựng lại theo đợt ấp, nhưng phải đo và báo `renderer.info` cùng thời gian khung hình trước và sau.
- Bản ghi đã lưu (`/api/gis/field-buildings`) vẫn tải đủ như hiện nay.
- Người có quyền toàn xã: tải theo khung nhìn, không tải trước cả 51 ấp.

**Lớp đường**: dựng polygon mặt đường từ `/api/gis/roads` (đã dùng cho chỉ đường) với độ rộng 8/5/2,5 m theo loại. Thêm làm lớp `fill` MapLibre nằm dưới lớp nhà, màu nhựa lấy từ token có sẵn, bật/tắt trong panel "Layer & bộ lọc" và mặc định bật. Tái dùng `loadRoadGraph`/dữ liệu đã tải, không tải hai lần.

**Đo**: ghi thời gian từ lúc mở tab tới lúc thấy khối nhà của ấp người xem, trên máy local, Chrome giả lập "Fast 4G" và CPU chậm 4×, trước và sau thay đổi. Ghi vào `docs/administration-design-validation.md`.

### 5.3 Việc 3: ảnh thực tế

**Lưu ảnh theo khối nhà** (Claude quyết định): ảnh kiểm tra hiện được lưu trong kho đính kèm dùng chung (`owner_kind='HOUSEHOLD'`, khóa theo UUID). Bảng `gis_inspection_photo` (base64) là bảng cũ đang bị loại bỏ, không dùng. Cách làm:

- Thêm bảng `gis_building_photo` (Liquibase migration mới) làm chủ sở hữu: `id uuid` (khóa chủ trong kho đính kèm, `owner_kind='BUILDING'`), `building_id varchar(120)`, `household_id bigint null`, `taken_at`, `lat/lon null`, `use_as_facade boolean`, `created_by`.
- Nội dung ảnh và một ảnh thu nhỏ 512 px (do client tạo lúc tải lên, vì máy chủ chưa có bước nén hay thu nhỏ) lưu trong kho đính kèm như ảnh kiểm tra, giới hạn 5 MB như hiện nay.
- Xóa ảnh theo cách kho đính kèm đang xóa; mỗi lần thêm/xóa/đổi mặt tiền ghi `rbac.audit`.

Endpoint `/api/gis/field-buildings/{id}/photos` (GET/POST/DELETE, PATCH `use_as_facade`) kiểm tra quyền và địa bàn như PUT khối nhà. Ảnh kiểm tra của hộ đã liên kết được liệt kê kèm, **chỉ đọc**, không dùng làm mặt tiền.

Không lưu hướng la bàn: `useLiveLocation` chỉ cho hướng di chuyển, và trả null khi đứng yên chụp ảnh. Cạnh mặt tiền được xác định theo hình học (bên dưới), không theo la bàn.

**Chụp ảnh**:

- Nút "Chụp mặt tiền" trong bảng khối nhà dùng lại `InspectionCameraModal` (ảnh JPEG khoảng 1280 px).
- Lưu vị trí nếu có.
- Ảnh đầu tiên của một khối tự đánh dấu `use_as_facade`. Cán bộ đổi được ảnh mặt tiền.

**Mặt tiền quay ra đường**:

- Trong worker hình học, với mỗi footprint, cạnh dài ≥ 2 m có trung điểm gần mặt đường nhất (khoảng cách tới các đoạn đường trong vòng 15 m) là mặt tiền.
- Ghi thuộc tính đỉnh `aFacade` (0/1) cho các mặt tường.
- Shader: mặt tiền có tầng trệt dạng cửa cuốn và cửa sổ các tầng trên; mặt khác ít ô cửa. Không có đường trong 15 m thì giữ cách vẽ hiện tại.
- Đặt `aFacade` cùng chỗ với `aEdge` để tránh tăng bộ nhớ quá mức. Đo `renderer.info` trước/sau.

**Dán ảnh lên mặt tiền**:

- Khối có ảnh `use_as_facade` được vẽ thêm một mặt phẳng ảnh khớp với cạnh mặt tiền, cao bằng chiều cao khối, đặt sát ngoài tường 5 cm. Ảnh được co giãn vừa khung.
- Ảnh giữ tỉ lệ: cán bộ có thể cắt thẳng bằng 4 điểm góc trong màn xem ảnh. Phần cắt này là tùy chọn; không cắt thì ảnh được kéo vừa mặt tiền.
- Chỉ nạp ảnh cho tối đa 30 khối gần camera nhất, ở bản thu nhỏ 512 px, và giải phóng khi ra khỏi tầm.
- Chỉ dùng `ShaderMaterial`/`Mesh` của Three.js hiện có.

**Giao diện điện thoại**: thanh công cụ một hàng (2D/3D, Vị trí của tôi, Tìm, Lớp, "…" chứa phần còn lại); dòng cảnh báo thành chip có số, bấm mở danh sách. Kiểm tra ở 375 × 812 và 768 × 1024 bằng harness/trình duyệt trong ứng dụng.

## 6. Kiểm chứng (mỗi việc)

- `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/gis/three` cộng test mới; `npx tsc --noEmit`; test Java cho endpoint mới (RBAC: ngoài địa bàn bị từ chối).
- Đăng nhập `cskv_thanh` trên local và kiểm tra:
  - Việc 1: ấp Trung Chánh 2 hiện chiều cao mới (kể cả khoảng 530 khối đã lưu trong DB); "Xác nhận số tầng" lưu được và hiện "Cán bộ đã xác minh" sau khi tải lại.
  - Việc 2: thời gian đến khi thấy nhà của ấp (đo, ghi lại); hẻm thấy được ở tầm phố.
  - Việc 3: chụp mặt tiền, ảnh hiện trong bảng và dán lên mặt tiền.
- Các chức năng phải giữ được thử lại thủ công: chọn, lọc, sửa thuộc tính, vẽ/di chuyển, liên kết hộ, chụp ảnh canvas, toàn màn hình, tắt/bật hiệu ứng Three.js, bản đồ danh sách hộ (roster).
- Không commit. Báo lại danh sách file thay đổi để người dùng review.

## 7. Để lại cho builder

- Cách giải nén/đọc TIFF cụ thể và cấu trúc module của script (miễn là không thêm phụ thuộc).
- Kích thước ô bù lệch (khoảng 1 km) và ngưỡng, nếu số liệu thực tế cho thấy cần chỉnh. Ghi lý do vào báo cáo.
- Cách `field-effects.js` nhận thêm feature (thêm từng đợt hay dựng lại theo ấp), theo kết quả đo.
- Chi tiết shader mặt tiền (tỉ lệ cửa, màu cửa cuốn), trong bảng màu hiện có.
- Màu nhựa đường và độ trong suốt lớp đường, lấy từ token có sẵn.

## 8. Các quyết định Claude tự đưa ra

- Branch tách từ `feature/ui-page-shell`. File đang sửa dở `infra/vps/PRODUCTION-CUTOVER.md` được giữ nguyên, không đụng tới.
- Việc 2 dùng **chia file theo ấp** thay vì ô vector PostGIS như đề xuất ban đầu (lý do ở mục 4).
- Màu mái lấy từ ảnh offline **không dời**; chiều cao Google lấy **có dời**.
- Số tầng = chiều cao ÷ 3,5 m, theo quy ước đang dùng trong trình sửa thuộc tính.
- Khối có chiều cao Google giữ màu tường, màu mái và kiểu mái theo mã băm. Bảng thông tin ghi "màu sắc minh họa".
- Thêm `hamletIds` vào API `/access`; ranh ấp cho script chia file lấy từ DB.
- Bộ nạp hỗ trợ nạp theo ấp/điểm cho các chức năng cần nhà ở ấp chưa nạp.
- Ảnh khối nhà lưu trong kho đính kèm với `owner_kind='BUILDING'`; ảnh thu nhỏ do client tạo; không lưu hướng la bàn.

## 9. Quyết định của người dùng (09/12/2026)

- Thứ tự Việc 1 → 2 → 3, trên branch mới, không commit trước khi review.
- Bản lưu DB còn ước tính lấy chiều cao từ file nền khi trộn; không sửa DB.
- Chưa có mạng ra ngoài/mã Mapillary → bỏ Mapillary khỏi đợt này.
- Tắt màu mái từ ảnh vệ tinh offline cho tới khi rõ giấy phép.

# Bản đồ 3D Việc 3: ảnh thực tế gắn khối nhà, mặt tiền, giao diện điện thoại — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cán bộ chụp ảnh mặt tiền gắn với khối nhà, thấy ảnh ngay đầu bảng khối nhà; nhà 3D có mặt tiền quay ra đường (cửa cuốn tầng trệt, cửa sổ tầng trên) và dán ảnh thật lên mặt tiền; giao diện điện thoại gọn, bản đồ chiếm ≥ 75 % chiều cao 375 × 812.

**Architecture:** Bảng mới `gis_building_photo` làm chủ sở hữu ảnh trong kho đính kèm dùng chung (`owner_kind='BUILDING'`). API `/api/gis/field-buildings/{id}/photos` kiểm tra quyền như PUT khối nhà. Worker hình học tính cạnh mặt tiền từ mạng đường (đã có ở Việc 2) và mã hóa vào thuộc tính `aEdge` sẵn có; shader vẽ cửa cuốn/cửa sổ theo cờ này. Một module Three.js nhỏ vẽ mặt phẳng ảnh cho tối đa 30 khối gần camera.

**Tech Stack:** Spring Boot + Liquibase + JdbcTemplate, React + TS, MapLibre GL 5, Three.js `ShaderMaterial`/`Mesh` sẵn có, Vitest, JUnit.

**Spec:** `docs/superpowers/specs/2026-12-09-ban-do-3d-thuc-dia-design.md` (Việc 3 và mục 5.3)

## Global Constraints

- Không commit. Không thêm phụ thuộc. Không tải gì từ Internet. Không gọi Mapillary/Google lúc chạy.
- Giữ MapLibre + Three.js chung canvas; chỉ dùng `ShaderMaterial`/`Mesh` có sẵn; không OrbitControls, post-processing, shadow map, GLTF/loader, WebGPU. Đo `renderer.info` trước/sau khi đổi shader hoặc thêm mesh.
- Ảnh: JPEG khoảng 1280 px từ `InspectionCameraModal`; ảnh thu nhỏ 512 px do client tạo; giới hạn 5 MB/ảnh (`AttachmentStorage.MAX_IMAGE_BYTES`). Không lưu hướng la bàn.
- Ảnh đầu tiên của một khối tự là ảnh mặt tiền (`use_as_facade = true`); mỗi khối tối đa một ảnh mặt tiền.
- Mọi thêm/xóa/đổi mặt tiền/cắt ảnh ghi `rbac.audit`. Endpoint ảnh kiểm tra quyền và địa bàn như PUT khối nhà; ngoài địa bàn bị từ chối.
- Ảnh kiểm tra của hộ đã liên kết được liệt kê kèm, chỉ đọc, không dùng làm mặt tiền.
- Mặt tiền: cạnh dài ≥ 2 m có trung điểm gần đường nhất trong vòng 15 m. Không có đường trong 15 m thì giữ cách vẽ hiện tại. Không thêm thuộc tính đỉnh mới: mã hóa vào `aEdge`.
- Mặt phẳng ảnh đặt sát ngoài tường 5 cm, cao bằng khối; tối đa 30 khối gần camera, dùng bản 512 px, giải phóng texture khi ra khỏi tầm.
- Giao diện điện thoại: thanh công cụ một hàng (2D/3D, Vị trí của tôi, Tìm, Lớp, "…"); cảnh báo hộ chưa khớp thành chip có số, bấm mở danh sách; bản đồ ≥ 75 % chiều cao ở 375 × 812; kiểm tra thêm 768 × 1024.
- Giữ MASTER.md (bảng màu xanh hành chính, font hiện có), tiếng Việt dễ đọc, bàn phím truy cập được, vùng chạm ≥ 44 px trên điện thoại.
- Giữ mọi chức năng đã có (chọn, lọc, sửa, xác nhận số tầng, vẽ/di chuyển, liên kết hộ, chụp PNG, toàn màn hình, Three.js bật/tắt, roster, tải theo ấp của Việc 2).

## Review Focus

1. Khối chỉ có trong file nền (chưa có bản ghi DB) được chụp ảnh lần đầu → khối được lưu trước, rồi ảnh mới tải lên; không mất ảnh (test ở Task 2).
2. Xóa ảnh đang là mặt tiền → ảnh mới nhất còn lại trở thành mặt tiền; hết ảnh thì không còn mặt phẳng ảnh (test ở Task 1 và Task 5).
3. Người ngoài địa bàn gọi GET/POST/DELETE/PATCH ảnh → 403; ảnh hộ không thuộc phạm vi không bị liệt kê (test ở Task 1).
4. Ảnh tải lỗi mạng giữa chừng → thông báo rõ, nút thử lại, không để lại ảnh "ma" trong danh sách (test ở Task 2).
5. Footprint nhiều cạnh ngắn (< 2 m) hoặc MultiPolygon → không ném lỗi, chọn đúng một cạnh hoặc không cạnh nào (test ở Task 4).

---

### Task 1: Backend lưu ảnh theo khối nhà

**Files:**
- Create: `src/main/resources/config/liquibase/changelog/20261210000000_gis_building_photo.xml` (+ include trong `master.xml` sau `20261120000000_boarding_house.xml`)
- Create: `src/main/java/com/policemanagement/com/service/gis/BuildingPhotoService.java`, `src/main/java/com/policemanagement/com/web/rest/GisBuildingPhotoResource.java`
- Test: `src/test/java/com/policemanagement/com/web/rest/GisBuildingPhotoResourceTest.java`

**Interfaces (Produces):**
- Bảng `gis_building_photo(id uuid pk, building_id varchar(120) not null, household_id bigint null, hamlet_id bigint not null references hamlet(id), taken_at timestamptz not null default now(), lat double precision null, lon double precision null, use_as_facade boolean not null default false, created_by varchar(255) not null)`; index `(building_id, taken_at desc)`; unique partial index một mặt tiền mỗi khối. Ràng buộc `attachment_owner_kind_check` thêm `'BUILDING'`. Rollback như changelog `20261116010000`.
- Mỗi ảnh có trong kho đính kèm, owner = `gis_building_photo.id`: category `full` (is_primary), `thumb` (512 px), và tùy chọn `rectified` (Task 3).
- REST (tiền tố `/api/gis/field-buildings/{buildingId}/photos`):
  - `GET` → `{ photos: BuildingPhoto[], householdPhotos: HouseholdPhotoRef[] }`. `BuildingPhoto = { id, takenAt, useAsFacade, lat, lon, hasRectified, createdBy }`, mới nhất trước. `HouseholdPhotoRef = { householdId, id, url, caption, category, timestamp }` từ `InspectionPhotoService.list` của các hộ trong `householdIds` của khối mà người xem được xem.
  - `POST` body `{ full: dataUrl, thumb: dataUrl, lat?, lon?, householdId? }` → `BuildingPhoto` (201). Yêu cầu khối đã có trong `gis_field_building`; không có → 409 `"Khối nhà chưa được lưu"`.
  - `GET /{photoId}/content?variant=full|thumb|rectified` → bytes + mime; `rectified` không có thì 404.
  - `PATCH /{photoId}` body `{ useAsFacade: true }` → bỏ cờ ảnh khác của khối, đặt cờ ảnh này.
  - `PUT /{photoId}/rectified` body `{ image: dataUrl }` → lưu/ghi đè biến thể `rectified`.
  - `DELETE /{photoId}` → xóa mọi biến thể; nếu là mặt tiền thì ảnh mới nhất còn lại thành mặt tiền.
  - `GET /api/gis/field-buildings/facade-photos` → `[{ buildingId, photoId, variant: 'rectified'|'thumb' }]` cho các khối người xem được xem.
- Quyền: `rbac.permission("canViewField3DMap")` cho GET; ghi thì như PUT khối nhà (cùng kiểm tra `canManageMapGeometry` trên hình học đã lưu của khối). `hamlet_id` = ấp đầu tiên (theo id) có ranh chứa tâm khối (dùng `TerritoryGeometry` sẵn có); không có → 400.

- [ ] **Step 1: Test thất bại** `GisBuildingPhotoResourceTest`: POST ảnh đầu tiên → `useAsFacade true`; ảnh thứ hai → `false`; PATCH đổi mặt tiền → chỉ một ảnh có cờ; DELETE ảnh mặt tiền → ảnh mới nhất còn lại có cờ (Review Focus 2); người ngoài địa bàn GET/POST/PATCH/DELETE → 403 (Review Focus 3); khối chưa lưu → 409; ảnh > 5 MB → 400; `facade-photos` chỉ trả khối trong phạm vi; mỗi thao tác ghi audit.
- [ ] **Step 2:** `./mvnw -ntp test -Dtest=GisBuildingPhotoResourceTest -Dskip.npm -Dskip.installnodenpm` → FAIL.
- [ ] **Step 3:** Cài đặt theo kiểu `InspectionPhotoService`/`AttachmentRecords`.
- [ ] **Step 4:** Chạy lại cùng lệnh, cộng `GisFieldBuildingResourceTest,GisSecurityTest` → PASS.

---

### Task 2: Ảnh trong bảng khối nhà và nút "Chụp mặt tiền"

**Files:**
- Create: `src/main/webapp/app/gis/services/buildingPhotoService.ts`, `src/main/webapp/app/gis/utils/imageResize.ts` (+ spec), `src/main/webapp/app/gis/components/BuildingPhotoStrip.tsx` (+ spec)
- Modify: `src/main/webapp/app/gis/components/InspectionCameraModal.tsx` (thêm prop tùy chọn `onSaveImage?: (dataUrl: string, caption: string) => Promise<void>`; có prop này thì không gọi `addInspectionPhotoToHousehold`, không bắt buộc `household`), `FieldHouseMap.tsx` (đặt `BuildingPhotoStrip` ngay dưới dòng tiêu đề khối nhà).

**Interfaces (Produces):**
- `resizeImage(dataUrl: string, maxSide: number, quality = 0.82): Promise<string>` (JPEG data URL; cạnh dài ≤ `maxSide`, giữ tỉ lệ).
- `buildingPhotoService`: `list(buildingId)`, `upload(buildingId, { full, thumb, lat?, lon?, householdId? })`, `setFacade(buildingId, photoId)`, `remove(buildingId, photoId)`, `saveRectified(buildingId, photoId, image)`, `contentUrl(buildingId, photoId, variant)`, `facadePhotos()`.
- `<BuildingPhotoStrip house canManage onBeforeUpload={() => Promise<void>} />`: ảnh khối (mới nhất trước, bản `thumb`), nhãn "Mặt tiền" trên ảnh đang dùng; ảnh hộ đã liên kết sau đó, nhãn "Ảnh hồ sơ hộ"; nút "Chụp mặt tiền" (chỉ khi `canManage`); trong màn xem ảnh: "Dùng làm mặt tiền", "Xóa ảnh", "Cắt thẳng mặt tiền" (Task 3). `onBeforeUpload` lưu khối nếu chưa có bản ghi DB (dùng `persist` sẵn có trong `FieldHouseMap`).
- Thông báo lỗi tải lên: `'Chưa tải được ảnh. Kiểm tra kết nối rồi thử lại.'` kèm nút "Thử lại"; danh sách không thêm ảnh khi lỗi.

- [ ] **Step 1: Test thất bại:** `resizeImage` với ảnh 2000×1000 giả lập (mock canvas) trả 512×256; strip hiện ảnh mới nhất trước và nhãn "Mặt tiền"; người không có quyền không thấy "Chụp mặt tiền"; khối chưa lưu → `onBeforeUpload` được gọi trước `upload` (Review Focus 1); `upload` reject → câu lỗi trên, không thêm ảnh (Review Focus 4); `InspectionCameraModal` có `onSaveImage` → không gọi `addInspectionPhotoToHousehold`.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/components/BuildingPhotoStrip.spec.tsx src/main/webapp/app/gis/utils/imageResize.spec.ts src/main/webapp/app/gis/components/InspectionCameraModal.spec.tsx` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`, `npx tsc --noEmit`, eslint → PASS.

---

### Task 3: Cắt thẳng mặt tiền bằng 4 điểm góc

**Files:**
- Create: `src/main/webapp/app/gis/utils/perspective.ts` (+ spec), `src/main/webapp/app/gis/components/FacadeCropEditor.tsx` (+ spec)
- Modify: `BuildingPhotoStrip.tsx` (mở editor từ "Cắt thẳng mặt tiền")

**Interfaces (Produces):**
- `homography(src: [x,y][4], dst: [x,y][4]): number[]` (ma trận 3×3, 9 số).
- `rectify(image: ImageData, corners: [x,y][4] /* TL,TR,BR,BL theo pixel ảnh */, outW: number, outH: number): ImageData` (lấy mẫu song tuyến tính qua nghịch đảo homography).
- `<FacadeCropEditor imageUrl onSave={(dataUrl) => Promise<void>} onCancel />`: 4 núm góc kéo được bằng chuột/chạm; bàn phím: Tab chọn góc, phím mũi tên dịch 1 px (Shift: 10 px); nút "Lưu mặt tiền đã cắt" → `rectify` ra ảnh cạnh dài 512 px giữ tỉ lệ cạnh trung bình → `saveRectified`.

- [ ] **Step 1: Test thất bại:** `homography` của hình vuông đơn vị sang chính nó ≈ ma trận đơn vị (sai số 1e-9); `rectify` một ảnh 4×4 có góc là hình chữ nhật trục → kết quả trùng ảnh cắt; một tứ giác nghiêng biết trước → pixel giữa đúng màu; editor: phím mũi tên dịch góc đang chọn đúng 1 px.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/utils/perspective.spec.ts src/main/webapp/app/gis/components/FacadeCropEditor.spec.tsx` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại cộng toàn bộ `src/main/webapp/app/gis` và `tsc` → PASS.

---

### Task 4: Mặt tiền quay ra đường trong worker và shader

**Files:**
- Create: `src/main/webapp/app/gis/three/facade.js` (+ `facade.spec.ts`)
- Modify: `src/main/webapp/app/gis/three/geometry.js`, `geometry.worker.js`, `buildings.js` (shader), `field-effects.js` (nhận `roads` trong options), `FieldHouseMap.tsx` (truyền đoạn đường đã nạp từ `loadRoads()` của Việc 2 vào `attachFieldEffects`)
- Test: `src/main/webapp/app/gis/three/pipeline.spec.ts`

**Interfaces (Produces):**
- `facadeEdgeIndex(ring: [x,y][] /* mét, hệ tọa độ cục bộ của worker */, roadIndex, { minEdge = 2, maxDistance = 15 }): number` → chỉ số cạnh mặt tiền hoặc `-1`.
- `buildRoadIndex(segments: [[x,y],[x,y]][] /* mét cục bộ */, cell = 20)` → lưới tra cứu đoạn đường gần.
- Mã hóa: cạnh mặt tiền đánh dấu trong `aEdge` (ví dụ cộng hằng `FACADE_FLAG` vào thành phần không âm hiện có); ghi rõ cách mã hóa và cách shader giải mã trong `three/README.md`. Không thêm `BufferAttribute` mới.
- Shader (`buildings.js`): mặt tiền: tầng trệt dạng cửa cuốn (sọc ngang), tầng trên cửa sổ/ban công; mặt khác cửa sổ thưa. Không có mặt tiền (`-1`) → giữ nguyên cách vẽ hiện tại.

- [ ] **Step 1: Test thất bại** `facade.spec.ts`: hình chữ nhật 6 × 12 m, đường song song cạnh dài cách 4 m → chọn cạnh đó; đường cách 20 m → `-1`; footprint có các cạnh < 2 m cạnh đường → bỏ qua cạnh ngắn; MultiPolygon/vòng có đỉnh trùng → không ném lỗi (Review Focus 5). `pipeline.spec.ts`: geometry đầu ra có đúng một mặt tường mang cờ mặt tiền cho footprint gần đường, số thuộc tính đỉnh không đổi.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/three` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại cộng `src/main/webapp/app/gis` và `tsc` → PASS. Ghi trong report kích thước bộ đệm đỉnh trước/sau cho cùng tập test (phải bằng nhau).

---

### Task 5: Dán ảnh thật lên mặt tiền

**Files:**
- Create: `src/main/webapp/app/gis/three/facadePhotos.js` (+ `facadePhotos.spec.ts`)
- Modify: `field-effects.js` (thêm `setFacadePhotos(list)`), `FieldHouseMap.tsx` (gọi `buildingPhotoService.facadePhotos()` sau khi tải, cập nhật sau mỗi thao tác ảnh)

**Interfaces (Produces):**
- `createFacadePhotoLayer(scene, { maxActive = 30, loadTexture: (url) => Promise<THREE.Texture>, offsetMeters = 0.05 })` → `{ setPhotos(list: { buildingId, url, edge: [[x,y],[x,y]], height }[]), update(cameraLocal: [x,y,z]), dispose() }`. Mỗi ảnh là một `Mesh(PlaneGeometry)` với `ShaderMaterial` lấy mẫu texture, đặt ở cạnh mặt tiền dời ra ngoài 5 cm theo pháp tuyến ngoài, cao bằng `height`.
- `update` giữ tối đa 30 khối gần camera nhất có texture; khối ra khỏi top 30 thì `texture.dispose()`, `geometry.dispose()`, `material.dispose()`.
- URL ưu tiên `variant=rectified`, không có thì `thumb`. Ảnh tải bằng `fetch` có cookie phiên → `createImageBitmap` → `THREE.Texture`.
- Cạnh và chiều cao lấy từ cùng kết quả worker (Task 4); khối không có cạnh mặt tiền thì dùng cạnh dài nhất gần đường nhất của bbox, nếu vẫn không có thì bỏ qua.

- [ ] **Step 1: Test thất bại:** 40 ảnh, camera ở giữa → đúng 30 mesh có texture, 10 xa nhất không có; dời camera → texture rời top 30 được `dispose` (đếm bằng spy); `setPhotos([])` → không còn mesh (Review Focus 2); mặt phẳng nằm ngoài tường 5 cm (kiểm tra tọa độ đỉnh).
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/three/facadePhotos.spec.ts` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/gis`, `tsc` → PASS.

---

### Task 6: Giao diện điện thoại

**Files:**
- Modify: `FieldHouseMap.tsx` (thanh công cụ, chip cảnh báo), `FieldHouseMap.css`
- Test: `FieldHouseMap.spec.tsx`

**Interfaces:** ở chiều rộng < 768 px:
- Thanh công cụ một hàng: "2D/3D", "Vị trí của tôi", "Tìm", "Lớp", nút "…" (`aria-label="Công cụ khác"`) mở menu chứa các nút còn lại (Đặt lại, góc nhìn, Vẽ khối nhà, Khoanh vùng, Chụp ảnh PNG, Tắt hiệu ứng Three.js, Toàn màn hình).
- Dòng cảnh báo "N hộ/nhóm địa chỉ…" thành chip `aria-label="N hộ chưa khớp khối nhà"` hiện số N; bấm mở danh sách như hiện nay.
- Bản đồ chiếm ≥ 75 % chiều cao ở 375 × 812. Từ 768 px trở lên giữ bố cục hiện tại.

- [ ] **Step 1: Test thất bại** (giả lập `matchMedia` < 768 px): chỉ 5 nút trên thanh; bấm "…" thấy "Chụp ảnh PNG"; chip hiện số và mở danh sách; ≥ 768 px vẫn thấy đủ nút như cũ.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx` → FAIL.
- [ ] **Step 3:** Cài đặt; chỉ dùng token/lớp CSS có sẵn; vùng chạm ≥ 44 px.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`, `tsc`, eslint → PASS.

---

### Task 7: Kiểm chứng trên app và tài liệu (controller làm)

- [ ] **Step 1:** Khởi động lại backend để migration và endpoint mới có hiệu lực (người dùng làm nếu backend do họ chạy).
- [ ] **Step 2:** Trong trình duyệt ứng dụng (cskv_thanh): chụp/tải ảnh mặt tiền cho một khối (dùng ảnh tổng hợp do script tạo, không dùng ảnh người thật), thấy ảnh đầu bảng, đổi mặt tiền, cắt thẳng, xóa; ảnh hiện trên mặt tiền 3D; mặt tiền quay ra đường ở tầm phố; giao diện 375 × 812 và 768 × 1024 (đo tỉ lệ chiều cao bản đồ). Ghi `renderer.info` trước/sau Task 4 và khi có 30 ảnh.
- [ ] **Step 3:** Chạy `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`, `npx vitest run --root . scripts/open-buildings`, `npx tsc --noEmit`, `./mvnw -ntp test -Dtest=GisBuildingPhotoResourceTest,GisFieldBuildingResourceTest,GisSecurityTest -Dskip.npm -Dskip.installnodenpm`. Ghi kết quả vào `docs/administration-design-validation.md`; cập nhật `three/README.md`.
- [ ] **Step 4:** `git status`, `git diff --stat`. Không commit.

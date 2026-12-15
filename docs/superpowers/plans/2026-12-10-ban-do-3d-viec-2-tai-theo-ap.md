# Bản đồ 3D Việc 2: tải theo ấp, lớp đường và hẻm — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cán bộ một ấp thấy khối nhà của ấp mình nhanh (mục tiêu ≤ 5 giây, Chrome "Fast 4G" + CPU chậm 4×, chỉ báo số đã đo), và ở tầm phố nhìn rõ mặt đường, lối vào hẻm.

**Architecture:** Script Node chia `badiem-houses.geojson` thành 51 file theo ấp + `_outside.json` + `index.json`, với ranh ấp lấy từ DB local. Frontend dùng bộ nạp theo ấp: nạp ấp của người xem trước (theo `hamletIds` mới trong `/access`), các ấp khác nạp khi khung nhìn chạm tới hoặc khi chức năng cần (`loadAt`). Lớp mặt đường là polygon dựng từ `/api/gis/roads` (dùng chung dữ liệu với chỉ đường), vẽ dưới lớp nhà.

**Tech Stack:** Node 22 (chỉ built-in), React + TypeScript, MapLibre GL 5, Three.js custom layer có sẵn, Spring Boot, Vitest, JUnit.

**Spec:** `docs/superpowers/specs/2026-12-09-ban-do-3d-thuc-dia-design.md` (mục Việc 2 và 5.2)

## Global Constraints

- Không commit. Người dùng review trên branch `feature/field-map-3d-realism`.
- Không thêm phụ thuộc npm/Maven/Python. Script chỉ dùng built-in của Node; không GDAL, không driver Postgres (ranh ấp xuất bằng `psql` trong container `police-postgis-1`, DB `Monolithic`, user `Monolithic`).
- Không tải gì từ Internet trong Việc 2.
- Giữ MapLibre + Three.js chung một canvas; không OrbitControls, post-processing, shadow map, GLTF, WebGPU. Đo bằng `renderer.info` trước khi tuyên bố cải thiện hiệu năng.
- Giữ RBAC và kiểm tra địa bàn. File `/content/data/houses/**` yêu cầu đăng nhập, như `badiem-houses.geojson`.
- Giữ nguyên các chức năng: chọn, lọc, sửa thuộc tính, xác nhận số tầng, vẽ/di chuyển, liên kết hộ, chụp ảnh PNG, toàn màn hình, tắt/bật Three.js, bản đồ roster, tải ảnh vệ tinh offline. Giới hạn 20 tầng / 70 m.
- `badiem-houses.geojson` vẫn là nguồn gốc cho script; frontend không tải file này nữa.
- Bản ghi đã lưu (`/api/gis/field-buildings`) vẫn tải đủ như hiện nay và gộp qua `mergeSavedHouse`.
- Tọa độ lượng tử về 7 chữ số thập phân, JSON không khoảng trắng.
- Độ rộng mặt đường: chính 8 m, phụ 5 m, hẻm 2,5 m. Lớp đường là `fill` dưới lớp nhà, màu lấy từ token có sẵn, bật/tắt trong "Layer & bộ lọc", mặc định bật.
- Viewport: tối đa 2 request ấp song song; debounce khi khung nhìn đổi.
- Người có quyền toàn xã: tải theo khung nhìn, không tải trước cả 51 ấp.
- Vitest cho `scripts/` chạy với `--root .` (gốc config là `src/main/webapp`).

## Review Focus

1. Ấp ranh MultiPolygon hoặc có lỗ: tâm nhà nằm trong lỗ → không thuộc ấp đó (test ở Task 1).
2. Người xem không có `hamletIds` (toàn xã, hoặc tài khoản chưa gán ấp) → màn "Đang tải" vẫn tắt, nạp theo khung nhìn (test ở Task 4).
3. Một file ấp lỗi mạng → các ấp khác vẫn hiện; có thông báo và thử lại được khi khung nhìn đổi (test ở Task 3).
4. Bản ghi DB của khối thuộc ấp chưa nạp → vẫn hiện từ dữ liệu DB, và khi ấp nạp sau thì không bị nhân đôi hay mất thuộc tính đã lưu (test ở Task 4).
5. Tìm tọa độ / nhảy tới hộ ở ấp chưa nạp → nạp ấp đó rồi mới chọn khối (test ở Task 4).

---

### Task 0: Đo mốc thời gian hiện tại (controller làm)

**Files:** ghi chú vào `.superpowers/sdd/.../baseline.md` (sẽ chép vào `docs/administration-design-validation.md` ở Task 6).

- [ ] **Step 1:** Viết script CDP tạm trong scratchpad (không vào repo). Script mở Chrome có sẵn, áp `Network.emulateNetworkConditions` theo preset "Fast 4G" của bản Chrome đang cài (đọc giá trị preset từ DevTools và ghi vào kết quả) và `Emulation.setCPUThrottlingRate({rate: 4})`. Đăng nhập local bằng tài khoản test, mở `/dashboard?tab=field-3d-map`, đo từ lúc điều hướng tới lúc layer `houses` có feature trong khung nhìn (`map.queryRenderedFeatures` khác rỗng) hoặc lỗi.
- [ ] **Step 2:** Chạy 3 lần cho tài khoản một ấp, ghi trung vị và các lần chạy. Không commit.

---

### Task 1: Script chia file theo ấp

**Files:**
- Create: `scripts/split-badiem-houses.mjs`, `scripts/open-buildings/split.mjs`, `scripts/open-buildings/split.spec.ts`
- Create (sinh ra): `src/main/webapp/content/data/houses/index.json`, `.../houses/{code}.json` (51 file), `.../houses/_outside.json`

**Interfaces (Produces):**
- `split.mjs`:
  - `pointInGeometry(point: [number, number], geometry: Polygon | MultiPolygon): boolean` (even-odd, có lỗ).
  - `featureCenter(feature): [number, number]`: trung bình đỉnh vòng ngoài, bỏ đỉnh đóng lặp.
  - `quantize(geometry, digits = 7)`.
  - `assignHamlets(features, hamlets: {id, code, name, geometry}[]): Map<string, feature[]>`: khóa là `code`, nhà không thuộc ấp nào vào khóa `'_outside'`. Một nhà chỉ thuộc một ấp (ấp đầu tiên theo `id` tăng dần chứa tâm).
  - `buildIndex(groups, hamlets, { boundaryVersion }): Index`.
- `index.json`: `{ version: 1, boundaryVersion: string, generatedFrom: 'badiem-houses.geojson', hamlets: [{ id: number|null, code: string, name: string, file: string, bbox: [w,s,e,n], count: number, bytes: number, sha256: string }] }`. Mục `_outside` có `id: null`, `code: '_outside'`, `name: 'Ngoài ranh ấp'`.
- File ấp: `FeatureCollection` cùng shape feature với `badiem-houses.geojson`, thứ tự feature giữ như file gốc.
- CLI: `node scripts/split-badiem-houses.mjs --boundaries <file.json> [--write]`. Không `--write` thì chỉ in bảng (mã ấp, số khối, KB). `<file.json>` là FeatureCollection ranh ấp xuất từ DB (xem Step 5).

- [ ] **Step 1: Viết test thất bại** `split.spec.ts`:
  - `pointInGeometry` đúng với MultiPolygon và đúng với điểm trong lỗ (`false`).
  - `assignHamlets` với 2 ấp vuông kề nhau và 3 nhà (1 trong A, 1 trong B, 1 ngoài) → `A:1, B:1, _outside:1`; nhà nằm đúng biên chung chỉ vào 1 ấp.
  - `quantize` đưa `106.123456789` → `106.1234568`.
  - `buildIndex`: `bytes` và `sha256` khớp chuỗi JSON đã ghi; `bbox` bao đúng các nhà.
- [ ] **Step 2:** `npx vitest run --root . scripts/open-buildings/split.spec.ts` → FAIL.
- [ ] **Step 3:** Cài đặt `split.mjs` và CLI. CLI ghi file tạm rồi đổi tên; xóa file ấp cũ không còn trong index.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Xuất ranh từ DB local (chỉ đọc):
  `docker exec police-postgis-1 psql -U Monolithic -d Monolithic -At -c "select json_build_object('type','FeatureCollection','features',json_agg(json_build_object('type','Feature','geometry',coalesce(boundary_geo_json::json->'geometry',boundary_geo_json::json),'properties',json_build_object('id',id,'code',code,'name',name,'boundaryVersion',boundary_geo_json::json->'properties'->>'boundaryVersion')) order by id)) from hamlet where boundary_geo_json is not null" > target/hamlet-boundaries.json`
  rồi `node scripts/split-badiem-houses.mjs --boundaries target/hamlet-boundaries.json --write`. Expected: 51 file ấp + `_outside.json`; tổng số khối = 79.109; Trung Chánh 2 (`27592-TRUNGCHANH-2`) khoảng 1.600 khối. Báo bảng số khối/KB trong report.

---

### Task 2: API `/access` có `hamletIds`; bảo vệ và cache file ấp

**Files:**
- Modify: `src/main/java/com/policemanagement/com/web/rest/GisFieldBuildingResource.java` (`access()`), `src/main/java/com/policemanagement/com/service/rbac/RbacService.java` (thêm `mapHamletIds()`)
- Modify: `src/main/java/com/policemanagement/com/config/SecurityConfiguration.java:94-95`
- Test: `src/test/java/com/policemanagement/com/web/rest/GisFieldBuildingResourceTest.java`, test security sẵn có cho `badiem-houses.geojson` (tìm bằng `grep -rn "badiem-houses" src/test`).

**Interfaces (Produces):** `GET /api/gis/field-buildings/access` → `{ global: boolean, territories: GeoJSON[], hamletIds: number[] }`. `hamletIds` là các `hamlet.id` thuộc `areas()` của người xem có ranh hợp lệ (cùng tập với `mapTerritories()`), rỗng khi `global`.

- [ ] **Step 1: Test thất bại:** người dùng một ấp nhận `hamletIds` = [id ấp đó]; người toàn xã nhận `[]`; `GET /content/data/houses/index.json` không đăng nhập bị chặn như `badiem-houses.geojson`.
- [ ] **Step 2:** `./mvnw -ntp test -Dtest=GisFieldBuildingResourceTest -Dskip.npm -Dskip.installnodenpm` (và lớp test security tương ứng) → FAIL.
- [ ] **Step 3:** Cài đặt. Thêm `/content/data/houses/**` vào hai dòng `requestMatchers` GET/HEAD. Cache: giữ cấu hình `StaticResourcesWebConfiguration` hiện có; frontend thêm `?v={sha256 8 ký tự đầu}` vào URL file ấp (Task 3) để đổi nội dung thì đổi URL.
- [ ] **Step 4:** Chạy lại → PASS.

---

### Task 3: Bộ nạp theo ấp (module thuần)

**Files:**
- Create: `src/main/webapp/app/gis/utils/hamletHouseLoader.ts`, `src/main/webapp/app/gis/utils/hamletHouseLoader.spec.ts`

**Interfaces (Produces):**
```ts
export interface HamletIndexEntry { id: number | null; code: string; name: string; file: string; bbox: [number, number, number, number]; count: number; bytes: number; sha256: string }
export interface HamletIndex { version: 1; boundaryVersion: string; hamlets: HamletIndexEntry[] }
export type Bounds = [number, number, number, number];
export interface HamletHouseLoader {
  loadHamlet(id: number | null | '_outside'): Promise<void>;   // theo hamletId; '_outside' = nhà ngoài ranh
  loadAt(lngLat: [number, number]): Promise<void>;             // mọi ấp có bbox chứa điểm
  loadViewport(bounds: Bounds, center: [number, number]): Promise<void>; // ấp có bbox giao khung, gần tâm trước
  loaded(): ReadonlySet<string>;                               // mã ấp đã nạp xong
  failed(): ReadonlySet<string>;
}
export function createHamletHouseLoader(options: {
  index: HamletIndex;
  fetchHamlet: (entry: HamletIndexEntry, signal: AbortSignal) => Promise<FieldHouse[]>;
  onHouses: (houses: FieldHouse[], entry: HamletIndexEntry) => void;
  maxConcurrent?: number; // mặc định 2
  signal?: AbortSignal;
}): HamletHouseLoader;
export function hamletFileUrl(entry: HamletIndexEntry): string; // `/content/data/houses/${entry.file}?v=${entry.sha256.slice(0, 8)}`
```
- Mỗi ấp chỉ tải một lần; gọi trùng khi đang tải trả về cùng promise. Ấp lỗi được ghi vào `failed()`, không ném ra ngoài `loadViewport`; lần gọi sau tải lại ấp đó. `loadHamlet`/`loadAt` ném lỗi để nơi gọi báo người dùng.

- [ ] **Step 1: Test thất bại** (fetch giả, không mạng):
  - 5 ấp giao khung, `maxConcurrent 2` → không lúc nào quá 2 fetch đang chạy; thứ tự bắt đầu theo khoảng cách tâm bbox tới `center`.
  - Gọi `loadHamlet(1)` hai lần song song → `fetchHamlet` chạy 1 lần.
  - Ấp lỗi (Review Focus 3): `loadViewport` vẫn resolve, ấp khác vẫn gọi `onHouses`, `failed()` có mã ấp lỗi; gọi lại `loadViewport` thì thử lại và thành công.
  - `loadAt` trên điểm nằm trong bbox 2 ấp → nạp cả hai.
  - `hamletFileUrl` có `?v=` 8 ký tự.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/utils/hamletHouseLoader.spec.ts` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy lại → PASS.

---

### Task 4: Đưa bộ nạp vào `FieldHouseMap`

**Files:**
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.tsx` (khối tải ~dòng 419–450; tìm nhanh/nhảy tới hộ; thông báo hộ chưa khớp; tự liên kết; effect Three.js ~dòng 1055)
- Test: `src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx`

**Interfaces (Consumes):** Task 2 `hamletIds`; Task 3 `createHamletHouseLoader`, `hamletFileUrl`; `mergeSavedHouse` sẵn có.

Hành vi:
1. Tải song song `index.json`, `/api/gis/field-buildings`, `/access`, `/boundaries`. Bản ghi DB đưa vào `houses` ngay (Review Focus 4).
2. Khi ấp về: với mỗi feature, nếu đã có bản ghi DB cùng `buildingId` thì `mergeSavedHouse(base, saved)`, không thêm bản thứ hai. Cập nhật `houses` một lần cho mỗi ấp.
3. Người một ấp: nạp mọi ấp trong `hamletIds` rồi mới tắt "Đang tải". Không có `hamletIds` (Review Focus 2): tắt "Đang tải" khi bản ghi DB và index về, rồi nạp theo khung nhìn.
4. `moveend` debounce 300 ms → `loadViewport(map.getBounds(), map.getCenter())`.
5. Tìm tọa độ và nhảy tới hộ: `await loadAt(điểm)` trước khi bay/chọn (Review Focus 5). Ấp lỗi → `setNotice('Chưa tải được khối nhà khu vực này. Kiểm tra kết nối rồi thử lại.')`.
6. Thông báo hộ chưa khớp và tự liên kết chỉ xét nhà ở ấp đã nạp; câu thông báo hộ chưa khớp thêm " (trong các ấp đã tải)".
7. Effect Three.js: giữ dựng lại theo `threeHouses`, nhưng tăng debounce từ 200 lên 600 ms để nhiều ấp về liền nhau chỉ dựng một lần. Đo `renderer.info.memory`/`render` và thời gian khung hình trước/sau ở Task 6. Không sửa `field-effects.js` trong Task này.
8. Bỏ hằng `BASE_BUILDINGS_TIMEOUT_MS` nếu không còn dùng.

- [ ] **Step 1: Test thất bại** (mock axios):
  - Người một ấp: chỉ file của ấp đó được gọi trước khi "Đang tải" biến mất; `badiem-houses.geojson` không bao giờ được gọi.
  - Người toàn xã, `hamletIds: []`: "Đang tải" tắt, không file ấp nào được gọi trước sự kiện khung nhìn.
  - Bản ghi DB có `heightSource:'manual'` thuộc ấp nạp sau: số khối cùng `buildingId` luôn là 1, và giữ "Cán bộ đã xác minh".
  - Tìm tọa độ ở ấp chưa nạp: file ấp đó được gọi trước khi khối được chọn.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx` → FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster` và `npx tsc --noEmit` → PASS.

---

### Task 5: Lớp mặt đường

**Files:**
- Modify: `src/main/webapp/app/gis/navigation/roadData.ts` (thêm `loadRoads()` dùng chung một request với `loadRoadGraph()`)
- Create: `src/main/webapp/app/gis/utils/roadSurface.ts`, `src/main/webapp/app/gis/utils/roadSurface.spec.ts`
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.tsx` (source/layer `road-surface` dưới lớp nhà; mục bật/tắt trong "Layer & bộ lọc"), `FieldHouseMap.css` chỉ nếu cần.
- Test: `roadData` spec sẵn có (nếu có), `FieldHouseMap.spec.tsx`.

**Interfaces (Produces):**
- `loadRoads(): Promise<RoadCollection>`: cache theo trang; `loadRoadGraph()` dựng từ chính promise này, chỉ một `GET /api/gis/roads`.
- `roadWidthMeters(type: string): number`: `motorway|trunk|primary|secondary` và các `*_link` → 8; `tertiary|unclassified|residential|living_street` → 5; còn lại (`service|footway|path|track|steps|cycleway`…) → 2,5.
- `roadSurface(collection: RoadCollection): GeoJSON.FeatureCollection<GeoJSON.Polygon, { type: string }>`: mỗi đoạn thẳng thành một hình chữ nhật rộng `roadWidthMeters` (đổi mét → độ theo vĩ độ đoạn), cộng một đa giác 8 cạnh bán kính bằng nửa độ rộng ở mỗi đỉnh để nối liền chỗ rẽ.
- Lớp: `map.addLayer({ id: 'road-surface', type: 'fill', source: 'road-surface', paint: { 'fill-color': <token màu nhựa có sẵn>, 'fill-opacity': 0.85 } }, <id lớp nhà thấp nhất>)`. Lớp bật mặc định, ẩn khi tắt mục "Mặt đường" trong panel. Đường lỗi tải: lớp không hiện, bản đồ vẫn chạy, không báo lỗi chặn.

- [ ] **Step 1: Test thất bại:**
  - `roadWidthMeters('trunk_link') === 8`, `('residential') === 5`, `('service') === 2.5`.
  - `roadSurface` với một đường 2 đoạn dọc kinh tuyến ở vĩ độ 10,85: 2 hình chữ nhật + 3 đa giác nối; hình chữ nhật đoạn `residential` rộng 5 m ± 0,05 m (đo bằng haversine).
  - Hai lần gọi `loadRoads()` và một `loadRoadGraph()` → axios `get('/api/gis/roads')` chạy 1 lần.
  - `FieldHouseMap`: layer `road-surface` được thêm trước layer nhà; bỏ chọn "Mặt đường" → `setLayoutProperty('road-surface','visibility','none')`.
- [ ] **Step 2:** Chạy các spec trên → FAIL.
- [ ] **Step 3:** Cài đặt. Màu: chọn token tối có sẵn trong `FieldHouseMap.css`/`MASTER.md`, ghi tên token trong report.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`, `npx tsc --noEmit`, eslint các file sửa → PASS.

---

### Task 6: Đo lại, kiểm tra trên app, cập nhật tài liệu (controller làm)

**Files:** `docs/administration-design-validation.md`, `src/main/webapp/app/gis/three/README.md` (mục Data: file theo ấp, script chia), `docs/ban-do-3d-du-lieu-chieu-cao.md` (thêm cách chạy script chia).

- [ ] **Step 1:** Khởi động lại backend để Task 2 có hiệu lực (hỏi người dùng nếu backend đang do họ chạy).
- [ ] **Step 2:** Chạy lại script đo Task 0, cùng cấu hình, 3 lần. Ghi trước/sau. Chỉ ghi "đạt ≤ 5 giây" nếu trung vị đo được ≤ 5 giây.
- [ ] **Step 3:** Trong trình duyệt ứng dụng: ấp Trung Chánh 2 hiện đủ nhà; kéo sang ấp khác thì nhà nạp thêm; tìm tọa độ ở ấp khác chọn được khối; ở tầm phố thấy mặt đường và lối vào hẻm; tắt/bật "Mặt đường"; tắt/bật Three.js; xác nhận số tầng vẫn lưu được; không lỗi console. Ghi `renderer.info.render.calls`/`triangles` và thời gian khung hình khi ấp thứ hai nạp.
- [ ] **Step 4:** Chạy `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster`, `npx vitest run --root . scripts/open-buildings`, `npx tsc --noEmit`, `./mvnw -ntp test -Dtest=GisFieldBuildingResourceTest -Dskip.npm -Dskip.installnodenpm`; ghi đầu ra thật.
- [ ] **Step 5:** `git status`, `git diff --stat`. Không commit.

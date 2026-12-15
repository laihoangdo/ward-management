# Bản đồ 3D, Việc 1: chiều cao thật (kế hoạch triển khai)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay chiều cao giả của 79.109 khối nhà bằng chiều cao Google Open Buildings 2.5D (2023), có bù lệch vị trí, ghi rõ nguồn, và cho cán bộ xác nhận số tầng.

**Architecture:**
- Một script Node không phụ thuộc đọc từng phần GeoTIFF của Google (HTTP Range), bù lệch theo vùng 1 km rồi ghi chiều cao vào `badiem-houses.geojson`.
- Frontend tôn trọng `heightSource` ở ba chỗ: khi trộn bản lưu DB, khi dựng Three.js, và khi lưu.
- API kiểm tra giá trị `heightSource`/`heightConfidence`.
- Bảng khối nhà đã chọn hiện nguồn chiều cao và có nút "Xác nhận số tầng".

**Tech Stack:** Node 22+ (`zlib`, `fetch`), Vitest, React + TypeScript, Spring Boot (Java, JUnit).

**Spec:** `docs/superpowers/specs/2026-12-09-ban-do-3d-thuc-dia-design.md` (mục 2 "Việc 1", 5.1, 6, 8, 9).

**Kế hoạch này chỉ gồm Việc 1.** Việc 2 (tải theo ấp, lớp đường) và Việc 3 (ảnh khối nhà, mặt tiền) sẽ có kế hoạch riêng sau khi Việc 1 được review, vì Việc 2 chia file dữ liệu do Việc 1 tạo ra.

## Global Constraints

- Branch `feature/field-map-3d-realism`. **Không commit**: mỗi task kết thúc bằng `git status`, không có bước commit. Không đụng `infra/vps/PRODUCTION-CUTOVER.md`.
- Không thêm phụ thuộc npm/Maven/Python nào.
- Giới hạn 20 tầng / 70 m giữ nguyên ở frontend (`MAX_BUILDING_FLOORS`, `MAX_BUILDING_HEIGHT`) và API (`FieldBuildingWriter.validate`).
- Giá trị `heightSource` hợp lệ: `'google-2.5d-2023'`, `'synthetic-visual-v1'`, `'manual'`. `heightConfidence` là số trong khoảng 0–1.
- Quy đổi số tầng: `levels = clamp(round(height / 3.5), 1, 20)`; chiều cao gợi ý khi xác nhận = số tầng × 3,5 m (`DEFAULT_FLOOR_HEIGHT`).
- Chữ hiển thị nguồn chiều cao (chính xác): `'Ước tính từ vệ tinh (Google, 2023)'`, `'Chưa có số liệu'`, `'Cán bộ đã xác minh'`.
- Không bao giờ gọi chiều cao Google là đã đo/đã xác minh; chỉ `manual` mới hiện "Cán bộ đã xác minh".
- Không sửa dòng nào trong DB. Không ghi đè dữ liệu `manual` khi chạy lại script.
- Ghi nguồn bản đồ: thêm `Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)`.
- **Trước khi tải dữ liệu từ Internet phải báo tên/dung lượng và chờ người dùng đồng ý** (Task 2, Step 4).
- Tiếng Việt rõ nghĩa, điều khiển dùng được bằng bàn phím, theo `design-system/municipal-administration/MASTER.md`.

## Review Focus

1. **Chạy lại script lần hai** phải cho cùng kết quả và không tải lại. Test: `enrich` chạy hai lần trên dữ liệu tổng hợp cho ra file giống hệt (Task 2).
2. **Khối có `appearanceSource:'manual'` nhưng chưa có `heightSource`** (đã sửa màu tay trước đợt này) phải giữ chiều cao đã lưu, không bị file nền đè. Test trong Task 3.
3. **Khối người xem không có quyền** (API trả properties rút gọn, không có `heightSource`) vẫn phải lấy chiều cao từ file nền, không hiện "Cán bộ đã xác minh". Test trong Task 3.
4. **Ô GeoTIFF có giá trị -99** (ranh ô S2) không được tính vào trung vị, và khối nằm giữa hai ô vẫn lấy được pixel từ ô có dữ liệu. Test trong Task 1.
5. **Xác nhận số tầng khi đang offline hoặc API trả 403** phải giữ nguyên chiều cao cũ, báo lỗi, không hiện "đã xác minh". Test trong Task 5.

---

### Task 1: Thư viện đọc Google 2.5D và tính chiều cao (hàm thuần)

**Files:**
- Create: `scripts/open-buildings/cog.mjs`, `scripts/open-buildings/geo.mjs`, `scripts/open-buildings/heights.mjs`
- Test: `scripts/open-buildings/cog.spec.ts`, `scripts/open-buildings/geo.spec.ts`, `scripts/open-buildings/heights.spec.ts`

Logic đã chạy thử ở bước làm thử: `C:\Users\admin\AppData\Local\Temp\claude\s\834328974869\scratchpad\ob-scripts\` (`fetch-window.mjs`, `heights.mjs`, `overlap.mjs`, `shift.mjs`). Tham khảo, nhưng tách thành hàm thuần có test.

**Interfaces (Produces):**
- `cog.mjs`
  - `parseFirstIfd(head: Uint8Array): { width, height, tileWidth, tileHeight, tileOffsets: number[], tileByteCounts: number[], bands: number }`: chỉ TIFF little-endian, không phải BigTIFF; ném lỗi nếu khác.
  - `decodeFloatTile(compressed: Uint8Array, tileWidth: number): Float32Array`: inflate deflate, rồi đảo float predictor 3 (cộng dồn byte theo hàng, ghép 4 mặt phẳng byte big-endian).
  - `tileIndex(band: number, row: number, col: number, tilesAcross: number, tilesDown: number): number` = `band * tilesAcross * tilesDown + row * tilesAcross + col`.
- `geo.mjs`
  - `wgs84ToUtm48(lon: number, lat: number): [number, number]`: EPSG:32648.
  - `rasterizePolygon(rings: number[][][], toPixel: (x, y) => [number, number], width: number, height: number, visit: (i: number, j: number) => void): void`: quét dòng tại tâm pixel, chẵn-lẻ (lỗ được trừ).
- `heights.mjs`
  - Hằng số `BAND = { count: 0, height: 1, presence: 2 }`, `NODATA = -99`, `PRESENCE_MIN = 0.5`, `CONFIDENCE_MIN = 0.3`, `FLOOR_HEIGHT = 3.5`.
  - `buildingHeight(samples: { height: number; presence: number }[]): { height: number; confidence: number } | null`.
  - `bestShift(score: (dxM: number, dyM: number) => number, maxM = 6, stepM = 0.5): { dxM, dyM, score, baseline }`.
  - `levelsFor(height: number): number`.

- [ ] **Step 1: Viết test thất bại**

`geo.spec.ts`:

```ts
it('projects to UTM 48N like PostGIS', () => {
  const [x, y] = wgs84ToUtm48(106.6032, 10.8553);
  expect(x).toBeCloseTo(675245.985, 2);
  expect(y).toBeCloseTo(1200441.796, 2);
});
it('rasterizes a square minus its hole', () => {
  const hits = new Set<string>();
  rasterizePolygon([[[0,0],[10,0],[10,10],[0,10],[0,0]], [[4,4],[6,4],[6,6],[4,6],[4,4]]], (x, y) => [x, y], 20, 20, (i, j) => hits.add(`${i},${j}`));
  expect(hits.size).toBe(100 - 4);
  expect(hits.has('5,5')).toBe(false);
});
```

`cog.spec.ts`: test tự dựng một TIFF nhỏ, không đọc file thật.
- Viết hàm trợ giúp `encodeFloatTile(values: Float32Array, tileWidth)` trong file test, làm ngược lại quy trình: tách byte big-endian thành mặt phẳng, sai phân từng hàng, rồi `zlib.deflateSync`.
- `decodeFloatTile(encodeFloatTile(v, 4), 4)` trả lại đúng `v = [0, 3.5, -99, 62.5, …]` (16 giá trị).
- `parseFirstIfd` đọc đúng `tileWidth: 512`, `tileOffsets.length: 3` từ một header IFD tổng hợp có tag 256/257/277/322/323/324/325.
- `parseFirstIfd` ném lỗi với BigTIFF (magic 43).

`heights.spec.ts`:

```ts
it('takes the median of built pixels and ignores no-data', () => {
  const s = [6, 6.5, 7, 30].map(h => ({ height: h, presence: 0.9 })).concat([{ height: -99, presence: -99 }, { height: 2, presence: 0.1 }]);
  expect(buildingHeight(s)).toEqual({ height: 6.75, confidence: 4 / 5 });
});
it('returns null when no pixel has data', () => {
  expect(buildingHeight([{ height: -99, presence: -99 }])).toBeNull();
});
it('reports low confidence below 0.3 built share', () => {
  expect(buildingHeight([{ height: 5, presence: 0.2 }, { height: 5, presence: 0.1 }, { height: 6, presence: 0.9 }])!.confidence).toBeCloseTo(1 / 3);
});
it('finds the shift that maximises the score and keeps the zero baseline', () => {
  const r = bestShift((dx, dy) => -((dx + 1) ** 2 + (dy - 5.5) ** 2));
  expect([r.dxM, r.dyM]).toEqual([-1, 5.5]);
  expect(r.baseline).toBe(-(1 + 30.25));
});
it('clamps levels to 1–20', () => {
  expect([levelsFor(2.5), levelsFor(6), levelsFor(80)]).toEqual([1, 2, 20]);
});
```

Quy tắc `buildingHeight`:
- Bỏ pixel có `height < 0`.
- `confidence` = số pixel có `presence ≥ 0.5` / số pixel có dữ liệu.
- Nếu có ≥ 4 pixel "có nhà" thì lấy trung vị của chúng, ngược lại lấy trung vị mọi pixel có dữ liệu.
- Kẹp chiều cao về khoảng 2,5–70.

- [ ] **Step 2: Chạy test, kiểm tra thất bại**

Run: `npx vitest run scripts/open-buildings`
Expected: FAIL (module chưa tồn tại).

- [ ] **Step 3: Cài đặt ba module theo Interfaces trên**

- [ ] **Step 4: Chạy test, kiểm tra thành công**

Run: `npx vitest run scripts/open-buildings`
Expected: PASS toàn bộ.

- [ ] **Step 5: `git status` chỉ thấy file mới trong `scripts/open-buildings/`. Không commit.**

---

### Task 2: Script làm giàu dữ liệu `enrich-badiem-houses.mjs`

**Files:**
- Create: `scripts/enrich-badiem-houses.mjs`, `scripts/open-buildings/source.mjs`
- Create (khi chạy thật): `docs/ban-do-3d-du-lieu-chieu-cao.md`
- Modify (khi chạy thật): `src/main/webapp/content/data/badiem-houses.geojson`
- Test: `scripts/open-buildings/enrich.spec.ts`

**Interfaces:**
- Consumes: toàn bộ Task 1.
- Produces:
  - `source.mjs`
    - `createSource({ cacheDir: string, fetchRange: (url, start, end) => Promise<Uint8Array> })` trả về `{ manifests(): Promise<Tile[]>, readTile(tile: Tile, band: number, row: number, col: number): Promise<Float32Array> }`.
    - `Tile = { url, originX, originY, pixel: 0.5, width, height }`.
    - Mỗi khối byte được đệm thành file trong `cacheDir`, đặt tên theo `sha1(url + range)`. Lần chạy sau đọc từ đệm, không gọi `fetchRange`.
  - `enrich.mjs` (export từ `scripts/enrich-badiem-houses.mjs`)
    - `enrichHouses(collection, source, { cellM = 1000 }): Promise<{ collection, report }>`.
    - `report = { counts: { google, synthetic }, levels: Record<1..5, n>, shifts: { cell, dxM, dyM, iou, baselineIou, used: 'local' | 'commune' }[], bytesFetched }`.
  - CLI:
    - `node scripts/enrich-badiem-houses.mjs --plan` in số ô GeoTIFF, số khối 512 px cần đọc và ước tính MB, không tải gì ngoài file chỉ mục.
    - `node scripts/enrich-badiem-houses.mjs --write` ghi file dữ liệu và báo cáo.

Quy tắc (theo spec mục 5.1):
- Kho dữ liệu: `https://storage.googleapis.com/open-buildings-temporal-data/v1/`, file chỉ mục `v1/manifests/*_EPSG_32648_2023_06_30.json`. Đường dẫn ô = `uriPrefix` + `uris[0]` (bỏ tiền tố `gs://open-buildings-temporal-data/`), gốc tọa độ lấy từ `affineTransform`.
- Một pixel lấy từ ô **đầu tiên có giá trị ≥ 0** trong các ô phủ nó (bản làm thử: TC2 nằm giữa ô `3174c…` và `31754…`).
- Bù lệch theo ô 1 km:
  - `score` = IoU giữa mặt nạ ranh nhà đã dời và mặt nạ `presence ≥ 0.5`.
  - Dùng độ dời của ô khi `score - baseline ≥ 0.03` và ô có ≥ 50 khối.
  - Ngược lại dùng trung vị độ dời các ô đạt yêu cầu (`used: 'commune'`).
- Khối được giữ nguyên hoàn toàn khi `heightSource === 'manual'` hoặc `appearanceSource === 'manual'`.
- Khối có `confidence < 0.3` hoặc `null`: giữ `height`/`levels`/`floorHeight` cũ, `heightSource:'synthetic-visual-v1'`, vẫn ghi `heightConfidence` (0 nếu `null`).
- Khối còn lại: `height` làm tròn 0,1; `levels = levelsFor(height)`; `floorHeight: 3.5`; `estimated: true`; `heightSource: 'google-2.5d-2023'`; `heightConfidence` làm tròn 0,01.
- Cập nhật `visualizationProvenance` (cấp collection), thêm `heightSource: { dataset: 'GOOGLE/Research/open-buildings-temporal/v1', year: 2023, licence: 'CC BY 4.0', shifts, scriptVersion: 1, inputSha256 }`. Giữ nguyên mọi `buildingId`/hình học; giữ thứ tự feature.

- [ ] **Step 1: Viết test thất bại** `enrich.spec.ts`, dùng nguồn giả trong bộ nhớ (một ô 512 × 512 tổng hợp có một nhà cao 7 m dời 5 m về bắc, ranh S2 -99 ở nửa trái của ô thứ nhất và dữ liệu thật ở ô thứ hai):
  - `applies the cell shift and writes google height`: khối nhận `height 7`, `levels 2`, `heightSource 'google-2.5d-2023'`, `report.shifts[0].dyM` = 5.
  - `reads pixels from the second tile where the first is -99`.
  - `keeps manual buildings untouched`: feature có `heightSource:'manual'` hoặc `appearanceSource:'manual'` trả về `toEqual` bản gốc.
  - `falls back to synthetic below confidence 0.3`.
  - `is idempotent and cached`: chạy `enrichHouses` hai lần với cùng `cacheDir` (thư mục tạm của test); `JSON.stringify` hai kết quả bằng nhau; `fetchRange` lần hai được gọi 0 lần.
- [ ] **Step 2: Chạy** `npx vitest run scripts/open-buildings/enrich.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Cài đặt `source.mjs` và `enrich-badiem-houses.mjs`** theo Interfaces. `fetchRange` thật dùng `fetch(url, { headers: { Range: 'bytes=a-b' } })`; header 64 KB đầu của mỗi ô được đệm như mọi khối khác.
- [ ] **Step 4: Chạy `node scripts/enrich-badiem-houses.mjs --plan` và DỪNG.** Báo người dùng số ô, số khối và dung lượng ước tính (bản làm thử: khoảng 12 MB cho 1 km²). Chờ người dùng đồng ý trước khi chạy `--write`.
- [ ] **Step 5: Sau khi được đồng ý, chạy** `node --max-old-space-size=4096 scripts/enrich-badiem-houses.mjs --write`. Expected:
  - `badiem-houses.geojson` được cập nhật, `docs/ban-do-3d-du-lieu-chieu-cao.md` có bảng nguồn, phân bố tầng và độ dời theo ô.
  - Đối chiếu ấp Trung Chánh 2 với bản làm thử: 1.637 khối, phần lớn 1–2 tầng, độ dời gần (-1 m, +5,5 m).
- [ ] **Step 6:** `npx vitest run scripts/open-buildings` PASS; `git status` thấy các file trên. Không commit.

---

### Task 3: Frontend tôn trọng nguồn chiều cao

**Files:**
- Modify: `src/main/webapp/app/gis/utils/fieldHouseGeometry.ts` (type `FieldHouse`, `mergeSavedHouse`, `persistedHouse`)
- Modify: `src/main/webapp/app/gis/utils/threeAppearance.ts` (`enrichForThree`)
- Test: `src/main/webapp/app/gis/utils/fieldHouseGeometry.spec.ts`, `src/main/webapp/app/gis/utils/threeAppearance.spec.ts`

**Interfaces (Produces):**
- `FieldHouse['properties']` thêm `heightConfidence?: number`; `heightSource?: HeightSource`.
- `export type HeightSource = 'google-2.5d-2023' | 'synthetic-visual-v1' | 'manual'` và `export const MEASURED_HEIGHT_SOURCES: ReadonlySet<string> = new Set(['google-2.5d-2023', 'manual'])` trong `fieldHouseGeometry.ts`.
- `mergeSavedHouse(base, saved)`: nếu `saved.properties.estimated !== false`, `saved.properties.heightSource !== 'manual'`, `saved.properties.appearanceSource !== 'manual'` và `base` tồn tại, thì lấy `height`, `levels`, `floorHeight`, `heightSource`, `heightConfidence` từ `base`. Mọi trường khác giữ quy tắc cũ (bản lưu thắng).
- `persistedHouse(house)`: giữ `heightSource` và `levels` khi `heightSource === 'manual'`. Ngược lại xóa như hiện nay; luôn xóa `heightConfidence`.
- `enrichForThree(house, centre)`:
  - Khi `MEASURED_HEIGHT_SOURCES.has(p.heightSource)`: giữ `height`, `levels`, `floorHeight` của dữ liệu, `floors = levels`, không kẹp 20 m.
  - Vẫn tính `roofShape`/`wallColor`/`roofColor`/`appearanceSeed` theo mã băm như cũ. `roofShape` dùng `levels` thật để chọn mái ngói/mái bằng.
  - Khối `appearanceSource:'manual'` hoặc `estimated:false` trả về nguyên như cũ.

- [ ] **Step 1: Viết test thất bại**
  - `fieldHouseGeometry.spec.ts`:
    - `takes base height for a saved estimated record`: base `{height: 12.5, levels: 4, heightSource: 'google-2.5d-2023'}`, saved `{height: 6.4, estimated: true, heightSource: 'synthetic-visual-v1', householdIds: ['7']}` → `height 12.5`, `heightSource 'google-2.5d-2023'`, `householdIds ['7']`.
    - `keeps a manually confirmed height`: saved `heightSource:'manual', height: 7, estimated:false` → `height 7`.
    - `keeps height of an appearance-edited record` (Review Focus 2): saved `appearanceSource:'manual', height: 9` không có `heightSource` → `height 9`.
    - `restricted record gets base height and no manual label` (Review Focus 3): saved chỉ có `{buildingId, height: 3.2, estimated: true, householdIds: [], canManage: false}` → `height` từ base, `heightSource` từ base.
    - `persists heightSource only when manual`: `persistedHouse` của khối `manual` giữ `heightSource`/`levels`; khối `google-2.5d-2023` không có hai trường này; cả hai không có `heightConfidence`.
  - `threeAppearance.spec.ts`:
    - `keeps google heights above 20 m`: `{estimated: true, heightSource: 'google-2.5d-2023', height: 24, levels: 7, floorHeight: 3.5}` → `height 24`, `levels 7`; có `wallColor` thuộc `REALISTIC_WALLS`.
    - Giữ các test cũ cho khối `synthetic-visual-v1` (vẫn đổi chiều cao theo mã băm).
- [ ] **Step 2: Chạy** `npx vitest run src/main/webapp/app/gis/utils/fieldHouseGeometry.spec.ts src/main/webapp/app/gis/utils/threeAppearance.spec.ts`. Expected: FAIL ở các test mới.
- [ ] **Step 3: Cài đặt** theo Interfaces.
- [ ] **Step 4: Chạy lại cùng lệnh và** `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/roster` → PASS; `npx tsc --noEmit` → không lỗi.
- [ ] **Step 5:** `git status`. Không commit.

---

### Task 4: API kiểm tra nguồn chiều cao

**Files:**
- Modify: `src/main/java/com/policemanagement/com/service/FieldBuildingWriter.java` (`validate`, khoảng dòng 130–170)
- Test: `src/test/java/com/policemanagement/com/web/rest/GisFieldBuildingResourceTest.java` (thêm vào `validatesTwentyFloorLimitAndEditedMaterials` hoặc test mới)

**Interfaces (Produces):** `validate` chấp nhận `heightSource` ∈ {`manual`, `google-2.5d-2023`, `synthetic-visual-v1`}. Bản ghi có `heightSource:'manual'` phải có `levels` hoặc `floors` nguyên 1–20 và `estimated` là `false`. `heightConfidence`, nếu có, phải là số 0–1. Ngoài các điều kiện này, API ném `ResponseStatusException` (400) như các lỗi hiện có.

- [ ] **Step 1: Viết test thất bại** `validatesHeightSource`:
  - `heightSource:'manual'` + `levels:3` + `estimated:false` → không ném lỗi.
  - `heightSource:'manual'` + `estimated:true` → ném lỗi.
  - `heightSource:'lidar'` → ném lỗi.
  - `heightConfidence:1.2` → ném lỗi.
  - `heightConfidence:"x"` → ném lỗi.
- [ ] **Step 2: Chạy** `./mvnw -ntp test -Dtest=GisFieldBuildingResourceTest` (PowerShell: `.\mvnw.cmd -ntp test "-Dtest=GisFieldBuildingResourceTest"`). Expected: FAIL ở test mới.
- [ ] **Step 3: Cài đặt** trong `FieldBuildingWriter.validate`.
- [ ] **Step 4: Chạy lại cùng lệnh.** Expected: PASS toàn bộ lớp test.
- [ ] **Step 5:** `git status`. Không commit.

---

### Task 5: Bảng khối nhà: nguồn chiều cao, xác nhận số tầng, sửa hiển thị, tô màu theo nguồn

**Files:**
- Create: `src/main/webapp/app/gis/components/HeightSourceBadge.tsx`, `src/main/webapp/app/gis/components/ConfirmFloorsControl.tsx`
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.tsx` (bảng khối nhà đã chọn quanh dòng 2255–2262; ô chọn "Tô màu theo" quanh dòng 1670; biểu thức màu quanh dòng 1093; dòng ghi nguồn quanh dòng 1372)
- Modify: `src/main/webapp/app/gis/utils/buildingTheme.ts` (thêm theme)
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.css` (nếu cần, chỉ dùng token sẵn có)
- Test: `src/main/webapp/app/gis/components/ConfirmFloorsControl.spec.tsx`, `src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx`, `src/main/webapp/app/gis/utils/buildingTheme.spec.ts`

**Interfaces:**
- Consumes:
  - `HeightSource`, `MEASURED_HEIGHT_SOURCES` (Task 3).
  - `DEFAULT_FLOOR_HEIGHT`, `MAX_BUILDING_FLOORS`, `validateBuildingProperties` (sẵn có).
  - Hàm lưu sẵn có trong `FieldHouseMap.tsx` (dòng ~1262–1270, cùng hàm `FieldHousePropertiesEditor` gọi qua `onSave`).
- Produces:
  - `heightSourceLabel(source?: string): string` trong `HeightSourceBadge.tsx`: `google-2.5d-2023` → `'Ước tính từ vệ tinh (Google, 2023)'`, `manual` → `'Cán bộ đã xác minh'`, còn lại → `'Chưa có số liệu'`.
  - `<HeightSourceBadge source={…} />`.
  - `<ConfirmFloorsControl house={FieldHouse} busy={boolean} onSave={(house: FieldHouse) => Promise<void>} />`:
    - Nhóm nút 1–6 và ô số 7–20, nhãn "Xác nhận số tầng".
    - Khi chọn N: tạo `properties` với `floors: N`, `levels: N`, `height: N * 3.5`, `floorHeight: 3.5`, `heightSource: 'manual'`, `estimated: false`. Kiểm bằng `validateBuildingProperties`, rồi gọi `onSave`.
    - Khi `onSave` reject: hiện `'Chưa lưu được số tầng. Kiểm tra kết nối hoặc quyền rồi thử lại.'` và không đổi nhãn.
  - `BuildingTheme` thêm `'heightSource'`, nhãn `'Nguồn chiều cao'`. `HEIGHT_SOURCE_SCALE`: `manual` `#10b981` "Cán bộ đã xác minh"; `google-2.5d-2023` `#38bdf8` "Ước tính vệ tinh"; còn lại `#94a3b8` "Chưa có số liệu".
  - `heightSourceColor(source?: string): string`.

Thay đổi trong `FieldHouseMap.tsx`:
- Dòng `field-id` không còn là dòng chính. Dòng chính là địa chỉ hộ liên kết đầu tiên, nếu không có thì tên công trình, nếu không có nữa thì "Khối nhà chưa liên kết hộ". `buildingId` chuyển xuống một dòng phụ nhỏ.
- `Chiều cao: {height.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m · {levels} tầng` cộng `<HeightSourceBadge>`. Bỏ chữ "(giả lập)".
- `ConfirmFloorsControl` chỉ hiện khi đang hiện `FieldHousePropertiesEditor` (cùng điều kiện quyền và địa bàn), đặt trên trình sửa.
- Khi `theme === 'heightSource'`, màu khối = `heightSourceColor(house.properties.heightSource)`, đi qua `setDisplayState` như các theme khác.
- Dòng ghi nguồn thêm `· Chiều cao: Google Open Buildings 2.5D (CC BY 4.0)`.

- [ ] **Step 1: Viết test thất bại**
  - `ConfirmFloorsControl.spec.tsx`:
    - `saves N floors as manual`: bấm nút "3" → `onSave` nhận `height 10.5`, `levels 3`, `floors 3`, `heightSource 'manual'`, `estimated false`.
    - `accepts 7–20 from the number input and rejects 21`.
    - `shows an error and keeps the old label when saving fails` (Review Focus 5): `onSave` reject → hiện đúng câu lỗi trên.
    - Điều khiển truy cập được bằng bàn phím (`getByRole('button', { name: '3' })`).
  - `buildingTheme.spec.ts`: `heightSourceColor` trả đúng ba màu; `BUILDING_THEMES.heightSource === 'Nguồn chiều cao'`.
  - `FieldHouseMap.spec.tsx`:
    - Chọn một khối có `height: 9.600000000000001` → hiện `9,6 m`.
    - Khối `heightSource:'google-2.5d-2023'` → hiện "Ước tính từ vệ tinh (Google, 2023)".
    - Người không có quyền sửa → không thấy "Xác nhận số tầng".
- [ ] **Step 2: Chạy** `npx vitest run src/main/webapp/app/gis/components/ConfirmFloorsControl.spec.tsx src/main/webapp/app/gis/utils/buildingTheme.spec.ts src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx`. Expected: FAIL ở test mới.
- [ ] **Step 3: Cài đặt** theo Interfaces.
- [ ] **Step 4: Chạy lại cùng lệnh**, rồi `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster` và `npx tsc --noEmit`, `npx eslint src/main/webapp/app/gis/components/ConfirmFloorsControl.tsx src/main/webapp/app/gis/components/HeightSourceBadge.tsx`. Expected: tất cả PASS, không lỗi.
- [ ] **Step 5:** `git status`. Không commit.

---

### Task 6: Kiểm chứng trên app local và cập nhật tài liệu

**Files:**
- Modify: `src/main/webapp/app/gis/three/README.md` (mục Data: nguồn chiều cao mới, quy tắc trộn)
- Modify: `docs/maplibre-geographic-3d.md` (chiều cao không còn là "mặc định của BUILDING_TYPES" cho khối có `heightSource`)
- Modify: `docs/administration-design-validation.md` (kết quả kiểm chứng)

- [ ] **Step 1:** Backend 8080 và frontend 9000 đang chạy. Đăng nhập `cskv_thanh` qua trình duyệt trong ứng dụng, mở "Bản Đồ Không Gian 3D Thực Địa".
- [ ] **Step 2:** Ấp Trung Chánh 2 ở chế độ "Tầm phố": các dãy nhà có chiều cao khác nhau, khớp hình so sánh của bản làm thử. Chọn một khối trong số khoảng 530 khối đã lưu DB (ví dụ khối có hộ liên kết): nhãn "Ước tính từ vệ tinh (Google, 2023)", chiều cao khác 3,2/6,4/9,6/12,8.
- [ ] **Step 3:** "Xác nhận số tầng" = 3 trên một khối → lưu xong → tải lại trang → khối hiện "10,5 m · 3 tầng" và "Cán bộ đã xác minh". Ghi lại `buildingId` đã thử để người dùng hoàn tác nếu muốn.
- [ ] **Step 4:** Kiểm tra các chức năng phải giữ nguyên: chọn, lọc, sửa thuộc tính, vẽ khối mới, di chuyển, liên kết hộ, chụp ảnh PNG, toàn màn hình, tắt/bật hiệu ứng Three.js, bản đồ danh sách hộ (roster). Ghi kết quả từng mục.
- [ ] **Step 5:** Chạy bộ kiểm chứng: `npx vitest run src/main/webapp/app/gis src/main/webapp/app/roster scripts/open-buildings`, `npx tsc --noEmit`, `.\mvnw.cmd -ntp test "-Dtest=GisFieldBuildingResourceTest"`. Ghi đầu ra thật vào `docs/administration-design-validation.md`, kể cả lỗi có sẵn từ trước.
- [ ] **Step 6:** `git status` và `git diff --stat`. Báo danh sách file cho người dùng review. **Không commit.**

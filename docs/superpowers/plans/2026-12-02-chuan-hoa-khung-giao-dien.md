# Chuẩn hoá khung giao diện các màn hồ sơ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mọi màn hồ sơ/quản trị dùng một khung trang chung (PageHeader → StatTiles → FilterBar → danh sách), header gọn, dải hướng dẫn thu vào nút "?".

**Architecture:** Bộ component React nhỏ trong `src/main/webapp/app/shared/ui/` với một file CSS tiền tố `.ui-*` (không dùng utility trùng tên Bootstrap). Từng màn được chuyển sang bộ khối này, xoá CSS cũ không còn dùng. Backend thêm `GET /api/roster/households/summary`, `GET /api/roster/residents/summary` và tham số `due` cho danh sách hộ; Đối tượng/Cơ sở/Nhà trọ dùng `/summary` sẵn có.

**Tech Stack:** React 19, TypeScript, Tailwind 4.3 + Bootstrap 5.3.8 (song song), Lucide, Vitest + Testing Library; Spring Boot, JdbcTemplate, JUnit 5 + Mockito, PostGIS test có cờ môi trường.

**Spec:** `docs/superpowers/specs/2026-12-02-chuan-hoa-khung-giao-dien-design.md`

## Global Constraints

- Không thêm dependency, font online, thư viện icon; dùng Lucide và token `--gis-*` (`src/main/webapp/app/gis/index.css`), có dark mode.
- Không đổi hành vi nghiệp vụ, RBAC/phạm vi địa bàn, route `?tab=`, API ghi, renderer bản đồ/canvas; Tổng quan và bản đồ không chuyển.
- Class spacing trùng tên Bootstrap (`p-*`, `px-*`, `py-*`, `m-*`, `mx-*`, `gap-*`…) **cấm** trong component mới; dùng `.ui-*` trong `shared/ui/ui.css`.
- MASTER: không icon trong ô nền màu, card phẳng (không shadow nghỉ), chữ ≥ 12px, `tabular-nums` cho số, không animation lặp, `transition-colors` thay `transition-all`, màu cảnh báo chỉ khi count > 0, một `h1` mỗi màn, nút icon có `aria-label`, control ≥ 44px khi `pointer: coarse`.
- Không hiển thị xu hướng/sparkline không có nguồn.
- Mọi nút, bộ lọc, xuất Excel, phân trang hiện có vẫn còn (có thể chuyển vào "Bộ lọc khác").
- Ngưỡng: chưa thăm = **30 ngày**; tạm trú sắp hết hạn Hộ dân/Nhân khẩu = **30 ngày** (`warningDays: 30`); ô 2 Hộ dân = `verification_status = 'HEAD_CONFLICT'`, nhãn **"Cần đối soát chủ hộ"**; ô "Chưa thăm 30 ngày" luôn màu trung tính.
- Chỉ tiêu: `firstDataY` ≤ 260px (1440×900) và ≤ 340px (390×844) trên màn có danh sách; tràn ngang 0; lỗi JS/API 0; vitest không giảm số test đạt; `tsc --noEmit` sạch.
- Commit message tiếng Anh, kết thúc bằng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Không stage `KeycloakAdminClient.java` (thay đổi của người dùng).

## Review Focus

1. Người dùng chỉ được giao 1 ấp: số trên ô phải bằng `total` của danh sách khi bấm ô đó (không đếm vượt quyền) — test Java so summary với list cùng bộ lọc (Task 3).
2. Bấm ô đang chọn lần nữa phải bỏ lọc và trở về trang 1; đổi ô khi đang ở trang 3 phải về trang 0 — test ở Task 4 (roster) và Task 5 (subjects).
3. Summary lỗi tải (500/403) không được làm hỏng danh sách: ô hiện "…", danh sách vẫn tải — test ở Task 1 (`StatTiles` với `value: null`) và Task 4.
4. Điện thoại 390px với tên/địa chỉ tiếng Việt dài: không tràn ngang, ô số cuộn ngang trong chính nó — audit Task 9 + test class ở Task 1.
5. Dark mode: ô cảnh báo/đang chọn vẫn đủ tương phản — kiểm ảnh dark ở Task 9.

---

### Task 1: Bộ component dùng chung `shared/ui`

**Files:**
- Create: `src/main/webapp/app/shared/ui/PageHeader.tsx`, `StatTiles.tsx`, `FilterBar.tsx`, `Section.tsx`, `StatusPill.tsx`, `EmptyState.tsx`, `index.ts`, `ui.css`
- Test: `src/main/webapp/app/shared/ui/ui.spec.tsx`

**Interfaces — Produces:**
```ts
PageHeader(props: { title: string; count?: React.ReactNode; scope?: React.ReactNode; actions?: React.ReactNode; headingLevel?: 1 | 2 }): JSX.Element
type StatTileItem = { key: string; label: string; value: number | null; tone?: 'neutral' | 'warning'; hint?: string };
StatTiles(props: { items: StatTileItem[]; selected?: string | null; onSelect?: (key: string | null) => void; label: string }): JSX.Element
FilterBar(props: { search?: { value: string; onChange: (v: string) => void; placeholder: string; label: string }; chips?: React.ReactNode; more?: React.ReactNode; moreLabel?: string }): JSX.Element
Section(props: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; headingLevel?: 2 | 3 }): JSX.Element
StatusPill(props: { tone: 'neutral' | 'ok' | 'warning' | 'danger'; children: React.ReactNode }): JSX.Element
EmptyState(props: { title: string; children?: React.ReactNode; action?: React.ReactNode }): JSX.Element
```
`index.ts` re-export tất cả và `import './ui.css'`.
Danh sách (RecordList trong spec): **không tạo component mới** — tái dùng `shared/stack-table.css` (đã chuyển bảng thành thẻ < 640px); mỗi màn chỉ cần dòng 1 = mã · tên (+ StatusPill), dòng 2 = địa chỉ · số người.

- [ ] **Step 1: Write failing tests** in `ui.spec.tsx`:
  - `PageHeader renders one heading at the given level with count, scope and actions` — `headingLevel={2}` → `getByRole('heading',{level:2,name:'Hộ dân'})`; text "1.321 hộ" present; action button present.
  - `StatTiles marks the selected tile and toggles it off when clicked again` — items 2; `selected='due'`; that button `aria-pressed="true"`; click it → `onSelect(null)`; click other → `onSelect('total')`.
  - `StatTiles colours a warning tile only when its value is above zero` — `{tone:'warning', value:0}` has no `data-warning`; `value:3` has `data-warning="true"`; neutral tile with 87 has none.
  - `StatTiles shows an ellipsis for an unknown value and formats numbers vi-VN` — `value:null` → "…"; `1321` → "1.321".
  - `FilterBar wires the search box label and hides "more" until opened` — `getByRole('searchbox',{name})`; `more` content not in DOM until button `moreLabel` clicked (`aria-expanded` toggles).
  - `Section renders a heading only when a title is given`.
  - `EmptyState uses role status with its title`.
- [ ] **Step 2:** Run `npx vitest run src/main/webapp/app/shared/ui/ui.spec.tsx` → FAIL (module not found).
- [ ] **Step 3: Implement components.** StatTiles: `role="group" aria-label={label}`, each tile a `<button type="button" aria-pressed>` when `onSelect` given (else `<div>`), number `<span className="ui-stat-value">` with `Intl.NumberFormat('vi-VN')`. ui.css: `.ui-page-header` flex row wrap, h1/h2 20px weight 600 (selector scoped `.ui-page-header :is(h1,h2)` to beat Bootstrap); `.ui-stats` grid `repeat(auto-fit,minmax(150px,1fr))`, below 640px `display:flex; overflow-x:auto; flex-wrap:nowrap` with tiles as 44px-high chips; `.ui-stat[aria-pressed=true]` bg `#e8f1ec` border `var(--gis-primary)`; `[data-warning]` border `#e8b64c`; `.ui-filter-bar` single row, chip row `overflow-x:auto` on mobile; `.ui-section` surface + 1px border + 8px radius, no shadow; `.ui-pill--*` tones with text always present; search input height 40px, 44px + 16px font under `@media (pointer:coarse)`. Dark variants via `.dark` selector using `--gis-*`.
- [ ] **Step 4:** Run the spec → PASS. Run `npx tsc --noEmit` → no errors.
- [ ] **Step 5: Commit** `feat(ui): add shared page shell components`.

### Task 2: Header gọn và thu dải hướng dẫn

**Files:**
- Modify: `src/main/webapp/app/gis/components/Header.tsx` (link "Trang chủ" ~l.115–124 thành nút icon; xoá khối đồng hồ ~l.229–239 và state/timer `now` nếu không còn dùng)
- Modify: `src/main/webapp/app/gis/App.tsx:1137` (`ActiveMenuGuideBanner` chỉ render khi `!RECORD_SHELL_TABS.includes(activeTab)`)
- Modify: `src/main/webapp/app/gis/index.css` (xoá rule `.gis-clock`, `.gis-header-home` text nếu không dùng)
- Test: `src/main/webapp/app/gis/components/Header.spec.tsx`

**Interfaces — Produces:** `export const RECORD_SHELL_TABS: NavigationTab[]` trong `src/main/webapp/app/gis/navigation/recordShellTabs.ts` = `['households','residents','subjects','facilities','boarding-houses','documents','guidance','areas','logs','settings','subadmin-delegation','superadmin-hub']`.

- [ ] **Step 1: Update/add tests** in `Header.spec.tsx`: `home link is an icon button named "Về trang chủ" pointing to "/"` (`getByRole('link',{name:'Về trang chủ'})`, `href` ends `/`, no visible text "Trang chủ"); `header shows no clock` (`queryByText(/\d{2}:\d{2}:\d{2}/)` null). Keep existing callback tests unchanged.
- [ ] **Step 2:** `npx vitest run src/main/webapp/app/gis/components/Header.spec.tsx` → FAIL.
- [ ] **Step 3: Implement.** Link keeps `id="btn-header-home"`, gets `aria-label="Về trang chủ"`, 40×40 (44 coarse), icon only. Add App test-free change for banner using `RECORD_SHELL_TABS`. `TerritoryScopeBar` (App.tsx ~l.1130): restyle to one compact line (ấp · vai trò · tuyến · số hộ, wraps on mobile, no card padding) — keep all text so `TerritoryScopeBar.spec.tsx` still passes unchanged.
- [ ] **Step 4:** Run Header spec + `npx vitest run src/main/webapp/app/gis` → same pass count as before plus new tests; fix any spec that asserted the clock/banner on record tabs by updating the expectation to the new behaviour (do not delete coverage of the "?" guide button).
- [ ] **Step 5: Commit** `feat(ui): slim the dashboard header and hide the guide strip on record screens`.

### Task 3: API số đếm Hộ dân/Nhân khẩu và bộ lọc `due`

**Files:**
- Modify: `src/main/java/com/policemanagement/com/service/roster/RosterService.java` (households list ~l.800; thêm summary)
- Modify: `src/main/java/com/policemanagement/com/web/rest/RosterResource.java` (2 GET mới; `due` param cho `/households`)
- Test: `src/test/java/com/policemanagement/com/service/roster/RosterSummaryPostgisTest.java` (gated `RUN_POSTGIS_PATROL_TESTS=true`, rollback transaction, setup copied from `RosterPatrolPostgisTest`)
- Test: `src/test/java/com/policemanagement/com/service/roster/RosterHouseholdDueTest.java` (unit, no DB)

**Interfaces — Produces:**
- `GET /api/roster/households/summary` → `{ total: number, headConflict: number, unvisited: number, temporaryExpiring: number, warningDays: 30, unvisitedDays: 30 }` (Cache-Control no-store).
- `GET /api/roster/residents/summary` → `{ total: number, permanent: number, temporary: number, temporaryExpiring: number, warningDays: 30 }`.
- `GET /api/roster/households?due=HEAD_CONFLICT|UNVISITED|TEMPORARY_EXPIRING` (cùng các tham số cũ).
- `static Optional<String> RosterService.householdDueSql(String due)` — SQL fragment over alias `h`, no bound args (constants inline): 
  - `HEAD_CONFLICT`: `h.verification_status='HEAD_CONFLICT'`
  - `UNVISITED`: `not exists(select 1 from public.household p join household_visit v on v.household_id=p.id where p.roster_id=h.id and v.observed_at>now()-interval '30 days')`
  - `TEMPORARY_EXPIRING`: `exists(select 1 from tc2_roster.residence_record rr where rr.household_id=h.id and rr.record_kind='TEMPORARY' and rr.valid_to between current_date and current_date+30)`
  - `""` → empty; anything else → `bad("Bộ lọc hộ không hợp lệ")`.
- Residents summary counts via `ResidentFilter.parse(Map.of(...))` + existing `filter.where(hamlets, identityMatch("", hamlets))`: total `{}`, permanent `{kind:PERMANENT,status:ACTIVE}`, temporary `{kind:TEMPORARY,status:ACTIVE}`, expiring `{expiringDays:"30"}` — so clicking a tile sends exactly those params to `/residents`.

- [ ] **Step 1: Unit tests** `RosterHouseholdDueTest`: each code returns a fragment containing the constant above (`'HEAD_CONFLICT'`, `interval '30 days'`, `current_date+30`); `""` → `Optional.empty()`; `"X"` throws `ResponseStatusException` 400.
- [ ] **Step 2: PostGIS tests** `RosterSummaryPostgisTest` (scope = one hamlet, via mocked `RbacService`/scope like `RosterPatrolPostgisTest`): `householdSummaryMatchesListTotalsForEachDue` — for each due code, `summary[key] == households("",0,"","",due).total`; `householdSummaryTotalEqualsUnfilteredList`; `residentSummaryMatchesListForEachTile`; `unvisitedDropsAfterAVisitIsRecorded` — insert `household_visit` for one mirrored household inside the rolled-back tx, `unvisited` decreases by 1.
- [ ] **Step 3:** `./mvnw -q test -Dtest=RosterHouseholdDueTest` → FAIL (compile).
- [ ] **Step 4: Implement** `householdDueSql`, overload `households(search,page,origin,category,due)` (old 4-arg delegates with `""`), `householdSummary()`, `residentSummary()` — each calls `authorize(null)` and scopes by `scopeHamlets()` exactly like the list. Resource: map `/households/summary` and `/residents/summary` **before** `/households/{id}` / `/residents/{id}` route ambiguity (UUID path won't match "summary" but declare explicitly), return `ResponseEntity.ok().cacheControl(CacheControl.noStore())`.
- [ ] **Step 5:** `./mvnw -q test -Dtest=RosterHouseholdDueTest` → PASS; `RUN_POSTGIS_PATROL_TESTS=true ./mvnw -q test -Dtest=RosterSummaryPostgisTest` → PASS (DB local 5433); `./mvnw -q test -Dtest='Roster*Test'` → no new failures.
- [ ] **Step 6: Commit** `feat(roster): add household and resident summary counts and a due filter`.

### Task 4: Chuyển màn Hộ dân/Nhân khẩu (RosterPage)

**Files:**
- Create: `src/main/webapp/app/roster/RosterListShell.tsx` (khung đầu trang + tiles + filter cho tab `households`/`residents`)
- Create: `src/main/webapp/app/roster/rosterSummary.ts` (`fetchHouseholdSummary`, `fetchResidentSummary`, `householdTiles(s)`, `residentTiles(s)`, `residentTileParams(key)`)
- Modify: `src/main/webapp/app/roster/RosterPage.tsx` (~l.1513–1590 heading/summary; ~l.1615–1700 và ~1819–1880 filter blocks; list effect ~l.662 thêm `due` và tham số ô nhân khẩu)
- Modify: `src/main/webapp/app/roster/roster.css` (xoá `.roster-heading*`, `.roster-summary*` không còn dùng)
- Test: `src/main/webapp/app/roster/RosterListShell.spec.tsx`; cập nhật `RosterPage.spec.tsx`

**Interfaces:**
- Consumes: Task 1 components; Task 3 endpoints/shape.
- Produces: `householdTiles(s: HouseholdSummary | null): StatTileItem[]` keys `total|HEAD_CONFLICT|UNVISITED|TEMPORARY_EXPIRING` (labels "Tổng hộ", "Cần đối soát chủ hộ", "Chưa thăm 30 ngày" tone neutral, "Có tạm trú sắp hết hạn" tone warning); `residentTiles` keys `total|PERMANENT|TEMPORARY|EXPIRING` (labels "Tổng nhân khẩu","Thường trú","Tạm trú","Tạm trú sắp hết hạn" warning); `residentTileParams(key)` → `{}` | `{kind:'PERMANENT',status:'ACTIVE'}` | `{kind:'TEMPORARY',status:'ACTIVE'}` | `{expiringDays:'30'}`.

Layout rules (spec §5.2): PageHeader title "Hộ dân"/"Nhân khẩu" (h2 when `embedded`, h1 standalone), `count` = list total, `scope` = existing hamlet picker from `useHamletScope`, actions = existing "Nhập Excel" (moves the `import` roster tab entry to a button) and "+ Thêm hộ" (disabled with `title`/visible hint "Chọn một ấp để thêm hộ" when `allHamlets`). Roster sub-tabs `patrol`, `history` stay reachable as secondary buttons in actions or "Bộ lọc khác"-adjacent links. Search box in FilterBar; kind/origin/category/campaign selects move into `more`. Remove the long `roster-summary` sentence. Per-row "HSCT nguồn" tag: show only when category is PROVISIONAL (non-default). Selecting a tile resets `page` to 0 and clears conflicting select (resident tile sets `kind`).

- [ ] **Step 1: Tests** `RosterListShell.spec.tsx` (axios mocked): `household tiles show summary counts and filter the list with due when clicked` (click "Cần đối soát chủ hộ" → list GET called with `due:'HEAD_CONFLICT', page:0`; click again → without `due`); `resident tile "Tạm trú sắp hết hạn" requests expiringDays 30`; `summary failure leaves tiles at … and the list still loads`; `add household is disabled with a hint when all hamlets are in view`; `unvisited tile never carries the warning marker` (value 1321 → no `data-warning`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement**; keep `RosterPage` export/props unchanged; standalone `/roster` uses same shell with `headingLevel 1` and its back link.
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/roster` → PASS (update only assertions that targeted removed heading/summary text). `npx tsc --noEmit` clean.
- [ ] **Step 5:** Browser check on http://localhost:9001/dashboard?tab=households and `?tab=residents` (and `/roster`) at 1440 and 390 via `tools/e2e/ui-audit.cjs` (Task 9 command, admin only): `firstDataY` ≤ 260 / ≤ 340, no overflow. Backend must be restarted to serve Task 3 endpoints (`./mvnw` dev run) — if the running backend can't be restarted, note it and verify with mocked API in vitest only.
- [ ] **Step 6: Commit** `feat(roster): move households and residents onto the shared page shell`.

### Task 5: Đối tượng

**Files:** Modify `src/main/webapp/app/subjects/SubjectsTab.tsx`, `subjects.css`; Test `SubjectsTab.spec.tsx`.
**Interfaces:** Consumes Task 1; `/api/subjects/summary` (`active`, `managementDue`, `summonDue`, `byCategory`).
Tiles: "Đang quản lý"(active) · "Đến hạn rà soát"(managementDue, warning) · "Đến hạn triệu tập"(summonDue, warning) · "Theo nhóm" — the 4th tile shows total of the selected category or "Tất cả nhóm"; selecting it toggles the category chips row inside FilterBar `chips`. Map tile keys to the list params the tab already sends (`due=` / `category=`); do not invent new params.
- [ ] **Step 1: Tests:** `tiles show subject summary and clicking "Đến hạn rà soát" requests the existing due filter`; `changing tile from page 3 returns to page 0`; `category chips filter by category`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with PageHeader (h2, actions = existing add button gated by `canManage`), FilterBar, Section around list, EmptyState for empty results; delete replaced `.subject-summary*` rules only if no other module uses them (boarding/facilities do — leave until Task 7).
- [ ] **Step 4:** `npx vitest run src/main/webapp/app/subjects` → PASS; tsc clean.
- [ ] **Step 5: Commit** `feat(subjects): use the shared page shell`.

### Task 6: Cơ sở kinh doanh

**Files:** Modify `src/main/webapp/app/facilities/FacilitiesTab.tsx`; Test `FacilitiesTab.spec.tsx`.
Tiles: "Có điều kiện ANTT"(conditional → `group=CONDITIONAL`) · "Loại khác"(other → `group=OTHER`) · "Giấy phép hết/sắp hết hạn"(license_due, warning → existing due param). Three tiles only (no violation count exists in the summary).
- [ ] Steps 1–5 as Task 5: tests `group tiles filter by group`, `license tile is warning only when license_due > 0`; implement; run `npx vitest run src/main/webapp/app/facilities`; commit `feat(facilities): use the shared page shell`.

### Task 7: Nhà trọ

**Files:** Modify `src/main/webapp/app/boarding/BoardingHousesTab.tsx`, `boarding.css`; then remove now-unused `.subject-summary*` rules from `subjects/subjects.css` (grep shows no remaining users); Test `BoardingHousesTab.spec.tsx`.
Tiles: "Tổng nhà trọ"(total, no filter) · "Người đang thuê"(tenants, no filter, not clickable) · "Có người chưa khai báo"(undeclared → `due=UNDECLARED`, warning) · "Có người sắp/đã hết hạn ở"(expiring → `due=EXPIRING`, warning). Remaining `DUE_FILTERS` (OVER_CAPACITY, NO_ROOMS, LICENSE) become chips in FilterBar with their counts.
- [ ] Steps 1–5: tests `undeclared tile filters due=UNDECLARED`, `over-capacity remains reachable as a chip`, `tenants tile is not a button`; implement; `npx vitest run src/main/webapp/app/boarding src/main/webapp/app/subjects`; commit `feat(boarding): use the shared page shell`.

### Task 8: Các màn quản trị và tài liệu

**Files:** Modify `gis/components/DocumentsTab.tsx`, `guidance/GuidanceTab.tsx`, `gis/components/AreasTab.tsx`, `gis/components/LogsTab.tsx`, `gis/components/SettingsTab.tsx`, `gis/components/SubAdminDelegationTab.tsx`, `gis/components/SuperAdminHubTab.tsx`; their specs.
Rule per screen: replace the big title card with `PageHeader` (h2; title = sentence-case menu name, e.g. "Trung tâm quản trị", "Bản đồ không gian 3D thực địa" stays out of scope); move its primary button into `actions`; move its secondary description into nothing (drop) unless it states data scope; existing search/filter row → `FilterBar`; card groups → `Section`. Documents: the amber notice "8 hồ sơ chưa đối chiếu…" becomes a `StatusPill warning` + text inside the first Section header, shown only when count > 0. No StatTiles here.
- [ ] **Step 1:** For each screen, add/adjust one test: `renders a single h2 page title "<title>" and the primary action`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement screen by screen. **Step 4:** `npx vitest run src/main/webapp/app/gis src/main/webapp/app/guidance` → PASS, tsc clean.
- [ ] **Step 5: Commit** one commit per two or three screens: `feat(ui): move <screens> onto the shared page shell`.

### Task 9: Kiểm chứng toàn bộ và tài liệu

**Files:** Modify `design-system/municipal-administration/MASTER.md` (header: bỏ chữ "Trang chủ"/đồng hồ; mục mới "Khung trang chung" với StatTiles rules, threshold 30, HEAD_CONFLICT, ô chưa thăm trung tính); `docs/administration-design-validation.md` (mục "Chuẩn hoá khung trang 12/2026" với bảng trước/sau).
- [ ] **Step 1:** `npx tsc --noEmit` → clean; `npm test` → pass count ≥ baseline (record numbers); `npx eslint <changed files>` → 0 errors; `npx vite build` → success.
- [ ] **Step 2:** `./mvnw -q test -Dtest='Roster*Test,Facility*Test,Subject*Test,Boarding*Test'` → no new failures; `RUN_POSTGIS_PATROL_TESTS=true ./mvnw -q test -Dtest=RosterSummaryPostgisTest` → PASS.
- [ ] **Step 3:** Create a test hamlet-officer account via `/api/rbac/users` (prefix `uitest_`), run `cd tools/e2e && AUDIT_BASE_URL=http://localhost:9001 AUDIT_USERS="admin:admin,uitest_cav:<pw>" node ui-audit.cjs`, then `DELETE /api/rbac/users/{id}` and confirm 0 `uitest_` users remain. Compare `target/ui-audit/report.json` with `.superpowers/baseline-20261201/report.json`: list screens meet `firstDataY` targets, `scrollW == vw`, `errors`/`api` empty. If account creation is not possible locally, record that the role check is outstanding.
- [ ] **Step 4:** Open screenshots desktop/tablet/mobile for households, residents, subjects, facilities, boarding, documents, logs, superadmin-hub; light and dark (toggle theme in a second run or in the audit if supported); fix visible defects.
- [ ] **Step 5:** Write results to the two docs; commit `docs: record page shell validation`.

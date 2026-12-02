# Biến động địa bàn — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Khối "Biến động địa bàn" trên Tổng quan: 5 chỉ số theo Ngày/Tuần/Tháng, kỳ trước, dải 8 kỳ, bấm ra danh sách người/hộ của kỳ.

**Architecture:** `RosterMovementService` (mới, package `service.roster`) tính 8 kỳ bằng SQL đếm `distinct` người trên `change_event`, `residence_record`, `boarding_tenancy`, phạm vi `RosterService.authorize(null)` + `scopeHamlets()`. `RosterResource` thêm `/movement` và `/movement/items`. Frontend: `gis/components/MovementBlock.tsx` dùng `Section` + `StatusPill`, đặt vào `OverviewTab` qua slot `movement` ngay sau "Cần chú ý"; Hộ dân đọc `?due=`.

**Tech Stack:** Spring Boot/JdbcTemplate/PostgreSQL; React 19/TS, Vitest + Testing Library; `app/shared/ui`.

**Spec:** `docs/superpowers/specs/2026-12-02-bien-dong-dia-ban-design.md`

## Global Constraints

- Mọi SQL chỉ chứa chuỗi cố định; `period` ∈ `DAY|WEEK|MONTH`, `metric` ∈ `MOVED_IN|MOVED_OUT|TEMPORARY_NEW|TENANT_IN|TENANT_OUT`, ngày qua `LocalDate.parse`; sai → 400.
- Đếm người khác nhau; số dòng = số người trong danh sách của cùng kỳ.
- Kỳ: DAY = 1 ngày, WEEK = 7, MONTH = 30; 8 kỳ liên tiếp kết thúc hôm nay (múi giờ Asia/Ho_Chi_Minh, đã đặt trong `authorize`).
- MOVED_IN: `change_event` `entity_type='household_membership' and operation='INSERT' and change_kind='MEMBER_ADDED'`, người = `(after_data->>'resident_id')`, hộ = `(after_data->>'household_id')`, ngày = `recorded_at`.
- MOVED_OUT: `change_event` `entity_type='residence_record' and change_kind='RESIDENCE_ENDED'`, người = `(coalesce(after_data,before_data)->>'resident_id')`, ngày = `recorded_at`.
- TEMPORARY_NEW: `residence_record record_kind='TEMPORARY'`, ngày = `registration_date`.
- TENANT_IN/OUT: `boarding_tenancy` `moved_in_on` / `moved_out_on`; người = `id` của tenancy.
- Phạm vi: `hamlet_id = any(scopeHamlets())` trên bảng nguồn tương ứng.
- Không trả `actor`, số định danh. Cơ sở thời gian ghi rõ trên UI.
- MASTER/việc 1: không thêm dependency, chữ ≥ 12px, `tabular-nums`, dark mode, không màu cảnh báo cho mức chênh.
- Commit tiếng Anh, kết thúc `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; không stage `KeycloakAdminClient.java`.

## Review Focus

1. Cán bộ một ấp: series[last] của mỗi chỉ số = `total` của `/movement/items` cùng kỳ — test PostGIS Task 1.
2. Cán bộ giao tuyến (authorize → 403): khối hiện dòng trung tính, không lỗi — test Task 2.
3. `change_event` có `after_data` thiếu `resident_id`: không làm hỏng truy vấn (null bị loại khỏi distinct) — test PostGIS Task 1.
4. Đổi kỳ nhanh: phản hồi cũ không ghi đè kỳ mới (AbortController) — test Task 2.
5. Điện thoại 390px: không tràn ngang — audit Task 3.

---

### Task 1: API biến động

**Files:** Create `src/main/java/com/policemanagement/com/service/roster/RosterMovementService.java`; Modify `src/main/java/com/policemanagement/com/web/rest/RosterResource.java`; Test `src/test/java/com/policemanagement/com/service/roster/RosterMovementTest.java` (unit), `RosterMovementPostgisTest.java` (gated `RUN_POSTGIS_PATROL_TESTS=true`, rollback, spy `RosterService` như `RosterSummaryPostgisTest`).

**Interfaces — Produces:**
- `static int days(String period)` → 1/7/30, else 400.
- `static List<LocalDate[]> buckets(String period, LocalDate today)` → 8 `[from,to]` inclusive, oldest first, last ends `today`.
- `Map<String,Object> movement(String period)` → `{period, timezone:"Asia/Ho_Chi_Minh", buckets:[{from,to}], metrics:[{key,label,basis,series:long[8]}], unvisited, unvisitedDays:30}`; `basis` `RECORDED` (MOVED_*) / `DOCUMENT` (others).
- `Map<String,Object> items(String metric, String from, String to, int page)` → `{items:[{residentId|tenancyId, fullName, householdId, householdCode, address, date, detail}], total, page}`, 30/page.
- REST: `GET /api/roster/movement?period=`, `GET /api/roster/movement/items?metric=&from=&to=&page=` (no-store).

- [ ] Unit tests: `daysPerPeriod` (DAY 1, WEEK 7, MONTH 30, "YEAR" → 400); `bucketsAreEightContiguousPeriodsEndingToday` (WEEK, today 2026-12-02 → last `[2026-11-26, 2026-12-02]`, first `[2026-10-08, 2026-10-14]`); `unknownMetricIsBadRequest`.
- [ ] PostGIS tests: `eachSeriesEndMatchesItemsTotalForTheSameBucket` (every metric, period WEEK and MONTH); `aMemberAddedTodayCountsOnceInTodayBucket` (insert change_event MEMBER_ADDED with after_data resident_id/household_id inside rolled-back tx → DAY series[7] +1, items contains that resident); `eventWithoutResidentIdIsIgnored`.
- [ ] Run → FAIL (compile). Implement. Run unit + PostGIS → PASS. `./mvnw -q -o test -Dtest='Roster*Test'` → no new failures.
- [ ] Commit `feat(roster): add territory movement counts and lists`.

### Task 2: Khối giao diện trên Tổng quan

**Files:** Create `src/main/webapp/app/gis/components/MovementBlock.tsx`, `MovementBlock.spec.tsx`, `src/main/webapp/app/gis/services/movementApi.ts`; Modify `OverviewTab.tsx` (prop `movement?: React.ReactNode` rendered after `{attention}`), `ServerOverviewTab.tsx` (passes `<MovementBlock />`), `roster/RosterPage.tsx` (initial `due` from `urlParams.get('due')` when in `HOUSEHOLD_DUES`), `shared/ui/ui.css` or a co-located css for the row/spark styles.

**Interfaces:** Consumes Task 1 shapes. `MovementBlock({ onOpenUnvisited }: { onOpenUnvisited: () => void })`; `fetchMovement(period, signal)`, `fetchMovementItems(metric, from, to, page, signal)`.

- [ ] Tests: `shows each metric with this period, previous period and change` (WEEK default; "12", "kỳ trước 5", "▲ 7"); `switching to Tháng requests period MONTH and ignores a late Tuần response`; `opens the list for the current period and pages it` (items called with last bucket from/to); `unvisited opens Hộ dân` (callback); `a 403 shows the neutral whole-hamlet line instead of an error`; `other failures show Thử lại`; `tenant metrics absent from the response render no row`; RosterPage `reads ?due=UNVISITED on open`.
- [ ] Run → FAIL. Implement. Run gis + roster vitest → PASS; tsc clean.
- [ ] Commit `feat(overview): show territory movement by day, week and month`.

### Task 3: Kiểm chứng và tài liệu

- [ ] `npx vitest run`, `tsc`, eslint changed files, `vite build`, `node tools/perf/startup-size.mjs target/classes/static` unchanged startup.
- [ ] Khi server local chạy: `ui-audit.cjs AUDIT_PAGES=overview` admin + một CAV thử (tạo/xoá qua `/api/rbac/users`), sáng/tối, 1440/820/390: không tràn, không lỗi; xem ảnh. Nếu server không chạy, ghi rõ chưa kiểm trên trình duyệt.
- [ ] MASTER.md: mục "Biến động địa bàn"; `docs/administration-design-validation.md`: kết quả. Commit `docs: record movement block validation`.

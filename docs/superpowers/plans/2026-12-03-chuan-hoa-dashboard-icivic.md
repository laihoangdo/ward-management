# Chuẩn hoá Dashboard VNPT iCivic Sáng + Xanh Hành chính (C1) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cách ly hoàn toàn CSS Bootstrap khỏi `/dashboard` (C1), chuẩn hoá toàn bộ 15 màn hình về 5 khuôn layout thống nhất theo phong cách VNPT iCivic Sáng + Xanh Hành chính (`#1c4e3a`), xử lý triệt để che khuất/lệch trên Mobile (`390×844`) và Tablet (`820×1180`), đồng thời giữ nguyên đồng hồ ngày/giờ trên Header, nút ẩn/hiện Sidebar, RBAC và bản đồ MapLibre + Three.js trên một nhánh Git mới để review.

**Architecture:** `AppContent` (`app.tsx`) bật class `body.jhipster-shell` chỉ cho các route JHipster cũ (`!isGisDashboard`) để `app.scss` scope Bootstrap/Bootswatch ra khỏi `/dashboard`. Toàn bộ primitive dùng chung (`ResponsiveDialog`, `DetailDrawer`, `ActionMenu`, `PageHeader`, `StatTiles`, `FilterBar`, `Section`, `StatusPill`, `EmptyState`) viết bằng CSS `.ui-*` tự khép kín trong `shared/ui/ui.css` (không phụ thuộc Tailwind để `/roster` độc lập chạy đồng nhất). Triển khai thành 3 chặng (10 task có kiểm thử độc lập) trên 1 nhánh mới tách từ `feature/ui-page-shell` qua git worktree (không đụng `KeycloakAdminClient.java`).

**Tech Stack:** React 19.3, TypeScript, Vite, Tailwind CSS 4.3 (chỉ trong `/dashboard`), Bootstrap 5.3.8 (scope cho `body.jhipster-shell`), Lucide 1.48, MapLibre 6.16, Three.js 0.186, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-03-chuan-hoa-dashboard-icivic-design.md`

## Global Constraints

- Không thêm dependency, thư viện UI/icon, font online hoặc dịch vụ mạng ngoài; dùng hệ font hệ thống (`Roboto, Inter, Arial, system-ui, sans-serif`), Lucide và token `--gis-*`.
- Không sửa backend Java, API, DB schema, logic RBAC server, GeoJSON `badiem-houses.geojson`, hay file đang dirty `src/main/java/com/policemanagement/com/service/rbac/KeycloakAdminClient.java`.
- Bảo toàn 100% renderer **MapLibre + Three.js** dùng chung 1 canvas, nút bật/tắt Three.js, tile vệ tinh/bản đồ offline, vẽ/di chuyển/sửa thuộc tính (giới hạn 20 tầng / 70 m), liên kết hộ, chụp PNG và toàn màn hình.
- Bảo toàn các route JHipster (`/`, `/admin/*`, `/entities/*`, `/roster`) sau khi scope Bootstrap; mọi component trong `shared/ui/` chỉ dùng class `.ui-*` trong `shared/ui/ui.css` (không dùng utility Tailwind) để chạy được trên `/roster` độc lập.
- Không có `%` xu hướng giả, sparkline trang trí, icon ô màu cầu vồng trên KPI, `backdrop-filter: blur()`, shadow card nghỉ, hay `transition-all`. Cỡ chữ tối thiểu `12px`, `tabular-nums` cho số, 1 `h1` duy nhất mỗi màn, nút icon có `aria-label`, vùng chạm `≥ 44px` và chữ ô nhập `≥ 16px` trên cảm ứng (`pointer: coarse`).
- Giữ chunk bản đồ tải lười: `startup-size.mjs` và `route-size.mjs ... App --forbid vendor-three,vendor-maplibre` phải thoát 0.
- Thực hiện trên nhánh Git mới (vd. `feature/ui-icivic-c1`) qua `superpowers:using-git-worktrees` để tách sạch khỏi working tree hiện tại; commit thường xuyên theo từng task, không stage `KeycloakAdminClient.java`.

## Review Focus

1. **Chuyển route qua lại giữa `/` hoặc `/admin/health` và `/dashboard`:** `body.jhipster-shell` phải bật/tắt tức thì không bị dính class sau unmount, và các modal/dropdown của Bootstrap portaled vào `document.body` trên `/admin/*` vẫn giữ đúng style Bootstrap — kiểm bằng test `app.shell.spec.tsx` (Task 1) và kiểm tra trình duyệt (Task 10).
2. **Đóng chồng nhiều lớp Overlay (`ResponsiveDialog` mở trên `DetailDrawer`) và chế độ Fullscreen bản đồ:** bấm `Esc` chỉ được đóng lớp trên cùng (không đóng luôn drawer bên dưới), và `DetailDrawer mode="non-modal"` khi mở từ Bản đồ 3D ở chế độ fullscreen phải portal vào `document.fullscreenElement` — kiểm bằng test trong `shared/ui/ui.spec.tsx` (Task 2).
3. **Tổng quan khi 1 trong 2 request phụ (Giấy tờ hoặc Nhật ký 5 dòng) lỗi 403/500 hoặc người dùng không có quyền `logs`/`documents`:** phần KPI và tổng quan chính vẫn render bình thường, khối lỗi hiện nút `Thử lại` cục bộ, khối Nhật ký ẩn sạch khi không có quyền — kiểm bằng test trong `ServerOverviewTab.spec.tsx` (Task 5).
4. **Điện thoại `390×844` ở màn hình có danh sách dài (`Nhân khẩu`, `Hộ dân`) và modal form dài (`Vào sổ văn bản`, `Đăng ký hồ sơ`):** nút `Trang sau` không bị thanh đáy `56px` che và nút `Hủy`/`Lưu` của form luôn nằm trong viewport, `Esc` đóng được — kiểm bằng test cấu trúc + `ui-audit.cjs` / kiểm tra bounding box (Tasks 2, 4, 6, 10).
5. **Bản đồ 3D với quyền `admin`/`superadmin` (cấp xã) và `cskv_thanh` (1 ấp) khi thu gọn chrome `< 1280px`:** bộ chọn `Phạm vi ấp` vẫn truy cập được cho cấp xã, không có nút tắt nào tự gọi basemap online ngoài ý muốn, chọn/vẽ/sửa 20 tầng/70 m và bật/tắt Three.js giữ nguyên — kiểm bằng `FieldHouseMap.spec.tsx` (Task 9).

---

### Task 1: Cách ly Bootstrap khỏi `/dashboard` (`body.jhipster-shell`) & cập nhật token sáng/xanh hành chính + `MASTER.md`

**Files:**
- Modify: `src/main/webapp/app/app.tsx:23-72`
- Modify: `src/main/webapp/app/app.scss:1-120`
- Modify: `src/main/webapp/app/gis/index.css:1-265`
- Modify: `design-system/municipal-administration/MASTER.md`
- Create/Test: `src/main/webapp/app/app.shell.spec.tsx`

**Interfaces:**
- Produces: `export function syncShellClass(pathname: string, root?: HTMLElement): boolean` trong `src/main/webapp/app/app.tsx` (trả `true` khi `isGisDashboard`, gỡ `jhipster-shell` khỏi `document.body`; trả `false` khi route khác, gắn `jhipster-shell` vào `document.body`).
- Produces: Token CSS trong `src/main/webapp/app/gis/index.css` (`#__page-root` và `html.dark #__page-root`): `--gis-background: #f4f7f6` (dark `#0b1520`), `--gis-surface: #ffffff` (`#111f2c`), `--gis-surface-soft: #f1f5f3` (`#1b2c3a`), `--gis-border: #dce3e6` (`#2c4050`), `--gis-control-border: #84939c` (`#607787`), `--gis-sidebar-background: #ffffff` (`#111f2c`), `--gis-sidebar-surface: #f1f5f3` (`#1b2c3a`), `--gis-sidebar-text: #172c35` (`#edf3f7`), `--gis-sidebar-muted: #526170` (`#a8bac8`), `--gis-sidebar-active: #e8f1ec` (`#17362b`), `--gis-sidebar-active-text: #153c2c` (`#a7dfbd`).

- [ ] **Step 1: Write failing test** in `src/main/webapp/app/app.shell.spec.tsx`:
  - `removes jhipster-shell from body on /dashboard and /gis-dashboard routes` — gọi `syncShellClass('/dashboard')` và `syncShellClass('/gis-dashboard/foo')` → `document.body.classList.contains('jhipster-shell')` là `false`.
  - `adds jhipster-shell to body on /, /admin/health and /roster routes` — gọi `syncShellClass('/')`, `syncShellClass('/admin/health')`, `syncShellClass('/roster')` → `contains('jhipster-shell')` là `true`.
  - `toggles cleanly when navigating between / and /dashboard` — chuyển `/` → `/dashboard` → `/admin/metrics` kiểm chứng class trên `document.body` luôn khớp route hiện tại.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/main/webapp/app/app.shell.spec.tsx`
  Expected: FAIL (`syncShellClass` not exported).
- [ ] **Step 3: Implement `syncShellClass` in `app.tsx` and scope Bootstrap in `app.scss`**
  - Trong `app.tsx`: tách helper `isGisDashboardPath(pathname)` + `syncShellClass(pathname, body = document.body)`; gọi trong `useLayoutEffect` theo `location.pathname` (kèm cleanup gỡ class nếu cần khi unmount toàn app).
  - Trong `app.scss`: giữ `@import 'bootstrap-variables'`, `bootswatch/dist/flatly/variables` và phần `:root` / `@keyframes` cần thiết ở gốc Sass; bọc `@import 'bootstrap/scss/bootstrap'`, `@import 'bootswatch/dist/flatly/bootswatch'` và các global overrides (`body { margin: 0 }`, `a { color: #533f03 }`, `.shadow`, `.error`, `.app-container`) trong `body.jhipster-shell { ... }` (dùng `bootstrap/scss/functions`, `variables`, `maps`, `mixins`, `root` trước `body.jhipster-shell` nếu Sass cảnh báo `:root` lồng). Kiểm tra `npm run webapp:build:dev` để bảo đảm Sass biên dịch sạch không lỗi.
  - Cập nhật các biến `--gis-*` trong `src/main/webapp/app/gis/index.css` theo bảng token §5.2 (cả light và dark) và cập nhật quy ước tương ứng trong `design-system/municipal-administration/MASTER.md` (sidebar sáng, vỏ overlay thống nhất, tách Bootstrap khỏi `/dashboard`).
- [ ] **Step 4: Run tests and build check**
  Run: `npx vitest run src/main/webapp/app/app.shell.spec.tsx` và `npx tsc --noEmit` và `npx vite build --outDir target/plan-check-t1`
  Expected: PASS, 0 TypeScript errors, Sass/Vite build sạch.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/app.tsx src/main/webapp/app/app.scss src/main/webapp/app/gis/index.css src/main/webapp/app/app.shell.spec.tsx design-system/municipal-administration/MASTER.md
  git commit -m "feat(ui): isolate Bootstrap to jhipster-shell routes and adopt light municipal tokens"
  ```

---

### Task 2: Xây bộ Overlay & ActionMenu tự khép kín `.ui-*` (`ResponsiveDialog`, `DetailDrawer`, `ActionMenu`)

**Files:**
- Create: `src/main/webapp/app/shared/ui/overlayStack.ts`
- Create: `src/main/webapp/app/shared/ui/ResponsiveDialog.tsx`
- Create: `src/main/webapp/app/shared/ui/DetailDrawer.tsx`
- Create: `src/main/webapp/app/shared/ui/ActionMenu.tsx`
- Modify: `src/main/webapp/app/shared/ui/ui.css`
- Modify: `src/main/webapp/app/shared/ui/index.ts`
- Test: `src/main/webapp/app/shared/ui/ui.spec.tsx`

**Interfaces:**
- Produces (`src/main/webapp/app/shared/ui/index.ts`):
```ts
export interface ResponsiveDialogProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  preventClose?: boolean;
  closeLabel?: string;
  portalContainer?: Element | null;
  className?: string;
  children: React.ReactNode;
}
export function ResponsiveDialog(props: ResponsiveDialogProps): JSX.Element | null;

export interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  mode?: 'modal' | 'non-modal';
  collapsible?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  preventClose?: boolean;
  closeLabel?: string;
  portalContainer?: Element | null;
  className?: string;
  children: React.ReactNode;
}
export function DetailDrawer(props: DetailDrawerProps): JSX.Element | null;

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}
export interface ActionMenuProps {
  label: string;
  items: ActionMenuItem[];
  triggerIcon?: React.ReactNode;
  align?: 'left' | 'right';
  className?: string;
}
export function ActionMenu(props: ActionMenuProps): JSX.Element;
```

- [ ] **Step 1: Write failing tests** in `src/main/webapp/app/shared/ui/ui.spec.tsx`:
  - `ResponsiveDialog renders modal dialog with sticky header, footer and closes on Escape or scrim click` — kiểm tra `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, click scrim / phím `Escape` gọi `onClose`; khi `preventClose={true}` thì scrim và `Escape` không gọi `onClose`.
  - `Escape closes only the topmost overlay when ResponsiveDialog opens above DetailDrawer` — render `DetailDrawer` (`open`) + `ResponsiveDialog` (`open`), bấm `Escape` lần 1 chỉ gọi `dialogOnClose` (không gọi `drawerOnClose`), unmount dialog rồi bấm `Escape` lần 2 mới gọi `drawerOnClose`.
  - `DetailDrawer non-modal mode sets aria-modal false, supports collapse toggle and portals into custom fullscreen container` — kiểm tra `aria-modal="false"`, class `.ui-drawer-scrim--passthrough`, nút thu gọn gọi `onToggleCollapse`, và render bên trong `portalContainer` tuỳ chọn.
  - `ActionMenu opens popover, invokes selected item, closes on Escape and skips disabled items` — bấm nút trigger (`aria-expanded`), chọn mục gọi `onSelect` và tự đóng; mục `disabled` không gọi `onSelect`.
- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/main/webapp/app/shared/ui/ui.spec.tsx`
  Expected: FAIL (new exports missing).
- [ ] **Step 3: Implement `overlayStack.ts`, `ResponsiveDialog.tsx`, `DetailDrawer.tsx`, `ActionMenu.tsx` and `.ui-*` CSS**
  - `overlayStack.ts`: stack nhẹ ở mức module (`pushOverlay(id)`, `popOverlay(id)`, `isTopOverlay(id)`) để lắng nghe `Escape` chỉ đóng đúng lớp trên cùng.
  - `ResponsiveDialog.tsx`: `createPortal(..., portalContainer ?? document.body)`; dùng `useDialogFocus` hoặc tự lưu/khôi phục `document.activeElement` khi đóng; cấu trúc `.ui-dialog-scrim` (`z-index: 60`) → `.ui-dialog` (flex column, Desktop/Tablet `max-height: 86dvh`, Mobile `< 640px` bottom sheet `width: 100%; max-height: 88dvh; border-radius: 16px 16px 0 0; padding-bottom: env(safe-area-inset-bottom)`) → `.ui-dialog-head` (dính, nút đóng `40px`/`44px`), `.ui-dialog-body` (`flex: 1; overflow-y: auto; overscroll-behavior: contain`), `.ui-dialog-foot` (dính đáy).
  - `DetailDrawer.tsx`: `z-index: 55`; ở `mode="non-modal"`, wrapper ngoài dùng `pointer-events: none` còn panel dùng `pointer-events: auto`, `aria-modal="false"`; hỗ trợ trạng thái `collapsed` chỉ hiện thanh header; Mobile `< 768px` chuyển thành Bottom Sheet `max-height: 88dvh`.
  - `ActionMenu.tsx`: nút trigger (`min-height: 40px`, `44px` trên `pointer: coarse`), popover `role="menu"` (`z-index: 50`) đóng khi click ngoài hoặc `Escape`.
  - Toàn bộ CSS đặt trong `shared/ui/ui.css` bằng tiền tố `.ui-*` thuần (0 utility Tailwind), hỗ trợ `html.dark`, và thêm `.ui-kbd` tương phản rõ (không bị Bootstrap đè).
- [ ] **Step 4: Run tests and TypeScript check**
  Run: `npx vitest run src/main/webapp/app/shared/ui/ui.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS, 0 errors.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/shared/ui/
  git commit -m "feat(ui): add self-contained ResponsiveDialog, DetailDrawer and ActionMenu"
  ```

---

### Task 3: Chuẩn hoá `AppShell` — Sidebar sáng ẩn/hiện, Header giữ đồng hồ + Tài khoản góc phải, Mobile Bottom Nav 5 mục

**Files:**
- Modify: `src/main/webapp/app/gis/components/Sidebar.tsx`
- Modify: `src/main/webapp/app/gis/components/Header.tsx`
- Modify: `src/main/webapp/app/gis/App.tsx:250-290,975-1045,1350-1470`
- Modify: `src/main/webapp/app/gis/index.css` (cập nhật style `.gis-sidebar*`, `.gis-header*`, `.gis-account-popover`, bỏ hack icon-rail hẹp `4.5rem`)
- Test: `src/main/webapp/app/gis/components/Sidebar.spec.tsx`, `src/main/webapp/app/gis/components/Header.spec.tsx`

**Interfaces:**
- Consumes: `ActionMenu` hoặc popover dùng chung từ `shared/ui`.
- Produces:
  - `HeaderProps` mở rộng nhẹ (tương thích ngược): thêm `onSwitchAccount?: () => void`, `onOpenSettings?: () => void`, `scopeLabel?: string` (chip phạm vi ấp cạnh `h1` trên `≥ 768px`); **giữ nguyên** `onLogout`, `onToggleDesktopSidebar`, `onToggleMobileSidebar`, đồng hồ `role="timer"` (`≥ 1024px` giờ, `≥ 1280px` thứ+ngày).
  - `Sidebar`: nền sáng `var(--gis-sidebar-background)`, rộng `240px` trên Desktop khi `isOpenDesktop={true}` (ẩn hoàn toàn khi `false`, lưu `localStorage['gis.sidebar.open']`), bỏ thẻ cán bộ cao 220px ở đỉnh bản Desktop (chỉ giữ thẻ cán bộ gọn ở chân Mobile/Tablet drawer `< 1024px`), đóng drawer bằng phím `Escape`.
  - Mobile Bottom Nav (`< 768px`): đúng 5 nút (`Tổng quan`, `Hộ dân`, `Bản đồ 3D` fallback `Sơ đồ`, `Nhân khẩu`, `Menu`); `<main>` đệm đáy `calc(56px + 16px + env(safe-area-inset-bottom))`.

- [ ] **Step 1: Write/update failing tests** in `Sidebar.spec.tsx` and `Header.spec.tsx`:
  - `Sidebar.spec.tsx`:
    - `closes mobile drawer when Escape is pressed` — render `isOpenMobile={true}`, fire `keydown Escape` → gọi `onCloseMobile`.
    - `does not render the tall officer card at the top of desktop sidebar so all menu items stay visible` — kiểm tra ở desktop sidebar không render `#account-card` (trong khi mobile drawer vẫn có nút `Đổi tài khoản` và `Đăng xuất`).
  - `Header.spec.tsx`:
    - `renders the live clock timer and sidebar toggle callbacks` — `getByRole('timer')` hiện diện, click nút ẩn/hiện sidebar gọi `onToggleDesktopSidebar`.
    - `renders the guide button on mobile and single clear button in search` — nút `Hướng dẫn sử dụng` không có class `hidden`, khi có `searchQuery` chỉ hiện đúng 1 nút `Xóa tìm kiếm`.
    - `opens officer account popover with full badge number, switch account and logout actions` — bấm nút tài khoản hiện `Số hiệu`, nút `Cài đặt & Tài khoản`, `Đổi tài khoản`, `Đăng xuất` và gọi đúng callback tương ứng.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/gis/components/Header.spec.tsx src/main/webapp/app/gis/components/Sidebar.spec.tsx`
  Expected: FAIL on new assertions.
- [ ] **Step 3: Implement `Sidebar.tsx`, `Header.tsx`, `App.tsx`, `index.css`**
  - `Sidebar.tsx`: chuyển màu sang token `--gis-sidebar-*` sáng/tối; bỏ trạng thái rail `lg:w-[4.5rem]` (desktop chỉ mở `w-60` hoặc ẩn qua `isOpenDesktop`); thêm `useEffect` lắng nghe `Escape` khi `isOpenMobile`; giữ thẻ cán bộ gọn (không lặp cấp bậc khi `position` trùng `rank`) chỉ trong `isMobileDrawer`.
  - `Header.tsx`: giữ `onToggleDesktopSidebar`, `onToggleMobileSidebar`, nút Home icon, `h1` + chấm kết nối + chip `scopeLabel`, ô tìm kiếm rộng (`min-w-[260px] max-w-[380px]` để không cắt placeholder) + 1 nút Clear duy nhất + Mic, Refresh, `?` Cẩm nang (bỏ `hidden sm:flex` để hiện cả trên Mobile), **đồng hồ `role="timer"`** (giờ `≥ 1024px`, ngày `≥ 1280px`), nút Sáng/Tối (`sm:flex`, trên `< 640px` đặt trong drawer), Chuông cảnh báo, và nút Tài khoản popover góc phải (`hidden md:inline-flex`, đóng khi click ngoài/`Escape`, hiện đầy đủ cấp bậc + họ tên không lặp + `Số hiệu` đầy đủ + phạm vi + `Cài đặt`, `Đổi tài khoản`, `Đăng xuất`). Nâng cỡ chạm nút header lên `44×44px` ở `< 1024px` và `pointer: coarse`.
  - `App.tsx`: lưu `isDesktopSidebarOpen` vào `localStorage['gis.sidebar.open']`; đổi thanh điều hướng đáy sang đúng 5 nút (`Tổng quan`, `Hộ dân`, `Bản đồ 3D` nếu `canOpenMenu('field-3d-map')` else `Sơ đồ`, `Nhân khẩu`, `Menu` gọi `setIsMobileSidebarOpen(true)`); cập nhật đệm đáy `<main>` thành `pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-6`.
- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/main/webapp/app/gis/components/Header.spec.tsx src/main/webapp/app/gis/components/Sidebar.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/components/Sidebar.tsx src/main/webapp/app/gis/components/Header.tsx src/main/webapp/app/gis/App.tsx src/main/webapp/app/gis/index.css src/main/webapp/app/gis/components/Header.spec.tsx src/main/webapp/app/gis/components/Sidebar.spec.tsx
  git commit -m "feat(ui): adopt light collapsible AppShell, header account popover and 5-tab mobile nav"
  ```

---

### Task 4: Chuyển toàn bộ Modal/Drawer sang `ResponsiveDialog` & `DetailDrawer` (+ `WarningDetailModal` 3A, `Esc` Cẩm nang, `MapCapturePreview`)

**Files:**
- Modify: `src/main/webapp/app/gis/components/FeatureGuideModal.tsx`
- Modify: `src/main/webapp/app/gis/components/VoiceSearchModal.tsx`
- Modify: `src/main/webapp/app/gis/components/WarningDetailModal.tsx`
- Modify: `src/main/webapp/app/gis/components/HouseholdDetailModal.tsx`
- Modify: `src/main/webapp/app/gis/components/AddHouseholdModal.tsx`
- Modify: `src/main/webapp/app/gis/components/RenewDocumentDialog.tsx`
- Modify: `src/main/webapp/app/gis/components/DocumentHistoryDialog.tsx`
- Modify: `src/main/webapp/app/gis/components/MapCapturePreview.tsx`
- Modify: `src/main/webapp/app/subjects/SubjectDetail.tsx` (`EntryDialog` — dùng chung cho `GuidanceTab`, `SubjectsTab`, `FacilitiesTab`)
- Modify: `src/main/webapp/app/gis/App.tsx` (chỉ gọi `/api/security-alerts` khi `currentUser?.role === 'superadmin'`)
- Test: `FeatureGuideModal.spec.tsx`, `WarningDetailModal.spec.tsx`, `HouseholdDetailModal.spec.tsx`, `MapCapturePreview.spec.tsx`, `AddHouseholdModal.spec.tsx`

**Interfaces:**
- Consumes: `ResponsiveDialog`, `DetailDrawer`, `.ui-kbd` từ Task 2.
- Produces: Mọi hộp thoại/drawer trên đều dùng `ResponsiveDialog` (sticky footer, `role="dialog"`, `Esc` hoạt động, BottomSheet trên Mobile) hoặc `DetailDrawer` (`HouseholdDetailModal` dùng `mode={presentation === 'drawer' ? 'non-modal' : 'modal'}` + `portalContainer={document.fullscreenElement || document.body}`).

- [ ] **Step 1: Write/update failing tests**:
  - `WarningDetailModal.spec.tsx`: thêm/cập nhật test `hides Security & Database tab for non-superadmin officers and opens directly on household warnings` (`role: 'sub-admin'` / `'officer'` không thấy tab `"Cảnh báo an ninh & Database"` hay nút chặn IP; `role: 'superadmin'` vẫn thấy đầy đủ tab và chức năng resolve/blacklist).
  - `FeatureGuideModal.spec.tsx`: `renders Esc keycap with ui-kbd class and dialog role` (`getByRole('dialog')`, `<kbd>` có class `ui-kbd`).
  - `MapCapturePreview.spec.tsx`: `renders exactly one Share button` (`getAllByRole('button', { name: 'Chia sẻ' })` có `length === 1`).
  - `HouseholdDetailModal.spec.tsx`: giữ toàn bộ test cũ + kiểm tra khi `presentation="drawer"` thì `aria-modal="false"`, khi đang sửa chưa lưu thì chặn đóng và hiện `DiscardChangesDialog`.
- [ ] **Step 2: Run tests to verify failures**
  Run: `npx vitest run src/main/webapp/app/gis/components/WarningDetailModal.spec.tsx src/main/webapp/app/gis/components/FeatureGuideModal.spec.tsx src/main/webapp/app/gis/components/MapCapturePreview.spec.tsx src/main/webapp/app/gis/components/HouseholdDetailModal.spec.tsx`
  Expected: FAIL on new assertions.
- [ ] **Step 3: Migrate all modals/drawers to `ResponsiveDialog` / `DetailDrawer`**
  - `FeatureGuideModal.tsx`: bọc bằng `ResponsiveDialog size="lg"`, thay `<kbd>` sang `<kbd className="ui-kbd">Esc</kbd>`, rút gọn chip chọn menu trên mobile thành hàng cuộn ngang `whitespace-nowrap`.
  - `VoiceSearchModal.tsx`: bọc bằng `ResponsiveDialog size="sm"`, sửa nút micro thành hình tròn khớp chữ `"Micro tròn"` (hoặc sửa chữ khớp nút), footer 1 hàng gọn.
  - `WarningDetailModal.tsx` + `gis/App.tsx`: bọc bằng `ResponsiveDialog size="lg"`; khi `currentUser?.role !== 'superadmin'`, mặc định `activeTab = 'licenses'`, không hiển thị tab an ninh/DB và trong `App.tsx` chỉ fetch `/api/security-alerts` khi `currentUser?.role === 'superadmin'`.
  - `HouseholdDetailModal.tsx`: chuyển vỏ bọc sang `DetailDrawer` (`mode={presentation === 'drawer' ? 'non-modal' : 'modal'}`, `collapsible={presentation === 'drawer'}`, `portalContainer={document.fullscreenElement || document.body}`), thêm đệm phải cho `.gis-hh-tabs` để không cắt chữ `Ghi chú` ở `390px`.
  - `AddHouseholdModal.tsx`, `RenewDocumentDialog.tsx`, `DocumentHistoryDialog.tsx`, `EntryDialog` (`subjects/SubjectDetail.tsx`): chuyển sang `ResponsiveDialog` với footer dính đáy chứa nút `Hủy` / `Lưu` (giữ nguyên `useFormCheck`, `DiscardChangesDialog`, `useUnsavedPageGuard`).
  - `MapCapturePreview.tsx`: bỏ nút `Chia sẻ` trùng trong `<header>` (l.86–88), giữ 1 nút `Chia sẻ` duy nhất ở `<footer>` cùng `Sao chép ảnh`, `In ảnh`, `Tải về (.PNG)`.
- [ ] **Step 4: Run affected tests + TypeScript**
  Run: `npx vitest run src/main/webapp/app/gis/components/ src/main/webapp/app/subjects/ src/main/webapp/app/guidance/` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/components/ src/main/webapp/app/subjects/SubjectDetail.tsx src/main/webapp/app/gis/App.tsx
  git commit -m "feat(ui): unify modals and drawers on ResponsiveDialog/DetailDrawer and gate security alerts"
  ```

---

### Task 5: Dựng lại `Tổng quan` theo bố cục VNPT iCivic 3 tầng + Mobile Launcher 3×2 + dữ liệu thật 1A

**Files:**
- Modify: `src/main/webapp/app/gis/navigation/recordShellTabs.ts` (ẩn `ActiveMenuGuideBanner` và `TerritoryScopeBar` khỏi `overview`)
- Modify: `src/main/webapp/app/gis/components/OverviewTab.tsx`
- Modify: `src/main/webapp/app/gis/components/ServerOverviewTab.tsx`
- Modify: `src/main/webapp/app/gis/App.tsx` (truyền cache `documents` & hàm/trạng thái tải nhẹ 5 nhật ký gần nhất xuống `ServerOverviewTab`, đồng bộ `warningCount` trên Header/Sidebar)
- Test: `src/main/webapp/app/gis/components/OverviewTab.spec.tsx`, `src/main/webapp/app/gis/components/ServerOverviewTab.spec.tsx` (create if absent)

**Interfaces:**
- Consumes: `Section`, `StatusPill`, `EmptyState` từ `shared/ui`; `fetchAllDocumentRecords` / `documentExpiry` (`documents`), `fetchPatrolLogsFromBackend` (hoặc `/api/patrol-logs?size=5`).
- Produces: Mở rộng `OverviewTabProps` (tương thích ngược — các prop mới đều optional để test cũ tiếp tục pass):
  ```ts
  expiringDocumentCount?: number | null;
  expiringDocumentsError?: string;
  onRetryExpiringDocuments?: () => void;
  recentLogs?: AuditLogEntry[];
  recentLogsLoading?: boolean;
  recentLogsError?: string;
  onRetryRecentLogs?: () => void;
  ```

- [ ] **Step 1: Write failing tests** in `OverviewTab.spec.tsx` and `ServerOverviewTab.spec.tsx`:
  - `OverviewTab.spec.tsx`:
    - `does not render legacy "• Số" prefix cards or repeated top overview title banner` — đảm bảo phần đầu vào thẳng 4 KPI, không còn thẻ `"Số "` rỗng khi `houseNumber` trống.
    - `shows mobile quick-access launcher tiles filtered by canNavigate` — kiểm tra 6 nút lối tắt (`Hộ dân`, `Nhân khẩu`, `Bản đồ 3D`, `Cơ sở KD`, `Nhà trọ`, `Giấy tờ`), ẩn nút khi `canNavigate(tab)` trả `false`.
    - `displays real expiring document count on KPI #4 when provided and hides recent activity section if user lacks logs permission` — `expiringDocumentCount={1}` hiện `1` và nhãn rõ nguồn; `canNavigate('logs') === false` ẩn khối `Hoạt động địa bàn gần đây`.
  - `ServerOverviewTab.spec.tsx`:
    - `keeps core overview visible with local retry when recent logs or expiring documents fetch fails` (Review Focus #3) — mock `/api/gis/households/overview` thành công và mock logs/documents fail 500 → 4 KPI chính vẫn hiển thị, khối lỗi có nút `Thử lại`.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/gis/components/OverviewTab.spec.tsx src/main/webapp/app/gis/components/ServerOverviewTab.spec.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implement `recordShellTabs.ts`, `OverviewTab.tsx`, `ServerOverviewTab.tsx`, `App.tsx`**
  - `recordShellTabs.ts`: thêm `'overview'` vào nhóm không hiển thị `ActiveMenuGuideBanner` và `TerritoryScopeBar` mặc định (tên ấp đã ở chip Header, cẩm nang ở nút `?`).
  - `OverviewTab.tsx`:
    - Bỏ thẻ tiêu đề `Tổng quan địa bàn` lớn phía trên cùng.
    - **Hàng 1:** 4 thẻ KPI phẳng đều nhau (`Hộ dân & cơ sở`, `Nhân khẩu`, `CSKD có điều kiện`, `Hồ sơ sắp hết hạn / Cảnh báo` — dùng `expiringDocumentCount` khi có kết hợp rõ ràng với `warningCount`, định dạng `toLocaleString('vi-VN')`, không bóng, không icon trong ô màu, không `%` giả).
    - **Mobile (`md:hidden`):** lưới lối tắt `3×2` (`Truy cập nhanh`) gồm 6 ô chạm `≥ 44px` lọc theo `canNavigate`.
    - **Hàng 2 (Desktop 3 cột, Tablet 2 cột, Mobile 1 cột):** `Biến động địa bàn` (`movement`) · `Cơ cấu nhân khẩu` (vòng/thanh gọn, bỏ khoảng trắng chết) · `Cần chú ý & lối tắt nhanh` (khi trống là 1 dòng trạng thái + nút `Sơ đồ khu vực` / `Giấy tờ sắp hết hạn`).
    - **Hàng 3 (Desktop 2 cột, Tablet/Mobile 1 cột):** `Hộ dân nổi bật / cần theo dõi` (bảng gọn 5 dòng hiển thị mã + địa chỉ đầy đủ thật + trạng thái, thay cho lưới 16 ô `"• Số"`) và `Hoạt động địa bàn gần đây` (tối đa 5 dòng từ `recentLogs` nếu `canNavigate('logs')`, có trạng thái lỗi + `Thử lại`).
  - `ServerOverviewTab.tsx` + `App.tsx`: khi mở `overview`, tải song song không chặn nhau (abortable) 5 nhật ký gần nhất (nếu `canOpenMenu('logs')`) và dùng chung cache `documents` với `App.tsx` (nếu `canOpenMenu('documents')` và chưa có cache); cập nhật `warningCount` trên Header/Sidebar đồng bộ với tổng cảnh báo hộ + giấy tờ sắp hết hạn 30 ngày cho vai trò phi-superadmin.
- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/main/webapp/app/gis/components/OverviewTab.spec.tsx src/main/webapp/app/gis/components/ServerOverviewTab.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS (không gây thêm lỗi ở 2 file baseline cũ nếu còn).
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/navigation/recordShellTabs.ts src/main/webapp/app/gis/components/OverviewTab.tsx src/main/webapp/app/gis/components/ServerOverviewTab.tsx src/main/webapp/app/gis/App.tsx src/main/webapp/app/gis/components/OverviewTab.spec.tsx src/main/webapp/app/gis/components/ServerOverviewTab.spec.tsx
  git commit -m "feat(overview): redesign Overview into iCivic 3-tier layout with mobile launcher and synced counts"
  ```

---

### Task 6: Chuẩn hoá `Hộ dân` & `Nhân khẩu` (`RosterPage`) — Tablet 820px gộp cột, Mobile BottomSheet `Bộ lọc`, hết che `Trang sau`

**Files:**
- Modify: `src/main/webapp/app/roster/usePhoneFilters.tsx`
- Modify: `src/main/webapp/app/roster/RosterPage.tsx`
- Modify: `src/main/webapp/app/roster/roster.css`
- Test: `src/main/webapp/app/roster/RosterPage.spec.tsx`, `src/main/webapp/app/roster/RosterSummaryTiles.spec.tsx`

**Interfaces:**
- Consumes: `ResponsiveDialog`, `DetailDrawer`, `PageHeader`, `StatTiles` từ `shared/ui`.
- Produces: `usePhoneFilters(active?: number)` mở rộng hỗ trợ `open`, `close`, và render bộ lọc mobile trong `ResponsiveDialog` BottomSheet thay vì lưới inline 2 cột; bảng `Nhân khẩu` gắn class `.roster-col-desktop` cho 5 cột phụ (ẩn ở `640–1023px`, gộp thông tin xuống dòng 2 dưới cột Họ tên để Tablet `820px` chỉ còn 4 cột rộng).

- [ ] **Step 1: Write failing tests** in `RosterPage.spec.tsx`:
  - `places "+ Thêm nhân khẩu" button inside PageHeader actions on residents tab` — khi ở tab `residents`, nút `+ Thêm nhân khẩu` nằm trong `.ui-page-header .ui-page-actions` (đồng nhất với `+ Thêm hộ`).
  - `renders household source cell without trailing middot when badge wraps` — kiểm tra không có chuỗi kết thúc bằng `·` lẻ.
  - `formats pagination total with vi-VN thousands separator` — `1291` hiển thị `1.291`.
  - `opens mobile filter controls inside a ResponsiveDialog when "Bộ lọc" is clicked` — bấm nút `Bộ lọc` mở `role="dialog"` có nút `Áp dụng` / `Đóng`.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/roster/RosterPage.spec.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implement `usePhoneFilters.tsx`, `RosterPage.tsx`, `roster.css`**
  - `RosterPage.tsx`:
    - Đưa nút `+ Thêm nhân khẩu` lên `PageHeader.actions` của tab `residents`; dùng `toLocaleString('vi-VN')` cho mọi số đếm phân trang.
    - Bỏ dấu middot `·` treo ở cột `Nguồn` của bảng Hộ dân (dùng flex gap giữa chữ nguồn và `StatusPill`).
    - Bảng `Nhân khẩu`: gộp Mã HSCT, Giới tính, Năm sinh thành dòng phụ gọn dưới cột `Họ tên` khi ở Tablet (`640–1023px`), đánh dấu `.roster-col-desktop` cho các cột tách riêng trên Desktop `≥ 1024px`.
    - Giữ split-pane trên Desktop `≥ 1024px` cho `Hộ dân` (kèm `RosterMapPane`) và `Nhân khẩu` (Quyết định 2A); sửa chiều cao `.roster-workspace` để thanh phân trang đáy không bị cắt khi bật Bản đồ vị trí ở `1440×900`.
    - Dưới `1024px` (Tablet & Mobile): bỏ `height: min(860px, calc(100dvh - 230px))` và `overflow: auto` lồng nhau của `.roster-list-pane`, bỏ `bottom: -12px` dính đáy để trang cuộn tự nhiên 1 tầng và phân trang luôn nằm sạch phía trên bottom nav `56px`; panel chi tiết trên `< 1024px` mở qua `DetailDrawer`; các modal thêm/sửa (`+ Thêm nhân khẩu`, `Tách hộ`, `Xuất`) dùng `ResponsiveDialog`.
    - Sửa `.roster-toolbar > .roster-tabs` dùng `flex: 0 1 auto` để bỏ khung viền rỗng kéo dài sang phải.
  - `usePhoneFilters.tsx`: trả về thêm `sheet(children)` bọc bằng `ResponsiveDialog` trên mobile thay vì bung lưới 2 cột inline.
- [ ] **Step 4: Run roster tests**
  Run: `npx vitest run src/main/webapp/app/roster/` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/roster/
  git commit -m "feat(roster): fix tablet 9-col squishing, mobile bottom-sheet filters and pagination occlusion"
  ```

---

### Task 7: Chuẩn hoá 6 màn Hồ sơ còn lại (`Đối tượng`, `Cơ sở KD`, `Nhà trọ`, `Giấy tờ & ANTT`, `Văn bản hướng dẫn`, `Nhật ký`)

**Files:**
- Create: `src/main/webapp/app/gis/utils/formatters.ts` (pure helpers: `formatVnDateTime(iso)`, `formatActorLabel(actor)`, `formatLogHeading(log)`)
- Create/Test: `src/main/webapp/app/gis/utils/formatters.spec.ts`
- Modify: `src/main/webapp/app/subjects/SubjectsTab.tsx`, `src/main/webapp/app/subjects/SubjectForm.tsx`
- Modify: `src/main/webapp/app/facilities/FacilitiesTab.tsx`, `src/main/webapp/app/facilities/FacilityDetail.tsx`
- Modify: `src/main/webapp/app/boarding/BoardingHousesTab.tsx`, `src/main/webapp/app/boarding/BoardingHouseDetail.tsx`, `src/main/webapp/app/boarding/TenantDialog.tsx`
- Modify: `src/main/webapp/app/guidance/GuidanceTab.tsx`
- Modify: `src/main/webapp/app/gis/components/DocumentsTab.tsx`, `src/main/webapp/app/gis/components/DocumentHistoryDialog.tsx`
- Modify: `src/main/webapp/app/gis/components/LogsTab.tsx`
- Test: `SubjectsTab.spec.tsx`, `FacilitiesTab.spec.tsx`, `BoardingHousesTab.spec.tsx`, `GuidanceTab.spec.tsx`, `DocumentsTab.spec.tsx`, `LogsTab.spec.tsx`

**Interfaces:**
- Consumes: `ResponsiveDialog`, `DetailDrawer`, `PageHeader`, `StatTiles`, `StatusPill` từ `shared/ui`; `usePhoneFilters` từ Task 6.
- Produces (`src/main/webapp/app/gis/utils/formatters.ts`):
  - `formatVnDateTime(value?: string | null): string` (chuyển ISO UTC `2026-11-08T13:42:22.830Z` sang `DD/MM/YYYY HH:mm` theo múi giờ `Asia/Ho_Chi_Minh`; giữ nguyên chuỗi đã định dạng hoặc trả `Chưa ghi nhận`).
  - `formatActorLabel(actor?: string | null): string` (ẩn UUID thô thành nhãn gọn `Cán bộ (mã …)` khi không có tên thật).
  - `formatLogHeading(log: AuditLogEntry): { title: string; subtitle?: string }` (không lặp raw UUID `custom-...` ở cả tiêu đề lẫn badge).

- [ ] **Step 1: Write failing tests**:
  - `formatters.spec.ts`: test `formatVnDateTime('2026-11-08T13:42:22.830Z')` → `'08/11/2026 20:42'`; `formatActorLabel('123e4567-e89b-12d3-a456-426614174000')` không trả nguyên 36 ký tự UUID; `formatLogHeading` với `targetCode: 'custom-fd9b7519-...'` trả tiêu đề nghiệp vụ tiếng Việt.
  - `BoardingHousesTab.spec.tsx`: `renders exactly 4 StatTiles matching MASTER specification`.
  - `FacilitiesTab.spec.tsx` & `GuidanceTab.spec.tsx`: `renders non-empty placeholder on search input` và `opens row detail inside DetailDrawer`.
  - `DocumentsTab.spec.tsx`: `asks for confirmation before executing reminder ("Đôn đốc")` — click `Đôn đốc` mở hộp thoại xác nhận, chỉ gọi `onSendReminder` sau khi bấm `Xác nhận gửi`.
  - `LogsTab.spec.tsx`: `opens manual log creation inside ResponsiveDialog with role dialog` và `hides raw custom-UUID from log headline`.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/gis/utils/formatters.spec.ts src/main/webapp/app/boarding/BoardingHousesTab.spec.tsx src/main/webapp/app/facilities/FacilitiesTab.spec.tsx src/main/webapp/app/guidance/GuidanceTab.spec.tsx src/main/webapp/app/gis/components/DocumentsTab.spec.tsx src/main/webapp/app/gis/components/LogsTab.spec.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implement updates across the 6 tabs**
  - `SubjectsTab`, `FacilitiesTab`, `BoardingHousesTab`, `GuidanceTab`:
    - Chuyển panel chi tiết khi bấm dòng sang `DetailDrawer` (Quyết định 2A — nút `Đóng` luôn ghim ở header, giải phóng 100% chiều rộng bảng và xoá khoảng trắng trống khổng lồ khi ít bản ghi).
    - `SubjectForm`, `TenantDialog`, modal sửa cơ sở dùng `ResponsiveDialog`.
    - `BoardingHousesTab`: rút `StatTiles` từ 6 xuống đúng 4 ô đều nhau (`Tổng nhà trọ`, `Người đang thuê`, `Chưa khai báo`, `Sắp/đã hết hạn ở`); các lọc phụ còn lại giữ dạng chip.
    - `FacilitiesTab` & `GuidanceTab`: bổ sung `placeholder` rõ ràng cho ô tìm kiếm (`Tìm tên cơ sở, ngành nghề, địa chỉ…` và `Tìm số hiệu, trích yếu, cơ quan ban hành…`); đặt nút `Tạo từ Hộ dân →` trên `PageHeader` của `FacilitiesTab`; sửa trạng thái loading không để kẹt dòng `Đang tải dữ liệu địa bàn…` sau khi đã có dữ liệu; ẩn cột phụ trên Tablet `820px` (`.roster-col-desktop`) để `SubjectsTab` không tràn ngang.
  - `DocumentsTab` + `DocumentHistoryDialog`: giữ bố cục thẻ gọn (Quyết định 2A), thêm `StatTiles` 4 ô ở đầu (`Tổng hồ sơ`, `Sắp hết hạn`, `Đã quá hạn`, `Còn hiệu lực`), ẩn nhãn trống `Chỉ đạo CSKV:` khi rỗng, thêm bước xác nhận `ResponsiveDialog` trước `Đôn đốc`, dùng `formatVnDateTime` + `formatActorLabel` trong `DocumentHistoryDialog`.
  - `LogsTab`: giữ bố cục timeline gọn (Quyết định 2A), chuyển modal `+ Ghi nhật ký mới` sang `ResponsiveDialog`, dùng `formatLogHeading` để không hiện raw UUID ở tiêu đề/pill (giữ mã gốc trong phần mở rộng `Xem dữ liệu thay đổi`).
- [ ] **Step 4: Run all tests for these modules**
  Run: `npx vitest run src/main/webapp/app/gis/utils/formatters.spec.ts src/main/webapp/app/subjects/ src/main/webapp/app/facilities/ src/main/webapp/app/boarding/ src/main/webapp/app/guidance/ src/main/webapp/app/gis/components/DocumentsTab.spec.tsx src/main/webapp/app/gis/components/LogsTab.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/utils/formatters* src/main/webapp/app/subjects/ src/main/webapp/app/facilities/ src/main/webapp/app/boarding/ src/main/webapp/app/guidance/ src/main/webapp/app/gis/components/DocumentsTab.tsx src/main/webapp/app/gis/components/DocumentHistoryDialog.tsx src/main/webapp/app/gis/components/LogsTab.tsx src/main/webapp/app/gis/components/DocumentsTab.spec.tsx src/main/webapp/app/gis/components/LogsTab.spec.tsx
  git commit -m "feat(records): unify detail drawers, 4-tile boarding stats, confirm reminders and readable logs"
  ```

---

### Task 8: Chuẩn hoá `Cài đặt`, `Phân quyền CAV`, `Trung tâm quản trị`, `Trang chủ (/)` & dọn CSS trùng thừa

**Files:**
- Modify: `src/main/webapp/app/gis/components/SettingsTab.tsx`
- Modify: `src/main/webapp/app/gis/components/SubAdminDelegationTab.tsx`
- Modify: `src/main/webapp/app/gis/components/SuperAdminHubTab.tsx`
- Modify: `src/main/webapp/app/gis/App.tsx` (truyền `currentUser` xuống `SettingsTab` để đọc đúng `assignedWard` / `assignedHamlets`)
- Modify: `src/main/webapp/app/modules/home/home.tsx` (đồng bộ màu nền/thẻ phẳng sáng + xanh hành chính)
- Modify: `src/main/webapp/app/gis/index.css` & `src/main/webapp/app/roster/roster.css` (dọn các rule hack Bootstrap và rule chết đã thay bằng `shared/ui`)
- Test: `src/main/webapp/app/gis/components/SettingsTab.spec.tsx` (create if absent), `src/main/webapp/app/gis/components/SubAdminDelegationTab.spec.tsx` (create if absent)

**Interfaces:**
- Produces: `SettingsTabProps` thêm optional `assignedTerritory?: string` (từ `currentUser.assignedWard` + `currentUser.assignedHamlets`); `SubAdminDelegationTab` lọc danh sách `hamletOptions` theo `currentUser.assignedHamlets` khi `currentUser.role === 'sub-admin'`.

- [ ] **Step 1: Write failing tests**:
  - `SettingsTab.spec.tsx`:
    - `displays assigned territory instead of officer rank and hides empty unit input` — truyền `officer.unit = ''`, `officer.permissions = 'Trung tá'`, `assignedTerritory = 'Ấp Trung Chánh 2'` → hiện `'Ấp Trung Chánh 2'`, không hiện input rỗng `'Đơn vị công tác:'`, không render checkbox giả `'Cảnh báo âm thanh hồ sơ quá hạn'`.
  - `SubAdminDelegationTab.spec.tsx`:
    - `scopes selectable hamlets to currentUser.assignedHamlets for sub-admin role` — khi `currentUser.role === 'sub-admin'` và `assignedHamlets: ['Ấp Trung Chánh 2']`, checklist chỉ hiển thị `1/1` ấp thuộc phạm vi thay vì 51 ấp toàn xã.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/gis/components/SettingsTab.spec.tsx src/main/webapp/app/gis/components/SubAdminDelegationTab.spec.tsx`
  Expected: FAIL.
- [ ] **Step 3: Implement fixes and prune obsolete CSS**
  - `SettingsTab.tsx` + `App.tsx`: hiển thị `assignedTerritory` (xây từ `assignedWard` + `assignedHamlets`), ẩn trường `Đơn vị công tác` khi `officer.unit` rỗng, bỏ 2 control disabled giả (`soundAlerts`, `autoRefreshInterval`) giữ đúng phần chọn Sáng/Tối và trạng thái kết nối máy chủ thật.
  - `SubAdminDelegationTab.tsx`: khi `currentUser.role === 'sub-admin'` và có `assignedHamlets`, lọc danh sách ấp hiển thị chỉ trong phạm vi `assignedHamlets` (đối chiếu chuẩn hoá tiếng Việt); sửa dải trạng thái tải bị kẹt; đặt thanh nút `Lưu cấu hình` thoáng phía trên thanh đáy Mobile.
  - `SuperAdminHubTab.tsx` & `home.tsx`: đồng bộ card phẳng `1px`, màu nền `#f4f7f6` và token `--gis-*`.
  - Dọn các đoạn CSS vá Bootstrap không còn cần thiết trong `gis/index.css` (giữ lại rule dark mode và focus ring cần thiết, kiểm tra không làm lệch component nào).
- [ ] **Step 4: Run tests**
  Run: `npx vitest run src/main/webapp/app/gis/components/SettingsTab.spec.tsx src/main/webapp/app/gis/components/SubAdminDelegationTab.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/components/SettingsTab.tsx src/main/webapp/app/gis/components/SubAdminDelegationTab.tsx src/main/webapp/app/gis/components/SuperAdminHubTab.tsx src/main/webapp/app/gis/App.tsx src/main/webapp/app/modules/home/home.tsx src/main/webapp/app/gis/index.css src/main/webapp/app/roster/roster.css src/main/webapp/app/gis/components/SettingsTab.spec.tsx src/main/webapp/app/gis/components/SubAdminDelegationTab.spec.tsx
  git commit -m "feat(settings): fix territory display, scope subadmin hamlets and prune Bootstrap workarounds"
  ```

---

### Task 9: Tối ưu Bản đồ 3D (`FieldHouseMap`), `RosterMapPane`, `Sơ đồ khu vực` & `Khu vực & Tuyến`

**Files:**
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.tsx`
- Modify: `src/main/webapp/app/gis/components/FieldHouseMap.css`
- Modify: `src/main/webapp/app/roster/RosterMapPane.tsx` & `src/main/webapp/app/roster/roster.css` (vị trí `.roster-map-tools`)
- Modify: `src/main/webapp/app/gis/components/AreaMapTab.tsx`
- Modify: `src/main/webapp/app/gis/components/AreasTab.tsx`
- Test: `FieldHouseMap.spec.tsx`, `AreaMapTab.spec.tsx`, `AreasTab.spec.tsx`, `RosterMapPane.spec.tsx`

**Interfaces:**
- Consumes: `ActionMenu`, `ResponsiveDialog` từ Task 2.
- Constraints: **Không đổi** MapLibre custom layer / `gis/three/*`, giới hạn 20 tầng / 70 m, tile offline, hoặc điều kiện opt-in của lớp đường phố online trong `FieldHouseMap.spec.tsx`.

- [ ] **Step 1: Write failing tests**:
  - `FieldHouseMap.spec.tsx`:
    - `groups secondary toolbar actions behind "Công cụ" menu on compact widths while keeping 2D/3D, locate, draw and layers directly accessible` — kiểm tra nút `Công cụ` (`ActionMenu`) chứa `Chụp ảnh PNG`, `Tắt hiệu ứng Three.js` / `Hiệu ứng Three.js`, `Toàn màn hình` và gọi đúng handler; đồng thời kiểm tra không tự gọi `VECTOR_BASEMAP_STYLE_URL` khi mount (Review Focus #5).
    - `keeps commune-level hamlet scope selector accessible when three-banner is collapsed` — khi user là `admin`/`superadmin`, `getByLabelText('Phạm vi ấp áp dụng Three.js')` vẫn tồn tại và đổi phạm vi bình thường.
  - `AreasTab.spec.tsx`: `omits dangling em-dash when optional metadata is absent`.
- [ ] **Step 2: Run tests to verify failure**
  Run: `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/gis/components/AreasTab.spec.tsx`
  Expected: FAIL on new assertions.
- [ ] **Step 3: Implement map chrome, toolbar and area screen improvements**
  - `FieldHouseMap.tsx` + `FieldHouseMap.css`:
    - Thu gọn `.field-three-banner` thành một badge/chi tiết gọn nằm ngay cạnh hoặc bên trong `Layer & bộ lọc` (đưa `field-scope-picker` cho `admin`/`superadmin` lên thanh gọn trên Desktop/Tablet và đầu `Layer & bộ lọc` trên Mobile) để tổng chiều cao chrome trên canvas giảm xuống ~`110–130px`.
    - Trên `< 1280px`, giữ trực tiếp trên thanh công cụ: tìm nhanh + `2D/3D`, `Vị trí của tôi`, `+ Vẽ nhà` (khi có quyền), `Layer & bộ lọc` + `ActionMenu` nhãn `Công cụ` (chứa `Chụp ảnh PNG`, `Tắt/Bật Three.js`, `Toàn màn hình`, `Xoay/nghiêng`, `Hướng dẫn`); mọi nút trên thanh đạt `min-height: 44px` ở `< 1024px` và `pointer: coarse`, bỏ thanh cuộn ngang `1.002px`.
    - Đảm bảo `.field-layers` có `max-height: calc(100% - 20px)` + `padding-bottom: 14px` (chú giải màu 4 trạng thái không bị cắt ở `900px` chiều cao), đóng mặc định ở `< 1280px` và hiển thị dạng sheet gọn khi mở trên Mobile.
    - Giữ nguyên bảng tương tác vẽ/di chuyển/khoanh vùng (`draw`, `move`, `area`) không chặn click lên canvas.
  - `RosterMapPane.tsx` + `roster.css`: đặt `.roster-map-tools` tránh vùng góc chứa nút la bàn/điều hướng của MapLibre trên `390px` (chuyển sang góc dưới trái hoặc dưới nút zoom với khoảng cách rõ).
  - `AreaMapTab.tsx` & `AreasTab.tsx`: chip lọc Tổ/Hẻm gọn 1 hàng không cắt chữ ở `820px`; bỏ dấu `—` treo và căn đều thẻ chỉ số.
- [ ] **Step 4: Run all map & area tests**
  Run: `npx vitest run src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/gis/components/AreaMapTab.spec.tsx src/main/webapp/app/gis/components/AreasTab.spec.tsx src/main/webapp/app/roster/RosterMapPane.spec.tsx` và `npx tsc --noEmit`
  Expected: PASS.
- [ ] **Step 5: Commit**
  ```bash
  git add src/main/webapp/app/gis/components/FieldHouseMap.tsx src/main/webapp/app/gis/components/FieldHouseMap.css src/main/webapp/app/roster/RosterMapPane.tsx src/main/webapp/app/roster/roster.css src/main/webapp/app/gis/components/AreaMapTab.tsx src/main/webapp/app/gis/components/AreasTab.tsx src/main/webapp/app/gis/components/FieldHouseMap.spec.tsx src/main/webapp/app/gis/components/AreasTab.spec.tsx
  git commit -m "feat(map): compact 3D map toolbar for touch, fix layer legend clipping and compass overlap"
  ```

---

### Task 10: Nghiệm thu toàn diện (Build, Perf, Regression `/admin` + `/roster`, Browser Audit 1440/820/390 Sáng & Tối) & cập nhật tài liệu kiểm thử

**Files:**
- Modify: `docs/administration-design-validation.md` (thêm mục nghiệm thu đợt `03/12/2026 — Chuẩn hoá VNPT iCivic Sáng + Xanh Hành chính C1`)

- [ ] **Step 1: Run full static, unit test, build and startup-bundle verification**
  Run:
  ```powershell
  npm run source:check
  npx vitest run
  npm run webapp:build:prod
  node tools/perf/startup-size.mjs target/classes/static
  node tools/perf/route-size.mjs target/classes/static App --forbid vendor-three,vendor-maplibre
  ```
  Expected: `tsc` 0 lỗi, Vitest toàn bộ đạt không giảm số pass, Vite prod build đạt, cả hai kiểm tra chunk bản đồ thoát 0.
- [ ] **Step 2: Run live browser verification across Desktop (`1440×900`), Tablet (`820×1180`), Mobile (`390×844`) — Light & Dark**
  - Kiểm tra trên app local (`http://localhost:9000`) với tài khoản `cskv_thanh` (và kiểm tra route JHipster `/`, `/admin/health`, `/roster`):
    - Xác nhận 0 tràn ngang toàn trang, 0 lỗi JS/API mới.
    - Xác nhận nút `Trang sau` (Nhân khẩu/Hộ dân) và nút `Hủy`/`Lưu` của `Vào sổ văn bản`, `Đăng ký hồ sơ`, `Gia hạn`, `+ Thêm nhân khẩu`, `Bộ lọc` mobile nằm hoàn toàn trong viewport, phía trên bottom nav, đóng được bằng `Esc`.
    - Xác nhận đồng hồ ngày/giờ trên Header (`1440px`), ẩn/hiện Sidebar (`1440px`, `820px`, `390px`), `Esc` rõ chữ trong Cẩm nang, `Chia sẻ` duy nhất ở Chụp ảnh 3D, `Cài đặt` hiện đúng địa bàn, `Phân quyền CAV` đúng phạm vi ấp, và Bản đồ 3D giữ `≥ 70%` chiều cao trên Mobile / `≥ 72%` trên Tablet với đầy đủ thao tác chọn nhà, vẽ nhà, bật/tắt Three.js.
    - Xác nhận `/`, `/admin/health`, `/roster` giữ nguyên layout Bootstrap không vỡ.
- [ ] **Step 3: Record objective verification numbers in `docs/administration-design-validation.md`**
  Ghi rõ lệnh đã chạy, số test, kết quả đo `1440/820/390` Sáng & Tối, và các giới hạn còn lại (nếu có).
- [ ] **Step 4: Commit validation doc and verify clean git status**
  ```bash
  git add docs/administration-design-validation.md
  git commit -m "docs(ui): record verification results for iCivic C1 dashboard standardization"
  git status -sb
  ```
  Expected: Working tree sạch trên nhánh mới (không chứa `KeycloakAdminClient.java`).

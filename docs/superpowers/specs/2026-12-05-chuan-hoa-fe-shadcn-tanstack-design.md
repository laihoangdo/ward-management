# Chuẩn hoá frontend trên shadcn/ui + TanStack Table

Ngày: 05/12/2026 · Nhánh nền: `feature/ui-page-shell` (3bd7900) · Nhánh làm việc: `feature/shadcn-design-system`
Bản phác thảo so sánh: canvas "Hộ dân – Ant Design và shadcn/ui" (riêng tư, dữ liệu giả lập).

## 1. Ý định và lý do

Người dùng muốn **chuẩn hoá frontend để dễ bảo trì lâu dài**. Khối code giao diện lớn (khoảng 38–40 nghìn dòng TSX giao diện, 8.318 dòng CSS/SCSS) và đang lặp cùng một việc theo nhiều cách. Số đo trên `feature/ui-page-shell` (05/12/2026):

| Mẫu lặp                                                                                                      | Số đo        |
| ------------------------------------------------------------------------------------------------------------ | ------------ |
| Lớp `dark:` viết tay trong TSX                                                                               | 628          |
| `className` dài > 120 ký tự (phần lớn do `text-[var(--gis-…,#hex)]`)                                         | 335          |
| File tự xử lý phân trang (kể cả 2 component trùng `gis/components/Pagination`, `shared/list/ListPagination`) | 21           |
| File có `<table>` tự viết                                                                                    | 13 (18 bảng) |
| File có modal/drawer tự dựng hoặc `<Modal>`                                                                  | 21           |
| `<label>` trong form / `aria-invalid`                                                                        | 217 / 19     |
| File tự định nghĩa màu trạng thái (`bg-red-50`, `bg-amber-100`…)                                             | 24           |
| `useState` trong `roster/RosterPage.tsx`                                                                     | 53           |

Người dùng đã xem phác thảo Ant Design và shadcn/ui ở desktop 1440, tablet 820, mobile 390 và **chọn shadcn/ui + TanStack Table**, yêu cầu thiết kế và triển khai trên một nhánh riêng.

## 2. Mục tiêu, ngoài phạm vi, điều cấm

### Mục tiêu

1. **Một hệ style cho dashboard:** Tailwind v4 + token khai báo một lần trong `@theme`. Bỏ cách viết `text-[var(--gis-text,#172c35)]` và các lớp `dark:` lặp; dark mode chỉ đổi giá trị biến.
2. **Một bộ component gốc** (chép từ shadcn/ui vào repo, dựa trên Radix) trong `shared/ui/`, thay phần hành vi tự viết (focus trap, Esc, `overlayStack`, menu bàn phím).
3. **Một bộ pattern nghiệp vụ** trong `shared/patterns/`: `DataTable` (TanStack Table, desktop là bảng, < 640px là thẻ hai tầng), `DataTablePagination`, `FacetedFilter`, `RecordPanel`, `FormField` + `FormErrorSummary`, `StatusBadge` + một bảng trạng thái chung.
4. **Màn nghiệp vụ chỉ còn khai báo** (cột, bộ lọc, nguồn dữ liệu). Màn danh sách mẫu giảm khoảng 45–55% số dòng.
5. **Đo được kết quả** (mục 9) sau từng giai đoạn, so với số đo ở mục 1.

### Ngoài phạm vi

- Các màn JHipster `/admin/*`, `/entities/*`, `/` (portal) vẫn dùng Bootstrap trong `body.jhipster-shell`. Gỡ hẳn Bootstrap, react-bootstrap, Bootswatch, FontAwesome và `react-jhipster` là một quyết định riêng sau đợt này.
- Không đổi API backend, database, RBAC phía server, công thức nghiệp vụ, dữ liệu GeoJSON.
- Không đổi renderer bản đồ: MapLibre + Three.js dùng chung canvas, hiệu ứng bật mặc định có nút tắt, vẽ/di chuyển nhà, giới hạn 20 tầng / 70 m, chụp ảnh, toàn màn hình, tile offline. Ở các màn bản đồ chỉ thay toolbar, panel, form, dialog.
- Không đổi theme đăng nhập Keycloak.

### Điều cấm (vi phạm coi như thất bại)

- Không đổi diện mạo đã chốt trong `MASTER.md` mục "Chuẩn hoá VNPT iCivic Sáng + Xanh Hành chính (03/12/2026)": **sidebar sáng**, nền `#f4f7f6`, primary `#1c4e3a`, dark theo bảng 03/12. Lưu ý: bản phác thảo shadcn dùng sidebar xanh trầm theo bảng cũ, chỉ để so sánh ngôn ngữ component; **triển khai giữ sidebar sáng hiện tại**.
- Không mất hành vi: route, quyền theo vai trò/địa bàn, bộ lọc, đồng bộ URL (`RECORD_QUERY_KEYS`), xuất Excel/in, phân trang server, ô StatTiles bấm để lọc, quy tắc báo lỗi form tiếng Việt.
- Không thêm thư viện ngoài danh sách ở mục 3, không tải font online, không thêm thư viện animation, không `backdrop-filter: blur()`, không animation lặp, không `transition-all`.
- Màn Tổng quan không được kéo `vendor-maplibre` hoặc `vendor-three` vào chunk khởi động.
- Không dùng dữ liệu dân cư thật ngoài máy local. Ảnh chụp kiểm tra dùng tài khoản thử hoặc fixture giả lập.

## 3. Ràng buộc kỹ thuật

- **Stack:** React 19.3, TypeScript (`jsx: "react"`, alias `app/*`), Vite + `@tailwindcss/vite` (Tailwind 4.3), react-hook-form 7.88, dayjs, Lucide, Vitest + Testing Library.
- **Dependency mới.** `AGENTS.md` yêu cầu duyệt; người dùng đã chọn hướng này ngày 05/12/2026, việc duyệt tài liệu này là duyệt danh sách sau. Phiên bản kiểm tra trên npm ngày 05/12/2026, cài đúng phiên bản (không `^`):

  | Gói                        | Phiên bản | Ghi chú                                                                                                                                       |
  | -------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
  | `radix-ui`                 | 1.8.2     | Gói Radix hợp nhất, peer React 19                                                                                                             |
  | `@tanstack/react-table`    | 8.21.3    | Chọn v8 vì shadcn và tài liệu cộng đồng dựa trên v8; v9 (08/2026) đổi API. Chỉ `DataTable` import trực tiếp, nên nâng v9 sau chỉ đụng một chỗ |
  | `class-variance-authority` | 0.7.1     | Biến thể component                                                                                                                            |
  | `clsx`                     | 2.1.1     |                                                                                                                                               |
  | `tailwind-merge`           | 3.7.3     | Hỗ trợ Tailwind v4                                                                                                                            |

  **Không thêm:** `tw-animate-css` (không cần animation), `vaul` (bottom sheet dùng Radix Dialog), `cmdk` (ô tìm Ctrl K làm sau nếu cần, sẽ hỏi lại), `date-fns`/`react-day-picker` (DatePicker dùng dayjs + input gốc). Gói CLI `shadcn` không vào `package.json`; component được viết tay theo mẫu shadcn, điều chỉnh theo token và `MASTER.md`.

- **Portal và token.** Dialog, drawer, menu render ra `document.body` hoặc qua `portalContainer`. Hiện token light/dark khai báo trên `#__page-root` / `html.dark #__page-root`, nên nội dung portal nằm ngoài `#__page-root` sẽ không nhận token. Token mới phải đặt ở `:root` và `html.dark`, hoặc mọi Portal Radix phải nhận container nằm trong `#__page-root` như `portalContainer` hiện có. Chọn cách 1 cho token màu, vẫn giữ prop `portalContainer`.
- **Bootstrap.** `/roster` hiện còn trong `body.jhipster-shell`, nên CSS Bootstrap vẫn áp lên Hộ dân/Nhân khẩu. Giai đoạn chuyển roster phải đưa `/roster` ra khỏi `jhipster-shell` (`syncShellClass` trong `app.tsx`) rồi kiểm tra lại.
- **Hiệu năng:** `MASTER.md` nhắc `tools/perf/startup-size.mjs` và `tools/perf/route-size.mjs`, nhưng thư mục `tools/perf/` **không có trên nhánh này** (kiểm tra 05/12/2026). P0 đo bằng kết quả `vite build`: tổng gzip các chunk mà `index.html` và route dashboard tải lúc khởi động, kèm kiểm tra không chunk khởi động nào chứa `maplibre-gl` hoặc `three`. Ghi số đo vào `docs/administration-design-validation.md`. Ngân sách: chunk khởi động dashboard tăng không quá **35 KB gzip** sau P0.
- **Khả năng tiếp cận:** giữ toàn bộ quy tắc `MASTER.md`: chữ ≥ 12px, `tabular-nums`, tương phản ≥ 4,5:1 ở cả sáng và tối, một `h1`, icon-only có `aria-label`, cảm ứng ≥ 44px và chữ nhập ≥ 16px (`pointer: coarse`), tôn trọng `prefers-reduced-motion`.
- **Test nền:** 2 lỗi có sẵn (`operationalLoading.spec.ts`, `overviewDemographics.spec.ts`) không được tăng thêm.

## 4. Các hướng đã cân nhắc

| Hướng                             | Nội dung                                                                                        | Đánh đổi                                                                                                                                                                       | Kết luận                         |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| **shadcn/ui + TanStack Table**    | Chép component (Radix) vào repo, style bằng Tailwind + token hiện có; bảng là TanStack headless | Thêm 5 gói nhỏ; repo tự bảo trì code component. Giữ được nhận diện, mobile tự kiểm soát, không CSS-in-JS. Khoảng 6–9 tuần                                                      | **Người dùng chọn (05/12/2026)** |
| Ant Design toàn bộ                | Bộ component đầy đủ, theme bằng token                                                           | Mạnh ở desktop, yếu ở mobile 390px (cần thêm `antd-mobile`), style chạy lúc dùng app, dáng "admin Ant", chung tồn tại với Bootstrap/Tailwind khi chuyển đổi. Khoảng 12–17 tuần | Loại                             |
| Mantine                           | Đủ component, CSS Modules                                                                       | Thành hệ style thứ hai song song Tailwind                                                                                                                                      | Loại                             |
| Chỉ Tailwind, tự viết mọi hành vi | Không thêm gói                                                                                  | Tự viết focus trap, combobox, menu bàn phím, như đang làm với `overlayStack`/`ActionMenu`; chi phí bảo trì là vấn đề người dùng muốn bỏ                                        | Loại                             |

Ghi chú: thiết kế 03/12/2026 (C1) đã loại phương án "thêm Radix/shadcn" vì quy ước không thêm dependency. Tài liệu này đảo quyết định đó theo yêu cầu rõ ràng của người dùng ngày 05/12/2026. Phần cách ly Bootstrap của C1 vẫn giữ.

## 5. Kiến trúc

```
src/main/webapp/app/shared/
├─ theme/tokens.css      ① @theme + biến shadcn (:root / html.dark), ánh xạ sang token --gis-* hiện có
├─ lib/cn.ts             cn() = twMerge(clsx(...))
├─ ui/                   ② Component gốc kiểu shadcn (Radix)
├─ patterns/             ③ Pattern nghiệp vụ dùng chung
└─ hooks/                useListQuery, useSummary
màn nghiệp vụ            ④ chỉ khai báo cột, bộ lọc, nguồn dữ liệu, chi tiết
```

### ① Token

Tên biến theo quy ước shadcn để component chép về dùng được ngay, giá trị lấy từ `MASTER.md` 03/12:

| Biến                                          | Light                                         | Dark                  |
| --------------------------------------------- | --------------------------------------------- | --------------------- |
| `--background`                                | `#f4f7f6`                                     | `#0b1520`             |
| `--card` / `--popover`                        | `#ffffff`                                     | `#111f2c`             |
| `--foreground`                                | `#172c35`                                     | `#edf3f7`             |
| `--muted`                                     | `#f1f5f3`                                     | `#1b2c3a`             |
| `--muted-foreground`                          | `#526170`                                     | `#a8bac8`             |
| `--border`                                    | `#dce3e6`                                     | `#2c4050`             |
| `--input`                                     | `#84939c`                                     | `#607787`             |
| `--primary` / `--primary-foreground`          | `#1c4e3a` / `#ffffff`                         | `#1c4e3a` / `#ffffff` |
| `--accent` / `--accent-foreground` (mục chọn) | `#e8f1ec` / `#153c2c`                         | `#17362b` / `#a7dfbd` |
| `--ring`                                      | giữ màu focus hiện tại (`--gis-focus`)        | như light             |
| `--sidebar-*`                                 | theo `--gis-sidebar-*`                        | theo bảng dark 03/12  |
| `--radius`                                    | `0.5rem` (8px; control dùng `rounded-md` 6px) |                       |

Màu trạng thái nghiệp vụ (cảnh báo, hộ dân, phân quyền, layer bản đồ) **giữ nguyên giá trị**, chỉ gom vào một chỗ (`--status-warning`, `--status-danger`, `--status-ok`, `--status-neutral`, mỗi màu có bản nền và bản chữ đạt tương phản). `@theme inline` đăng ký để dùng được `bg-primary`, `text-muted-foreground`, `border-border`, `bg-status-warning-soft`. Biến `--gis-*` cũ được trỏ về biến mới trong thời gian chuyển đổi, rồi xoá ở P6.

### ② Component gốc (`shared/ui/`)

`button`, `input`, `textarea`, `label`, `checkbox`, `radio-group`, `switch`, `select` (Radix Select), `combobox` (Popover + danh sách lọc, dùng cho chọn ấp/xã), `badge`, `alert`, `card`, `separator`, `skeleton`, `tooltip`, `popover`, `dropdown-menu`, `tabs`, `dialog`, `sheet` (Dialog bám cạnh phải hoặc đáy), `scroll-area` (chỉ khi cần), `date-input` (dayjs, `input type="date"` gốc).

Quy tắc chung khi chép từ shadcn: bỏ shadow ở trạng thái nghỉ, bỏ lớp animation `animate-in/out`, chiều cao control 40px (36px cho nút trên chuột) và 44px + chữ 16px khi `pointer: coarse`, focus ring luôn hiện.

**Component cũ giữ API, đổi ruột (adapter trước):**

| Hiện có (số file dùng)                                          | Ruột mới                                          | Ghi chú                                                                                                         |
| --------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ResponsiveDialog` (19)                                         | `dialog` (desktop), `sheet` đáy (mobile)          | Giữ props, `portalContainer`, autofocus, trả focus về nút mở. Bỏ `overlayStack.ts` khi mọi overlay đã qua Radix |
| `DetailDrawer` (6)                                              | `sheet` phải (tablet/desktop), đáy 72dvh (mobile) |                                                                                                                 |
| `ActionMenu` (3)                                                | `dropdown-menu`                                   |                                                                                                                 |
| `StatusPill` (3)                                                | `badge` + `StatusBadge`                           |                                                                                                                 |
| `PageHeader`, `StatTiles`, `FilterBar`, `Section`, `EmptyState` | Giữ, chuyển class `.ui-*` sang utility + token    | Bỏ dần `ui.css`                                                                                                 |

Đổi ruột trước, giữ API, để 30+ chỗ đang dùng được chuyển cùng lúc và được `ui.spec.tsx` bảo vệ. Không có giai đoạn nào trộn hai cơ chế Esc/focus.

### ③ Pattern nghiệp vụ (`shared/patterns/`)

- **`DataTable<T>`**: `columns` (TanStack `ColumnDef` + `meta.mobile: 'title' | 'meta' | 'badge' | 'hidden'`, `meta.align`), `query` (từ `useListQuery`), `onRowClick`, `selectedId`, `rowSelection` (tùy chọn), `toolbar`, `empty`. Phân trang, sắp xếp, lọc **chạy ở server** (`manualPagination`, `manualSorting`). < 640px hiển thị `<ul>` thẻ hai tầng theo `meta.mobile`: không bỏ trường, không cuộn ngang trang. 640–1023px ẩn cột có `meta.priority` thấp. Header sticky, giữ cuộn của khung.
- **`DataTablePagination`**: "Trang x / y", số dòng/trang, nút đầu/trước/sau/cuối có `aria-label`. Thay `ListPagination` và `gis/components/Pagination`; trên mobile chừa khoảng trống phía trên thanh điều hướng đáy.
- **`DataTableToolbar` + `FacetedFilter`**: ô tìm (debounce 300ms), nút lọc viền đứt mở Popover chọn nhiều, có số đếm. < 640px gom sau nút "Bộ lọc" mở sheet đáy (thay `usePhoneFilters`).
- **`RecordPanel`**: chi tiết bản ghi. ≥ 1280px là panel phải trong `ListDetailLayout`, 640–1279px là `sheet` phải, < 640px là sheet đáy. Thay chi tiết tự viết ở Đối tượng/Cơ sở/Nhà trọ/Hộ dân.
- **`FormField` + `FormErrorSummary`**: bọc react-hook-form, tự gắn `id`, `aria-invalid`, `aria-describedby`, dòng lỗi ngoài `label`; tóm tắt lỗi tiếng Việt ở đầu form được focus khi submit lỗi. Logic lấy từ `useFormCheck` hiện có; `useFormCheck` thành lớp mỏng gọi pattern mới rồi bị xoá khi hết người dùng.
- **`StatusBadge` + `shared/status/registry.ts`**: một bảng `kind → value → { label, tone }`. Thay 24 bảng màu rời.
- **`ConfirmDialog`**: xác nhận thao tác (đôn đốc, xoá, kết thúc cư trú).

### ④ Hooks

- **`useListQuery(endpoint, { filters, defaultSort, pageSize })`**: đọc/ghi trang, sắp xếp, bộ lọc với URL qua `RECORD_QUERY_KEYS`, gọi API bằng axios hiện có, trả `{ rows, total, page, setPage, sort, setSort, filters, setFilter, reset, loading, error }`. Giữ quy tắc StatTiles: bấm ô áp bộ lọc server đã đếm, bấm lại bỏ lọc và về trang 1.
- **`useSummary(endpoint, scope)`**: số đếm cho StatTiles.

Màn danh sách mẫu sau chuyển đổi (Đối tượng):

```tsx
const columns = defineColumns<Subject>([
  {
    accessorKey: 'code',
    header: 'Mã',
    meta: { mobile: 'meta' },
    cell: ({ row }) => <RecordLink id={row.original.id}>{row.original.code}</RecordLink>,
  },
  { accessorKey: 'fullName', header: 'Họ tên', meta: { mobile: 'title' } },
  {
    accessorKey: 'group',
    header: 'Nhóm',
    meta: { mobile: 'badge' },
    cell: ({ getValue }) => <StatusBadge kind="subjectGroup" value={getValue()} />,
  },
]);
```

## 6. Giai đoạn

Mỗi giai đoạn là một chuỗi commit trên `feature/shadcn-design-system`, kết thúc bằng mục 8 đạt và số đo mục 9 được ghi lại. Kế hoạch triển khai đầu tiên chỉ gồm **P0 + P1**; mỗi giai đoạn sau có kế hoạch riêng.

| GĐ                        | Nội dung                                                                                                                                                                                                              | Kết thúc khi                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **P0 Nền móng**           | Cài 5 gói; `tokens.css`, `cn`; component ②; đổi ruột `ResponsiveDialog`, `DetailDrawer`, `ActionMenu`, `StatusPill`; `ui.spec.tsx` mở rộng cho Esc, focus trap, trả focus, `portalContainer`, dark token trong portal | Mọi màn hiện có trông và hoạt động như cũ; test đạt; ngân sách bundle đạt                                            |
| **P1 Màn mẫu: Đối tượng** | Pattern ③ + hooks; viết lại `SubjectsTab`, `SubjectDetail`, `SubjectForm`                                                                                                                                             | Đủ chức năng hiện có; so số dòng, bundle, ảnh 390/820/1440 sáng/tối trước và sau; **người dùng xem rồi mới đi tiếp** |
| P2 Hồ sơ                  | Cơ sở kinh doanh, Nhà trọ (+ `TenantDialog`), Hộ dân/Nhân khẩu (tách `RosterPage` thành hook + màn con, đưa `/roster` ra khỏi `jhipster-shell`)                                                                       | Từng màn qua mục 8                                                                                                   |
| P3 Form và dialog lớn     | `AddHouseholdModal`, `OcrScanModal`, `HouseholdDetailModal`, `RenewDocumentDialog`, các dialog dùng `useFormCheck`                                                                                                    | Không còn `useFormCheck` cũ, không còn `overlayStack`                                                                |
| P4 Quản trị/tài liệu      | `SuperAdminHubTab`, `SubAdminDelegationTab`, `PermissionGroupsPanel`, `LogsTab`, `SettingsTab`, Giấy tờ, Văn bản hướng dẫn, Khu vực, Tổng quan (`OverviewTab`, `MovementBlock`)                                       |                                                                                                                      |
| P5 Khung và chrome bản đồ | Header, sidebar, thanh điều hướng mobile sang token/`ui`; toolbar, panel, form của `FieldHouseMap`, `MapLibreAreaMap`, `AreaMapTab`, `BaDiem3DMapEditor`                                                              | Smoke bản đồ (chọn nhà, bật/tắt hiệu ứng, sửa 20 tầng/70 m, chụp ảnh, toàn màn hình, tile offline) đạt               |
| P6 Dọn dẹp                | Xoá remap `html.dark .bg-white…` trong `gis/index.css`, lớp `dark:` thừa, `ui.css`, `listPage.css`, `roster.css` phần đã thay, `--gis-*` trỏ tạm; cập nhật `MASTER.md` và `docs/administration-design-validation.md`  | Số đo mục 9 đạt                                                                                                      |

## 7. Xử lý lỗi và trạng thái

`DataTable` có ba trạng thái chuẩn: đang tải (skeleton dòng, giữ chiều cao), lỗi (Alert tiếng Việt + nút "Thử lại", giữ bộ lọc), rỗng (`EmptyState` nói vì sao rỗng và bước tiếp theo, theo `MASTER.md`). Lỗi API không xoá dữ liệu đang hiển thị khi chuyển trang; hiện thông báo phía trên bảng.

## 8. Kiểm tra mỗi giai đoạn

- `npm run lint`, `npm run source:check`, `npm test` (không tăng quá 2 lỗi nền).
- Test mới: `DataTable` (cột, chế độ thẻ < 640px, sắp xếp/phân trang gọi đúng tham số, chọn dòng, bàn phím), `useListQuery` (đồng bộ URL, reset trang khi đổi lọc), `FormField`/`FormErrorSummary`, adapter dialog/drawer/menu.
- `npm run webapp:build`, đo chunk khởi động theo mục 3 (Hiệu năng).
- Ảnh giao diện 390/820/1440, sáng và tối, bằng harness CDP (`target/ui-harness/`, fixture giả lập) hoặc `tools/e2e/ui-audit.cjs` với tài khoản thử theo `MASTER.md`; so `report.json`: chữ < 12px, control < 44px khi cảm ứng, tràn ngang, lỗi JS/API.
- Rà soát `design-taste-frontend` chế độ `--app` theo `AGENTS.md`.

## 9. Số đo thành công (sau P6, so với mục 1)

| Chỉ số                                                                                                  | Hiện tại               | Mục tiêu                       |
| ------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------ |
| CSS/SCSS dashboard (không tính `FieldHouseMap.css`, `MapLibreAreaMap.css`, CSS in ấn và JHipster shell) | ≈ 5.400 dòng           | ≤ 1.500                        |
| Lớp `dark:` trong TSX                                                                                   | 628                    | ≤ 30 (chỉ ngoại lệ có ghi chú) |
| Cách phân trang / bảng / dialog                                                                         | 21 / 13 file / 21 file | 1 / 1 / 2 (`dialog`, `sheet`)  |
| Bảng màu trạng thái rời                                                                                 | 24 file                | 1 registry                     |
| Form có `aria-invalid` đúng                                                                             | 19 nhãn                | mọi trường bắt buộc            |
| TSX giao diện                                                                                           | ≈ 38–40 nghìn          | giảm ròng 4–7 nghìn            |
| Chunk khởi động dashboard                                                                               | đo ở P0                | tăng ≤ 35 KB gzip              |

## 10. Để người triển khai tự quyết

- Tên file và cách chia nhỏ trong `shared/ui`, `shared/patterns` (theo kebab-case của shadcn hay PascalCase hiện có): chọn một cách, ghi vào `MASTER.md`.
- Debounce tìm kiếm, cỡ trang mặc định (giữ giá trị hiện tại của từng màn nếu có).
- Có dùng `scroll-area` hay chỉ dùng cuộn gốc.
- Thứ tự màn trong P2–P4, miễn mỗi màn qua mục 8.

Các quyết định người triển khai **không** được tự đổi: danh sách dependency (mục 3), bảng token (mục 5①), giữ API adapter ở P0, và điểm dừng cho người dùng xem sau P1.

## 11. Điểm lệch khi triển khai (06/12/2026)

- P0 không chuyển `ResponsiveDialog`/`DetailDrawer` sang Radix; việc này làm ở P3 cùng 11 modal cũ, vì modal Radix chặn chuột/focus của modal cũ mở chồng lên.
- `/roster` vẫn nằm trong `body.jhipster-shell` (header/Card JHipster cần Bootstrap); thay vào đó nạp `shared/theme/standalone.css`.
- `DetailDrawer` luôn dùng lớp Radix non-modal, tự xử lý chế độ modal, để đổi chế độ không làm mất focus.
- Lưới sửa trực tiếp giữ `gis-stack-table`; `RosterWorkspace` chưa tách hook; nội dung các màn quản trị/bản đồ lớn chưa làm lại (xem `docs/administration-design-validation.md`).
- Thêm pattern ngoài danh sách ban đầu: `FilterChips`, `SelectFilter`, `RecordParts`, `ResidentPicker`, `EntryDialog`, `FullscreenDialog`, `useOpenerFocus`; `tokens.css` có alias `--gis-*` và màu `accent-text`.

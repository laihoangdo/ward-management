-- Ấp Trung Chánh 2: gom các "hộ tạm" của cùng một nhà trọ về MỘT nhà trọ có phòng và người ở.
--
-- Vấn đề: khi nhập Excel, người không có số HSCT được gom theo nguyên chuỗi địa chỉ + người đại diện, nên
--   "(P.2) 91/11/17 Ấp 11", "(P.3) 91/11/17 Ấp 11", "91/11/17 đường Song Hành, Ấp 62" ... thành nhiều hộ khác nhau,
--   trong khi thực chất là một nhà trọ có nhiều phòng.
--
-- Phạm vi (đã chốt với người dùng 08/12/2026)
--   * Chỉ nhóm địa chỉ có dấu hiệu RÕ: ghi "nhà trọ ...", "NT ...", "(trọ)", "nhà ngăn phòng cho thuê", hoặc có số phòng
--     (P.4, P4, phòng 2, phòng số 3, phòng 4.3, (A4)). Nhóm = ấp cũ (file nguồn) + số nhà, sau khi bỏ phần ghi chú.
--     Địa chỉ chỉ "nghi" (nhiều người tạm trú/NOHT, không có dấu hiệu) KHÔNG xử lý, chỉ liệt kê trong báo cáo.
--   * Hộ có số HSCT (thường trú, thường là gia đình chủ trọ) GIỮ NGUYÊN, không gộp.
--   * Các hộ tạm (không HSCT, nguồn Excel) của nhóm: một hộ được đổi thành nhà trọ (loại BOARDING_HOUSE, địa chỉ gốc đã
--     bỏ số phòng, tên "Nhà trọ ..."), ưu tiên hộ có dữ liệu cán bộ tạo rồi hộ đông người nhất; thành viên, hồ sơ cư trú,
--     dòng nguồn của các hộ tạm còn lại chuyển sang nhà trọ; các hộ tạm rỗng bị XOÁ (người dùng chọn xoá; toàn bộ dòng
--     bị xoá được sao lưu). Hộ tạm có giấy tờ / lượt thăm / ảnh / xác nhận liên kết / công trình / nhân viên-vi phạm
--     không xoá (các dữ liệu này không được chuyển hộ theo quy tắc hệ thống) mà để rỗng và liệt kê để xử lý tay.
--   * Tạo phòng theo số phòng ghi trong địa chỉ (người không rõ phòng vào phòng "Chưa rõ") và một lượt ở cho mỗi người
--     (ngày đến ở / ngày khai báo = ngày đăng ký tạm trú hoặc khai báo NOHT).
--   * Nhóm đã có nhà trọ/cơ sở (loại khác RESIDENTIAL) bị bỏ qua -> chạy lại không đổi thêm gì.
--
-- Chế độ (biến psql)
--   mặc định                      chạy thử: in báo cáo rồi ROLLBACK
--   -v apply=1 -v rehearse=1      ghi + kiểm tra rồi ROLLBACK (diễn tập an toàn trên production)
--   -v apply=1                    áp dụng, COMMIT; in run_id để hoàn tác (tc2-boarding-houses-rollback.sql)
--   -v actor='Họ tên người chạy'  bắt buộc: ghi vào nhật ký thay đổi và bảng sao lưu
--
-- An toàn: một transaction; khoá ghi các bảng liên quan trong lúc chạy; mọi giá trị cũ chép vào
-- database_repair.tc2_boarding_house_fix theo run_id; thay đổi hộ/thành viên/hồ sơ đi qua trigger kiểm toán
-- (tc2_roster.change_event) với actor và lý do; riêng lệnh xoá hộ tạm phải tắt trigger chặn xoá trong transaction này và
-- ghi sự kiện DELETE vào change_event thay cho trigger.

\set ON_ERROR_STOP on
\if :{?actor}
\else
  \echo 'Thiếu tham số: -v actor=''Họ tên người chạy'''
  \quit
\endif
\if :{?apply}
\else
  \set apply 0
\endif
\if :{?rehearse}
\else
  \set rehearse 0
\endif

BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '10min';

-- 0. Điều kiện ------------------------------------------------------------------------------------------------------
DO $pre$
BEGIN
  IF lower('NHÀ TRỌ PHÒNG') <> 'nhà trọ phòng' THEN
    RAISE EXCEPTION 'Collation/ctype của database không chuyển hoa-thường tiếng Việt; dừng để tránh so khớp sai.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.hamlet WHERE code = '27592-TRUNGCHANH-2') THEN
    RAISE EXCEPTION 'Không tìm thấy ấp Trung Chánh 2 (code 27592-TRUNGCHANH-2).';
  END IF;
  IF to_regclass('public.boarding_room') IS NULL OR to_regclass('public.boarding_tenancy') IS NULL THEN
    RAISE EXCEPTION 'Chưa có bảng boarding_room/boarding_tenancy (changeset 20261120000000_boarding_house chưa chạy).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.household'::regclass AND tgname = 'audit_core') THEN
    RAISE EXCEPTION 'Không thấy trigger audit_core trên public.household; cấu trúc khác dự kiến, dừng.';
  END IF;
END
$pre$;
SELECT id AS tc2 FROM public.hamlet WHERE code = '27592-TRUNGCHANH-2' \gset

-- Chặn ghi đồng thời vào các bảng bị đổi (vẫn cho đọc) để báo cáo và thay đổi dựa trên cùng một dữ liệu.
LOCK TABLE public.household, tc2_roster.household_membership, tc2_roster.residence_record, tc2_roster.import_row,
           tc2_roster.source_link, public.boarding_room, public.boarding_tenancy, public.gis_field_building_household
  IN SHARE ROW EXCLUSIVE MODE;

-- 1. Quy tắc (hàm tạm trong phiên) ----------------------------------------------------------------------------------
-- Số nhà: số đứng đầu ("12/3A", "Số 27") sau phần "(...)" ở đầu, nếu không có thì đường dẫn có "/" đầu tiên.
CREATE FUNCTION pg_temp.bh_house(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT upper(coalesce(
    (regexp_match(regexp_replace(normalize(t, NFC), '^[[:space:]]*\([^)]*\)[[:space:]]*', ''), '^(?:[Ss]ố[[:space:]]*)?([0-9]+[0-9A-Za-zĐđ/]*)'))[1],
    (regexp_match(normalize(t, NFC), '([0-9]+/[0-9A-Za-zĐđ/]+)'))[1]))
$f$;

-- Ghi rõ là nhà trọ: "nhà trọ", "khu/dãy/phòng trọ", "nhà ngăn phòng cho thuê", "(NT Tên)", "(trọ)", "( trọ hạnh )".
CREATE FUNCTION pg_temp.bh_explicit(t text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $f$
  SELECT lower(normalize(t, NFC)) ~ '(nhà[[:space:]]*trọ|khu[[:space:]]*trọ|dãy[[:space:]]*trọ|phòng[[:space:]]*trọ|ngăn[[:space:]]*phòng|\([[:space:]]*nt[[:space:]]|\([[:space:]]*trọ([[:space:]]|\)))'
$f$;

-- Số phòng: "phòng 2", "phòng số 3", "phòng 4.3", "P.4", "P4", "(A4)"; NULL khi không có. Chữ hoa.
CREATE FUNCTION pg_temp.bh_room(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT upper(coalesce(
    (regexp_match(normalize(t, NFC), 'phòng[[:space:]]*(?:số[[:space:]]*)?([0-9]+(?:\.[0-9]+)?[a-z]?)(?![[:alnum:]/])', 'i'))[1],
    (regexp_match(normalize(t, NFC), '(?<![[:alnum:]/.])p[[:space:]]*\.[[:space:]]*([0-9]+(?:\.[0-9]+)?[a-z]?)(?![[:alnum:]/])', 'i'))[1],
    (regexp_match(normalize(t, NFC), '(?<![[:alnum:]/.])p([0-9]{1,3})(?![[:alnum:]/.])', 'i'))[1],
    (regexp_match(normalize(t, NFC), '\([[:space:]]*([a-z][0-9]{1,3})[[:space:]]*\)', 'i'))[1]))
$f$;

-- Tên nhà trọ / chủ trọ ghi trong địa chỉ: "(nhà trọ <Tên> - phòng số 2)" -> "<Tên>"; "(NT <Tên>)".
CREATE FUNCTION pg_temp.bh_name(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT CASE WHEN n IS NULL OR n = '' OR length(n) > 60 OR lower(n) ~ '^(số|không|nhà|hẻm|ấp|[0-9])' THEN NULL ELSE n END
    FROM (SELECT btrim((regexp_match(normalize(t, NFC), '(?:nhà[[:space:]]*trọ|\([[:space:]]*nt)[[:space:]]+([^-,();]+)', 'i'))[1], ' .') AS n) x
$f$;

-- Địa chỉ gốc của nhà trọ: bỏ ghi chú nhà trọ/phòng, giữ các ngoặc khác như "(ấp 62 cũ)".
CREATE FUNCTION pg_temp.bh_clean(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    normalize(t, NFC),
    '\([^()]*(?:trọ|phòng|ngăn|thuê)[^()]*\)', ' ', 'gi'),
    '\([[:space:]]*(?:nt[[:space:]][^()]*|[a-z][0-9]{1,3}|p[[:space:]]*\.?[[:space:]]*[0-9][0-9.]*[a-z]?)[[:space:]]*\)', ' ', 'gi'),
    '(?<![[:alnum:]/.])(?:p[[:space:]]*\.[[:space:]]*[0-9][0-9.]*[a-z]?|phòng[[:space:]]*(?:số[[:space:]]*)?[0-9][0-9.]*[a-z]?)[[:space:]]*,?', ' ', 'gi'),
    '[[:space:]]+', ' ', 'g'),
    '[[:space:]]*,[[:space:],]*', ', ', 'g'), ' ,-')
$f$;

-- Bảng sao lưu mọi lần chạy (để hoàn tác).
CREATE TABLE IF NOT EXISTS database_repair.tc2_boarding_house_fix (
  run_id uuid NOT NULL,
  seq bigint NOT NULL,
  action text NOT NULL CHECK (action IN ('UPDATE', 'DELETE', 'INSERT')),
  tbl text NOT NULL,
  row_key text NOT NULL,
  before jsonb,
  actor text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, seq)
);

-- 2. Nhóm địa chỉ ---------------------------------------------------------------------------------------------------
CREATE TEMP TABLE bh_hh ON COMMIT DROP AS
SELECT h.id AS hid, h.roster_id AS rid, h.code, h.raw_address, h.source_case_number AS hsct, h.origin, h.type,
       h.owner_name, h.verification_status AS vs,
       (SELECT max(b.legacy_hamlet) FROM tc2_roster.import_row r JOIN tc2_roster.import_batch b ON b.id = r.batch_id
         WHERE r.household_id = h.roster_id) AS legacy,
       pg_temp.bh_house(h.raw_address) AS house,
       pg_temp.bh_explicit(h.raw_address) AS explicit,
       pg_temp.bh_room(h.raw_address) AS room,
       pg_temp.bh_name(h.raw_address) AS bname,
       (SELECT count(*) FROM tc2_roster.household_membership m WHERE m.household_id = h.roster_id AND m.valid_to IS NULL) AS members,
       EXISTS (SELECT 1 FROM public.gis_field_building_household l WHERE l.household_id = h.id) AS linked,
       -- Dữ liệu cán bộ tạo gắn với hộ. Giấy tờ, lượt thăm, xác nhận liên kết là bất biến (trigger cấm chuyển hộ), nên
       -- hộ có các dữ liệu này được ưu tiên làm nhà trọ; nếu không thì giữ lại, không xoá.
       concat_ws(', ',
         CASE WHEN EXISTS (SELECT 1 FROM public.document_record x WHERE x.household_id = h.id) THEN 'giấy tờ' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.household_visit x WHERE x.household_id = h.id) THEN 'lượt thăm' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.gis_inspection_photo x WHERE x.household_id = h.id) THEN 'ảnh hiện trạng' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.household_link_confirmation x WHERE x.household_id = h.id) THEN 'xác nhận liên kết' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.gis_building x WHERE x.household_id = h.id) THEN 'công trình GIS' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.facility_employee x WHERE x.household_id = h.roster_id)
                OR EXISTS (SELECT 1 FROM public.facility_violation x WHERE x.household_id = h.roster_id) THEN 'nhân viên/vi phạm' END,
         CASE WHEN EXISTS (SELECT 1 FROM public.boarding_room x WHERE x.household_id = h.roster_id) THEN 'phòng trọ' END
       ) AS user_data
  FROM public.household h
 WHERE h.hamlet_id = :tc2;
-- Chỉ hộ có nguồn Excel mới biết ấp cũ; hộ nhập tay không được gom tự động.
ALTER TABLE bh_hh ADD COLUMN gkey text;
UPDATE bh_hh SET gkey = legacy || '|' || coalesce(house, '#' || rid::text) WHERE legacy IS NOT NULL;

CREATE TEMP TABLE bh_group ON COMMIT DROP AS
SELECT gkey, min(legacy) AS legacy, min(house) AS house,
       bool_or(explicit) AS explicit, bool_or(room IS NOT NULL) AS has_room,
       count(*) AS households,
       count(*) FILTER (WHERE type <> 'RESIDENTIAL') AS establishments,
       count(*) FILTER (WHERE hsct IS NULL AND origin = 'EXCEL' AND type = 'RESIDENTIAL') AS sources,
       count(*) FILTER (WHERE hsct IS NOT NULL) AS hsct_households
  FROM bh_hh WHERE gkey IS NOT NULL
 GROUP BY gkey
HAVING bool_or(explicit OR room IS NOT NULL);
ALTER TABLE bh_group ADD COLUMN status text;
UPDATE bh_group SET status = CASE WHEN establishments > 0 THEN 'BỎ QUA: đã có nhà trọ/cơ sở'
                                  WHEN sources = 0 THEN 'BỎ QUA: không có hộ tạm'
                                  ELSE 'GOM' END;

-- Hộ tạm của các nhóm được gom; hộ có dữ liệu cán bộ tạo, rồi hộ đông người nhất (rồi hộ có liên kết bản đồ, rồi mã nhỏ
-- nhất) thành nhà trọ.
CREATE TEMP TABLE bh_src ON COMMIT DROP AS
SELECT x.*, first_value(x.rid) OVER w AS anchor_rid, first_value(x.hid) OVER w AS anchor_hid
  FROM (SELECT h.* FROM bh_hh h JOIN bh_group g ON g.gkey = h.gkey AND g.status = 'GOM'
         WHERE h.hsct IS NULL AND h.origin = 'EXCEL' AND h.type = 'RESIDENTIAL') x
WINDOW w AS (PARTITION BY x.gkey ORDER BY (x.user_data <> '') DESC, x.members DESC, x.linked DESC, x.code);
ALTER TABLE bh_src ADD COLUMN is_anchor boolean;
UPDATE bh_src SET is_anchor = (rid = anchor_rid);

-- Thông tin mới của nhà trọ.
CREATE TEMP TABLE bh_anchor ON COMMIT DROP AS
SELECT g.gkey, g.legacy, g.house, s.anchor_rid AS rid, s.anchor_hid AS hid,
       -- địa chỉ gốc: cách ghi (đã bỏ phòng) có nhiều người nhất trong nhóm, rồi dài nhất
       (SELECT a FROM (SELECT pg_temp.bh_clean(h.raw_address) a, sum(h.members) + count(*) w FROM bh_hh h WHERE h.gkey = g.gkey
                        GROUP BY 1) c WHERE a <> '' ORDER BY w DESC, length(a) DESC, a LIMIT 1) AS new_address,
       -- tên ghi trong địa chỉ: cách viết gặp nhiều nhất
       (SELECT bname FROM bh_hh h WHERE h.gkey = g.gkey AND bname IS NOT NULL
         GROUP BY bname ORDER BY count(*) DESC, bname LIMIT 1) AS bname,
       (SELECT min(h.owner_name) FROM bh_hh h WHERE h.gkey = g.gkey AND h.hsct IS NOT NULL HAVING count(*) = 1) AS hsct_owner
  FROM bh_group g
  JOIN bh_src s ON s.gkey = g.gkey AND s.is_anchor;
ALTER TABLE bh_anchor ADD COLUMN business_name text, ADD COLUMN owner_name text;
UPDATE bh_anchor SET business_name = left(CASE WHEN bname IS NULL AND house IS NULL AND new_address ~* '^nhà trọ' THEN new_address
                                               ELSE 'Nhà trọ ' || coalesce(bname, house, new_address) END, 255),
                     owner_name = coalesce(bname, hsct_owner);

-- 3. Người ----------------------------------------------------------------------------------------------------------
-- Mọi thành viên (cả đã kết thúc) của các hộ tạm trong nhóm; phòng lấy theo địa chỉ hộ tạm gốc của họ.
CREATE TEMP TABLE bh_member ON COMMIT DROP AS
SELECT m.id AS mid, m.resident_id, m.household_id AS src_rid, m.valid_to, m.is_head, s.gkey, s.anchor_rid, s.is_anchor, s.room
  FROM tc2_roster.household_membership m JOIN bh_src s ON s.rid = m.household_id;

-- Thành viên đang hiệu lực bị lặp (cùng người trong hai hộ tạm của cùng nhà) hoặc người đã thuộc hộ HSCT cùng địa chỉ:
-- xoá tư cách thành viên thừa thay vì chuyển (tránh hai tư cách cùng lúc trong nhà trọ).
ALTER TABLE bh_member ADD COLUMN drop_reason text;
UPDATE bh_member b SET drop_reason = 'đã là thành viên hộ HSCT cùng địa chỉ'
 WHERE b.valid_to IS NULL AND EXISTS (
   SELECT 1 FROM tc2_roster.household_membership o JOIN bh_hh h ON h.rid = o.household_id
    WHERE o.resident_id = b.resident_id AND o.valid_to IS NULL AND h.gkey = b.gkey AND h.hsct IS NOT NULL);
UPDATE bh_member b SET drop_reason = 'lặp trong cùng nhà trọ'
  FROM (SELECT mid, row_number() OVER (PARTITION BY gkey, resident_id ORDER BY is_anchor DESC, (room IS NULL), mid) AS n
          FROM bh_member WHERE valid_to IS NULL AND drop_reason IS NULL) d
 WHERE d.mid = b.mid AND d.n > 1;

-- Người ở (một lượt ở / người / nhà trọ), trừ người đã có lượt ở chưa kết thúc ở nhà trọ khác.
CREATE TEMP TABLE bh_tenant ON COMMIT DROP AS
SELECT b.gkey, b.anchor_rid, b.resident_id,
       (SELECT x.room FROM bh_member x WHERE x.gkey = b.gkey AND x.resident_id = b.resident_id AND x.valid_to IS NULL AND x.room IS NOT NULL
         ORDER BY x.is_anchor DESC, x.room LIMIT 1) AS room,
       (SELECT min(rr.registration_date) FROM tc2_roster.residence_record rr JOIN bh_src s ON s.rid = rr.household_id
         WHERE rr.resident_id = b.resident_id AND s.gkey = b.gkey) AS reg_date,
       (SELECT min(rr.registration_date) FROM tc2_roster.residence_record rr JOIN bh_src s ON s.rid = rr.household_id
         WHERE rr.resident_id = b.resident_id AND s.gkey = b.gkey AND rr.record_kind IN ('TEMPORARY', 'NOHT')) AS declared,
       (SELECT min(coalesce(c.source_date, c.applied_at::date, c.created_at::date))
          FROM tc2_roster.source_link l JOIN tc2_roster.import_row r ON r.id = l.source_row_id
          JOIN tc2_roster.import_batch ib ON ib.id = r.batch_id JOIN tc2_roster.import_collection c ON c.id = ib.collection_id
          JOIN bh_src s ON s.rid = l.household_id
         WHERE l.resident_id = b.resident_id AND s.gkey = b.gkey) AS import_date
  FROM bh_member b
 WHERE b.valid_to IS NULL AND b.drop_reason IS NULL
 GROUP BY b.gkey, b.anchor_rid, b.resident_id;
ALTER TABLE bh_tenant ADD COLUMN skip_reason text, ADD COLUMN moved_in date, ADD COLUMN date_source text, ADD COLUMN declared_on date;
UPDATE bh_tenant SET skip_reason = 'đang có lượt ở chưa kết thúc tại nhà trọ khác'
 WHERE EXISTS (SELECT 1 FROM public.boarding_tenancy t WHERE t.resident_id = bh_tenant.resident_id AND t.moved_out_on IS NULL);
-- Cùng một người ở hai nhà trọ của lần gom này (ví dụ tạm trú ghi 25/9, khai báo NOHT ghi 25/10): một người chỉ có một
-- lượt ở, nên chỉ tạo ở nơi có ngày đăng ký mới nhất; tư cách thành viên ở nơi kia giữ nguyên để cán bộ xác minh.
UPDATE bh_tenant t SET skip_reason = 'cũng ở nhà trọ khác trong lần gom này (giữ nơi đăng ký mới nhất)'
  FROM (SELECT gkey, resident_id, row_number() OVER (PARTITION BY resident_id ORDER BY reg_date DESC NULLS LAST, gkey) AS n
          FROM bh_tenant WHERE skip_reason IS NULL) d
 WHERE d.gkey = t.gkey AND d.resident_id = t.resident_id AND d.n > 1;
UPDATE bh_tenant SET moved_in = least(coalesce(reg_date, import_date, current_date), current_date),
                     date_source = CASE WHEN reg_date IS NOT NULL THEN 'ngày đăng ký' WHEN import_date IS NOT NULL THEN 'ngày nhập file'
                                        ELSE 'ngày chạy script' END,
                     declared_on = least(declared, current_date);

-- Phòng: mỗi số phòng một phòng; người không rõ phòng vào "Chưa rõ". Số người tối đa tạm tính = số người đang ở (1–50).
CREATE TEMP TABLE bh_room ON COMMIT DROP AS
SELECT gkey, anchor_rid, coalesce(room, 'Chưa rõ') AS code, count(*) AS occupants, gen_random_uuid() AS id
  FROM bh_tenant WHERE skip_reason IS NULL
 GROUP BY 1, 2, 3;

-- Các hộ tạm còn lại: chuyển hết thành viên/hồ sơ sang nhà trọ; xoá nếu không có dữ liệu cán bộ tạo, nếu có thì giữ
-- (rỗng) để xử lý tay.
CREATE TEMP TABLE bh_shell ON COMMIT DROP AS
SELECT s.rid, s.hid, s.anchor_rid, s.anchor_hid, s.gkey, s.code, s.raw_address, s.user_data, s.user_data = '' AS delete_ok
  FROM bh_src s WHERE NOT s.is_anchor;
CREATE TEMP TABLE bh_del ON COMMIT DROP AS SELECT * FROM bh_shell WHERE delete_ok;

-- 4. Báo cáo --------------------------------------------------------------------------------------------------------
\echo
\echo '=== Tổng quan ==='
SELECT (SELECT count(*) FROM bh_group WHERE status = 'GOM') AS "nhà trọ sẽ tạo",
       (SELECT count(*) FROM bh_group WHERE status <> 'GOM') AS "nhóm bỏ qua",
       (SELECT count(*) FROM bh_del) AS "hộ tạm sẽ xoá",
       (SELECT count(*) FROM bh_shell WHERE NOT delete_ok) AS "hộ tạm giữ lại (rỗng)",
       (SELECT count(*) FROM bh_hh h JOIN bh_group g ON g.gkey = h.gkey AND g.status = 'GOM' WHERE h.hsct IS NOT NULL) AS "hộ HSCT giữ nguyên",
       (SELECT count(*) FROM bh_member WHERE NOT is_anchor) AS "tư cách TV chuyển/xử lý",
       (SELECT count(*) FROM bh_member WHERE drop_reason IS NOT NULL) AS "tư cách TV thừa sẽ xoá",
       (SELECT count(*) FROM bh_room) AS "phòng",
       (SELECT count(*) FROM bh_tenant WHERE skip_reason IS NULL) AS "người ở (lượt ở)";
\echo '=== Từng nhà trọ ==='
SELECT a.legacy AS "ấp cũ", a.house AS "số nhà", a.business_name AS "tên nhà trọ", coalesce(a.owner_name, '(chưa rõ)') AS "chủ trọ",
       a.new_address AS "địa chỉ mới",
       g.households AS "số hộ trong nhóm", g.hsct_households AS "hộ HSCT giữ",
       (SELECT count(*) FROM bh_del s WHERE s.gkey = a.gkey) AS "hộ tạm xoá",
       (SELECT count(*) FROM bh_tenant t WHERE t.gkey = a.gkey AND t.skip_reason IS NULL) AS "người ở",
       (SELECT string_agg(r.code || ':' || r.occupants, ', ' ORDER BY r.code = 'Chưa rõ', length(r.code), r.code) FROM bh_room r WHERE r.gkey = a.gkey) AS "phòng:số người"
  FROM bh_anchor a JOIN bh_group g ON g.gkey = a.gkey
 ORDER BY a.legacy, a.house;
\echo '=== Nhóm bỏ qua ==='
SELECT legacy AS "ấp cũ", house AS "số nhà", households AS "số hộ", status AS "lý do" FROM bh_group WHERE status <> 'GOM' ORDER BY 1, 2;
\echo '=== Ngày đến ở lấy từ đâu ==='
SELECT date_source AS "nguồn ngày đến ở", count(*) AS "người", count(*) FILTER (WHERE declared_on IS NULL) AS "chưa có ngày khai báo"
  FROM bh_tenant WHERE skip_reason IS NULL GROUP BY 1 ORDER BY 2 DESC;
\echo '=== Không tạo lượt ở / tư cách thành viên thừa ==='
SELECT 'không tạo lượt ở: ' || skip_reason AS "trường hợp", count(*) AS "số người" FROM bh_tenant WHERE skip_reason IS NOT NULL GROUP BY 1
UNION ALL
SELECT 'xoá tư cách TV: ' || drop_reason, count(*) FROM bh_member WHERE drop_reason IS NOT NULL GROUP BY 1;
\echo '=== Hai nhà trọ có chung người (nên xác minh có phải cùng một nhà trọ không) ==='
SELECT a.legacy || ' ' || a.house AS "nhà trọ (lượt ở)", b.legacy || ' ' || b.house AS "nhà trọ (chỉ giữ thành viên)", count(*) AS "số người"
  FROM bh_tenant x JOIN bh_tenant y ON y.resident_id = x.resident_id AND y.gkey <> x.gkey
  JOIN bh_anchor a ON a.gkey = x.gkey JOIN bh_anchor b ON b.gkey = y.gkey
 WHERE x.skip_reason IS NULL AND y.skip_reason LIKE 'cũng ở nhà trọ khác%'
 GROUP BY 1, 2 ORDER BY 3 DESC;
\echo '=== Hộ tạm GIỮ LẠI (rỗng) vì có dữ liệu cán bộ tạo không chuyển được — cần xử lý tay ==='
SELECT s.code AS "mã hộ", s.raw_address AS "địa chỉ", s.user_data AS "dữ liệu gắn với hộ", a.business_name AS "nhà trọ nhận người"
  FROM bh_shell s JOIN bh_anchor a ON a.gkey = s.gkey WHERE NOT s.delete_ok ORDER BY 1;
\echo '=== Dữ liệu của hộ tạm chuyển sang nhà trọ / xoá cùng hộ tạm ==='
SELECT 'hồ sơ cư trú (chuyển)' AS "loại", count(*) AS "số dòng" FROM tc2_roster.residence_record x JOIN bh_shell s ON s.rid = x.household_id
UNION ALL SELECT 'dòng nguồn import_row (chuyển)', count(*) FROM tc2_roster.import_row x JOIN bh_shell s ON s.rid = x.household_id
UNION ALL SELECT 'liên kết nguồn source_link (chuyển)', count(*) FROM tc2_roster.source_link x JOIN bh_shell s ON s.rid = x.household_id
UNION ALL SELECT 'liên kết toà nhà (xoá; nhà trọ chưa có thì nhận 1)', count(*) FROM public.gis_field_building_household x JOIN bh_del s ON s.hid = x.household_id
UNION ALL SELECT 'liên kết toà nhà dạng nhập (xoá)', count(*) FROM public.gis_field_building_household_import x JOIN bh_del s ON s.hid = x.household_id;
\echo '=== Địa chỉ NGHI là nhà trọ (không xử lý; ≥5 người tạm trú/NOHT không có HSCT, không ghi phòng/nhà trọ) ==='
SELECT h.legacy AS "ấp cũ", h.house AS "số nhà", count(DISTINCT h.rid) AS "số hộ",
       count(DISTINCT rr.resident_id) FILTER (WHERE rr.record_kind IN ('TEMPORARY', 'NOHT', 'ARTICLE19')) AS "người tạm trú/NOHT",
       min(h.raw_address) AS "ví dụ địa chỉ"
  FROM bh_hh h LEFT JOIN tc2_roster.residence_record rr ON rr.household_id = h.rid
 WHERE h.gkey IS NOT NULL AND h.gkey NOT IN (SELECT gkey FROM bh_group) AND h.house IS NOT NULL
 GROUP BY h.legacy, h.house
HAVING count(DISTINCT rr.resident_id) FILTER (WHERE rr.record_kind IN ('TEMPORARY', 'NOHT', 'ARTICLE19')) >= 5
   AND count(*) FILTER (WHERE h.type <> 'RESIDENTIAL') = 0
 ORDER BY 4 DESC, 1, 2;

-- 5. Áp dụng --------------------------------------------------------------------------------------------------------
\if :apply
  SELECT gen_random_uuid() AS run_id \gset
  SELECT set_config('tc2.actor', :'actor', true),
         set_config('tc2.change_kind', 'CORRECTION', true),
         set_config('tc2.reason', 'Gom phòng trọ nhập từ Excel về một nhà trọ (phòng và người ở). run_id ' || :'run_id', true),
         set_config('tc2.effective_date', '', true),
         set_config('tc2.collection_id', '', true);

  -- 5a. Sao lưu: giá trị cũ của mọi dòng sẽ đổi/xoá (thứ tự seq dùng khi hoàn tác).
  CREATE TEMP SEQUENCE bh_seq;
  INSERT INTO database_repair.tc2_boarding_house_fix (run_id, seq, action, tbl, row_key, before, actor)
  SELECT :'run_id', nextval('bh_seq'), act, tbl, k, b, :'actor' FROM (
    SELECT 1 o, 'UPDATE' act, 'household' tbl, h.roster_id::text k, to_jsonb(h) b FROM public.household h JOIN bh_anchor a ON a.rid = h.roster_id
    UNION ALL SELECT 2, 'DELETE', 'household', h.roster_id::text, to_jsonb(h) FROM public.household h JOIN bh_del s ON s.rid = h.roster_id
    UNION ALL SELECT 3, 'DELETE', 'household_membership', m.id::text, to_jsonb(m) FROM tc2_roster.household_membership m JOIN bh_member b ON b.mid = m.id WHERE b.drop_reason IS NOT NULL
    UNION ALL SELECT 4, 'UPDATE', 'household_membership', m.id::text, to_jsonb(m) FROM tc2_roster.household_membership m JOIN bh_member b ON b.mid = m.id
               WHERE b.drop_reason IS NULL AND (NOT b.is_anchor OR m.is_head)
    UNION ALL SELECT 5, 'UPDATE', 'residence_record', x.id::text, to_jsonb(x) FROM tc2_roster.residence_record x JOIN bh_shell s ON s.rid = x.household_id
    UNION ALL SELECT 6, 'UPDATE', 'import_row', x.id::text, to_jsonb(x) FROM tc2_roster.import_row x JOIN bh_shell s ON s.rid = x.household_id
    UNION ALL SELECT 7, 'UPDATE', 'source_link', x.source_row_id::text, to_jsonb(x) FROM tc2_roster.source_link x JOIN bh_shell s ON s.rid = x.household_id
    UNION ALL SELECT 9, 'DELETE', 'gis_field_building_household', x.building_id || '|' || x.household_id, to_jsonb(x)
               FROM public.gis_field_building_household x JOIN bh_del s ON s.hid = x.household_id
    UNION ALL SELECT 9, 'DELETE', 'gis_field_building_household_import', x.source || '|' || x.household_code, to_jsonb(x)
               FROM public.gis_field_building_household_import x JOIN bh_del s ON s.hid = x.household_id
    UNION ALL SELECT 10, 'INSERT', 'boarding_room', r.id::text, NULL FROM bh_room r
  ) z ORDER BY o, tbl, k;

  -- 5b. Hộ tạm đông người nhất thành nhà trọ (qua trigger kiểm toán; version tăng để form đang mở không ghi đè).
  UPDATE public.household h
     SET type = 'BOARDING_HOUSE', business_name = a.business_name, owner_name = a.owner_name, raw_address = a.new_address,
         is_conditional = true, version = h.version + 1, updated_at = now()
    FROM bh_anchor a WHERE h.roster_id = a.rid;

  -- 5c. Thành viên: xoá phần thừa, chuyển phần còn lại sang nhà trọ (nhà trọ không có chủ hộ).
  DELETE FROM tc2_roster.household_membership m USING bh_member b WHERE b.mid = m.id AND b.drop_reason IS NOT NULL;
  UPDATE tc2_roster.household_membership m SET household_id = b.anchor_rid, is_head = false, version = m.version + 1
    FROM bh_member b WHERE b.mid = m.id AND b.drop_reason IS NULL AND (NOT b.is_anchor OR m.is_head);

  -- 5d. Dữ liệu khác trỏ tới hộ tạm -> nhà trọ.
  UPDATE tc2_roster.residence_record x SET household_id = s.anchor_rid, version = x.version + 1, updated_at = now()
    FROM bh_shell s WHERE x.household_id = s.rid;
  UPDATE tc2_roster.import_row x SET household_id = s.anchor_rid FROM bh_shell s WHERE x.household_id = s.rid;
  UPDATE tc2_roster.source_link x SET household_id = s.anchor_rid FROM bh_shell s WHERE x.household_id = s.rid;
  -- Giấy tờ, lượt thăm, ảnh, xác nhận liên kết, công trình, nhân viên/vi phạm KHÔNG chuyển: hộ có chúng được giữ lại.

  -- 5e. Liên kết toà nhà: nhà trọ chưa có thì nhận liên kết của hộ tạm (sẽ xoá) đông người nhất; còn lại xoá cùng hộ tạm.
  CREATE TEMP TABLE bh_link_move ON COMMIT DROP AS
  SELECT DISTINCT ON (s.anchor_hid) s.anchor_hid, l.building_id, l.household_id
    FROM bh_del s JOIN bh_hh h ON h.rid = s.rid JOIN public.gis_field_building_household l ON l.household_id = s.hid
   WHERE NOT EXISTS (SELECT 1 FROM public.gis_field_building_household a WHERE a.household_id = s.anchor_hid)
   ORDER BY s.anchor_hid, h.members DESC, h.code;
  INSERT INTO public.gis_field_building_household (building_id, household_id) SELECT building_id, anchor_hid FROM bh_link_move;
  INSERT INTO database_repair.tc2_boarding_house_fix (run_id, seq, action, tbl, row_key, before, actor)
  SELECT :'run_id', nextval('bh_seq'), 'INSERT', 'gis_field_building_household', building_id || '|' || anchor_hid, NULL, :'actor' FROM bh_link_move;
  DELETE FROM public.gis_field_building_household x USING bh_del s WHERE x.household_id = s.hid;
  DELETE FROM public.gis_field_building_household_import x USING bh_del s WHERE x.household_id = s.hid;

  -- 5f. Xoá hộ tạm rỗng. Trigger audit_core chặn mọi lệnh xoá hộ, nên tắt riêng trigger đó trong transaction này
  --     và ghi sự kiện DELETE vào nhật ký thay cho trigger (cùng dạng dữ liệu "trước" như trigger).
  DO $chk$
  BEGIN
    IF EXISTS (SELECT 1 FROM tc2_roster.household_membership m JOIN bh_shell s ON s.rid = m.household_id) THEN
      RAISE EXCEPTION 'Hộ tạm vẫn còn thành viên sau khi chuyển; huỷ toàn bộ.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.resident r JOIN bh_del s ON s.hid = r.household_id) THEN
      RAISE EXCEPTION 'Còn nhân khẩu (bảng cũ) trỏ tới hộ tạm; huỷ toàn bộ.';
    END IF;
  END
  $chk$;
  INSERT INTO tc2_roster.change_event (hamlet_id, entity_type, entity_id, operation, change_kind, actor, reason, before_data, after_data)
  SELECT h.hamlet_id, 'household', h.roster_id, 'DELETE', 'CORRECTION', :'actor', current_setting('tc2.reason'),
         (SELECT to_jsonb(x) FROM jsonb_populate_record(null::tc2_roster.household,
            to_jsonb(h) || jsonb_build_object('id', h.roster_id, 'representative_name', h.owner_name, 'phone', h.owner_phone)) x),
         NULL
    FROM public.household h JOIN bh_del s ON s.rid = h.roster_id;
  ALTER TABLE public.household DISABLE TRIGGER audit_core;
  DELETE FROM public.household h USING bh_del s WHERE h.roster_id = s.rid;
  ALTER TABLE public.household ENABLE TRIGGER audit_core;

  -- 5g. Phòng và lượt ở.
  INSERT INTO public.boarding_room (id, household_id, hamlet_id, code, capacity, notes, created_by, updated_by)
  SELECT r.id, r.anchor_rid, :tc2, r.code, greatest(1, least(50, r.occupants)),
         'Tạo tự động từ dữ liệu Excel (run_id ' || :'run_id' || '). Số người tối đa tạm tính bằng số người đang ở — cần kiểm tra thực tế.',
         :'actor', :'actor'
    FROM bh_room r;
  CREATE TEMP TABLE bh_new_tenancy ON COMMIT DROP AS
  SELECT gen_random_uuid() AS id, t.*, r.id AS room_id
    FROM bh_tenant t JOIN bh_room r ON r.gkey = t.gkey AND r.code = coalesce(t.room, 'Chưa rõ')
   WHERE t.skip_reason IS NULL;
  INSERT INTO public.boarding_tenancy (id, household_id, room_id, hamlet_id, resident_id, full_name, birth_year, gender,
                                       moved_in_on, declared_on, notes, created_by, updated_by)
  SELECT n.id, n.anchor_rid, n.room_id, :tc2, n.resident_id, p.full_name, p.birth_year, p.gender, n.moved_in, n.declared_on,
         'Tạo tự động từ dữ liệu Excel (run_id ' || :'run_id' || '); ngày đến ở theo ' || n.date_source || '.',
         :'actor', :'actor'
    FROM bh_new_tenancy n JOIN tc2_roster.resident p ON p.id = n.resident_id;
  INSERT INTO database_repair.tc2_boarding_house_fix (run_id, seq, action, tbl, row_key, before, actor)
  SELECT :'run_id', nextval('bh_seq'), 'INSERT', 'boarding_tenancy', id::text, NULL, :'actor' FROM bh_new_tenancy;

  -- 5h. Kiểm tra.
  DO $chk$
  DECLARE n bigint;
  BEGIN
    IF EXISTS (SELECT 1 FROM public.household h JOIN bh_del s ON s.rid = h.roster_id) THEN
      RAISE EXCEPTION 'Còn hộ tạm chưa xoá; huỷ toàn bộ.';
    END IF;
    IF EXISTS (SELECT 1 FROM bh_anchor a JOIN public.household h ON h.roster_id = a.rid
                WHERE h.type <> 'BOARDING_HOUSE' OR h.raw_address IS DISTINCT FROM a.new_address) THEN
      RAISE EXCEPTION 'Nhà trọ không được cập nhật như dự kiến; huỷ toàn bộ.';
    END IF;
    -- Mỗi người ở có tư cách thành viên đang hiệu lực trong đúng nhà trọ và đúng một lượt ở chưa kết thúc.
    SELECT count(*) INTO n FROM bh_new_tenancy t
     WHERE NOT EXISTS (SELECT 1 FROM tc2_roster.household_membership m
                        WHERE m.household_id = t.anchor_rid AND m.resident_id = t.resident_id AND m.valid_to IS NULL)
        OR (SELECT count(*) FROM public.boarding_tenancy x WHERE x.resident_id = t.resident_id AND x.moved_out_on IS NULL) <> 1;
    IF n > 0 THEN RAISE EXCEPTION '% người ở không khớp thành viên/lượt ở; huỷ toàn bộ.', n; END IF;
    -- Mọi thay đổi hộ (nhà trọ) và lệnh xoá hộ tạm đều có trong nhật ký.
    IF (SELECT count(*) FROM tc2_roster.change_event WHERE entity_type = 'household' AND reason = current_setting('tc2.reason'))
       <> (SELECT count(*) FROM bh_anchor) + (SELECT count(*) FROM bh_del) THEN
      RAISE EXCEPTION 'Số sự kiện kiểm toán hộ không khớp; huỷ toàn bộ.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.household'::regclass AND tgname = 'audit_core' AND tgenabled = 'O') THEN
      RAISE EXCEPTION 'Trigger audit_core chưa được bật lại; huỷ toàn bộ.';
    END IF;
  END
  $chk$;

  \echo '=== Đã cập nhật ==='
  SELECT :'run_id' AS run_id,
         (SELECT count(*) FROM bh_anchor) AS "nhà trọ",
         (SELECT count(*) FROM bh_del) AS "hộ tạm đã xoá",
         (SELECT count(*) FROM bh_shell WHERE NOT delete_ok) AS "hộ tạm giữ lại (rỗng)",
         (SELECT count(*) FROM bh_room) AS "phòng",
         (SELECT count(*) FROM bh_new_tenancy) AS "lượt ở",
         (SELECT count(*) FROM public.household WHERE hamlet_id = :tc2) AS "tổng hộ TC2 sau khi gom";
  \if :rehearse
    \echo 'DIỄN TẬP: đã ghi và kiểm tra xong, ROLLBACK — không có gì thay đổi.'
    ROLLBACK;
  \else
    COMMIT;
    \echo 'ĐÃ ÁP DỤNG. Giữ run_id ở trên để hoàn tác nếu cần (tc2-boarding-houses-rollback.sql).'
  \endif
\else
  \echo 'CHẠY THỬ: chưa ghi gì (ROLLBACK). Thêm -v apply=1 -v rehearse=1 để diễn tập, -v apply=1 để áp dụng.'
  ROLLBACK;
\endif

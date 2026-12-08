-- Hoàn tác một lần chạy tc2-boarding-houses.sql, từ database_repair.tc2_boarding_house_fix.
-- Dựng lại các hộ tạm đã xoá, trả thành viên / hồ sơ cư trú / dòng nguồn / dữ liệu liên quan về hộ cũ, xoá phòng và lượt ở
-- do lần chạy tạo, trả nhà trọ về hộ thường như trước.
-- Từ chối (không ghi gì) nếu sau lần chạy đã có người sửa dữ liệu nhà trọ đó (thêm/sửa phòng, người ở, sửa hộ), vì hoàn tác
-- sẽ làm mất phần sửa đó; báo cáo liệt kê để xử lý tay.
--
--   psql -X -v ON_ERROR_STOP=1 -d Monolithic -v run_id=<uuid> -v actor='Họ tên' -f scripts/data-fix/tc2-boarding-houses-rollback.sql
--   mặc định: chạy thử (ROLLBACK) · -v apply=1 -v rehearse=1: ghi + kiểm tra rồi ROLLBACK · -v apply=1: COMMIT

\set ON_ERROR_STOP on
\if :{?run_id}
\else
  \echo 'Thiếu tham số: -v run_id=<run_id in ra khi áp dụng>'
  \quit
\endif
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
LOCK TABLE public.household, tc2_roster.household_membership, tc2_roster.residence_record, tc2_roster.import_row,
           tc2_roster.source_link, public.boarding_room, public.boarding_tenancy, public.gis_field_building_household
  IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE bh_fix ON COMMIT DROP AS
SELECT * FROM database_repair.tc2_boarding_house_fix WHERE run_id = :'run_id';
CREATE TEMP TABLE bh_anchor ON COMMIT DROP AS
SELECT row_key::uuid AS rid, (before->>'id')::bigint AS hid, before FROM bh_fix WHERE tbl = 'household' AND action = 'UPDATE';

\echo '=== Lần chạy cần hoàn tác ==='
SELECT tbl AS "bảng", action AS "thao tác đã làm", count(*) AS "số dòng" FROM bh_fix GROUP BY 1, 2 ORDER BY 1, 2;

\echo '=== Thay đổi phát sinh SAU lần chạy (phải bằng 0 mới hoàn tác được) ==='
CREATE TEMP TABLE bh_conflict ON COMMIT DROP AS
SELECT 'nhà trọ đã bị sửa sau lần chạy' AS what, count(*) AS n
  FROM bh_anchor a JOIN public.household h ON h.roster_id = a.rid
 WHERE h.version <> (a.before->>'version')::bigint + 1
UNION ALL
SELECT 'nhà trọ không còn', count(*) FROM bh_anchor a WHERE NOT EXISTS (SELECT 1 FROM public.household h WHERE h.roster_id = a.rid)
UNION ALL
SELECT 'phòng thêm/sửa sau lần chạy', count(*) FROM public.boarding_room r JOIN bh_anchor a ON a.rid = r.household_id
 WHERE NOT EXISTS (SELECT 1 FROM bh_fix f WHERE f.tbl = 'boarding_room' AND f.action = 'INSERT' AND f.row_key = r.id::text)
    OR r.updated_at <> r.created_at
UNION ALL
SELECT 'lượt ở thêm/sửa sau lần chạy', count(*) FROM public.boarding_tenancy t JOIN bh_anchor a ON a.rid = t.household_id
 WHERE NOT EXISTS (SELECT 1 FROM bh_fix f WHERE f.tbl = 'boarding_tenancy' AND f.action = 'INSERT' AND f.row_key = t.id::text)
    OR t.updated_at <> t.created_at OR t.moved_out_on IS NOT NULL
UNION ALL
-- Thành viên / hồ sơ cư trú của nhà trọ bị thêm, chuyển hay sửa bởi thao tác khác sau lần chạy (theo nhật ký thay đổi).
SELECT 'thành viên / hồ sơ cư trú của nhà trọ bị thay đổi sau lần chạy', count(*)
  FROM tc2_roster.change_event e
 WHERE e.entity_type IN ('household_membership', 'residence_record')
   AND e.recorded_at > (SELECT min(applied_at) FROM bh_fix)
   AND e.reason NOT LIKE '%run_id ' || :'run_id'
   AND (e.after_data->>'household_id' IN (SELECT rid::text FROM bh_anchor)
        OR e.before_data->>'household_id' IN (SELECT rid::text FROM bh_anchor));
SELECT what AS "trường hợp", n AS "số dòng" FROM bh_conflict ORDER BY 1;
DO $chk$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM bh_fix) THEN RAISE EXCEPTION 'Không có bản ghi nào cho run_id này (sai run_id hoặc đã hoàn tác).'; END IF;
  IF (SELECT sum(n) FROM bh_conflict) > 0 THEN
    RAISE EXCEPTION 'Có thay đổi phát sinh sau lần chạy (xem bảng trên); không hoàn tác tự động để tránh mất dữ liệu.';
  END IF;
END
$chk$;

-- Chèn lại các dòng đã xoá từ bản sao lưu JSON; bỏ qua cột sinh tự động (ví dụ household.location_geom).
CREATE FUNCTION pg_temp.bh_restore(target regclass, name text) RETURNS bigint LANGUAGE plpgsql AS $f$
DECLARE cols text; vals text; n bigint;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum), string_agg('r.' || quote_ident(attname), ', ' ORDER BY attnum)
    INTO cols, vals
    FROM pg_attribute WHERE attrelid = target AND attnum > 0 AND NOT attisdropped AND attgenerated = '';
  EXECUTE format('INSERT INTO %s (%s) SELECT %s FROM bh_fix f, jsonb_populate_record(null::%s, f.before) r
                   WHERE f.tbl = %L AND f.action = ''DELETE''', target, cols, vals, target, name);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END
$f$;

\if :apply
  SELECT set_config('tc2.actor', :'actor', true),
         set_config('tc2.change_kind', 'CORRECTION', true),
         set_config('tc2.reason', 'Hoàn tác gom phòng trọ, run_id ' || :'run_id', true),
         set_config('tc2.effective_date', '', true),
         set_config('tc2.collection_id', '', true);

  -- Lượt ở và phòng do lần chạy tạo.
  DELETE FROM public.boarding_tenancy t USING bh_fix f WHERE f.tbl = 'boarding_tenancy' AND f.action = 'INSERT' AND t.id::text = f.row_key;
  DELETE FROM public.boarding_room r USING bh_fix f WHERE f.tbl = 'boarding_room' AND f.action = 'INSERT' AND r.id::text = f.row_key;

  -- Dựng lại hộ tạm (trigger kiểm toán ghi sự kiện INSERT).
  SELECT pg_temp.bh_restore('public.household', 'household') AS "hộ dựng lại";

  -- Liên kết toà nhà.
  DELETE FROM public.gis_field_building_household x USING bh_fix f
   WHERE f.tbl = 'gis_field_building_household' AND f.action = 'INSERT' AND x.building_id || '|' || x.household_id = f.row_key;
  SELECT pg_temp.bh_restore('public.gis_field_building_household', 'gis_field_building_household') AS "liên kết toà nhà",
         pg_temp.bh_restore('public.gis_field_building_household_import', 'gis_field_building_household_import') AS "liên kết dạng nhập";

  -- Trả các dòng đã chuyển về hộ cũ.
  UPDATE tc2_roster.household_membership x SET household_id = (f.before->>'household_id')::uuid, is_head = (f.before->>'is_head')::boolean,
         version = x.version + 1
    FROM bh_fix f WHERE f.tbl = 'household_membership' AND f.action = 'UPDATE' AND x.id::text = f.row_key;
  UPDATE tc2_roster.residence_record x SET household_id = (f.before->>'household_id')::uuid, version = x.version + 1, updated_at = now()
    FROM bh_fix f WHERE f.tbl = 'residence_record' AND f.action = 'UPDATE' AND x.id::text = f.row_key;
  UPDATE tc2_roster.import_row x SET household_id = (f.before->>'household_id')::uuid
    FROM bh_fix f WHERE f.tbl = 'import_row' AND f.action = 'UPDATE' AND x.id::text = f.row_key;
  UPDATE tc2_roster.source_link x SET household_id = (f.before->>'household_id')::uuid
    FROM bh_fix f WHERE f.tbl = 'source_link' AND f.action = 'UPDATE' AND x.source_row_id::text = f.row_key;

  -- Tư cách thành viên đã xoá.
  SELECT pg_temp.bh_restore('tc2_roster.household_membership', 'household_membership') AS "tư cách TV dựng lại";

  -- Nhà trọ trở lại hộ thường như trước.
  UPDATE public.household h
     SET type = a.before->>'type', business_name = a.before->>'business_name', owner_name = a.before->>'owner_name',
         raw_address = a.before->>'raw_address', is_conditional = (a.before->>'is_conditional')::boolean,
         version = h.version + 1, updated_at = now()
    FROM bh_anchor a WHERE h.roster_id = a.rid;

  DO $chk$
  BEGIN
    IF EXISTS (SELECT 1 FROM bh_fix f WHERE f.tbl = 'household' AND f.action = 'DELETE'
                AND NOT EXISTS (SELECT 1 FROM public.household h WHERE h.roster_id::text = f.row_key)) THEN
      RAISE EXCEPTION 'Chưa dựng lại đủ hộ tạm; huỷ toàn bộ.';
    END IF;
    IF EXISTS (SELECT 1 FROM bh_fix f JOIN tc2_roster.household_membership m ON m.id::text = f.row_key
                WHERE f.tbl = 'household_membership' AND m.household_id::text <> f.before->>'household_id') THEN
      RAISE EXCEPTION 'Thành viên chưa trả về đúng hộ cũ; huỷ toàn bộ.';
    END IF;
    IF EXISTS (SELECT 1 FROM bh_anchor a JOIN public.household h ON h.roster_id = a.rid
                WHERE h.type <> a.before->>'type' OR h.raw_address <> a.before->>'raw_address') THEN
      RAISE EXCEPTION 'Nhà trọ chưa trở lại như trước; huỷ toàn bộ.';
    END IF;
  END
  $chk$;
  -- Đánh dấu đã hoàn tác (xoá sao lưu của run) để không hoàn tác hai lần.
  DELETE FROM database_repair.tc2_boarding_house_fix WHERE run_id = :'run_id';
  \echo '=== Đã hoàn tác ==='
  SELECT (SELECT count(*) FROM bh_fix WHERE tbl = 'household' AND action = 'DELETE') AS "hộ tạm dựng lại",
         (SELECT count(*) FROM bh_anchor) AS "nhà trọ trả về hộ thường",
         (SELECT count(*) FROM public.household WHERE hamlet_id = (SELECT id FROM public.hamlet WHERE code = '27592-TRUNGCHANH-2')) AS "tổng hộ TC2";
  \if :rehearse
    \echo 'DIỄN TẬP: đã hoàn tác và kiểm tra, ROLLBACK — không có gì thay đổi.'
    ROLLBACK;
  \else
    COMMIT;
    \echo 'ĐÃ HOÀN TÁC.'
  \endif
\else
  \echo 'CHẠY THỬ: chưa ghi gì (ROLLBACK). Thêm -v apply=1 để hoàn tác.'
  ROLLBACK;
\endif

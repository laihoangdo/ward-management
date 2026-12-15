package com.policemanagement.com.service.gis;

import com.policemanagement.com.service.AttachmentRecords;
import com.policemanagement.com.service.AttachmentStorage;
import com.policemanagement.com.service.rbac.RbacService;
import com.policemanagement.com.service.rbac.TerritoryGeometry;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Photos of a saved field-map building (khối nhà), taken on site for its façade. The row in {@code gis_building_photo} holds
 * the building, position and façade flag; the image files live in the shared attachment store with owner kind BUILDING and the
 * photo id as owner, one attachment per variant: {@code full} (main), {@code thumb} (512 px) and optionally {@code rectified}
 * (the straightened façade). At most one photo per building is its façade.
 *
 * <p>Reading needs the 3D map permission and the building's stored footprint inside the viewer's territory; writing needs the
 * same checks as saving the building ({@code canEditCoordinates} plus the footprint check).
 */
@Service
@Transactional
public class BuildingPhotoService {

    public static final String KIND = "BUILDING";
    public static final String FULL = "full";
    public static final String THUMB = "thumb";
    public static final String RECTIFIED = "rectified";
    static final Set<String> VARIANTS = Set.of(FULL, THUMB, RECTIFIED);
    /** Generous for years of site visits to one building; keeps a runaway client from filling the disk. */
    static final int MAX_PHOTOS = 100;
    public static final long MAX_DATA_URL_LENGTH = "data:image/jpeg;base64,".length() + 4 * ((AttachmentStorage.MAX_IMAGE_BYTES + 2) / 3);

    public record Upload(String full, String thumb, Double lat, Double lon, Long householdId) {
        @Override
        public String toString() {
            return "BuildingPhotoUpload[images redacted]";
        }
    }

    public record Image(String image) {
        @Override
        public String toString() {
            return "BuildingPhotoImage[image redacted]";
        }
    }

    public record FacadeChange(Boolean useAsFacade) {}

    public record Photo(UUID id, String takenAt, boolean useAsFacade, Double lat, Double lon, boolean hasRectified, String createdBy) {}

    public record HouseholdPhotoRef(long householdId, UUID id, String url, String caption, String category, String timestamp) {}

    public record Listing(List<Photo> photos, List<HouseholdPhotoRef> householdPhotos) {}

    public record FacadeRef(String buildingId, UUID photoId, String variant) {}

    public record Content(byte[] bytes, String mime) {}

    private static final String PHOTO_COLUMNS =
        "p.id,p.taken_at,p.use_as_facade,p.lat,p.lon,p.created_by," +
        " exists(select 1 from attachment a where a.owner_kind='" +
        KIND +
        "' and a.owner_id=p.id and a.category='" +
        RECTIFIED +
        "') has_rectified";

    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final RbacService rbac;
    private final AttachmentRecords records;
    private final InspectionPhotoService inspections;

    public BuildingPhotoService(
        JdbcTemplate db,
        ObjectMapper json,
        RbacService rbac,
        AttachmentRecords records,
        InspectionPhotoService inspections
    ) {
        this.db = db;
        this.json = json;
        this.rbac = rbac;
        this.records = records;
        this.inspections = inspections;
    }

    /**
     * Building photos, newest first, plus the inspection photos of the linked households the viewer may see. Runs outside a
     * surrounding transaction so that a household the viewer may not see (skipped) cannot mark the whole read rollback-only.
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public Listing list(String buildingId) {
        rbac.permission("canViewField3DMap");
        checkId(buildingId);
        var feature = feature(buildingId, false);
        if (feature == null) return new Listing(List.of(), List.of());
        rbac.mapGeometry(feature.path("geometry"));
        var photos = db.query(
            "select " + PHOTO_COLUMNS + " from gis_building_photo p where p.building_id=? order by p.taken_at desc, p.id",
            (rs, n) -> photo(rs),
            buildingId
        );
        var householdPhotos = new ArrayList<HouseholdPhotoRef>();
        for (JsonNode link : feature.path("properties").path("householdIds")) {
            long householdId;
            try {
                householdId = Long.parseLong(link.asText());
                rbac.household(householdId);
            } catch (NumberFormatException | AccessDeniedException | ResponseStatusException hidden) {
                continue;
            }
            try {
                for (var p : inspections.list(householdId))
                    householdPhotos.add(new HouseholdPhotoRef(householdId, p.id(), p.url(), p.caption(), p.category(), p.timestamp()));
            } catch (AccessDeniedException | ResponseStatusException hidden) {
                // Out of the viewer's scope or without a roster record: not shown, the rest of the list still is.
            }
        }
        return new Listing(photos, householdPhotos);
    }

    @Transactional(readOnly = true)
    public Content content(String buildingId, UUID photoId, String variant) {
        rbac.permission("canViewField3DMap");
        checkId(buildingId);
        if (variant == null || !VARIANTS.contains(variant)) throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "Biến thể ảnh không hợp lệ"
        );
        viewable(buildingId);
        requirePhoto(buildingId, photoId);
        var ids = db.queryForList(
            "select id from attachment where owner_kind=? and owner_id=? and category=? order by created_at desc limit 1",
            UUID.class,
            KIND,
            photoId,
            variant
        );
        if (ids.isEmpty()) throw notFound();
        var content = records.content(KIND, photoId, ids.getFirst());
        return new Content(content.bytes(), content.mime());
    }

    public Photo add(String buildingId, Upload upload) {
        if (upload == null) throw invalid();
        var feature = writable(buildingId);
        byte[] full = image(upload.full());
        byte[] thumb = image(upload.thumb());
        Double lat = upload.lat();
        Double lon = upload.lon();
        if (
            (lat == null) != (lon == null) ||
            (lat != null && (!Double.isFinite(lat) || Math.abs(lat) > 90 || !Double.isFinite(lon) || Math.abs(lon) > 180))
        ) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Toạ độ chụp ảnh không hợp lệ");
        Long householdId = upload.householdId();
        if (householdId != null) {
            boolean linked = false;
            for (JsonNode link : feature.path("properties").path("householdIds")) linked |= link.asText().equals(householdId.toString());
            if (!linked) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hộ không thuộc khối nhà này");
            rbac.household(householdId);
        }
        long hamlet = hamletOf(feature);
        long count = db.queryForObject("select count(*) from gis_building_photo where building_id=?", Long.class, buildingId);
        if (count >= MAX_PHOTOS) throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "Tối đa " + MAX_PHOTOS + " ảnh mỗi khối nhà; xoá bớt ảnh cũ trước"
        );
        boolean facade =
            db.queryForObject("select count(*) from gis_building_photo where building_id=? and use_as_facade", Long.class, buildingId) == 0;
        UUID id = UUID.randomUUID();
        db.update(
            "insert into gis_building_photo(id,building_id,household_id,hamlet_id,taken_at,lat,lon,use_as_facade,created_by)" +
                " values (?,?,?,?,clock_timestamp(),?,?,?,?)",
            id,
            buildingId,
            householdId,
            hamlet,
            lat,
            lon,
            facade,
            author()
        );
        String target = target(buildingId);
        records.add(KIND, id, hamlet, full, "", FULL, false, VARIANTS.size(), true, target);
        records.add(KIND, id, hamlet, thumb, "", THUMB, false, VARIANTS.size(), false, target);
        rbac.audit("building-photo-add", target, Map.of("photo", id.toString(), "facade", facade));
        return find(buildingId, id);
    }

    public Photo setFacade(String buildingId, UUID photoId, FacadeChange change) {
        if (change == null || !Boolean.TRUE.equals(change.useAsFacade())) throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "Chỉ hỗ trợ đặt ảnh làm mặt tiền"
        );
        writable(buildingId);
        requirePhoto(buildingId, photoId);
        db.update("update gis_building_photo set use_as_facade=false where building_id=? and use_as_facade and id<>?", buildingId, photoId);
        db.update("update gis_building_photo set use_as_facade=true where id=?", photoId);
        rbac.audit("building-photo-facade", target(buildingId), Map.of("photo", photoId.toString()));
        return find(buildingId, photoId);
    }

    /** Stores or replaces the straightened façade image of a photo. */
    public Photo saveRectified(String buildingId, UUID photoId, Image image) {
        if (image == null) throw invalid();
        writable(buildingId);
        byte[] bytes = image(image.image());
        long hamlet = requirePhoto(buildingId, photoId);
        String target = target(buildingId);
        for (UUID old : db.queryForList(
            "select id from attachment where owner_kind=? and owner_id=? and category=?",
            UUID.class,
            KIND,
            photoId,
            RECTIFIED
        ))
            records.delete(KIND, photoId, old, target);
        records.add(KIND, photoId, hamlet, bytes, "", RECTIFIED, false, VARIANTS.size(), false, target);
        rbac.audit("building-photo-rectified", target, Map.of("photo", photoId.toString()));
        return find(buildingId, photoId);
    }

    /** Removes the photo with every variant; when it was the façade, the newest remaining photo becomes the façade. */
    public void delete(String buildingId, UUID photoId) {
        writable(buildingId);
        requirePhoto(buildingId, photoId);
        String target = target(buildingId);
        boolean facade = Boolean.TRUE.equals(
            db.queryForObject("select use_as_facade from gis_building_photo where id=?", Boolean.class, photoId)
        );
        for (var a : records.list(KIND, photoId)) records.delete(KIND, photoId, a.id(), target);
        db.update("delete from gis_building_photo where id=?", photoId);
        if (facade) db.update(
            "update gis_building_photo set use_as_facade=true where id=(select id from gis_building_photo where building_id=?" +
                " order by taken_at desc, id limit 1)",
            buildingId
        );
        rbac.audit("building-photo-delete", target, Map.of("photo", photoId.toString(), "facade", facade));
    }

    /** Façade image of every building the viewer may see: the straightened variant when there is one, else the thumbnail. */
    @Transactional(readOnly = true)
    public List<FacadeRef> facades() {
        rbac.permission("canViewField3DMap");
        var rows = db.queryForList(
            "select p.building_id, p.id, b.feature_json," +
                " exists(select 1 from attachment a where a.owner_kind=? and a.owner_id=p.id and a.category=?) has_rectified" +
                " from gis_building_photo p join gis_field_building b on b.id=p.building_id where p.use_as_facade order by p.building_id",
            KIND,
            RECTIFIED
        );
        boolean global = rbac.global();
        var result = new ArrayList<FacadeRef>();
        for (var row : rows) {
            if (!global && !rbac.canManageMapGeometry(json.readTree(row.get("feature_json").toString()).path("geometry"))) continue;
            result.add(
                new FacadeRef(
                    row.get("building_id").toString(),
                    (UUID) row.get("id"),
                    Boolean.TRUE.equals(row.get("has_rectified")) ? RECTIFIED : THUMB
                )
            );
        }
        return result;
    }

    /** Write checks shared by every change: the same as saving the building. Locks the building row for the transaction. */
    private JsonNode writable(String buildingId) {
        rbac.permission("canViewField3DMap");
        rbac.permission("canEditCoordinates");
        checkId(buildingId);
        var feature = feature(buildingId, true);
        if (feature == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "Khối nhà chưa được lưu");
        rbac.mapGeometry(feature.path("geometry"));
        // As when saving the building: every linked household must be in the writer's scope.
        for (JsonNode link : feature.path("properties").path("householdIds")) {
            long householdId;
            try {
                householdId = Long.parseLong(link.asText());
            } catch (NumberFormatException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Liên kết hộ của khối nhà không hợp lệ");
            }
            rbac.household(householdId);
        }
        return feature;
    }

    private void viewable(String buildingId) {
        var feature = feature(buildingId, false);
        if (feature == null) throw notFound();
        rbac.mapGeometry(feature.path("geometry"));
    }

    private JsonNode feature(String buildingId, boolean lock) {
        return db
            .queryForList("select feature_json from gis_field_building where id=?" + (lock ? " for update" : ""), String.class, buildingId)
            .stream()
            .findFirst()
            .map(json::readTree)
            .orElse(null);
    }

    /** Hamlet id of the photo, which must belong to the building. */
    private long requirePhoto(String buildingId, UUID photoId) {
        var hamlets = db.queryForList(
            "select hamlet_id from gis_building_photo where id=? and building_id=?",
            Long.class,
            photoId,
            buildingId
        );
        if (hamlets.isEmpty()) throw notFound();
        return hamlets.getFirst();
    }

    private Photo find(String buildingId, UUID photoId) {
        return db.queryForObject(
            "select " + PHOTO_COLUMNS + " from gis_building_photo p where p.id=? and p.building_id=?",
            (rs, n) -> photo(rs),
            photoId,
            buildingId
        );
    }

    private static Photo photo(java.sql.ResultSet rs) throws java.sql.SQLException {
        Object lat = rs.getObject("lat");
        Object lon = rs.getObject("lon");
        return new Photo(
            rs.getObject("id", UUID.class),
            rs.getTimestamp("taken_at").toInstant().toString(),
            rs.getBoolean("use_as_facade"),
            lat == null ? null : ((Number) lat).doubleValue(),
            lon == null ? null : ((Number) lon).doubleValue(),
            rs.getBoolean("has_rectified"),
            rs.getString("created_by")
        );
    }

    /** First hamlet (by id) whose boundary contains the building centre. */
    long hamletOf(JsonNode feature) {
        double[] centre = centre(feature.path("geometry"));
        if (centre != null) {
            for (var row : db.queryForList("select id, boundary_geo_json from hamlet where boundary_geo_json is not null order by id")) {
                JsonNode boundary;
                try {
                    boundary = json.readTree(row.get("boundary_geo_json").toString());
                } catch (RuntimeException ex) {
                    continue;
                }
                if (TerritoryGeometry.contains(centre[1], centre[0], List.of(boundary))) return ((Number) row.get("id")).longValue();
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Không xác định được ấp chứa khối nhà");
    }

    /** Vertex average of the first outer ring as [longitude, latitude], as the field map places a building. */
    static double[] centre(JsonNode geometry) {
        JsonNode rings = "MultiPolygon".equals(geometry.path("type").asText())
            ? geometry.path("coordinates").path(0)
            : geometry.path("coordinates");
        JsonNode ring = rings.path(0);
        int vertices = ring.size() - 1;
        if (vertices < 3) return null;
        double longitude = 0;
        double latitude = 0;
        for (int i = 0; i < vertices; i++) {
            longitude += ring.get(i).path(0).asDouble();
            latitude += ring.get(i).path(1).asDouble();
        }
        return new double[] { longitude / vertices, latitude / vertices };
    }

    /** JPEG or PNG data URL whose declared type matches its bytes, at most 5 MB. */
    static byte[] image(String url) {
        if (url == null || (!url.startsWith("data:image/png;base64,") && !url.startsWith("data:image/jpeg;base64,"))) throw invalid();
        // Refuse oversized text before decoding it: base64 of 5 MB plus the longest accepted prefix.
        if (url.length() > MAX_DATA_URL_LENGTH) throw invalid();
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(url.substring(url.indexOf(',') + 1));
        } catch (IllegalArgumentException e) {
            throw invalid();
        }
        String mime = AttachmentStorage.detect(bytes);
        if (mime == null || mime.equals("application/pdf") || !url.startsWith("data:" + mime + ";")) throw invalid();
        if (bytes.length > AttachmentStorage.MAX_IMAGE_BYTES) throw invalid();
        return bytes;
    }

    private String author() {
        var user = rbac.current();
        Object name = user == null ? null : user.get("fullName");
        if (name != null && !name.toString().isBlank()) return name.toString();
        String subject = rbac.subject();
        return subject == null ? "" : subject;
    }

    private static void checkId(String buildingId) {
        if (buildingId == null || !buildingId.matches("[a-zA-Z0-9_-]{1,120}")) throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "Mã khối nhà không hợp lệ"
        );
    }

    private static String target(String buildingId) {
        return "building:" + buildingId;
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy ảnh của khối nhà");
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ảnh JPEG/PNG hợp lệ tối đa 5 MB");
    }
}

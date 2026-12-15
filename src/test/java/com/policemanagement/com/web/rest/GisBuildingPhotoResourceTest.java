package com.policemanagement.com.web.rest;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.policemanagement.com.config.ApplicationProperties;
import com.policemanagement.com.service.AttachmentRecords;
import com.policemanagement.com.service.AttachmentStorage;
import com.policemanagement.com.service.gis.BuildingPhotoService;
import com.policemanagement.com.service.gis.InspectionPhotoService;
import com.policemanagement.com.service.rbac.RbacService;
import com.policemanagement.com.service.rbac.TerritoryGeometry;
import com.policemanagement.com.web.rest.errors.ExceptionTranslator;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import liquibase.command.CommandScope;
import liquibase.database.DatabaseFactory;
import liquibase.database.jvm.JdbcConnection;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Building photo API against a real PostgreSQL (Testcontainers) with the real changelog, attachment store and MVC error
 * handling. Only RBAC is mocked: the viewer's territory is hamlet 1. Synthetic fixtures only.
 */
@Testcontainers(disabledWithoutDocker = true)
class GisBuildingPhotoResourceTest {

    private static final String CHANGELOG = "config/liquibase/changelog/20261210000000_gis_building_photo.xml";
    private static final String PNG =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=";
    private static final String HAMLET_1 =
        "{\"type\":\"Polygon\",\"coordinates\":[[[105.9,9.9],[106.1,9.9],[106.1,10.1],[105.9,10.1],[105.9,9.9]]]}";
    private static final String HAMLET_2 =
        "{\"type\":\"Polygon\",\"coordinates\":[[[106.9,9.9],[107.1,9.9],[107.1,10.1],[106.9,10.1],[106.9,9.9]]]}";

    private static PostgreSQLContainer postgres;
    private static JdbcTemplate db;
    private static DriverManagerDataSource source;

    private final ObjectMapper mapper = new ObjectMapper();
    private RbacService rbac;
    private MockMvc mvc;
    private boolean outsider;

    @TempDir
    Path attachments;

    @BeforeAll
    static void database() throws Exception {
        postgres = new PostgreSQLContainer("postgres:18.6");
        postgres.start();
        source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(source);
        // Minimal copies of the tables the changelog and the services build on.
        db.execute("create table hamlet (id bigint primary key, code varchar(50), name varchar(255), boundary_geo_json text)");
        db.execute(
            "create table household (id bigint primary key, roster_id uuid, hamlet_id bigint, street varchar(255), alley varchar(255))"
        );
        db.execute("create table gis_field_building (id varchar(120) primary key, feature_json text not null)");
        db.execute(
            "create table gis_inspection_photo (id uuid primary key, household_id bigint, caption text, category varchar(50)," +
                " captured_at timestamptz, taken_by varchar(255), image_data text)"
        );
        db.execute(
            "create table rbac_audit (id bigserial primary key, actor varchar(255), action varchar(100), target varchar(255), details text)"
        );
        db.execute(
            "create table attachment (id uuid primary key," +
                " owner_kind varchar(30) not null constraint attachment_owner_kind_check check (owner_kind in ('RESIDENT','FACILITY','GUIDANCE','HOUSEHOLD'))," +
                " owner_id uuid not null, hamlet_id bigint not null references hamlet(id), category varchar(30) not null," +
                " mime varchar(50) not null, storage_key varchar(64) not null unique, size_bytes bigint not null, sha256 char(64) not null," +
                " caption varchar(500) not null default '', is_primary boolean not null default false," +
                " created_at timestamptz not null default now(), created_by varchar(255) not null, created_by_subject varchar(255) not null)"
        );
        db.execute("create unique index ux_attachment_primary on attachment(owner_kind, owner_id) where is_primary");
        liquibase("update", Map.of());
    }

    @AfterAll
    static void stop() {
        if (postgres != null) postgres.stop();
    }

    private static void liquibase(String command, Map<String, Object> arguments) throws Exception {
        try (var connection = DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())) {
            var database = DatabaseFactory.getInstance().findCorrectDatabaseImplementation(new JdbcConnection(connection));
            var scope = new CommandScope(command).addArgumentValue("changelogFile", CHANGELOG).addArgumentValue("database", database);
            arguments.forEach(scope::addArgumentValue);
            scope.execute();
        }
    }

    @BeforeEach
    void setup() {
        db.execute("delete from attachment");
        db.execute("delete from gis_building_photo");
        db.execute("delete from gis_field_building");
        db.execute("delete from household");
        db.execute("delete from hamlet");
        db.update("insert into hamlet(id,code,name,boundary_geo_json) values (1,'A1','Ap 1',?),(2,'A2','Ap 2',?)", HAMLET_1, HAMLET_2);
        db.update("insert into household(id,roster_id,hamlet_id) values (11,?,1),(22,?,2)", UUID.randomUUID(), UUID.randomUUID());
        saveBuilding("b1", 106.0, List.of("11"));
        // In the territory but also linked to household 22, which the officer may not see.
        saveBuilding("b3", 106.0005, List.of("11", "22"));
        saveBuilding("b2", 107.0, List.of());

        outsider = false;
        rbac = mock(RbacService.class);
        when(rbac.current()).thenReturn(Map.of("id", "synthetic-officer", "fullName", "Can bo thu nghiem"));
        when(rbac.subject()).thenReturn("synthetic-officer");
        when(rbac.global()).thenReturn(false);
        when(rbac.canManageMapGeometry(any())).thenAnswer(inv -> inside(inv.getArgument(0)));
        doAnswer(inv -> {
            if (!inside(inv.getArgument(0))) throw new AccessDeniedException("Synthetic outside territory");
            return null;
        })
            .when(rbac)
            .mapGeometry(any());
        doAnswer(inv -> {
            Long id = inv.getArgument(0);
            if (outsider || id != 11L) throw new AccessDeniedException("Synthetic household outside scope");
            return null;
        })
            .when(rbac)
            .household(any());

        var properties = new ApplicationProperties();
        properties.getAttachments().setRoot(attachments.toString());
        var records = new AttachmentRecords(db, rbac, new AttachmentStorage(properties));
        var service = new BuildingPhotoService(db, mapper, rbac, records, new InspectionPhotoService(db, rbac, records));
        mvc = MockMvcBuilders.standaloneSetup(new GisBuildingPhotoResource(service))
            .setControllerAdvice(new ExceptionTranslator(new MockEnvironment()))
            .build();
    }

    private boolean inside(JsonNode geometry) {
        return !outsider && TerritoryGeometry.covered(geometry, List.of(mapper.readTree(HAMLET_1)));
    }

    private void saveBuilding(String id, double lng, List<String> households) {
        var feature = new HashMap<String, Object>();
        feature.put("type", "Feature");
        feature.put("id", id);
        feature.put(
            "geometry",
            Map.of(
                "type",
                "Polygon",
                "coordinates",
                List.of(
                    List.of(
                        List.of(lng, 10.0),
                        List.of(lng + 0.0001, 10.0),
                        List.of(lng + 0.0001, 10.0001),
                        List.of(lng, 10.0001),
                        List.of(lng, 10.0)
                    )
                )
            )
        );
        feature.put("properties", Map.of("buildingId", id, "height", 6, "householdIds", households));
        db.update("insert into gis_field_building(id,feature_json) values (?,?)", id, mapper.writeValueAsString(feature));
    }

    private static String path(String building) {
        return "/api/gis/field-buildings/" + building + "/photos";
    }

    private ResultActions upload(String building, Map<String, Object> body) throws Exception {
        return mvc.perform(post(path(building)).contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body)));
    }

    private JsonNode uploadPhoto(String building) throws Exception {
        String body = upload(building, Map.of("full", PNG, "thumb", PNG, "lat", 10.00005, "lon", 106.00005))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
        return mapper.readTree(body);
    }

    private JsonNode listing(String building) throws Exception {
        return mapper.readTree(
            mvc
                .perform(get(path(building)))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString()
        );
    }

    private long facadeCount() {
        return db.queryForObject("select count(*) from gis_building_photo where building_id='b1' and use_as_facade", Long.class);
    }

    @Test
    void firstPhotoBecomesFacadeAndOnlyOnePhotoKeepsTheFlag() throws Exception {
        var first = uploadPhoto("b1");
        assertTrue(first.path("useAsFacade").asBoolean());
        assertFalse(first.path("hasRectified").asBoolean());
        assertEquals("Can bo thu nghiem", first.path("createdBy").asText());
        assertEquals(10.00005, first.path("lat").asDouble(), 1e-9);
        var second = uploadPhoto("b1");
        assertFalse(second.path("useAsFacade").asBoolean());
        assertEquals(
            1L,
            db.queryForObject("select hamlet_id from gis_building_photo where id=?::uuid", Long.class, first.path("id").asText())
        );
        // full (main) and thumb are separate attachments owned by the photo.
        assertEquals(
            List.of("full", "thumb"),
            db.queryForList(
                "select category from attachment where owner_kind='BUILDING' and owner_id=?::uuid order by category",
                String.class,
                first.path("id").asText()
            )
        );
        assertEquals(
            Boolean.TRUE,
            db.queryForObject(
                "select is_primary from attachment where owner_id=?::uuid and category='full'",
                Boolean.class,
                first.path("id").asText()
            )
        );

        var photos = listing("b1").path("photos");
        assertEquals(2, photos.size());
        assertEquals(second.path("id").asText(), photos.path(0).path("id").asText(), "newest first");

        mvc.perform(
            patch(path("b1") + "/" + second.path("id").asText())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"useAsFacade\":true}")
        )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.useAsFacade").value(true));
        assertEquals(1L, facadeCount());
        assertEquals(
            Boolean.TRUE,
            db.queryForObject("select use_as_facade from gis_building_photo where id=?::uuid", Boolean.class, second.path("id").asText())
        );
        verify(rbac).audit(eq("building-photo-facade"), eq("building:b1"), any());
        verify(rbac, times(2)).audit(eq("building-photo-add"), eq("building:b1"), any());
    }

    @Test
    void deletingTheFacadeMovesTheFlagToTheNewestRemainingPhoto() throws Exception {
        var oldest = uploadPhoto("b1");
        var middle = uploadPhoto("b1");
        var newest = uploadPhoto("b1");
        mvc.perform(
            patch(path("b1") + "/" + middle.path("id").asText())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"useAsFacade\":true}")
        ).andExpect(status().isOk());
        mvc.perform(delete(path("b1") + "/" + middle.path("id").asText())).andExpect(status().isNoContent());
        assertEquals(1L, facadeCount());
        assertEquals(
            Boolean.TRUE,
            db.queryForObject("select use_as_facade from gis_building_photo where id=?::uuid", Boolean.class, newest.path("id").asText())
        );
        assertEquals(
            0L,
            db.queryForObject("select count(*) from attachment where owner_id=?::uuid", Long.class, middle.path("id").asText())
        );
        mvc.perform(delete(path("b1") + "/" + middle.path("id").asText())).andExpect(status().isNotFound());
        // Deleting a photo that is not the façade leaves the flag alone.
        mvc.perform(delete(path("b1") + "/" + oldest.path("id").asText())).andExpect(status().isNoContent());
        assertEquals(
            Boolean.TRUE,
            db.queryForObject("select use_as_facade from gis_building_photo where id=?::uuid", Boolean.class, newest.path("id").asText())
        );
        mvc.perform(delete(path("b1") + "/" + newest.path("id").asText())).andExpect(status().isNoContent());
        assertEquals(0L, facadeCount());
        verify(rbac, times(3)).audit(eq("building-photo-delete"), eq("building:b1"), any());
    }

    @Test
    void servesVariantsAndReplacesTheRectifiedImage() throws Exception {
        var photo = uploadPhoto("b1");
        String base = path("b1") + "/" + photo.path("id").asText();
        mvc.perform(get(base + "/content?variant=thumb"))
            .andExpect(status().isOk())
            .andExpect(content().contentType("image/png"))
            .andExpect(header().string("X-Content-Type-Options", "nosniff"))
            .andExpect(header().string("Cache-Control", "no-store"));
        mvc.perform(get(base + "/content")).andExpect(status().isOk());
        mvc.perform(get(base + "/content?variant=rectified")).andExpect(status().isNotFound());
        mvc.perform(get(base + "/content?variant=other")).andExpect(status().isBadRequest());
        for (int i = 0; i < 2; i++) mvc.perform(
            put(base + "/rectified")
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("image", PNG)))
        )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.hasRectified").value(true));
        assertEquals(
            1L,
            db.queryForObject(
                "select count(*) from attachment where owner_id=?::uuid and category='rectified'",
                Long.class,
                photo.path("id").asText()
            )
        );
        mvc.perform(get(base + "/content?variant=rectified")).andExpect(status().isOk());
        verify(rbac, times(2)).audit(eq("building-photo-rectified"), eq("building:b1"), any());
        // The photo is reachable only under its own building.
        mvc.perform(get(path("b2") + "/" + photo.path("id").asText() + "/content")).andExpect(status().isForbidden());
    }

    @Test
    void listsOnlyVisibleHouseholdPhotos() throws Exception {
        UUID visible = db.queryForObject("select roster_id from household where id=11", UUID.class);
        UUID hidden = db.queryForObject("select roster_id from household where id=22", UUID.class);
        for (UUID owner : List.of(visible, hidden))
            db.update(
                "insert into attachment(id,owner_kind,owner_id,hamlet_id,category,mime,storage_key,size_bytes,sha256,caption,created_by,created_by_subject)" +
                    " values (?,'HOUSEHOLD',?,1,'facade','image/png',?,1,?,'Mat tien','x','x')",
                UUID.randomUUID(),
                owner,
                UUID.randomUUID().toString().replace("-", ""),
                "0".repeat(64)
            );
        var refs = listing("b3").path("householdPhotos");
        assertEquals(1, refs.size());
        assertEquals(11, refs.path(0).path("householdId").asLong());
        assertEquals("facade", refs.path(0).path("category").asText());
        assertTrue(refs.path(0).path("url").asText().startsWith("/api/gis/households/11/inspection-photos/"));
        // An unsaved building has nothing yet.
        var empty = listing("not-saved");
        assertEquals(0, empty.path("photos").size());
    }

    @Test
    void outsiderCannotReadOrWrite() throws Exception {
        var photo = uploadPhoto("b1");
        outsider = true;
        String base = path("b1") + "/" + photo.path("id").asText();
        mvc.perform(get(path("b1"))).andExpect(status().isForbidden());
        mvc.perform(get(base + "/content")).andExpect(status().isForbidden());
        upload("b1", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isForbidden());
        mvc.perform(patch(base).contentType(MediaType.APPLICATION_JSON).content("{\"useAsFacade\":true}")).andExpect(
            status().isForbidden()
        );
        mvc.perform(
            put(base + "/rectified")
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("image", PNG)))
        ).andExpect(status().isForbidden());
        mvc.perform(delete(base)).andExpect(status().isForbidden());
        assertEquals(1L, db.queryForObject("select count(*) from gis_building_photo", Long.class));
        // Building b2 lies outside the viewer's territory even for an insider.
        outsider = false;
        upload("b2", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isForbidden());
        mvc.perform(get(path("b2"))).andExpect(status().isForbidden());
    }

    @Test
    void missingWritePermissionIsForbidden() throws Exception {
        doThrow(new AccessDeniedException("Synthetic read-only")).when(rbac).permission("canEditCoordinates");
        upload("b1", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isForbidden());
        doThrow(new AccessDeniedException("Synthetic no map")).when(rbac).permission("canViewField3DMap");
        mvc.perform(get(path("b1"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/gis/field-buildings/facade-photos")).andExpect(status().isForbidden());
    }

    @Test
    void rejectsUnsavedBuildingsInvalidImagesAndForeignHouseholds() throws Exception {
        upload("not-saved", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isConflict());
        byte[] large = new byte[(int) AttachmentStorage.MAX_IMAGE_BYTES + 1];
        System.arraycopy(Base64.getDecoder().decode(PNG.substring(PNG.indexOf(',') + 1)), 0, large, 0, 8);
        String tooLarge = "data:image/png;base64," + Base64.getEncoder().encodeToString(large);
        upload("b1", Map.of("full", tooLarge, "thumb", PNG)).andExpect(status().isBadRequest());
        upload("b1", Map.of("full", PNG, "thumb", "data:image/png;base64,YWJj")).andExpect(status().isBadRequest());
        upload("b1", Map.of("full", "data:image/jpeg;base64," + PNG.substring(PNG.indexOf(',') + 1), "thumb", PNG)).andExpect(
            status().isBadRequest()
        );
        upload("b1", Map.of("full", PNG, "thumb", PNG, "lat", 10.0)).andExpect(status().isBadRequest());
        // Over-long text is refused by its length, before decoding.
        String overLong = "data:image/png;base64," + "A".repeat((int) BuildingPhotoService.MAX_DATA_URL_LENGTH);
        upload("b1", Map.of("full", overLong, "thumb", PNG)).andExpect(status().isBadRequest());
        // A household not linked to the building is refused before any scope check on it.
        upload("b1", Map.of("full", PNG, "thumb", PNG, "householdId", 22)).andExpect(status().isBadRequest());
        verify(rbac, never()).household(22L);
        upload("b1", Map.of("full", PNG, "thumb", PNG, "householdId", 11))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.useAsFacade").value(true));
        mvc.perform(get(path("bad id!"))).andExpect(status().isBadRequest());
        assertEquals(1L, db.queryForObject("select count(*) from gis_building_photo", Long.class));
        assertEquals(2L, db.queryForObject("select count(*) from attachment where owner_kind='BUILDING'", Long.class));
    }

    @Test
    void buildingLinkedToAHouseholdOutsideScopeIsReadOnly() throws Exception {
        // A photo taken earlier by an officer who may see both households.
        UUID photo = UUID.randomUUID();
        db.update(
            "insert into gis_building_photo(id,building_id,hamlet_id,use_as_facade,created_by) values (?,'b3',1,true,'other')",
            photo
        );
        String base = path("b3") + "/" + photo;
        upload("b3", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isForbidden());
        mvc.perform(patch(base).contentType(MediaType.APPLICATION_JSON).content("{\"useAsFacade\":true}")).andExpect(
            status().isForbidden()
        );
        mvc.perform(
            put(base + "/rectified")
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("image", PNG)))
        ).andExpect(status().isForbidden());
        mvc.perform(delete(base)).andExpect(status().isForbidden());
        assertEquals(1L, db.queryForObject("select count(*) from gis_building_photo where building_id='b3'", Long.class));
        assertEquals(1, listing("b3").path("photos").size());
    }

    @Test
    void failedThumbnailLeavesNoRowAndNoFile() throws Exception {
        var properties = new ApplicationProperties();
        properties.getAttachments().setRoot(attachments.toString());
        var storage = spy(new AttachmentStorage(properties));
        // The full image is stored, then storing the thumbnail fails.
        doCallRealMethod().doThrow(new IllegalStateException("Synthetic disk failure")).when(storage).store(any(), anyBoolean());
        var records = new AttachmentRecords(db, rbac, storage);
        var service = new BuildingPhotoService(db, mapper, rbac, records, new InspectionPhotoService(db, rbac, records));
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        assertThrows(IllegalStateException.class, () ->
            tx.execute(status -> service.add("b1", new BuildingPhotoService.Upload(PNG, PNG, null, null, null)))
        );
        verify(storage, times(2)).store(any(), anyBoolean());
        assertEquals(0L, db.queryForObject("select count(*) from gis_building_photo", Long.class));
        assertEquals(0L, db.queryForObject("select count(*) from attachment", Long.class));
        try (var files = Files.walk(attachments)) {
            assertEquals(0L, files.filter(Files::isRegularFile).count(), "the stored full image is removed on rollback");
        }
    }

    @Test
    void rejectsBuildingsWhoseCentreIsInNoHamlet() throws Exception {
        db.update("update hamlet set boundary_geo_json=null where id=1");
        upload("b1", Map.of("full", PNG, "thumb", PNG)).andExpect(status().isBadRequest());
    }

    @Test
    void facadePhotosListOnlyBuildingsInScope() throws Exception {
        var inScope = uploadPhoto("b1");
        // A façade photo of building b2 (outside the viewer's territory), written directly as another officer would.
        UUID foreign = UUID.randomUUID();
        db.update(
            "insert into gis_building_photo(id,building_id,hamlet_id,use_as_facade,created_by) values (?,'b2',2,true,'other')",
            foreign
        );
        var refs = mapper.readTree(
            mvc
                .perform(get("/api/gis/field-buildings/facade-photos"))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString()
        );
        assertEquals(1, refs.size());
        assertEquals("b1", refs.path(0).path("buildingId").asText());
        assertEquals(inScope.path("id").asText(), refs.path(0).path("photoId").asText());
        assertEquals("thumb", refs.path(0).path("variant").asText());
        mvc.perform(
            put(path("b1") + "/" + inScope.path("id").asText() + "/rectified")
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("image", PNG)))
        ).andExpect(status().isOk());
        mvc.perform(get("/api/gis/field-buildings/facade-photos")).andExpect(jsonPath("$[0].variant").value("rectified"));
        when(rbac.global()).thenReturn(true);
        mvc.perform(get("/api/gis/field-buildings/facade-photos")).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void uniqueIndexAllowsOneFacadePerBuildingAndRollbackRefusesWhileBuildingAttachmentsExist() throws Exception {
        db.update(
            "insert into gis_building_photo(id,building_id,hamlet_id,use_as_facade,created_by) values (?,'b1',1,true,'x')",
            UUID.randomUUID()
        );
        assertThrows(Exception.class, () ->
            db.update(
                "insert into gis_building_photo(id,building_id,hamlet_id,use_as_facade,created_by) values (?,'b1',1,true,'x')",
                UUID.randomUUID()
            )
        );
        db.execute("delete from gis_building_photo");
        uploadPhoto("b1");
        assertThrows(Exception.class, () -> liquibase("rollbackCount", Map.of("count", 1)));
        db.execute("delete from attachment");
        db.execute("delete from gis_building_photo");
        liquibase("rollbackCount", Map.of("count", 2));
        assertEquals(
            0L,
            db.queryForObject("select count(*) from information_schema.tables where table_name='gis_building_photo'", Long.class)
        );
        liquibase("update", Map.of());
        assertEquals(
            1L,
            db.queryForObject("select count(*) from information_schema.tables where table_name='gis_building_photo'", Long.class)
        );
    }
}

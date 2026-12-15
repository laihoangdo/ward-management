package com.policemanagement.com.web.rest;

import com.policemanagement.com.service.gis.BuildingPhotoService;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/**
 * Field photos of a saved building in the 3D field map. Image files live in the private attachment store and are read only
 * through these permission-checked endpoints.
 */
@RestController
@RequestMapping("/api/gis/field-buildings")
public class GisBuildingPhotoResource {

    private final BuildingPhotoService service;

    public GisBuildingPhotoResource(BuildingPhotoService service) {
        this.service = service;
    }

    @GetMapping("/facade-photos")
    public ResponseEntity<List<BuildingPhotoService.FacadeRef>> facades() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.facades());
    }

    @GetMapping("/{buildingId}/photos")
    public ResponseEntity<BuildingPhotoService.Listing> list(@PathVariable String buildingId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(buildingId));
    }

    @PostMapping("/{buildingId}/photos")
    @ResponseStatus(HttpStatus.CREATED)
    public BuildingPhotoService.Photo add(@PathVariable String buildingId, @RequestBody BuildingPhotoService.Upload upload) {
        return service.add(buildingId, upload);
    }

    @GetMapping("/{buildingId}/photos/{photoId}/content")
    public ResponseEntity<byte[]> content(
        @PathVariable String buildingId,
        @PathVariable UUID photoId,
        @RequestParam(defaultValue = BuildingPhotoService.FULL) String variant
    ) {
        var content = service.content(buildingId, photoId, variant);
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options", "nosniff")
            .contentType(MediaType.parseMediaType(content.mime()))
            .body(content.bytes());
    }

    @PatchMapping("/{buildingId}/photos/{photoId}")
    public BuildingPhotoService.Photo setFacade(
        @PathVariable String buildingId,
        @PathVariable UUID photoId,
        @RequestBody BuildingPhotoService.FacadeChange change
    ) {
        return service.setFacade(buildingId, photoId, change);
    }

    @PutMapping("/{buildingId}/photos/{photoId}/rectified")
    public BuildingPhotoService.Photo saveRectified(
        @PathVariable String buildingId,
        @PathVariable UUID photoId,
        @RequestBody BuildingPhotoService.Image image
    ) {
        return service.saveRectified(buildingId, photoId, image);
    }

    @DeleteMapping("/{buildingId}/photos/{photoId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String buildingId, @PathVariable UUID photoId) {
        service.delete(buildingId, photoId);
    }
}

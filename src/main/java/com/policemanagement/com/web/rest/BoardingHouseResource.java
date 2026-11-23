package com.policemanagement.com.web.rest;

import com.policemanagement.com.service.boarding.BoardingHouseService;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Boarding houses (nhà trọ / cơ sở lưu trú) of the hamlet named by {@code hamletId}: rooms and the tenancy log. */
@RestController
@RequestMapping("/api/boarding-houses")
public class BoardingHouseResource {

    private final BoardingHouseService service;

    public BoardingHouseResource(BoardingHouseService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> list(@RequestParam Map<String, String> filter) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.list(filter));
    }

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> summary() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.summary());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> detail(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.detail(id));
    }

    @PostMapping("/{id}/rooms")
    public Map<String, Object> addRoom(@PathVariable UUID id, @RequestBody Map<String, Object> data) {
        return service.addRoom(id, data);
    }

    @PutMapping("/{id}/rooms/{roomId}")
    public Map<String, Object> updateRoom(@PathVariable UUID id, @PathVariable UUID roomId, @RequestBody Map<String, Object> data) {
        return service.updateRoom(id, roomId, data);
    }

    @PostMapping("/{id}/rooms/{roomId}/tenants")
    public Map<String, Object> checkIn(@PathVariable UUID id, @PathVariable UUID roomId, @RequestBody Map<String, Object> data) {
        return service.checkIn(id, roomId, data);
    }

    @PutMapping("/{id}/tenants/{tenancyId}")
    public Map<String, Object> updateTenancy(@PathVariable UUID id, @PathVariable UUID tenancyId, @RequestBody Map<String, Object> data) {
        return service.updateTenancy(id, tenancyId, data);
    }

    @PostMapping("/{id}/tenants/{tenancyId}/move-out")
    public Map<String, Object> moveOut(@PathVariable UUID id, @PathVariable UUID tenancyId, @RequestBody Map<String, Object> data) {
        return service.moveOut(id, tenancyId, data);
    }

    @PostMapping("/{id}/tenants/{tenancyId}/move-room")
    public Map<String, Object> moveRoom(@PathVariable UUID id, @PathVariable UUID tenancyId, @RequestBody Map<String, Object> data) {
        return service.moveRoom(id, tenancyId, data);
    }
}

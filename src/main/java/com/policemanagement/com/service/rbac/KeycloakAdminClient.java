package com.policemanagement.com.service.rbac;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * Server-only administration client. Never returns administrative tokens to callers.
 *
 * <p>Every authenticated API request reads the caller's account (enabled flag) and role. Both are cached per account for
 * {@code rbac.keycloak.cache-seconds} (default 30) so a page that fires several requests does not cost two Keycloak calls
 * each. Any write sent through {@link #request} drops the account it targets, before and after the write (all accounts
 * when the path names none), so locking, role changes, logout and deletion made in this app apply on the next request.
 * Only changes made directly in the Keycloak console wait for the cache period.
 */
@Component
public class KeycloakAdminClient {

    private static final Pattern USER_PATH = Pattern.compile("^/users/([0-9a-fA-F-]{36})(?:/|$|\\?)");

    private final RestTemplate http;
    private final String issuer, client, secret;
    private String cachedToken;
    private long tokenExpiresAt;
    private final Cache<String, Map<String, Object>> users;
    private final Cache<String, String> roles;
    public static final Map<String, String> ROLES = Map.of(
        "officer",
        "ROLE_USER",
        "sub-admin",
        "ROLE_SUB_ADMIN",
        "admin",
        "ROLE_ADMIN",
        "superadmin",
        "ROLE_SUPERADMIN"
    );

    @Autowired
    public KeycloakAdminClient(
        @Value("${rbac.keycloak.issuer-uri:${spring.security.oauth2.client.provider.oidc.issuer-uri}}") String issuer,
        @Value("${rbac.keycloak.client-id:rbac-admin}") String client,
        @Value("${rbac.keycloak.client-secret:}") String secret,
        @Value("${rbac.keycloak.cache-seconds:30}") long cacheSeconds
    ) {
        this(issuer, client, secret, cacheSeconds, defaultHttp(), Ticker.systemTicker());
    }

    KeycloakAdminClient(String issuer, String client, String secret, long cacheSeconds, RestTemplate http, Ticker ticker) {
        this.issuer = issuer.replaceAll("/$", "");
        this.client = client;
        this.secret = secret;
        this.http = http;
        Duration ttl = Duration.ofSeconds(Math.max(0, cacheSeconds));
        this.users = Caffeine.newBuilder().expireAfterWrite(ttl).maximumSize(2000).ticker(ticker).build();
        this.roles = Caffeine.newBuilder().expireAfterWrite(ttl).maximumSize(2000).ticker(ticker).build();
    }

    private static RestTemplate defaultHttp() {
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(10000);
        return new RestTemplate(factory);
    }

    public <T> T request(HttpMethod method, String path, Object body, Class<T> type) {
        if (method == HttpMethod.GET) return send(method, path, body, type);
        // A write changes what Keycloak would answer for the account: never serve the old copy, even to a read that was
        // already in flight (Caffeine waits for a running load before it invalidates the key).
        evictFor(path);
        try {
            return send(method, path, body, type);
        } finally {
            evictFor(path);
        }
    }

    private void evictFor(String path) {
        Matcher m = USER_PATH.matcher(path);
        if (m.find()) {
            String id = m.group(1).toLowerCase(Locale.ROOT);
            users.invalidate(id);
            roles.invalidate(id);
        } else {
            users.invalidateAll();
            roles.invalidateAll();
        }
    }

    @SuppressWarnings("unchecked")
    private <T> T send(HttpMethod method, String path, Object body, Class<T> type) {
        if (secret.isBlank()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình kết nối quản trị Keycloak");
        try {
            var headers = new HttpHeaders();
            headers.setBearerAuth(accessToken());
            headers.setContentType(MediaType.APPLICATION_JSON);
            String admin = issuer.replace("/realms/", "/admin/realms/");
            return http.exchange(admin + path, method, new HttpEntity<>(body, headers), type).getBody();
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 409) throw new ResponseStatusException(HttpStatus.CONFLICT, "Tài khoản/email đã tồn tại");
            if (ex.getStatusCode().value() == 404) throw new ResponseStatusException(
                HttpStatus.NOT_FOUND,
                "Không tìm thấy tài khoản Keycloak"
            );
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Keycloak từ chối thao tác quản trị");
        } catch (org.springframework.web.client.ResourceAccessException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Không kết nối được Keycloak");
        }
    }

    private synchronized String accessToken() {
        if (cachedToken != null && System.currentTimeMillis() < tokenExpiresAt) return cachedToken;
        var form = new LinkedMultiValueMap<String, String>();
        form.add("grant_type", "client_credentials");
        form.add("client_id", client);
        form.add("client_secret", secret);
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        var token = http.postForObject(issuer + "/protocol/openid-connect/token", new HttpEntity<>(form, headers), Map.class);
        cachedToken = (String) token.get("access_token");
        tokenExpiresAt = System.currentTimeMillis() + Math.max(1, ((Number) token.get("expires_in")).longValue() - 30) * 1000;
        return cachedToken;
    }

    /** The account as Keycloak returns it (cached; each caller gets its own copy). */
    @SuppressWarnings("unchecked")
    public Map<String, Object> user(String id) {
        String key = UUID.fromString(id).toString();
        Map<String, Object> cached = users.get(key, k ->
            Collections.unmodifiableMap(
                new LinkedHashMap<String, Object>((Map<String, Object>) request(HttpMethod.GET, "/users/" + k, null, Map.class))
            )
        );
        return new LinkedHashMap<>(cached);
    }

    /** Drops the cached account and role, e.g. after a change made outside {@link #request}. */
    public void evict(String id) {
        String key = UUID.fromString(id).toString();
        users.invalidate(key);
        roles.invalidate(key);
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> users() {
        List<Map<String, Object>> result = new ArrayList<>();
        for (int first = 0; ; first += 100) {
            List<Map<String, Object>> page = request(HttpMethod.GET, "/users?first=" + first + "&max=100", null, List.class);
            result.addAll(page);
            if (page.size() < 100) return result;
        }
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> effectiveRoles(String id) {
        return request(HttpMethod.GET, "/users/" + UUID.fromString(id) + "/role-mappings/realm/composite", null, List.class);
    }

    /** Highest business role of the account (cached). */
    public String role(String id) {
        return roles.get(UUID.fromString(id).toString(), this::loadRole);
    }

    private String loadRole(String id) {
        var names = effectiveRoles(id)
            .stream()
            .map(r -> r.get("name"))
            .toList();
        for (String role : List.of("superadmin", "admin", "sub-admin", "officer")) if (names.contains(ROLES.get(role))) return role;
        return "none";
    }

    @SuppressWarnings("unchecked")
    public void setRole(String id, String role) {
        if (!ROLES.containsKey(role)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vai trò không hợp lệ");
        List<Map<String, Object>> direct = request(HttpMethod.GET, "/users/" + id + "/role-mappings/realm", null, List.class);
        var remove = direct
            .stream()
            .filter(r -> ROLES.containsValue(r.get("name")))
            .toList();
        if (!remove.isEmpty()) request(HttpMethod.DELETE, "/users/" + id + "/role-mappings/realm", remove, Void.class);
        List<Map<String, Object>> add = new ArrayList<>();
        for (String name : role.equals("superadmin")
            ? List.of("ROLE_USER", "ROLE_ADMIN", "ROLE_SUPERADMIN")
            : List.of("ROLE_USER", ROLES.get(role)).stream().distinct().toList()) {
            add.add(request(HttpMethod.GET, "/roles/" + name, null, Map.class));
        }
        request(HttpMethod.POST, "/users/" + id + "/role-mappings/realm", add, Void.class);
        // Group/composite grants must be removed explicitly; otherwise fail and keep the user disabled. Read the role
        // fresh from Keycloak, never from the cache.
        evict(id);
        if (!role.equals(role(id))) throw new ResponseStatusException(
            HttpStatus.CONFLICT,
            "Nhóm Keycloak còn cấp vai trò khác. Điều chỉnh Role mapping của nhóm rồi thử lại."
        );
    }

    public void enabled(String id, boolean enabled) {
        request(HttpMethod.PUT, "/users/" + id, Map.of("enabled", enabled), Void.class);
    }

    public void logout(String id) {
        request(HttpMethod.POST, "/users/" + id + "/logout", null, Void.class);
    }
}

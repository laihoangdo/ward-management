package com.policemanagement.com.service.rbac;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.github.benmanes.caffeine.cache.Ticker;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * Runs the cached admin client against a real local Keycloak (RUN_KEYCLOAK_LIVE_TESTS=true, settings from
 * .rbac/keycloak.properties). Creates one throw-away account and always deletes it.
 */
@EnabledIfEnvironmentVariable(named = "RUN_KEYCLOAK_LIVE_TESTS", matches = "true")
class KeycloakAdminClientLiveTest {

    private record Client(KeycloakAdminClient kc, AtomicInteger calls) {}

    private static Client client(long cacheSeconds) throws Exception {
        var props = new Properties();
        try (var in = Files.newInputStream(Path.of(".rbac/keycloak.properties"))) {
            props.load(in);
        }
        var calls = new AtomicInteger();
        var http = new RestTemplate();
        http.getInterceptors().add((request, body, execution) -> {
            if (request.getURI().getPath().contains("/admin/realms/")) calls.incrementAndGet();
            return execution.execute(request, body);
        });
        var kc = new KeycloakAdminClient(
            props.getProperty("rbac.keycloak.issuer-uri"),
            props.getProperty("rbac.keycloak.client-id", "rbac-admin"),
            props.getProperty("rbac.keycloak.client-secret"),
            cacheSeconds,
            http,
            Ticker.systemTicker()
        );
        return new Client(kc, calls);
    }

    @SuppressWarnings("unchecked")
    private static String create(KeycloakAdminClient kc, String username) {
        kc.request(HttpMethod.POST, "/users", Map.of("username", username, "enabled", true), Void.class);
        List<Map<String, Object>> found = kc.request(HttpMethod.GET, "/users?exact=true&username=" + username, null, List.class);
        return (String) found.getFirst().get("id");
    }

    /** What every authenticated API request reads: the account (enabled flag) and its role. */
    private static void apiRequest(KeycloakAdminClient kc, String id) {
        kc.user(id);
        kc.role(id);
    }

    @Test
    void cachedClientKeepsAccountRoleLockAndDeleteBehaviour() throws Exception {
        var c = client(30);
        var kc = c.kc();
        String username = "cache-probe-" + UUID.randomUUID().toString().substring(0, 8);
        String id = create(kc, username);
        try {
            kc.setRole(id, "officer");
            assertThat(kc.role(id)).isEqualTo("officer");
            assertThat(kc.user(id)).containsEntry("enabled", true);

            // Role change through the app: visible on the very next read.
            kc.setRole(id, "sub-admin");
            assertThat(kc.role(id)).isEqualTo("sub-admin");

            // Lock + forced logout through the app: visible on the very next read.
            kc.enabled(id, false);
            kc.logout(id);
            assertThat(kc.user(id)).containsEntry("enabled", false);

            kc.enabled(id, true);
            assertThat(kc.user(id)).containsEntry("enabled", true);
        } finally {
            kc.request(HttpMethod.DELETE, "/users/" + id, null, Void.class);
        }
        // Deleted: never served from the cache.
        assertThatThrownBy(() -> kc.user(id))
            .isInstanceOf(ResponseStatusException.class)
            .extracting(e -> ((ResponseStatusException) e).getStatusCode())
            .isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void cacheCutsKeycloakCallsForRepeatedApiRequests() throws Exception {
        var setup = client(0).kc();
        String username = "cache-probe-" + UUID.randomUUID().toString().substring(0, 8);
        String id = create(setup, username);
        try {
            setup.setRole(id, "officer");
            var without = client(0);
            var with = client(30);
            for (int i = 0; i < 20; i++) {
                apiRequest(without.kc(), id);
                apiRequest(with.kc(), id);
            }
            System.out.printf(
                "Keycloak admin calls for 20 API requests: without cache=%d, with cache=%d%n",
                without.calls().get(),
                with.calls().get()
            );
            assertThat(without.calls().get()).isEqualTo(40);
            assertThat(with.calls().get()).isEqualTo(2);
        } finally {
            setup.request(HttpMethod.DELETE, "/users/" + id, null, Void.class);
        }
    }
}

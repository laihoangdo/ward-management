package com.policemanagement.com.service.rbac;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.ExpectedCount.times;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

/** The per-account cache must save Keycloak calls without ever hiding a change made through this app. */
class KeycloakAdminClientTest {

    private static final String ISSUER = "http://kc.test/realms/jhipster";
    private static final String ADMIN = "http://kc.test/admin/realms/jhipster";
    private static final String A = "11111111-1111-1111-1111-111111111111";
    private static final String B = "22222222-2222-2222-2222-222222222222";

    private MockRestServiceServer server;
    private KeycloakAdminClient kc;
    private final AtomicLong nanos = new AtomicLong();

    @BeforeEach
    void setUp() {
        RestTemplate http = new RestTemplate();
        server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        Ticker ticker = nanos::get;
        kc = new KeycloakAdminClient(ISSUER, "rbac-admin", "secret", 30, http, ticker);
        server
            .expect(once(), requestTo(ISSUER + "/protocol/openid-connect/token"))
            .andRespond(withSuccess("{\"access_token\":\"t\",\"expires_in\":300}", MediaType.APPLICATION_JSON));
    }

    private void user(String id, boolean enabled, int calls) {
        server
            .expect(times(calls), requestTo(ADMIN + "/users/" + id))
            .andExpect(method(HttpMethod.GET))
            .andRespond(
                withSuccess(
                    "{\"id\":\"" + id + "\",\"username\":\"u-" + id.charAt(0) + "\",\"enabled\":" + enabled + "}",
                    MediaType.APPLICATION_JSON
                )
            );
    }

    private void roles(String id, String roleJson, int calls) {
        server
            .expect(times(calls), requestTo(ADMIN + "/users/" + id + "/role-mappings/realm/composite"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess(roleJson, MediaType.APPLICATION_JSON));
    }

    @Test
    void repeatedReadsOfTheSameAccountCostOneCallEach() {
        user(A, true, 1);
        roles(A, "[{\"name\":\"ROLE_USER\"}]", 1);
        for (int i = 0; i < 5; i++) {
            assertThat(kc.user(A)).containsEntry("enabled", true);
            assertThat(kc.role(A)).isEqualTo("officer");
        }
        server.verify();
    }

    @Test
    void accountsAreCachedSeparatelyAndIdsAreNormalised() {
        user(A, true, 1);
        user(B, false, 1);
        assertThat(kc.user(A)).containsEntry("enabled", true);
        assertThat(kc.user(B)).containsEntry("enabled", false);
        assertThat(kc.user(A.toUpperCase())).containsEntry("enabled", true);
        server.verify();
    }

    @Test
    void lockingThroughThisAppIsSeenOnTheNextRead() {
        user(A, true, 1);
        assertThat(kc.user(A)).containsEntry("enabled", true);
        server.verify();
        server.reset();
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A))
            .andExpect(method(HttpMethod.PUT))
            .andRespond(withSuccess());
        user(A, false, 1);
        kc.enabled(A, false);
        assertThat(kc.user(A)).containsEntry("enabled", false);
        server.verify();
    }

    @Test
    void roleChangeThroughThisAppIsSeenOnTheNextRead() {
        roles(A, "[{\"name\":\"ROLE_USER\"},{\"name\":\"ROLE_SUB_ADMIN\"}]", 1);
        assertThat(kc.role(A)).isEqualTo("sub-admin");
        server.verify();
        server.reset();
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/role-mappings/realm"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess("[{\"name\":\"ROLE_SUB_ADMIN\",\"id\":\"s\"}]", MediaType.APPLICATION_JSON));
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/role-mappings/realm"))
            .andExpect(method(HttpMethod.DELETE))
            .andRespond(withSuccess());
        server
            .expect(once(), requestTo(ADMIN + "/roles/ROLE_USER"))
            .andRespond(withSuccess("{\"name\":\"ROLE_USER\"}", MediaType.APPLICATION_JSON));
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/role-mappings/realm"))
            .andExpect(method(HttpMethod.POST))
            .andRespond(withSuccess());
        // setRole re-reads the role to confirm it (fresh, not from the cache); the later read is then served from cache.
        roles(A, "[{\"name\":\"ROLE_USER\"}]", 1);
        kc.setRole(A, "officer");
        assertThat(kc.role(A)).isEqualTo("officer");
        server.verify();
    }

    @Test
    void roleConfirmationAfterSetRoleIsNeverServedFromAStaleCache() {
        roles(A, "[{\"name\":\"ROLE_USER\"}]", 1);
        assertThat(kc.role(A)).isEqualTo("officer");
        server.verify();
        server.reset();
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/role-mappings/realm"))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        server
            .expect(once(), requestTo(ADMIN + "/roles/ROLE_USER"))
            .andRespond(withSuccess("{\"name\":\"ROLE_USER\"}", MediaType.APPLICATION_JSON));
        server
            .expect(once(), requestTo(ADMIN + "/roles/ROLE_ADMIN"))
            .andRespond(withSuccess("{\"name\":\"ROLE_ADMIN\"}", MediaType.APPLICATION_JSON));
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/role-mappings/realm"))
            .andExpect(method(HttpMethod.POST))
            .andRespond(withSuccess());
        // A group still grants only ROLE_USER: the confirmation must see that and refuse, exactly as before the cache.
        roles(A, "[{\"name\":\"ROLE_USER\"}]", 1);
        assertThatThrownBy(() -> kc.setRole(A, "admin"))
            .isInstanceOf(ResponseStatusException.class)
            .extracting(e -> ((ResponseStatusException) e).getStatusCode())
            .isEqualTo(HttpStatus.CONFLICT);
        server.verify();
    }

    @Test
    void deletedAccountIsNotServedFromTheCache() {
        user(A, true, 1);
        kc.user(A);
        server.verify();
        server.reset();
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A))
            .andExpect(method(HttpMethod.DELETE))
            .andRespond(withSuccess());
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A))
            .andExpect(method(HttpMethod.GET))
            .andRespond(withStatus(HttpStatus.NOT_FOUND));
        kc.request(HttpMethod.DELETE, "/users/" + A, null, Void.class);
        assertThatThrownBy(() -> kc.user(A))
            .isInstanceOf(ResponseStatusException.class)
            .extracting(e -> ((ResponseStatusException) e).getStatusCode())
            .isEqualTo(HttpStatus.NOT_FOUND);
        server.verify();
    }

    @Test
    void logoutAndProfileWritesDropOnlyThatAccount() {
        user(A, true, 2);
        user(B, true, 1);
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A + "/logout"))
            .andExpect(method(HttpMethod.POST))
            .andRespond(withSuccess());
        kc.user(A);
        kc.user(B);
        kc.logout(A);
        kc.user(A);
        kc.user(B);
        server.verify();
    }

    @Test
    void aWriteThatNamesNoAccountDropsEveryAccount() {
        user(A, true, 2);
        server
            .expect(once(), requestTo(ADMIN + "/users"))
            .andExpect(method(HttpMethod.POST))
            .andRespond(withSuccess());
        kc.user(A);
        kc.request(HttpMethod.POST, "/users", Map.of("username", "new"), Void.class);
        kc.user(A);
        server.verify();
    }

    @Test
    void changesMadeOutsideTheAppAreSeenAfterTheCachePeriod() {
        user(A, true, 1);
        assertThat(kc.user(A)).containsEntry("enabled", true);
        nanos.addAndGet(Duration.ofSeconds(29).toNanos());
        assertThat(kc.user(A)).containsEntry("enabled", true);
        server.verify();
        server.reset();
        user(A, false, 1);
        nanos.addAndGet(Duration.ofSeconds(2).toNanos());
        assertThat(kc.user(A)).containsEntry("enabled", false);
        server.verify();
    }

    @Test
    void aSlowReadInFlightDuringALockDoesNotLeaveTheOldAccountCached() throws Exception {
        var release = new java.util.concurrent.CountDownLatch(1);
        var loading = new java.util.concurrent.CountDownLatch(1);
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A))
            .andExpect(method(HttpMethod.GET))
            .andRespond(request -> {
                loading.countDown();
                try {
                    release.await(5, java.util.concurrent.TimeUnit.SECONDS);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
                return withSuccess("{\"id\":\"" + A + "\",\"enabled\":true}", MediaType.APPLICATION_JSON).createResponse(request);
            });
        server
            .expect(once(), requestTo(ADMIN + "/users/" + A))
            .andExpect(method(HttpMethod.PUT))
            .andRespond(withSuccess());
        user(A, false, 1);
        var reader = new Thread(() -> kc.user(A));
        reader.start();
        assertThat(loading.await(5, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
        // Let the slow read finish only after the lock has started waiting on it.
        new Thread(() -> {
            try {
                Thread.sleep(200);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            release.countDown();
        }).start();
        kc.enabled(A, false);
        reader.join(5000);
        assertThat(kc.user(A)).containsEntry("enabled", false);
        server.verify();
    }

    @Test
    void failuresAreNotCached() {
        server.expect(once(), requestTo(ADMIN + "/users/" + A)).andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        user(A, true, 1);
        assertThatThrownBy(() -> kc.user(A)).isInstanceOf(ResponseStatusException.class);
        assertThat(kc.user(A)).containsEntry("enabled", true);
        server.verify();
    }

    @Test
    void callersGetTheirOwnCopy() {
        user(A, true, 1);
        kc.user(A).put("enabled", false);
        assertThat(kc.user(A)).containsEntry("enabled", true);
        server.verify();
    }

    @Test
    void zeroSecondsTurnsTheCacheOff() {
        RestTemplate http = new RestTemplate();
        server = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
        kc = new KeycloakAdminClient(ISSUER, "rbac-admin", "secret", 0, http, nanos::get);
        server
            .expect(once(), requestTo(ISSUER + "/protocol/openid-connect/token"))
            .andRespond(withSuccess("{\"access_token\":\"t\",\"expires_in\":300}", MediaType.APPLICATION_JSON));
        user(A, true, 3);
        kc.user(A);
        kc.user(A);
        kc.user(A);
        server.verify();
    }
}

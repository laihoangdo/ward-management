package com.policemanagement.com.config;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import tech.jhipster.config.JHipsterProperties;

/** Runs the production filter chain without a database or a live identity provider. */
@SpringJUnitConfig(GisSecurityTest.Config.class)
@WebAppConfiguration
class GisSecurityTest {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @ParameterizedTest
    @ValueSource(strings = { "households", "residents", "document-records", "patrol-logs", "security-alerts", "area-zones" })
    void anonymousCannotReadOrWriteBusinessData(String resource) throws Exception {
        String path = "/api/" + resource;
        mvc.perform(get(path).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(csrf()).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(
            patch(path + "/1")
                .with(csrf())
                .accept(MediaType.APPLICATION_JSON)
        ).andExpect(status().isUnauthorized());
        mvc.perform(
            delete(path + "/1")
                .with(csrf())
                .accept(MediaType.APPLICATION_JSON)
        ).andExpect(status().isUnauthorized());
    }

    @Test
    void sessionWritesRequireCsrf() throws Exception {
        mvc.perform(post("/api/households").with(user("officer").roles("USER"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/households").with(user("officer").roles("USER")).with(csrf())).andExpect(status().isOk());
        mvc.perform(get("/api/households").with(user("officer").roles("USER"))).andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(
        strings = {
            "/content/data/badiem-houses.geojson",
            "/content/data/houses/index.json",
            "/content/assets/badiem_satellite/8/203/120.jpg",
            "/content/assets/badiem_map/18/1/1.png",
        }
    )
    void authenticatedReferenceMapReadsWorkButWritesAndAnonymousReadsRemainBlocked(String path) throws Exception {
        mvc.perform(get(path).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(user("officer").roles("USER"))).andExpect(status().isOk());
        mvc.perform(head(path).with(user("officer").roles("USER"))).andExpect(status().isOk());
        mvc.perform(post(path).with(user("officer").roles("USER")).with(csrf())).andExpect(status().isForbidden());
    }

    @Test
    void referenceMapAllowlistDoesNotExposeOtherContent() throws Exception {
        mvc.perform(get("/content/private.jpg").with(user("officer").roles("USER"))).andExpect(status().isForbidden());
    }

    @Test
    void inspectionPhotoEndpointsRequireAuthenticationAndCsrfForSessionWrites() throws Exception {
        String path = "/api/gis/households/1/inspection-photos";
        mvc.perform(get(path).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(csrf()).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(
            delete(path + "/1")
                .with(csrf())
                .accept(MediaType.APPLICATION_JSON)
        ).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(user("officer").roles("USER"))).andExpect(status().isForbidden());
        mvc.perform(delete(path + "/1").with(user("officer").roles("USER"))).andExpect(status().isForbidden());
    }

    @Test
    void buildingPhotoEndpointsRequireAuthenticationAndCsrfForSessionWrites() throws Exception {
        String path = "/api/gis/field-buildings/b1/photos";
        String photo = path + "/00000000-0000-0000-0000-000000000001";
        mvc.perform(get(path).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(get(photo + "/content")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/gis/field-buildings/facade-photos")).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(csrf()).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(patch(photo).with(csrf()).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(
            put(photo + "/rectified")
                .with(csrf())
                .accept(MediaType.APPLICATION_JSON)
        ).andExpect(status().isUnauthorized());
        mvc.perform(delete(photo).with(csrf()).accept(MediaType.APPLICATION_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(user("officer").roles("USER"))).andExpect(status().isForbidden());
        mvc.perform(patch(photo).with(user("officer").roles("USER"))).andExpect(status().isForbidden());
        mvc.perform(put(photo + "/rectified").with(user("officer").roles("USER"))).andExpect(status().isForbidden());
        mvc.perform(delete(photo).with(user("officer").roles("USER"))).andExpect(status().isForbidden());
    }

    @Test
    void anonymousCannotOpenTheSseEndpoint() throws Exception {
        mvc.perform(get("/api/rbac/events").accept(MediaType.TEXT_EVENT_STREAM)).andExpect(status().isUnauthorized());
    }

    @Test
    void authenticatedSseCanCompleteItsAsyncDispatch() throws Exception {
        var result = mvc
            .perform(
                get("/api/rbac/events")
                    .servletPath("/api/rbac/events")
                    .with(user("officer").roles("USER"))
                    .accept(MediaType.TEXT_EVENT_STREAM)
            )
            .andExpect(status().isOk())
            .andReturn();
        mvc.perform(asyncDispatch(result)).andExpect(status().isOk());
    }

    @Configuration
    @EnableWebSecurity
    @EnableWebMvc
    @Import(TestSecurityConfiguration.class)
    static class Config {

        @Bean
        org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository authorizedClientRepository() {
            return new org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository();
        }

        @Bean
        SecurityFilterChain filterChain(HttpSecurity http) {
            return new SecurityConfiguration(new JHipsterProperties()).filterChain(http);
        }

        @Bean
        ProbeController probeController() {
            return new ProbeController();
        }
    }

    @RestController
    static class ProbeController {

        @RequestMapping("/content/**")
        Map<String, String> referenceAsset() {
            return Map.of("status", "ok");
        }

        @org.springframework.web.bind.annotation.GetMapping(value = "/api/rbac/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
        org.springframework.web.servlet.mvc.method.annotation.SseEmitter events() throws java.io.IOException {
            var emitter = new org.springframework.web.servlet.mvc.method.annotation.SseEmitter();
            emitter.send(org.springframework.web.servlet.mvc.method.annotation.SseEmitter.event().name("ready").data("{}"));
            emitter.complete();
            return emitter;
        }

        @RequestMapping("/api/{resource}")
        Map<String, String> businessData() {
            return Map.of("status", "ok");
        }
    }
}

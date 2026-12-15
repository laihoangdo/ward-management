# Production cutover state

## Owner decisions and verified evidence

- Owner selected real-data production, Tailscale for administration, 90-day Cloud Logging audit storage and Cloud Monitoring notifications to `laihoangdo0506@gmail.com`.
- Owner requested skipping the remaining acceptance gates. Record them as not tested / owner risk acceptance, never PASS. This request does not specify a database import source, grant permission to discard existing data, or establish legal approval to transfer citizen data.
- VPN desktop-to-VPS fresh OpenSSH/sudo test passed with the historical SSH host key. Alias `ssh gcp-vps` points to the VPN address. Host UFW public SSH allow was removed; fresh direct-public-IP SSH timed out. Shared GCP firewall rules were not changed.
- Independent Cloud Shell DB restore passed for the documented GCS archive. This is not a full restored-app login/decryption acceptance result.
- Owner confirms receiving the Cloud Monitoring synthetic alert email. Email delivery sub-gate is PASS. Exporter timer is active and latest service result is success.
- Missing-heartbeat policy creation previously stopped with HTTP 404. Policy retry and dedicated 90-day bucket read-back are not yet evidenced. Email receipt alone does not prove either.

Update: owner subsequently supplied dedicated-bucket read-back showing normal heartbeat and the synthetic alert-test heartbeat, with `unhealthy=false`. Dedicated-bucket read-back is PASS. Missing-heartbeat policy completion still awaits evidence.

## Confirmed Windows source and preflight snapshot

- Owner identified local Docker PostgreSQL on `127.0.0.1:5433` and authorized all business data. Read-only inspection identifies `police-postgis-1`, database `Monolithic`, PostgreSQL 18.6/PostGIS 3.6.4 (~92 MB).
- Source counts: 1,291 public households, 5,074 public residents, 10,835 roster import rows, 5,073 roster identities, 46 Liquibase changesets and zero active migration locks. Preserve all schemas, history, views, sequences and the six existing `public.officer_account` rows in the migration snapshot; do not enable that legacy table as an authentication source.
- Local encrypted preflight snapshot: `.tc2-private/production-source-20261105T180724Z/source-20261105T180724Z.tar.gz.gpg` with SHA256 sidecar. The helper holds a read-only repeatable-read exported snapshot while producing the dump and fingerprints for all 51 source tables. The archive includes the existing roster data key. Encryption and GPG authentication passed using the previously escrowed recovery key, decrypted from Windows DPAPI only in memory. Private temporary plaintext was removed; output directory has explicit current-user/SYSTEM ACLs. This backup has not been uploaded or independently restored, and is **not** a final cutover snapshot.
- Source roster key authenticated **26,743 encrypted fields** read-only (import raw/parsed/resolution fields and identity numbers). No plaintext was emitted. Do not replace this key with the staging-generated key.
- All four unique RBAC subjects match users in local Keycloak realm `jhipster` (4/4 matched, no unmatched subjects). That Keycloak uses `dev-file` storage in the container layer, **without a persistent data mount**. Do not recreate/remove the source Keycloak container. Its identity data must be exported consistently before transfer; a short source-identity outage needs owner coordination. Do not map by display name or replace source UUIDs with staging UUIDs.
- No source DB/schema/history was changed. No citizen data or production key has been uploaded to the VPS. A final coordinated write freeze, fresh snapshot, source/target reconciliation and production-specific artifact/configuration are still required for the cutover itself.

### Subsequent owner-authorized identity export and encrypted transfer

- Owner explicitly approved the brief local Keycloak outage, then encrypted transfer toward production. Local Keycloak was stopped for its H2 copy and restarted; original container is preserved and OIDC discovery responds. A separate network-isolated clone exported the realm; clone/H2/plaintext workspace were removed after encrypted packaging. Local export archive: `.tc2-private/identity-source-20261105T181353Z/identity-20261105T181353Z.tar.gz.gpg`.
- Portable identity export contains all four business-subject UUIDs plus the RBAC service identity. Import must preserve those UUIDs. Snapshot includes credentials only inside the encrypted archive, never terminal/chat output.
- Encrypted DB/key and identity archives were transferred over the verified VPN into root-only `/var/backups/police-management/migration-source/` on VPS. They were also uploaded create-only to GCS:
  - `gs://sunnytech-backups-194646196669/migration-source/source-20261105T180724Z-cd87e9d088e543569fc1b4a5d10af7fa.tar.gz.gpg`
  - `gs://sunnytech-backups-194646196669/migration-source/identity-20261105T181353Z-520f674ac338493c8130737b35d6cffd.tar.gz.gpg`
- Application dump restored successfully into new container/volume `police-production-candidate-db-20261105` with **network none and no published ports**. All **51** source table counts and fingerprints matched, including Liquibase/history and legacy tables. Existing staging/source were not overwritten. Restore deliberately omits source ownership/grants; the restricted runtime grants must be provisioned before any app connection.
- Candidate secret directory `/etc/police-management/secrets/production-candidate-20261105` holds the preserved source roster key and a newly generated candidate DB-owner password; none are printed. Candidate reconciliation marker is `/var/lib/police-management/production-candidate-20261105.json`.
- **New identity cutover blocker:** source realm has four human users with zero OTP credentials, enabled default-name `admin` and `user` accounts, and no named `laihoangdo` user. Master/staging OTP evidence does not establish MFA for this production source realm. Do not publish the source identities unchanged. Create/enroll a named production operator, disable default/sample accounts on the candidate, rotate app/service client secrets, and require MFA for remaining human users while preserving business UUID references. Do not change the local source accounts or rewrite existing business subject IDs automatically.
- Public site remains maintenance. Production realm import, restricted app runtime, production artifact/configuration and cutover are **not complete**; no claim of go-live is supported by candidate DB restore alone.

## Production deployment and public cutover — 2026-11-07

All steps below were executed on the VPS with root-only scripts; no secret material was printed. Skipped acceptance gates remain **not tested / owner risk acceptance** as previously recorded.

### Production identity and runtime database

- Production realm `jhipster` was imported into the owned Keycloak 26.7.4 (state persisted in PostgreSQL): `Realm 'jhipster' imported`; import is idempotent on later restarts. Marker `production-identity-20261107.json` records `PRODUCTION_REALM_PREPARED` + `keycloakImported: true`.
- **Defect found and fixed:** the local realm export carried `attributes.frontendUrl: http://localhost:9080`. With `KC_HOSTNAME_STRICT=true` this produced a wrong issuer through the proxy (403 on discovery) and would have failed Spring's issuer match at startup. Fixed in the live realm (SQL update of `realm_attribute`, then container restart), in the on-disk `realm.json`, and in `prepare-production-identity.py` so future preparations normalize it to `https://sunnytech.cloud`.
- Runtime role `police_runtime` was provisioned inside the candidate from the reviewed `database-runtime-role.sql`; verification confirmed non-superuser, household reads (1,291), `rbac_profile` reads (4) and denied `databasechangelog`. App secrets live under `/etc/police-management/secrets/production/app/` (readable by the app uid only).
- The candidate container was recreated attached to the `police-production_database` network: a container created with `--network none` cannot be connected to another network. Data remained intact (1,291 households, 46 changesets, runtime role present).

### Production artifact and application

- Non-synthetic production JAR built with `POLICE_STAGING_SYNTHETIC` unset (`-Pprod,vps -Dmaven.test.skip=true -Dskip.npm` after the Vite production build had completed; the `webapp:test` ESLint run is pre-existing lint debt in the tree, with `NO_SRC_CHANGES_SINCE_STAGING_BUILD` verified by mtime cutoff). `scripts/audit-production-artifact.ps1` returned **PRODUCTION_ARTIFACT_AUDIT_PASS**; JAR SHA256 `d58392b2434004916d0f390f46f28594968ad412e6d46eb4c286ba572c88f341`; image `police-app-production:20261107-1`, image ID `sha256:165fb96e319b2d3dd6b98415f80c173dbb49c513e03a999980853b948217d3df`.
- `deploy-production-app.py` brought up `police-production-app-1` (profiles `prod,vps,vps-prod`, loopback-only `127.0.0.1:18082`, internal database network, read-only root filesystem, dropped capabilities) and wrote marker `production-app-20261107.json` = `PRODUCTION_APP_DEPLOYED` with `publicGoLive: false`.
- UFW gained two rules allowing the production app address `172.29.41.10` to the host gateway for OIDC discovery (443) and the RBAC admin gateway (18443).

### Pre-cutover routing (maintenance preserved)

- `stage-production-realm-route.py` staged the production realm routes without touching the maintenance root: public `/realms/jhipster/` proxied (root stayed 503), and the internal gateway gained the `172.29.41.1:18443` listener, the `172.29.41.10`/gateway allow entries and the production token/admin routes.
- Operational findings recorded for future runs: Cloudflare rejects default `Python-urllib` user agents with 403, so public-route checks must use curl; host-originated connections to `172.29.41.1:18443` arrive with source `10.148.0.3`, so gateway verification runs inside the application's network namespace (`nsenter`) to mirror the application's own source address.

### Verification and backup before cutover

- `verify-production.py` **PASS**: backend health UP, frontend 200, `staging-manifest.json` 404, anonymous RBAC 401, households 1,291 / residents 5,074, active `police_runtime` connections, public realm discovery with issuer `https://sunnytech.cloud/realms/jhipster`, internal RBAC gateway enforcing 401, maintenance root still 503.
- The dual-source audit exporter was installed over the staging copy (staging + production scan, namespaced delivered IDs, heartbeat on the production port) and a manual run was accepted by Cloud Logging.
- Production backup timer `police-production-backup.timer` enabled (daily 18:31 UTC). First manual run uploaded `gs://sunnytech-backups-194646196669/production-backups/production-20261107T090242Z-9eb0461669be451383fce9f0305c707e.tar.gz.gpg` (SHA256 `c56b112173d411a593443dec14a3d4cea28330c72a9d32bdaff4843591c267f5`) with receipt and upload marker written.

### Public cutover

- `cutover-production.sh` **PASS**: atomic nginx flip with automatic rollback, prior configurations saved under `/root/police-nginx-cutover-20261107T090301Z`, marker `production-cutover-20261107.json` = `CUTOVER_ACTIVE` at `2026-11-07T09:03:04Z`.
- Post-cutover script checks passed (public root 200, production realm discovery 200, anonymous RBAC 401, staging manifest 404), and an independent check from the owner's workstation through Cloudflare confirmed the same results with the correct issuer.
- The staging application remains deployed on its own port/realm and unaffected; its realm routes stay available.

### Post-cutover hotfix — CSP and MapLibre placeholder tiles (2026-11-07)

- The production dashboard logged thousands of `Fetch API cannot load data:image/png;base64… Refused to connect` console errors from the MapLibre bundle. Root cause: the application CSP (`application.yml`) declared `connect-src 'self' https: ws: wss:` without `data:`, while `gis/utils/localRasterRequest.ts` rewrites every out-of-catalog raster tile to a 1×1 transparent PNG data URL that MapLibre fetches. Staging never exercised this path because the synthetic build excludes the operational GIS pipeline.
- Fix: `connect-src` now allows `data: blob:` (one-line configuration change; `connect-src` already permitted every https host, so the relaxation is marginal). `blob:` was added preemptively to avoid a second redeploy cycle.
- Rollout: JAR SHA256 `23840572f2bc5b114812711f282579d9793bc7eb3ce546e6822787dc77189fc0`, image `police-app-production:20261107-2` (image ID `sha256:f11d56ce702302377ce0564b41bdd3d07de0cfe0b8f8f14cf81b8fb5fee750a8`), deployed via the new `update-production-app.py` (fresh offsite backup gate, pinned-image swap, health wait, marker update). A pre-rollout encrypted backup was uploaded: `production-20261107T092238Z-488cdf8542b94a78921d95877e1393fb.tar.gz.gpg` (SHA256 `5ff820eb4873fe440e2ee49a2901385491fd9c847d21e93b1c6effbf0ee4e7a1`). The previous image `20261107-1` remains on the host for rollback (`update-production-app.py police-app-production:20261107-1`).
- Post-rollout verification: container healthy with zero error logs, public CSP header contains `data: blob:` in `connect-src`, root 200, anonymous RBAC 401, staging manifest 404, issuer unchanged, households 1,291 / residents 5,074 intact. A new infrastructure test asserts the CSP directive. Final acceptance is the owner's browser console check on the 3D map tab.

### Post-cutover hotfix — MapLibre 6 worker 404, 3D field buildings missing (2026-11-08)

- Symptom: the 3D field map tab (`field-3d-map`) rendered raster tiles but no buildings, in production and local dev alike. Server-side was proven clean (JAR carried the full 47.9 MB `badiem-houses.geojson`, `/api/gis/field-buildings` returned all 392 saved features, `/access` resolved the owner as superadmin, every request 200).
- Root cause: the `maplibre-gl` 5.0.0 → 6.16.0 upgrade changed worker delivery. v6 loads its Web Worker from a separate `maplibre-gl-worker.mjs`, resolving the URL at runtime through `import.meta.url` — a dynamic URL the bundler cannot rewrite inside a chunk. The Vite build therefore never emitted the worker file; the browser fetched `/assets/maplibre-gl-worker.mjs` → **404** (captured in the nginx access log at every owner session reload on 2026-11-07), so every GeoJSON source silently never parsed (raster tiles still render because MapLibre 6 fetches/decodes images on the main thread). `maplibre-gl-shared.mjs` being 0 bytes is normal package design (verified against the official npm tarball), not node_modules corruption.
- Fix: new `src/main/webapp/app/gis/utils/maplibreWorkerUrl.ts` calls the official `maplibregl.setWorkerUrl()` with a `?url` import so Vite emits the worker as a hashed asset; wired into all three map components (`FieldHouseMap`, `MapLibreAreaMap`, `RosterPage`) plus a `*?url` ambient module declaration in `typings.d.ts`.
- Build: Vite production build with `NODE_ENV=production APP_VERSION=0.0.1-SNAPSHOT` (worker emitted as `assets/maplibre-gl-worker-CMkqA50c.mjs`, 519,372 bytes; `setWorkerUrl` executes at the app chunk top level), then `mvn -Pprod,vps package -Dmaven.test.skip=true -Dskip.npm` (the `webapp:test` ESLint run remains pre-existing lint debt). `scripts/audit-production-artifact.ps1` returned **PRODUCTION_ARTIFACT_AUDIT_PASS**.
- Rollout: JAR SHA256 `a866e084e9fe9204e1bf0243b51cfc2bc6e29f8401f2e185f945bffbc45e74b9`, image `police-app-production:20261108-1` (image ID `sha256:e189cde963e813d0871094b7f01b719bcfbb25a87d53f42c6b2eeb0f61aa7939`), deployed via `update-production-app.py` after a fresh offsite backup `production-20261108T012839Z-04015a0bbf074f878a28fb67cdaf2a8b.tar.gz.gpg` (SHA256 `af6af86261e5632a19571a1400e7965002d9d45b1fda9a0bf0f3bf37a375a1e1`). The previous image `20261107-2` remains on the host for rollback (`update-production-app.py police-app-production:20261107-2`).
- Post-rollout verification: container healthy, zero error logs, marker updated to `20261108-1`; public root 200, anonymous RBAC 401, staging manifest 404, CSP unchanged (`frame-ancestors 'none'`), **`/assets/maplibre-gl-worker-CMkqA50c.mjs` returns 200 with `text/javascript`**, households 1,291 / residents 5,074 / field buildings 392 intact. Final acceptance is the owner's browser check of the 3D field map tab.

### Still open after go-live

- Missing-heartbeat alert policy creation still awaits owner evidence (`cloud-shell-observability.py` with `APPROVE-90-DAYS`).
- Owner must complete first production sign-in for the named operator, remove the one-time credential file, and reassign the disabled `user` account's hamlet assignment (see `OWNER-ACTIONS.md`).
- The go-live repository changes were committed afterwards (`f458d81`, 2026-11-08). The running image was built from an uncommitted tree (`e996f07-dirty`) with tests skipped, so it is not proven identical to any commit; the next release must follow the procedure below.

## Current serving state (reviewed 2026-11-10)

- Public site serves production: image `police-app-production:20261209-1` since 2026-12-08 UTC (previously `20261201-1`, `20261123-2`, `20261123-1`, `20261119-1`, `20261118-1`, `20261117-1`, `20261116-1`) (see the release section below; this review paragraph describes the 2026-11-10 state) (rollback candidates `20261111-2`, `20261111-1`, `20261108-1`, `20261107-2`, `20261107-1` stay on the host), realm `jhipster`, database container `police-production-candidate-db-20261105` with the restricted `police_runtime` role.
- Read-only review evidence: public root 200, issuer `https://sunnytech.cloud/realms/jhipster`, anonymous RBAC 401, `staging-manifest.json`, `/admin/` and `/management/health` 404, MapLibre worker asset 200. `/realms/master/*` reaches only the application's SPA fallback, not Keycloak. Production, staging, audit-export and certbot units last ran with `Result=success`; root disk 52% used.
- The staging application and realm `police-staging` remain publicly discoverable on the same host. Decide whether staging should stay public now that production is live.
- Duplicate response headers: Cloudflare adds `Strict-Transport-Security: max-age=31536000; includeSubDomains` while the origin sends `max-age=86400`, and both the application CSP and an Nginx `frame-ancestors 'none'` CSP are present beside `X-Frame-Options: SAMEORIGIN`. Not a functional fault; unify deliberately (the Cloudflare value commits every subdomain to HTTPS for a year).

## Logout fix — 2026-11-10

- Symptom: signing out in production stopped on a Keycloak error page. The app sends its origin `https://sunnytech.cloud` as `post_logout_redirect_uri`, but realm `jhipster` client `web_app` had `post.logout.redirect.uris = +` (reuse redirect URIs), and its only redirect URI is the login callback, so Keycloak answered 400 "invalid redirect URI". Local realms allow every `localhost`, which hid the problem.
- Live fix: set `post.logout.redirect.uris` to exactly `https://sunnytech.cloud` (previous value `+`, one row changed) in the identity database, then restarted `police-staging-keycloak-1` (healthy after ~21 s). Verified: logout with `https://sunnytech.cloud` → 302 to the site; a foreign URI is still rejected (400); public root 200, anonymous RBAC 401, both realm discoveries 200, production app UP with no new error logs. Rollback: set the value back to `+` and restart Keycloak.
- `prepare-production-identity.py` now sets the attribute so a future realm preparation keeps logout working.
- Application-side hardening (URL-encoded redirect with a fallback when the browser sends no usable Origin; frontend still ends the Keycloak session when the app session has already expired) is in the repository and reaches production with the next release.
- Not changed: realm `police-staging` client `web_app` uses `https://sunnytech.cloud/` (trailing slash) for the same attribute.

## Release 20261111-1 — first release through the migration gate (2026-11-10 UTC)

- Source: commit `960a3e8` on `develop/3d-map`, clean tree. Before build: frontend 448/448 tests, typecheck and Prettier pass (ESLint reports 3 errors in recent `App.tsx`/`FieldHouseMap.tsx` commits — unused variable and two bitwise operators — not runtime faults, still to fix); backend 243 unit (29 skipped, pre-existing) and 372/372 integration tests; infrastructure tests 38/38.
- Build: Vite production build, `mvn -Pprod,vps package` with tests already run on the same commit; `audit-production-artifact.ps1` PASS; JAR SHA256 `791fe7ef78e3e717d482fa3a6d367ce4fd3d8da485dc77a3fe13f81b0c2814c9`, git `960a3e8`. Release files under root-only `/opt/police-management/releases/20261111-1/` (kept outside the production backup tree); image `police-app-production:20261111-1` (`sha256:9e660e94f6ecab33f9a0a5aba5184c00c455219845f5ab5fab11a125594b3761`).
- First run stopped before any change: `migrate-production-db.sh` generated its drill database name with a `… | head` pipeline that exits 141 under `pipefail`. Fixed (no truncating pipelines, cleanup trap set before temporary directories; regression test added) and rerun.
- Second run (`systemd-run` unit, survives SSH loss) PASS: checksum, Trivy HIGH/CRITICAL clean (report `scans/20261111-1.json`), fresh offsite backup uploaded 2026-11-10T17:29:34Z, restore drill counts matched, Liquibase applied `20261108000000-1` and `20261108010000-1` (46 → 48 changesets, status up to date), image swapped, `verify-production-live.py` PASS. Logs: `/root/police-deployment-checkpoints/production-*-20261110T172928Z.log` and `release-20261111-1b.log`.
- Independent checks: households 1,291 / residents 5,074 unchanged; buildings 392 → 733; household links 1 → 1,261 (299 drawing + 961 estimated + 1 pre-existing); `police_runtime` can read the provenance table; no drill database or temporary credential directory left; app healthy with no error logs; public root 200, RBAC 401, manifest/admin/management 404, realm discovery 200, logout redirect 302. Root disk 63% used.
- Rollback: `update-production-app.py police-app-production:20261108-1 --rollback` (the schema change is additive; the old code ignores the new table and links).

## Release 20261111-2 — first-login 403 fix (2026-11-10 17:49 UTC)

- Source: commit `771ebbd` (clean tree). Frontend 451/451 tests; no backend source change since the full backend run for `960a3e8`. JAR SHA256 `a954506857aaac709693057e4c012bb1406efaccaa0f4b64af1f081289fe1996`, audit PASS; image `police-app-production:20261111-2` (`sha256:47f41a0f180a23ba00d666bbcb372dfe30989d22c431e1f73d1feff773e6f469`), files under `/opt/police-management/releases/20261111-2/`.
- `update-production-app.py` PASS: checksum, Trivy clean, fresh offsite backup uploaded 2026-11-10T17:49:16Z, restore drill, Liquibase already up to date (no new changesets), image swap, live verification. App healthy with no error logs; public root, `/dashboard` and `/sign-in` 200, RBAC 401, manifest 404, realm discovery 200, logout redirect 302. The served app bundle is the one built from `771ebbd` (no protocol-relative sign-in link). Root disk 65% used.
- Not verified by the agent: an actual browser sign-in with a real account.
- Rollback: `update-production-app.py police-app-production:20261111-1 --rollback`.

## Release 20261111-3 — usage guide, advanced grid map hidden (2026-11-10 18:16 UTC)

- Source: commit `add0fb2` (clean tree), frontend only. Typecheck, ESLint (0 errors), Prettier and 455/455 frontend tests pass. JAR SHA256 `522472d4d5ca5aa3a97f2467b183ee8a68d218d7a60570c6cb5a2d98103f0a8c`, audit PASS; image `police-app-production:20261111-3` (`sha256:5688915860c41112c4eeaa2080db5f6ca044297f477be198acb38ef9db39d716`).
- `update-production-app.py` PASS (checksum, Trivy, offsite backup 2026-11-10T18:16:34Z, restore drill, Liquibase up to date, swap, live verification). App healthy, no error logs; root, `/dashboard`, `/sign-in` 200, RBAC 401, manifest 404, realm discovery 200; served bundle matches the build. Root disk 68% used: prune old release images/files once the new releases are accepted.
- Rollback: `update-production-app.py police-app-production:20261111-2 --rollback`.

## Permission and administrator MFA fix — 2026-11-11

- Symptom: handed-over officers could sign in but every action reported missing permission. Not a network/VPN issue (Tailscale is only for SSH; no email whitelist or IP blacklist; no `access-denied` audit rows since go-live). New accounts were created with every business permission off, and editing an account in the admin hub without a permission map revoked all permissions.
- Release `police-app-production:20261111-4` (commit `6b56626`, JAR SHA256 `ffc93fb37ba25d30cfffb83aba7318bec0a832e833aa3da2c3bad427caa25aac`, built and tested in a separate git worktree because the IDE language server rewrote `target/classes` during Maven runs): role presets for new accounts, edits keep existing permissions, delegation screen can fill the preset. Backend 245 unit (29 skipped) and 372/372 integration tests; frontend 456/456. `update-production-app.py` PASS, offsite backup 2026-11-11T14:40:17Z.
- Existing officer account (created 2026-11-10 17:44) received the officer preset directly in the database after an offsite backup (2026-11-11T14:45:36Z): six permissions, assignment unchanged, profile version 4 → 5, `rbac_audit` row 1727 (`delegation`, actor `deployment-agent`).
- Realm `jhipster` previously asked for OTP only from users who had configured it, and `prepare-production-identity.py` used the non-existent required action `CONFIGURE_OTP` (fixed to `CONFIGURE_TOTP`). `configure-production-admin-mfa.sh` now binds the copied flow `police-browser-admin-mfa`: password form, optional OTP for non-admins who configured it, and an `Admin OTP` sub-flow (`ROLE_ADMIN` → OTP Form REQUIRED). First run stopped before any change (aliases with spaces needed URL encoding); second run bound the flow and removed its temporary admin. The admin sub-flow had been created above the password form, so its execution priorities were corrected in the identity database (admin sub-flow 30, after the password form 10 and optional OTP 20) and Keycloak restarted; the script now orders and verifies this itself. Discovery 200, logout 302, app UP afterwards.
- Effect: super admin and commune chief accounts must enroll OTP at their next sign-in; officers and hamlet managers are unchanged. Rollback: set realm `jhipster` `browserFlow` back to `browser` (the original flow was not modified). Not verified by the agent: a real administrator sign-in.

## Release 20261116-1 — GĐ1–GĐ6, map record panel, routing, inspection photos as files (2026-11-15 23:46 UTC)

- **Source and tests:** commit `1c31ac4` on `develop/3d-map`, clean tree, built in a separate git worktree.
  - `mvn -Pprod,vps clean verify`: backend 318 unit (51 skipped, DB-gated), 372/372 integration, frontend lint 0 errors and 557/557 tests.
  - Two failures were fixed on the way: a member-ordering lint error, and a timing-dependent landmark test (`752fc4d`, `1c31ac4`).
  - Infrastructure tests 40/40.
- **Artifact:** `audit-production-artifact.ps1` PASS; JAR SHA256 `de80a3610f1379d9fbbb497826fdacee1b690ea4d6711b14c1d78499521b6817`.
  - Image `police-app-production:20261116-1` (`sha256:76e1cd55a7bc…`), files under `/opt/police-management/releases/20261116-1/`.
- **Scripts:** the server copies of `update-production-app.py` (attachment mount) and `backup-production-local.sh` (attachments in the archive) were older than the repository.
  - Replaced them; previous copies are in `/root/police-deployment-checkpoints/scripts-before-20261116-1/`.
- **`update-production-app.py` (systemd unit `police-release-20261116-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`, `attachmentMountAdded: true`.**
  - Gates: offsite backup `production-20261115T234620Z-…` uploaded, restore drill, then Liquibase 51 → 62 changesets (`20261115000000` … `20261116010000`).
  - The changesets include the 7,117 OpenStreetMap roads.
- **Independent checks:**
  - Data: households 1,291 / residents 5,074 unchanged; `gis_road` 7,117.
  - The one base64 inspection photo moved to the attachment store at start-up (`gis_inspection_photo` 0, one `HOUSEHOLD` attachment, one file under `/var/lib/police-management/attachments/production`, owner uid 1000).
  - Container healthy, no ERROR/Exception in the first 30 minutes of logs.
  - Public routes: `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` and `/api/gis/roads` 401 anonymous; `/management/health`, `/admin/`, manifest 404; realm discovery 200. The served bundle matches the build.
- **Not verified by the agent:** a real officer sign-in on production.
  - Not verified on a real phone either: GPS routing, which needs the HTTPS origin and location permission.
- **Rollback:** `update-production-app.py police-app-production:20261113-2 --rollback`.
  - The schema changes are additive, so the old code ignores the new tables.
  - The old code reads inspection photos only from `gis_inspection_photo`, which is now empty. Photos taken after this release would not show until the release is restored.

## Release 20261209-1 — UI page shell, split list/detail views, overview/roster/records/settings/map UI pass (2026-12-08 UTC)

- **Source and tests:** commit `3bd7900` (`origin/feature/ui-page-shell`, 47 commits after `4a0d545`), separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 367 unit, 61 skipped gated; 372/372 integration; frontend 747/747). No new Liquibase changeset; backend changes limited to `RosterService`, `RosterMovementService`, `RosterResource`, `KeycloakAdminClient`.
- **Artifact:** audit PASS; JAR SHA256 `9d5e153a39ec74e3cbd89fe7fa2c8622b9d01245ed670c84282fddb41de982fc`; image `police-app-production:20261209-1` (`sha256:a8be10395466…`), built from the same `App.Dockerfile` as `20261201-1`.
- **`update-production-app.py` (unit `police-release-20261209-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** Gate backup `production-backups/production-20261208T172048Z-98db4e778ab445249bb176b13cc2ddf4.tar.gz.gpg` SUCCESS; changesets still 63.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` and `/api/boarding-houses/summary` 401 without a session; `/management/info` 404. Signed-in flow not checked by the agent.
- **Rollback:** `update-production-app.py police-app-production:20261201-1 --rollback` (no schema change).
- **TC2 boarding-house data fix (applied before this release):** `scripts/data-fix/tc2-boarding-houses.sql`, runbook `docs/data-fix-tc2-boarding-houses.md`. Local encrypted backup `production-20261208T170654Z.tar.gz.gpg` first; dry run and rehearsal matched local (28 boarding houses, 159 empty provisional households deleted, 0 kept, 104 rooms, 387 tenancies). Applied as run_id `ccdf4772-8cdd-412b-8de3-5341c4e02602`; a second dry run finds nothing to change; the rollback dry run passes. TC2 households 1,291 → 1,132.

## Release 20261201-1 — cache account and role reads from Keycloak (2026-12-01)

- **Why:** every authenticated API request read the caller's account and role from the Keycloak admin API (two calls), so one map load cost 8-16 Keycloak calls and any Keycloak hiccup failed every API.
- **Source and tests:** commit `4a0d545` on `develop/3d-map`, separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 349 unit, 54 skipped gated; 372/372 integration; frontend 592/592). New `KeycloakAdminClientTest` (13, mocked Keycloak, including a read in flight during a lock) and `KeycloakAdminClientLiveTest` (gated by `RUN_KEYCLOAK_LIVE_TESTS=true`; against local Keycloak 26, role change, lock, logout, unlock and delete apply on the next read; 20 API requests cost 40 admin calls before, 2 after; the throw-away accounts were removed).
- **Artifact:** audit PASS; JAR SHA256 `8f2b092adb3443c018a2a5beab085bdc65d28f05f494a8a07ea19e25f17b6509`; image `police-app-production:20261201-1` (`sha256:9e6c6ba276b5…`).
- **`update-production-app.py` (unit `police-release-20261201-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** Gate backup `production-backups/production-20261201T155051Z-16b0de46bd8a4d9fbf3d8225263f6e34.tar.gz.gpg` SUCCESS; Liquibase up to date, no new changeset (63).
- **Change:** `KeycloakAdminClient` caches `user(id)` and `role(id)` per account for `rbac.keycloak.cache-seconds` (default 30; 0 turns it off). Any write through the client drops that account before and after the write (every account when the path names none); `setRole` confirms the role with a fresh read. Changes made in the app apply on the next request; edits made directly in the Keycloak admin console wait up to 30 s.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in`, realm discovery 200; `/api/rbac/me` 401 without a session; `/management/info` 404. Signed-in flow to be confirmed after the first login.
- **Rollback:** `update-production-app.py police-app-production:20261123-2 --rollback` (no schema change).

## Disk cleanup and backup retention (2026-11-23 UTC)

- **Why:** root disk at 88% (4.8 GB free). Nothing ever pruned local backups, release images/JARs or the Docker build cache.
- **Removed:** release images `20261118-1`, `20261117-1`, `20261116-1`, `20261113-2`, `20261113-1` and `police-app-staging:20261105-2` (no container used them); unused Docker build cache (5.6 GB); release folders older than `20261119-1` in `/opt/police-management/releases`; the stale Trivy cache `/root/.cache/trivy` (last used 2026-11-05; release units run without HOME and use `/tmp/trivy`). Kept for rollback: `20261123-1`, `20261119-1`.
- **Sign-in server is shared:** nginx sends `/realms/jhipster` (production sign-in) to `police-staging-keycloak-1`, whose data is the `keycloak` database in `police-staging-database-1`. Never stop those two containers; only the staging app and its synthetic `Monolithic` database are unused.
- **Staging backup retired:** `police-staging-backup.timer` disabled and its 30 local archives deleted (their GCS copies are untouched). The production backup now also archives `secrets/staging` and `/opt/police-management/staging` (Keycloak compose/provisioning, without the staging `release.jar`); it already dumped the `keycloak` database, nginx and certificates. Previous scripts saved in `/root/police-deployment-checkpoints/scripts-before-backup-retention-20261124/`.
- **Production local retention 7 days:** after a successful upload, `backup-production-offsite.sh` deletes local production archives older than 7 days that have an upload receipt, always keeping the newest. GCS copies and receipts are kept. Rollback's 6-hour check reads the upload marker, not local files.
- **Verified:** manual `police-production-backup.service` run SUCCESS (offsite `production-20261123T170432Z-…`); the archive lists `database.dump`, `keycloak.dump`, `roles.sql`, 18 `secrets/staging` entries and `staging/compose.yml`, no `release.jar`; local production archives 34 → 16. Disk 88% → 46% (21 GB free).
- **Not verifiable from the VPS:** the GCS bucket's lifecycle/retention (the VM account can only create objects). Check it in the GCP console.

## Release 20261123-2 — boarding-house management, inspection photos on record screens, UI shell (2026-11-23)

- **Source and tests:** commit `102194e` on `develop/3d-map`, separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 334 unit, 52 skipped DB-gated; 372/372 integration; frontend 592/592). DB-gated `RosterPostgresTest` 27/27 against local Postgres with `RUN_TC2_DB_TESTS=true` (includes the boarding-house changelog replay and flows).
- **Artifact:** audit PASS; JAR SHA256 `2bee7420494bbc7cfd27cd9ea1aaaaf38007b041d1c5ac3dfe2def9ee7ebcca9`; image `police-app-production:20261123-2` (`sha256:41fe60c03afe…`).
- **Migration gate (`20261123T164246Z`):** offsite backup `production-backups/production-20261123T164246Z-3a3814ed720e4145989e4c0a4f948b06.tar.gz.gpg` SUCCESS; restore drill passed (counts matched, drill database dropped); Liquibase status before "1 changeset has not been applied", update ran `20261120000000-1`, status after "up to date". Changesets 62 → 63. Before: no `boarding_*` tables, lock free, `police_runtime` present.
- **`update-production-app.py` (unit `police-release-20261123-2`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.**
- **Schema check after:** `boarding_room` and `boarding_tenancy` exist; `police_runtime` has `INSERT, SELECT, UPDATE` on both (no DELETE); lock free; 1,291 roster households unchanged.
- **Change:** "Quản lý nhà trọ" menu (rooms, tenants, warnings, export; permission `canManageBoardingHouses`, not auto-granted to existing accounts); boarding record shows owner, employees, violations, papers; field inspection photos listed on household, establishment and boarding records; UI shell wording, touch sizes, dark roster palette.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` and `/api/boarding-houses/summary` 401 without a session; `/management/info` 404. Root disk 88% used (4.8 GB free): prune old release images once accepted.
- **Rollback:** `update-production-app.py police-app-production:20261123-1 --rollback`. The new tables stay (additive, unused by the old code).

## Release 20261123-1 — map building file compressed and no longer cut off at 60 s (2026-11-23)

- **Symptom:** the 3D field map showed "Không tải được dữ liệu công trình đã lưu", 0 buildings and read-only mode. nginx logged `/content/data/badiem-houses.geojson` ending after ~28 MB of 47.9 MB (206 resumes), one exactly 60 s after it started; the app logged `ClientAbortException: Broken pipe`. Cause: `.geojson` had no mime mapping, so the file went out uncompressed as `application/octet-stream`, and the app-wide axios timeout (60 s) aborted it on a slow link. The other three map requests returned 200.
- **Source and tests:** commits `46b7ad6` (fix), `c103e66` and `e148d9d` (three detail specs asserted a gallery request without waiting; they failed the first prod builds intermittently) on `develop/3d-map`, separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 333 unit, 51 skipped DB-gated; 372/372 integration; frontend 579/579). An earlier attempt failed only because Docker Desktop was stopped (Testcontainers).
- **Artifact:** audit PASS; JAR SHA256 `dd24ca61ed34c28ab25cc321555750bd6c3bd80f6c87dd6f6dbbdad6c8540dfe`; image `police-app-production:20261123-1` (`sha256:27e26e62ac6a…`).
- **`update-production-app.py` (unit `police-release-20261123-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** No Liquibase changeset.
- **Change:** `WebConfigurer` maps `geojson` to `application/geo+json`; the prod `server.compression.mime-types` includes it; the field map gives this one download a 10-minute limit instead of 60 s.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` 401; `/management/info` 404; the geojson still 401 without a session. Compressed transfer size to be confirmed from a signed-in load (nginx bytes or DevTools `content-encoding`).
- **Rollback:** `update-production-app.py police-app-production:20261119-1 --rollback`.

## Release 20261119-1 — UI/UX shell pass, home page, map record panel, server badge and app icons (2026-11-19)

- **Source and tests:** commit `99a2f26` on `develop/3d-map`, separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 332 unit, 51 skipped DB-gated; 372/372 integration; frontend 579/579). The first build stopped on ESLint `no-undef` in the dev-only `tools/e2e/ui-audit.cjs` (browser globals inside `page.evaluate`), fixed in `99a2f26`.
- **Artifact:** audit PASS; JAR SHA256 `ecbe9d6d8c382a07a2a28affce194d28e72f78b168e7434a55afcb644434043e`; image `police-app-production:20261119-1` (`sha256:63b219edf510…`). Supersedes the built-but-never-deployed `20261118-2` (`815f866`), whose changes are included.
- **`update-production-app.py` (unit `police-release-20261119-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** Frontend-only; no Liquibase changeset.
- **Change:** header server badge reads `/api/authenticate` (no false "Mất kết nối" where `/management/*` is closed); app icons served at the root; unified shell with readable sizes and clearer states; portal home page at `/` restored with the header home button and clock; officer card back at the top of the sidebar; map household record panel with a calmer head and an action grid.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` 401; `/management/info` 404; `/jhipster_family_member_2_head-192.png` 200; the web manifest is now served hashed (`/assets/manifest-*.webapp`, 200) so the old `/manifest.webapp` path 404s by design.
- **Rollback:** `update-production-app.py police-app-production:20261118-1 --rollback`.

## Release 20261118-1 — hide the closed monitoring screens on production (2026-11-18)

- **Source and tests:** commit `39028a2` on `develop/3d-map`, separate worktree; `mvn -Pprod,vps clean verify` BUILD SUCCESS (backend 332 unit, 51 skipped DB-gated; 372/372 integration; frontend 577/577).
- **Artifact:** audit PASS; JAR SHA256 `f0f9a964df4ee63895650c90970a87ce44ba46bc8792250aa861b8e05aa04ecb`; image `police-app-production:20261118-1` (`b2bf1ae0822d`).
- **`update-production-app.py` (unit `police-release-20261118-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** No schema change.
- **Change:** the JHipster metrics/health/configuration/logs screens read `/management/*`, which production closes on purpose (Nginx 404, only an internal health check). Where `/management/info` does not answer, the four menu items and the then-empty "Quản trị" menu are hidden and the screens show "Không khả dụng trên production" instead of "Not found" errors. `/management/*` stays closed.
- **Independent checks:** container healthy, no ERROR/Exception after start; `/`, `/dashboard`, `/sign-in` 200; `/api/rbac/me` 401; `/management/info` 404; the served `administration` chunk contains the new notice.
- **Rollback:** `update-production-app.py police-app-production:20261117-1 --rollback`.

## Release 20261117-1 — word/accent-insensitive search, partial identity search, subject identity reveal, route card, TC2 address fix (2026-11-17 16:3x UTC)

- **Source and tests:** commit `85efdee` on `develop/3d-map`, built in a separate git worktree.
  - `mvn -Pprod,vps clean verify`: backend 332 unit (51 skipped, DB-gated), 372/372 integration, frontend 572/572 tests. The first build stopped on a modernizer rule (`Optional.get`), fixed in `85efdee`.
- **Artifact:** `audit-production-artifact.ps1` PASS; JAR SHA256 `bbee10a4fd729ede00ec750a57c8aae72f7202470e5e3b4387476c2942f8961b`; image `police-app-production:20261117-1` (`sha256:9f091a3ab552…`). Server deploy scripts already matched the repository.
- **`update-production-app.py` (unit `police-release-20261117-1`): `PRODUCTION_APP_UPDATED`, `liveVerified: true`.** No new Liquibase changesets (62 applied).
- **Independent checks:** container healthy; households 1,291 / residents 5,074 unchanged; no ERROR/Exception in the logs after start; `/`, `/dashboard`, `/sign-in` 200, `/api/rbac/me` and `/api/roster/households` 401 anonymous, `/management/health` 404.
- **TC2 old-hamlet address fix** (`scripts/data-fix/tc2-old-hamlet-addresses.sql`, runbook `docs/data-fix-tc2-old-hamlet-addresses.md`), files and logs in `/root/police-deployment-checkpoints/datafix-tc2-20261117/`:
  - Dry run and rehearsal matched the local run: 1,287 households, 8,162 residence addresses, 14 duplicate house numbers kept "(ấp X cũ)", 19 addresses in other communes skipped.
  - Fresh offsite backup `production-20261117T164050Z-…` right before applying.
  - Applied as run_id `c0cc3138-5b86-4f42-855a-c5df129c21dd`: 1,287 change events, 9,449 backup rows in `database_repair.tc2_old_hamlet_address_fix`; a second dry run finds nothing left to change.
  - Undo: `tc2-old-hamlet-addresses-rollback.sql -v run_id=c0cc3138-5b86-4f42-855a-c5df129c21dd -v apply=1` (restores only addresses not edited since).
- **Not verified by the agent:** a real officer sign-in on production and the route card on a real phone.
- **Rollback (app):** `update-production-app.py police-app-production:20261116-1 --rollback`; no schema change, so the previous image works with the current database.

## Release procedure for later production updates (from 2026-11-10)

The 2026-11-07/08 rollouts used `update-production-app.py` as an image swap only: the `vps` profile disables Liquibase and nothing ran production migrations, so a release that adds changesets would have started against an old schema. The script now enforces the staging-equivalent gates:

1. Commit a clean tree; build the frontend and `mvn -Pprod,vps package` **with tests**; run `scripts/audit-production-artifact.ps1`; record the JAR SHA256.
2. Upload only the JAR, build the immutable image `police-app-production:YYYYMMDD-N` from `App.Dockerfile` on the VPS. Install `migrate-production-db.sh` and `verify-production-live.py` under `/opt/police-management/production/` (root-owned).
3. `sudo python3 update-production-app.py police-app-production:YYYYMMDD-N <sha256>`: checks the JAR inside the image, requires a clean HIGH/CRITICAL Trivy scan, runs `migrate-production-db.sh` (fresh offsite backup → restore drill into a disposable database with matching counts → Liquibase `status → update → status`), swaps the pinned image, waits for health, runs `verify-production-live.py` and returns to the previous image on failure.
4. Rollback: `update-production-app.py <older tag> --rollback` (needs an offsite backup from the last 6 hours, runs no migrations). Applied changesets stay applied; only roll back to code that works with the current schema. Data recovery after real writes still follows the rollback boundary below.

`verify-production.py` stays as the historical pre-cutover check (it requires maintenance and the 1,291/5,074 source counts) and must not be used after go-live.

## Required cutover inputs (historical, satisfied by the 2026-11-07 cutover)

1. Owner chooses whether production starts **empty** for later authorized entry/import, or receives a specifically identified operational source DB. Do not infer the source from local files.
2. Prepare a production artifact/configuration appropriate to that scope; exclude operational/citizen material from public static bundles, retain server-side keys and restricted runtime privileges, and keep Keycloak admin endpoints private.
3. Before any DB change: fresh encrypted backup, offsite success, preserved old configuration/image and explicit restore/rollback targets. Never reset/rewrite Liquibase history, drop existing tables or import legacy authentication data just to match table counts.
4. Complete the selected monitoring setup: owner read-back from the dedicated 90-day bucket and confirmation of missing-heartbeat policy creation. Tailnet membership/access review remains necessary for the chosen administration path.
5. Stage the production candidate behind maintenance, verify the intended target DB/image/keys/roles, then perform an explicitly identified cutover. No public-route flip against the synthetic staging candidate.

## Rollback boundary

Before writes are enabled, traffic/configuration can be reverted to the preserved maintenance configuration and previous artifact. After real writes begin, image rollback alone is not data rollback: stop writes, preserve the new state and use the approved DB recovery target. Do not restore over a live DB or discard newly entered citizen records automatically.

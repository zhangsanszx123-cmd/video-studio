# Video Studio production deployment

Public URL: http://43.143.85.207:8085/; private app port: 127.0.0.1:13005 -> 3000.
Repository: zhangsanszx123-cmd/video-studio. Project directory: /opt/projects/video-studio. SSH user: ubuntu; dedicated key ~/.ssh/video-studio-deploy. Shared Docker network: 1panel-network, unique alias video-studio-app.

One persistent Next.js instance manages file-backed accounts and workspaces. The complete production data directory is storage/data, bound to /data; VIDEO_STUDIO_DATA_DIR points there. Data, videos, credentials and snapshots never enter Git or the image. The user explicitly requested a clean deployment: no local accounts, projects, images, speech, BGM, tasks or completed videos are migrated. The production data directory must be empty at first startup. Back up this private directory separately. Original local files remain unchanged.

Runtime secrets are read only from deploy/runtime.env (mode 600). APP_URL is the exact HTTP public origin so session cookies work over HTTP; use an HTTPS origin to enable Secure cookies later. Never print secrets. The user confirmed cloud firewall port 8085 is allowed. Do not expose 13005.

The image includes FFmpeg/ffprobe, Chinese fonts, Remotion browser, renderer dependencies, source compositions and TSX child-process scripts. The browser is installed during CI, avoiding runtime external downloads. An offline video and cover render runs inside the image as the non-root runtime user before publishing. No paid model APIs are used by this check.

Image assembly uses the traced Next.js standalone files plus a separate renderer installation from `docker/render/package.json` and its lockfile. It does not install the complete application dependency tree in the runtime image. `scripts/check-render-deps.mjs` checks renderer versions against the root manifest during Docker builds; update both manifests and lockfiles when upgrading shared dependencies. The renderer also includes `@next/env` and `server-only` for the administrator script. Dependencies are merged in an intermediate stage and copied once into the final image to avoid storing overwritten packages in separate layers.

The build-time render smoke check disables bundler caching and mounts `/tmp` as tmpfs, keeping its bundle, video, cover and browser temporary files out of the image. Normal production rendering keeps its existing caching behavior. Chromium, FFmpeg, system libraries and all bundled caption fonts are retained.

Caption fonts are bundled in `public/fonts/captions/` with OFL licenses and source checksums; keep the entire directory in the image. The final-video API copies the selected font into each render publicDir. Preview and export load the same local font file, without relying on installed system fonts or an external font CDN. Font selection applies to captions; title and cover fonts are independent.

The server limits active render jobs and Remotion concurrency to one, app memory to 2 GiB, and CPU to 1.5 to preserve existing sites. Docker uses init and a 120-second stop grace period. Rendering tasks interrupted by a deployment can be regenerated from persistent source assets.

GitHub production environment permits main only and stores five SSH secrets. The workflow checks TypeScript, lint and tests, builds linux/amd64 and pushes layers to GHCR. The server authenticates with the job token, pulls by immutable manifest digest, records the local config ID and deploys through Compose with health checks and rollback. Successful deployments prune older local video-studio tags while retaining current and previous images. Production secrets stay on the server. The first successful deployment has no previous image until another successful image change.

The legacy SSH archive sender remains available in `deploy/send-image.mjs`, but is no longer used by CI. Its 40-minute transfer limit can expire on slow links: run `47831806363` transferred only about 322 of 571.4 MiB before exit 124. Re-running that historical job still uses its old workflow. GHCR requires server access to both `ghcr.io` and `pkg-containers.githubusercontent.com`; run `47844276296` passed build/tests/push but timed out waiting for blob response headers. `deploy/pull-image.sh` retries up to five times with 15/30/60/120-second delays, reusing completed layers where available. The workflow bounds the whole pull to 70 minutes and the deployment job to 90 minutes. Pull failure prevents the application switch. Persistent network failures require a registry reachable from the server; retries do not guarantee reachability. The retry change still needs production verification.

Operations:

```sh
cd /opt/projects/video-studio
export APP_IMAGE=$(cat deploy/current-image)
docker compose ps
docker compose logs --tail=50 app
# Recreate after runtime.env changes:
docker compose up -d --no-build --pull never --force-recreate --wait --wait-timeout 180 app
# Rollback after at least two successful releases:
bash deploy/deploy.sh "$(cat deploy/previous-image)"
```

No existing accounts are migrated and no default accounts are created. Register a fresh user in the UI. Initialize the first administrator interactively inside the container using node --conditions react-server --import tsx scripts/create-admin.mts; never pass a password as an argument or print it. Do not create a second app replica against the same file-backed storage.

Existing ports 80, 8081, 8082, 8083 and 8084 are not changed. Verify registration/login, admin isolation, private asset permissions, data mount ownership, public port access and an offline render after rollout. Do not initiate paid image, speech or storyboard generation merely to test deployment.

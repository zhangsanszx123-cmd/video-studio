<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Verification

- `npx tsc --noEmit`, `npm test` (node:test via tsx, `src/**/*.test.ts`), `npx eslint`, `npm run build`.
- Whole-video render without paid APIs: put images in `.local/assets/<taskId>.png`, reuse an existing `.local/speech/<id>` asset, create a project via `POST /api/projects` with those task/speech ids, then `POST /api/videos/final {projectId}` and poll `/api/videos/<jobId>`. Inspect frames with `ffmpeg -ss <t> -i .local/video-jobs/<jobId>.mp4 -frames:v 1 out.png` (ffmpeg `drawtext` crashes here: no fontconfig).
- In Git Bash, prefix node scripts that take `/path` args with `MSYS_NO_PATHCONV=1`. Use `--no-proxy-server` for headless Chrome (a system proxy intercepts localhost).

## Architecture notes

- Storyboard engine: `src/lib/storyboard.ts` (prompt + validation; narration must equal source text ignoring punctuation; one retry with feedback).
- Final video: `src/remotion/FinalVideo.tsx` + `parts/*`, props built by `src/lib/final-props.ts` (shared by the browser Player preview and `scripts/render-final.mts`). Assets are copied into `.local/render/<jobId>` (Remotion publicDir, referenced as `static:<file>`).
- Packaged styles: a visual style with `pack` (`src/lib/style-packs.ts`) also swaps the packaging — `buildFinalProps({style})` forces transitions/gentle camera and adds `pack`/`emphases`/`watermark`; `FinalVideo` renders `parts/Intro`, `Watermark`, `Emphasis` instead of the viral title strip/grain. Regular styles must keep identical props (tested in `style-packs.test.ts`).
- Offline render scripts that import Remotion must run with `node --import tsx` (no `--conditions react-server`, which breaks Remotion's React import).
- Shot timing comes from TTS word timestamps (`src/lib/timeline.ts`); legacy speech assets without `words` fall back to caption-level timing.

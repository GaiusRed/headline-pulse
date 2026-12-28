# Headline Pulse · Eight Visualizations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Approved for implementation · 29 December 2026 · `fix/visual-exploration` · base `c541019`**

**Goal:** Ship the eight selected views with readable, stable headlines, continuous weight cues and motion that responds to real feed activity.

**Architecture:** The browser selects and ranks one set of stories. Each lazy module lays out those stories and draws its own scene behind shared native links. The app owns persistence, polling and view changes. Pulse and Kraken read one activity history.

**Tech Stack:** Static JavaScript modules, HTML, CSS, SVG, Canvas 2D, pinned Anime.js 5.1.0, Playwright, GitHub Actions and GitHub Pages. No new runtime package, build step or server.

**Spec:** [Approved eight-visualization design](../specs/2026-12-29-eight-visualizations-design.md). Read the linked feed and dense-view designs for inherited behavior.

## Global Constraints

- Use the existing checkout. Keep the approved spec, plan, Git history and unrelated user changes. Only the lead handles authorized Git operations. Plan approval grants no commit, push, PR or merge permission.
- At 1920 × 1080 and 100% zoom, fit ten unique stories from each sufficiently populated default feed, all 80 subtitles and controls without scrolling. Never trade an article for artwork. At 1366 × 768 and on mobile allow vertical scrolling.
- Maintain 14 px titles, 12 px subtitles, 4.5:1 contrast and 44 × 44 CSS px minimum targets. Full touch titles wrap. Full desktop text is available on focus and hover. Respect zoom, reduced motion and system cutouts.
- Preserve eight defaults, Hacker News detection and fixed API, canonical article URLs, opt-in per-feed proxy, deadlines, retries, stale data, storage failure handling and feed order. No analytics or external services beyond approved sources, imagery, CDN and configured proxy.
- Defaults are Geode, Categorized, Pulse Weights, Normal, 30 fps, photography on, five-second polling and zero-second shuffle. Keep existing valid choices.
- Motion stays behind stationary text. Only membership, rank, sorting, view changes and reflow can move a headline. No strobing.
- Automatic CI stays on desktop Chromium and Pixel 7. Keep full local WebKit coverage and the optional manual Actions input. Deployment stays on successful main runs. No physical devices required.

## Review Focus

1. A duplicate moving between publishers, a removed feed or recovery after an outage must not trigger a false news burst. Task 2.
2. A late image response after photography is disabled must not add a photo, leak data or displace a link. Task 3.
3. A delayed module can complete after a manual choice or URL fragment change. Only the latest valid choice may take over. Tasks 5 and 15.
4. A burst during momentum scrolling can move a tap target or lose the first visible article. Tasks 4 and 16.
5. Motion settings, pause and tab visibility can overlap. Do not restart a scene, poll or advance shuffle while another hold still applies. Tasks 6 and 15.

## Execution and ownership

The lead records the starting status and runs `npm ci`, `npx playwright install chromium webkit` and `npm test`. Record baseline failures before changing code. The earlier deployment saw one intermittent Pixel 7 anchor test failure. Keep its assertion and check event timing in Task 16.

Use a fresh implementer for each task and a fresh reviewer for its spec and code-quality check. Give them the relevant spec section, interfaces, owned files and test command. Run tasks in order in the shared checkout. Resolve review findings and rerun affected checks before handing off. Record results in the local Superpowers ledger. A dedicated final cleanup agent gets Task 17 after feature review. The lead independently reviews its diff and runs the release checks.

Each task follows the same test cycle. Write the named checks first, run the listed command and record the expected failing behavior. For preserved behavior, record the passing baseline. Make the smallest change, rerun the command and require green before review. A cleanup-only change starts from green. Checkpoint the affected entry point before and after removal. Record a checkpoint after each review. Only create commits when explicitly authorized.

### File map and interfaces

| Owner | Files and contract |
| --- | --- |
| Selection | `site/ranking.js` keeps `rankFeeds(sources, previousGroups, nowMs)`. Add `rankStories(groups, previous)` returning selected stories with `feedUrl`, `rank`, `power` and existing fields. `orderStories(stories, sort, randomKeys)` returns a presentation order without mutating ranks. |
| Activity | `site/activity.js` exports `createActivity()`. Its `observe(stories, refreshedFeedUrls, nowMs)` returns newly counted URLs. `snapshot(nowMs)` returns 60 minute bins, rolling counts, per-feed counts and state. `suspend(nowMs)` marks an observation gap. |
| Sources and photos | `site/feeds.js` validates optional `imageUrl`. `site/photos.js` owns requests, placement eligibility and cleanup for Cutout and Pinboard. |
| Application | `site/app.js`, `site/index.html`, `site/style.css`, `site/shuffle.js` own settings, navigation, update reasons, holds and the existing shuffle queue. |
| Views | `site/visualizations/index.js` retains lazy loads, `article(story, link)` and `transition(main, next)`. Each lowercase view file exports `mount(container)` returning `update(model)`, `pause()`, `resume()`, `destroy()` and the `reading` getter. |
| Shared rendering | `site/visualizations/surface.js` owns keyed links, focus, geometry and cleanup. `model` contains ordered `stories`, `sort`, `arrivals`, `activity`, `motion`, `fps` and `photos`. Renderers provide `layout(model, width, height)` returning `{ height, boxes }` with one `{ url, x, y, width, height }` box per article in reading order. Coordinates are CSS pixels from the content origin. Scene art never owns navigation. |
| Motion | `site/visualizations/motion.js` owns frame pacing, reduced motion, ambient scheduling and cancellation for the mounted scene. |
| Tests | Extend `tests/fixtures.js` and existing specs. Keep deterministic tests separate from `tests/live.spec.js`. Preserve `playwright.config.js`, `playwright.live.config.js` and `.github/workflows/pages.yml` unless a verified test discovery issue requires a change. |

The ignored local reference at `.superpowers/sdd/2026-12-29-visuals/round5/` contains the last preview. Compare compositions and reuse small proven geometry or drawing routines where helpful. The approved spec is sufficient on a fresh checkout. Keep preview-only storage, eager imports, oversized scripts, undersized type and temporary controls out of production. Extract shared code at the second real use. Keep each scene’s drawing logic local.

## Phase 1 · Establish the data and reading contracts

### Task 1 · Global ranking and ordering

**Files** — `site/ranking.js`, `tests/ranking.spec.js`, `tests/fixtures.js`.

- [ ] Add “same membership, three orders” with eight feeds of twelve, ties, duplicate URLs, future and missing dates, one story and no stories. Assert `expect(new Set(stories.map(s => s.url)).size).toBe(80)` and ten per feed. Run `npm test -- tests/ranking.spec.js` before adding exports.
- [ ] Keep feed selection unchanged. Compute global ranks with prior-order stability, then feed order, original position and URL. For normalized score `q` from the spec, set `power = N === 1 ? 1 : .78 * (N-r)/(N-1) + .22*q`. Test ranks 1, 2 and 3 at scores 100, 50 and 0 against `[1, .5, 0]`.
- [ ] Group by feed in configured order, preserve rank within groups and support stable random keys by URL. Drop departed keys and reset on reselecting Random. Check that neither sorting nor aging triggers a fetch. Rerun the ranking spec.

### Task 2 · Count actual arrivals once

**Files** — create `site/activity.js` and `tests/activity.spec.js`. Modify `site/app.js` and `tests/polling.spec.js`.

- [ ] Write “recovery is silent” and “burst expires without replay”. Run `npm test -- tests/activity.spec.js tests/polling.spec.js` with a controlled clock.
- [ ] Pass successful, continuously healthy feed IDs into one observation after each coalesced selection. Baseline initial, added, restored and recovered feeds. Track previously seen URLs for one hour, including baseline URLs. Ignore age-only changes, ownership transfers, removals, backfill and sorting. Collect history in every view even while visual reordering waits.
- [ ] Test `[0,1,2,3,5,6]` arrivals over an observed minute against Quiet, Normal, Normal, Increasing, Increasing and Breaking outside the burst window. Five in ten seconds overrides those states. Start at Normal, expire the burst, enforce one ink bloom per minute, expire old bins and distinguish gaps from zero. Rerun both specs.

### Task 3 · Safe optional photographs

**Files** — `site/feeds.js`, new `site/photos.js`, `tests/feeds.spec.js`, new `tests/photos.spec.js`.

- [ ] Add “photographs never become article links” and “late image cannot return after opt-out”. Run `npm test -- tests/feeds.spec.js tests/photos.spec.js`.
- [ ] Read only image metadata from RSS media, image enclosures and Atom image links. Resolve against the feed URL. Reject non-HTTPS, credentials, non-images and unsafe URL schemes. Preserve article validation and the fixed Hacker News request.
- [ ] Implement `loadPhoto(slot, story, signal)` for eligible visible slots. Use credential-free, referrer-free requests, validate responses, release object URLs and cancel on disable, removal or teardown. Associate publisher images only with their own article. Use independent session-stable random Picsum seeds for separate labeled prints. Reclaim space on failure.
- [ ] Assert zero requests when disabled, hidden or in other views. Check blocked image hosts, changed feeds, no article HTML, proxy traffic, feed data in seeds or late DOM writes. Rerun both specs.

### Task 4 · One accessible surface

**Files** — create `site/visualizations/surface.js` and `tests/surface.spec.js`. Extend `site/visualizations/index.js`, `site/style.css` and `tests/fixtures.js`.

- [ ] Add `mountView(page, id, model)` in `tests/fixtures.js`. Use Playwright to fulfill a blank same-origin test page, import the specified module, mount it on a connected main element and pass the model to `update`. Exercise the surface directly with a controlled layout first. Assert `await expect(page.locator('main a')).toHaveCount(80)`, one source per link, URL identity after reorder, no duplicate tabbable elements and safe plain text. Run `npm test -- tests/surface.spec.js`.
- [ ] Implement `mountSurface(container, layout)` with the lifecycle above. Reuse `article`, maintain DOM reading order, preserve focus and defer changes during reading. A publisher rename updates the subtitle without an arrival. Keep the native plain-link fallback.
- [ ] Measure title and source separately, grow narrow layouts, preserve zoom and anchor by URL. Reuse app-level touch and scroll handling. Check the next surviving anchor, empty data, extra feeds, long words, mixed scripts, keyboard focus, and one-tap links on either line. Rerun the surface spec.

### Task 5 · Settings, navigation and migration

**Files** — `site/app.js`, `site/index.html`, `site/style.css`, `site/visualizations/index.js`, `tests/settings.spec.js`, `tests/proxy.spec.js`.

- [ ] Write “saved Pulse survives”, “invalid fields recover independently” and “fragment wins on load”. Run `npm test -- tests/settings.spec.js tests/proxy.spec.js`.
- [ ] Extend `loadSettings()` and `saveSettings()` under `headline-pulse` with `sort`, `pulseSort`, `motion`, `fps` and `photos`. Retain feeds, proxy selections, intervals and valid IDs. Distinguish first use from retired or unknown IDs. Keep the in-memory fallback and warning.
- [ ] Add the sort button beside Pause, compact picker, lowercase fragments, keys 1–8 and arrows outside controls. Manual changes update the fragment and saved choice. Automatic changes update neither. Explain external photo requests and include the off switch. Test independent Pulse sort and a rejected import.
- [ ] Exercise settings against the new selection model in isolation until the registry switch in Task 15. Keep the shipping registry functional during view development. Use explicit Pulse selection in tests that still need the legacy presentation until Task 15. Rerun settings and proxy checks.

### Task 6 · Motion policy and resource ownership

**Files** — new `site/visualizations/motion.js`, `tests/motion.spec.js`. Modify `site/visualizations/surface.js`, `site/app.js` and `tests/polling.spec.js`.

- [ ] Test “pause outlives a visibility change” and “reduced motion interrupts an event”. Run `npm test -- tests/motion.spec.js tests/polling.spec.js`.
- [ ] Implement `createMotion(container, model)` with `pause()`, `resume()` and `destroy()`. Use the existing pinned Anime.js where available. Still and system reduction use static cues. For Subtle, Normal and Cinematic schedule one optional event after 90–180, 40–100 and 20–60 seconds respectively. Avoid consecutive repeats and skip events during arrivals, holds and handoffs.
- [ ] Cap ambient frames at 15, 30 or 60 fps. Measure frame cost and reduce particles, resolution and optional layers before falling back to static art. Restrict tall scenes to visible work. Pause hidden polling and animation, coalesce foreground refresh and resume remaining shuffle time only after all holds clear.
- [ ] Verify cancellation of frames, listeners, timers, images and animations after destruction. Test a blocked CDN, live setting changes, deferred updates and forced slow frames. Rerun both specs.

## Phase 2 · Build and review the eight views

Each agent owns its named view file under `site/visualizations/`, its scoped rules in `site/style.css` and its named spec under `tests/`. Use the Task 4 fixture to import the actual module in a browser, call `mount(container)` and pass the model to `update`. For Pulse, exercise its new named export directly until the registry switch. Do not add a development route to the site. Each test covers 80 links, a sparse selection, a burst, a held link and teardown. Review desktop and phone screenshots and observe motion before accepting the view.

### Task 7 · Geode

**Files** — new `geode.js` and `geode.spec.js`.

- [ ] Write “facet clarity follows weight” using low, middle and high ranks. Run `npm test -- tests/geode.spec.js` before adding the module.
- [ ] Clip irregular facets around stable seeds. Fit text inside the polygon, varying clarity, bevel depth, typography and feed hue. Refract light across bevels. Send a fading arrival wave through adjacent faces. Keep the text sharp.
- [ ] Assert equal geometry on identical reads and stationary links across sampled animation frames. Check contrast at both light extremes and rerun the spec.

### Task 8 · Cutout

**Files** — new `cutout.js` and `cutout.spec.js`.

- [ ] Write “leader stays centered in all sorts”. Assert the horizontal leader’s center lies within one CSS pixel of the content center. Run `npm test -- tests/cutout.spec.js tests/photos.spec.js`.
- [ ] Reserve the center before subdividing the remaining paper by weight. Use warm ink, upright type, rules, grain, halftones and a script-safe drop cap. Preserve a single accessible title. Include up to five monochrome prints using Task 3.
- [ ] Exchange leaders without duplicating a URL. Test a roller arrival, full-width phone lead, blocked photos and reclaimed space. Rerun both specs.

### Task 9 · Pinboard

**Files** — new `pinboard.js`, `pinboard.spec.js` and shared `paper.js`. Update `cutout.js` only for the shared partition.

- [ ] Write “threads connect only one feed” and “stickers never cover links”. Run `npm test -- tests/pinboard.spec.js tests/cutout.spec.js tests/photos.spec.js`.
- [ ] Extract the proven weighted paper split as `partition(items, bounds)` returning rectangles for both paper views. Arrange angled notes, up to seven prints, legible font variation, weighted pins and paper, tape, folds, torn edges, clips, rings and sparse emoji stickers.
- [ ] Add moving blinds, dust and hand-drawn arrival marks. Check rotated hit boxes, subtitles, disabled photos and failed image cleanup. Rerun the three specs.

### Task 10 · Warp

**Files** — new `warp.js` and `warp.spec.js`.

- [ ] Write “flight changes the background only”. Sample link rectangles through all four flight stages. Run `npm test -- tests/warp.spec.js`.
- [ ] Keep labels fixed. Animate near, middle and distant particles, moving vanishing point, accelerating trails, expanding rings and lensing around heavier stars. Use weight for star size, brightness, warmth and type. Flare only on real arrival.
- [ ] Force each planet, nebula, asteroid and galaxy encounter with a controlled event clock. Check cruise, acceleration, hyperspace, deceleration, reduced motion and load shedding. Rerun the spec.

### Task 11 · Blueprint

**Files** — new `blueprint.js` and `blueprint.spec.js`.

- [ ] Write “larger weights get larger rooms in every sort”. Compare actual floor polygons, excluding corridors. Run `npm test -- tests/blueprint.spec.js`.
- [ ] Allocate usable area proportionally to `0.58 + 1.76 × power^1.55`. Keep ink uniform. Connect room doors, secondary halls and a main passage. Draw windows, stairs, lifts, exits, columns, furniture and optional courtyards where space permits.
- [ ] Animate new walls with a drafting pen. Route occupants over connected passages to doorways with weighted visit frequency. Verify a route exists to every room, occupants avoid text, identical reads preserve walls and narrow rooms grow vertically. Rerun the spec.

### Task 12 · Neon

**Files** — new `neon.js` and `neon.spec.js`.

- [ ] Write “clear street, readable signs” with all weather modes. Run `npm test -- tests/neon.spec.js`.
- [ ] Compose two banks of signs around the sunset skyline. Place the skyline above the phone layout. Remove the umbrella figure. Vary sign size, tubes and lettering with rank. Add hangers, wires, chasing bulbs and local electrical effects. Illuminate arrivals from the edges inward.
- [ ] Exercise traffic, reflections, train crossings, animated signs, the neon koi, drizzle, rain, fog, clear weather and diffuse lightning. Verify no location or weather requests, no text flicker and readable titles under maximum glow. Rerun the spec.

### Task 13 · Pulse

**Files** — `site/visualizations/pulse.js`, `tests/fixtures.js` and new `tests/pulse.spec.js`. Keep the grouped `mount` for the existing registry until Task 15. Test the replacement as `mountRanked(container)` through the same fixture.

- [ ] Write “one global newswire” with `expect(container.querySelectorAll('section')).toHaveLength(0)`. Run `npm test -- tests/pulse.spec.js tests/activity.spec.js`.
- [ ] Keep Pulse’s arrival sweep and short departure fade. Use four columns at 1080p and a single phone list. Render ranks, weight markers, ECG traces, subtitles, arrival highlights and a compact graph from Task 2. Provide an accessible graph summary.
- [ ] Compare prior settled global ranks by URL. Test a promotion, demotion, tie, first render, random ordering and a switch back from another view. Suppress spurious arrows and verify gaps differ from zero. Rerun both specs.

### Task 14 · Kraken

**Files** — new `kraken.js` and `kraken.spec.js`.

- [ ] Write “eight arms, one link per URL” and “activity drives behavior”. Run `npm test -- tests/kraken.spec.js tests/activity.spec.js`.
- [ ] Lay out ten positions per arm under standard density. Route Categorized feeds independently. Handle sparse and extra feeds and use the mobile header and winding path. Focus or hover lights the right arm and moves the gaze.
- [ ] Animate breathing, skin, suckers, contractions, plankton, bubbles, fish, jellyfish and refracted light. Feed the Task 2 states into pupil size, movement, bioluminescence and camouflage. Send impulses toward the head and cap ink blooms at one per minute.
- [ ] Verify arm targeting in all three orders, stable titles during a burst, no replay after holds and no occluded links in the phone header. Rerun both specs.

## Phase 3 · Integrate, verify and clean up

### Task 15 · Switch the registry and complete the production path

**Files** — `site/app.js`, `site/visualizations/index.js`, `site/visualizations/surface.js`, `site/shuffle.js`, `site/index.html`, `site/style.css`, `tests/views.spec.js`, `tests/transitions.spec.js`, `tests/shuffle.spec.js`, `tests/settings.spec.js`, `tests/polling.spec.js`, `tests/fixtures.js`, `site/visualizations/pulse.js`.

- [ ] Pin the ordered IDs to `['geode','cutout','pinboard','warp','blueprint','neon','pulse','kraken']`. Require only the active view module on fresh load. Run `npm test -- tests/views.spec.js tests/transitions.spec.js tests/shuffle.spec.js tests/settings.spec.js tests/polling.spec.js` to expose old assumptions.
- [ ] Replace the grouped Pulse export with `mountRanked` renamed to `mount` and remove the fixture exception. Connect selection, activity, controls and the eight modules in `render()` and `showView()`. Keep the existing switch ticket, retry path, plain fallback and one queue. Replace fixed six-view assumptions. Restore all valid preferences. Retired IDs resolve to Pulse.
- [ ] Match links by URL and render an inert departing layer. Trace Blueprint walls into Neon tubes and turn Warp stars into Kraken plankton. Use a shared fade for other pairs. Still and reduced motion must settle immediately.
- [ ] Run all 56 directed pairs on desktop and both phone engines with motion enabled and reduced. Interrupt switches with rotation, a delayed import, rejection, a manual override, a changed fragment and feed removal. Assert one accessible link per URL, retained focus and no extra fetches. Check the ten-second boundary at 9,999 and 10,000 ms, all eight before a repeat, boundary repeats, pause, failures, manual persistence and zero off.
- [ ] Rerun the five specs and the eight view specs. Inventory remaining obsolete assertions for migration in Task 16.

### Task 16 · Full browser acceptance and independent feature review

**Files** — `tests/fixtures.js`, `tests/mobile.spec.js`, `tests/live.spec.js`, `tests/sections.spec.js`, `tests/streams.spec.js`, `tests/views.spec.js`, `tests/transitions.spec.js`, `tests/shuffle.spec.js`, `tests/polling.spec.js`, `tests/proxy.spec.js`. Check existing Playwright configs and Pages workflow.

- [ ] Run `npm test` to identify stale section selectors, retired IDs, six-item loops and genuine regressions. Move still-relevant section and stream assertions into surface, view, polling and transition specs. Record the replacement for each retired behavior check.
- [ ] Exercise 23 view/sort combinations per profile. Compare URL sets, source lines, wrapping and actual bounding boxes. Review screenshots and moving scenes, including worst-case text contrast. Cover desktop 1920 × 1080 and 1366 × 768, plus portrait and landscape on iPhone SE 320 × 568, iPhone 13 390 × 844, Pixel 7 412 × 839 and iPad Mini 768 × 1024.
- [ ] Test touch taps, keyboard use, Settings, zoom, rotation, swipe holds and next-survivor anchoring. Synchronize the intermittent scroll test with the actual scroll event before advancing its fake clock. Repeat with `npm test -- tests/mobile.spec.js --project="Pixel 7" -g "touch defers" --repeat-each=12`. Require 12 passes.
- [ ] Run ten complete shuffle rounds with controlled time. Compare active frames, event schedules, listeners, object URLs, canvases and DOM counts after warmup and at the end. Check all frame caps, reduced motion, failed CDN and offline recovery.
- [ ] Update live checks to start on Geode, derive the expected article URLs from publisher responses and verify all eight views and one complete shuffle round. Restore Hacker News via the API. Replace Nation and Sports with Rappler Philippines and iGaming Business Philippines directly. Keep live responses out of deterministic CI.
- [ ] Require green `npm test` and a local live preflight using the commands below. Obtain a fresh whole-feature review against the approved spec. Resolve findings before cleanup.

### Task 17 · Dedicated final cleanup subagent

**Files** — audit the complete branch diff, tracked and untracked site files, dynamic imports, selectors, dependencies, tests and shipped assets. The cleanup agent is separate from the implementers and reviewers.

- [ ] Record the green baseline and list each removal candidate with its last caller or replacement. Inspect registry-generated paths, runtime class names, template IDs, responsive rules, fallback states, test fixtures, CDN integrity metadata and the Pages artifact. A text search alone cannot prove a dynamic dependency is unused.
- [ ] Remove retired `site/visualizations/{tapestry,exchange,river,constellation,broadsheet}.js` modules once unreachable. Prune their styles, the old section renderer, obsolete exports, dead timers, unused imports, redundant helpers, abandoned fixtures and assets. Remove emptied section and stream specs only after checking Task 16’s coverage map.
- [ ] Check for prototype-only switchboards, discarded designs, temporary servers, debug output and generated artifacts introduced by this work. Keep historical docs, migration strings, fallback paths, required test dependencies, the ignored round-five reference and unrelated files. Leave ambiguous candidates intact and report why.
- [ ] Verify every registry module and referenced asset loads from a Pages-style subpath. Run `git diff --check`, `git status --short` and `npm test`. Return the removal inventory, remaining uncertainties and test evidence to the lead. No commits, PR or publishing by the cleanup agent.

### Lead verification and handoff

- [ ] Review the final diff including new files. Compare the cleanup inventory with the accepted feature branch state. Confirm equivalent story sets, coverage and lazy loading. Review any post-cleanup fixes again.
- [ ] Run the following from the repository root. Require zero failures in both the full local suite and the automatic CI subset.

```powershell
npm ci
npx playwright install chromium webkit
npm test
npm test -- --project=desktop --project="Pixel 7"
git diff --check
```

- [ ] For each local preflight, serve only `site/` on loopback in a dedicated session. Run the live suite in a second session. Stop that server afterward, clear the session variable and leave Tailnet serving off.

```powershell
python -m http.server 4288 --bind 127.0.0.1 --directory site
```

```powershell
$env:PAGES_URL = 'http://127.0.0.1:4288/'
npm run test:live -- --workers=3
Remove-Item Env:PAGES_URL
```

- [ ] Report results, screenshots reviewed, remaining limitations, cleanup inventory and any external feed failures separately. Stop at the authorized delivery boundary.
- [ ] After authorized publication, follow the main run for the merged SHA with `gh run watch`. Use the Pages URL returned by GitHub for `PAGES_URL` and repeat the live suite on desktop Chromium, phone WebKit and phone Chromium. Record the URL and deployed SHA. Do not infer production success from a local or PR run.

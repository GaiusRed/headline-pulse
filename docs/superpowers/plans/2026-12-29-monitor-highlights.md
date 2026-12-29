# Headline Pulse · Second-monitor layouts and highlights implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** — Fit the eight compositions to a near-square second monitor, mark personally relevant headlines without changing rank and make every clipped headline readable.

**Architecture** — The app owns preferences and the shared selection. The reading surface updates match ranges on existing links independently of layout and photo setup. Each lazy view owns its geometry, visual treatment and events. Pulse reads bounded history from the existing activity collector.

**Tech stack** — Static HTML, CSS, JavaScript modules, Canvas 2D, SVG, pinned Anime.js 5.1.0, Playwright, GitHub Actions and Pages.

**Spec** — [Approved design](../specs/2026-12-29-monitor-highlights-design.md) · `feature/monitor-highlights` · base `0d71f07` · approved for implementation

## Global constraints

- In Auto fit 80 unique headlines, 80 source lines and the toolbar without scrolling at 1540 × 1302 and 1920 × 1080 CSS pixels. At 1032 × 872 and 1366 × 768 allow vertical scrolling. Extra feeds may extend vertically.
- The two monitor sizes approximate the screenshot at 67% and 100%. Use the available geometry. Never change browser zoom or shrink the finished scene.
- Keep 14 CSS px titles, 12 CSS px sources, 44 × 44 CSS px minimum targets, 4.5:1 text contrast, full touch wrapping and native canonical links.
- Preserve ranking, feed order, eight sources, optional proxy, photo privacy, 23 view/sort combinations, 56 directed transitions, shuffle, holds, reduced motion and 15/30/60 fps caps.
- No new dependencies, remote art, permissions, analytics, server or build step. Keep the relative Pages paths. Never transmit terms or store reading history on disk.
- Only the lead performs Git writes with current user consent. Use this checkout. Keep the approved documents and unrelated changes. No worktrees.

## Review focus

1. An overlapping Unicode match extends beyond the ellipsis. Both the visible cue and panel must remain correct without splitting characters. Tasks 1 and 4.
2. An edit lands during a delayed import, reading hold or outstanding photo request. The latest terms must reach the settled view without stale marks or repeat requests. Task 3.
3. A sidebar or scrollbar changes width at a layout boundary. Preserve the anchor and ensure the page settles without oscillating between sizes. Tasks 5 and 16.
4. All 80 headlines match during an arrival burst. Preserve the separate arrival cue, text contrast and a bounded amount of animation. Tasks 6 and 16.
5. A URL leaves and returns under another feed after a hidden interval. Avoid duplicate arrivals, invented ranks and reassigned historical counts. Tasks 7 and 14.

## Execution and ownership

The lead checks `git status -sb`, reads the spec and records the starting revision and results in the ignored Superpowers ledger. Run `npm ci`, `npx playwright install chromium webkit` and `npm test` before edits. The previous release passed 221 local checks. Record the actual baseline, including any failures.

Give each numbered task to a fresh implementer and a separate reviewer. Review the requirement, callers, tests, accessibility and resource lifetime before accepting the change. Resolve findings and repeat the scoped check. Record a local checkpoint after each task. Use the existing shared checkout sequentially where files or test servers overlap. Only independent owners with disjoint files and isolated Playwright ports may overlap. The lead integrates shared changes. The **last subagent** is a dedicated cleanup specialist, separate from all implementers and reviewers.

Each task below names its files and the contract it owns. Task 5 intentionally records outstanding scene failures for Tasks 8–15. Write the named test first, run the scoped command and confirm the new assertion fails for the intended reason. Implement the change and rerun that command with zero failures. Preserve green checks for existing behavior. The cleanup task starts from green. Keep helpers local until a second caller needs the same behavior.

## Phase 1 · Shared behavior

### Task 1 · Literal title matching

**Files** — Create `site/highlights.js` and `tests/highlights.spec.js`.

- [ ] Write “literal terms keep original offsets”. Assert `expect(normalizeTerms([' AI ', 'ai', '', 7, 'C++'])).toEqual(['AI', 'C++'])`, `expect(matchRanges('OpenAI rail', ['ai'])).toEqual([[4,6],[8,10]])` and `expect(matchRanges('banana', ['ana', 'nan'])).toEqual([[1,6]])`. Include emoji before a match, Greek case, phrases, markup, punctuation and malformed storage.
- [ ] Run `npm test -- tests/highlights.spec.js` before adding exports.
- [ ] Implement `normalizeTerms(value) → string[]` and `matchRanges(title, terms) → [start,end][]`. Keep the first spelling. Use case-insensitive Unicode literal matching against original text, with escaped special characters, overlapping occurrences and merged half-open UTF-16 ranges. No user-authored patterns.
- [ ] Rerun the matcher suite. Verify empty input, no match quota and no DOM, storage or network dependencies.

### Task 2 · Preferences and controls

**Files** — Modify `site/index.html`, `site/app.js`, `site/style.css`, `tests/settings.spec.js` and `tests/mobile.spec.js`.

- [ ] Write “highlight and density settings survive reload”. Add with Enter and Add, remove by accessible name and reload. Assert `expect(saved).toMatchObject({ highlights: ['Casino'], density: 'dense' })`. Cover blank input, duplicate casing, long terms at 320px, focus after removal and denied storage.
- [ ] Run `npm test -- tests/settings.spec.js tests/mobile.spec.js -g "highlight|density|corrupt|Settings scrolls"`.
- [ ] Extend `loadSettings()` and `saveSettings()` under `headline-pulse`. Validate `highlights` via Task 1 and `density` as `auto | comfortable | dense`, independently defaulting to `[]` and `auto`. Retain existing fields and warnings. Place a wrapping Highlights list and Density selector in the current dialog. Render terms with text nodes.
- [ ] Pass `model.highlights` and `model.density` through `model(id, arrivals)`. Give edits stable term-array identity until the next actual change. Rerun the scoped checks.

### Task 3 · Mark links without rebuilding the scene

**Files** — Modify `site/app.js`, `site/visualizations/{index,surface}.js`, `site/style.css`, `tests/{fixtures,surface,views,photos}.spec.js` where applicable. The fixture file is `tests/fixtures.js`.

- [ ] Write “term edits preserve links, selection and photos”. Hold a link, delay a photo and a view import, edit while paused, then resolve both. Assert `expect(after.urls).toEqual(before.urls)`, `expect(after.boxes).toEqual(before.boxes)`, `expect(after.requests).toEqual(before.requests)` and `expect(await page.locator('main a[data-highlighted]').count()).toBe(80)` for an all-match fixture.
- [ ] Run `npm test -- tests/surface.spec.js tests/views.spec.js tests/photos.spec.js`.
- [ ] Keep `article(story, link)` responsible for native links. Add `applyHighlight(link, story, ranges)` in `site/visualizations/index.js` to update the flag, safe inline marks and accessible description, retaining the exact title and publisher including Hacker News attribution. Emphasis must preserve text metrics. Apply it to plain fallback links too.
- [ ] In `mountSurface`, retain matches for the mounted titles only. Invalidate by changed title or terms. Pass a stable `model.matches` map keyed by URL with nonempty ranges to the layout. Mutate it in place on edits, update existing links and refresh decoration. Keep the latest terms for pending data. Skip geometry, setup, photo loads, ranking, activity observation and shuffle resets. Keep measurement probes free of marks.
- [ ] Rerun the suite with same-URL title changes, zero terms and all matches removed. Check retained focus, article identity, scores, power, random keys, arrival flags and request URLs.

### Task 4 · Floating reading panel

**Files** — Create `site/visualizations/reading.js` and `tests/reading.spec.js`. Modify `site/visualizations/surface.js`, `site/style.css`, `tests/shuffle.spec.js` and `tests/mobile.spec.js`.

- [ ] Write “a clipped match is readable at every edge”. Use actual clipped title and publisher lines, the rotated Pinboard and Cutout leader. Assert `await expect(panel).toContainText(fullTitle)`, `await expect(panel.locator('mark')).toHaveText('Casino')` for a suffix match and `expect(afterRects).toEqual(beforeRects)`. Check the viewport, toolbar edge and a long unbroken word.
- [ ] Run `npm test -- tests/reading.spec.js tests/shuffle.spec.js tests/mobile.spec.js -g "clipped|panel|holds|tapping"`.
- [ ] Implement `mountReading(container, signal) → { show(link, ranges), hide(), held }`. Use one themed, opaque, non-tabbable panel outside clipped art. Reuse the safe range renderer. Replace the current expanding hover CSS. Measure actual clipping, flip or shift placement, wrap and permit internal scrolling. Keep a pointer path into the panel.
- [ ] Integrate with existing hover, focus, readingchange, resize and destroy paths. Escape dismisses without immediate reopening. Avoid duplicate accessible text, extra links or touch interception. Hold shuffle until all reading holds clear.
- [ ] Rerun with pointer transfer, focus, title removal, resized sidebar, manual switch and one-tap navigation.

### Task 5 · Adaptive geometry and density tests

**Files** — Modify `site/visualizations/surface.js`, `site/style.css`, `site/app.js`, `tests/density.js`, `tests/fixtures.js` and `tests/mobile.spec.js`.

- [ ] Extend “all 23 layouts” with both monitor sizes. Use the visible picker, measure resting titles and subtitles and assert `expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(innerWidth)`. At both large Auto targets require `expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(innerHeight)`, 80 unique links and ten per feed. Keep phone portrait and landscape coverage.
- [ ] Run `npm test -- tests/views.spec.js tests/mobile.spec.js -g "all 23|rotation"`. Record initial failures by view. Prior measurements at 1540 × 1302 found 66 visible in Warp, 75 in Pulse and small page overflows in Geode and Pinboard.
- [ ] Measure the usable rectangle after controls, insets and scrollbar. Feed it to the existing `layout(model, width, height)`. Include density in geometry invalidation. Auto uses the available space, Comfortable favors longer titles, Dense spends less on decoration and gaps. Respect touch wrapping in every mode. Use the compact picker before collision.
- [ ] Add “sidebar resize settles at the same anchor”. Check widths either side of the picker breakpoint and reversible resizing. Require `expect(Math.abs(afterY - beforeY)).toBeLessThan(2)` when the anchor survives and scrolling permits.
- [ ] Pass the shared resize and control checks. Record remaining view-specific failures against Tasks 8–15. Keep the complete matrix enabled until it passes in Task 16.

### Task 6 · Shared motion and highlight lifecycle

**Files** — Modify `site/visualizations/{motion,surface}.js`, `tests/motion.spec.js` and `tests/surface.spec.js`.

- [ ] Write “80 matches share one frame loop”. Assert `expect(all.frames).toBe(one.frames)`, `expect(all.timers).toBe(one.timers)` and `expect(destroyed.frames).toBe(0)`. Test a simultaneous arrival, Still, pause, hidden tabs and a live reduced-motion change.
- [ ] Run `npm test -- tests/motion.spec.js tests/surface.spec.js`.
- [ ] Reuse `createMotion(container, reading)`, its event schedule and `scene.draw(ctx, seconds, frame)`. Read the shared matches map and use `frame.top`, `bottom`, `quality`, `motion`, `event` and `eventTime`. Redraw changed static marks immediately even while paused. Stagger emphasis over visible matches without a timer per story. Keep event suppression during holds and arrivals.
- [ ] Rerun at all frame caps, with blocked Anime.js and under simulated slow frames. Preserve the static mark when optional animation drops.

### Task 7 · Bounded activity and rank history

**Files** — Modify `site/activity.js`, `site/app.js`, `tests/activity.spec.js`, `tests/polling.spec.js` and `tests/fixtures.js`.

- [ ] Write “minute bins preserve feed ownership and rank gaps”. For a URL observed at ranks 8 then 4 in one minute, absent in the next and returning at 3, assert `expect(series.slice(-3)).toEqual([4,null,3])`. Check that per-feed counts sum to each observed bin. Test duplicate reassignment, pause, hidden recovery, expired samples and a reload.
- [ ] Run `npm test -- tests/activity.spec.js tests/polling.spec.js`.
- [ ] Extend `createActivity().observe(stories, refreshedFeedUrls, now)` at the existing selection step. Store counts by original feed and the last settled ranks per observed minute across all views. Retain at most 60 minute buckets. Keep existing totals, rolling state and ink logic intact.
- [ ] Expose `activity.history() → { feeds, ranks }` with 60 oldest-first entries per feed URL or article URL in Maps. Use null for missing observations or absent ranks and zero for an observed minute without arrivals. Supply history to Pulse on demand, including unchanged reads, without rebuilding it on Kraken animation frames.
- [ ] Rerun the checks. Confirm sort and term edits add no samples and an expired URL leaves no stored series.

## Phase 2 · Eight scene owners

Each task modifies the named module and its scoped rules in `site/style.css`. Keep shared CSS edits sequential. Cutout and Pinboard share `site/visualizations/paper.js`. Change that helper only for behavior both use and rerun both specs. Preserve each module's `mount(container)` export and the existing surface lifecycle.

Use `mountView(page, id, denseModel())` from `tests/fixtures.js`. Supply density and highlights through the same contract as production. For each scene, compare zero, one and 80 matches, sparse data, long titles, photos where applicable and a held link during a burst. Check the four desktop sizes and a wrapped phone layout. Capture before and after rectangles, inspect screenshots at rest and sample motion under controlled time. Derive the named assertions from actual geometry, SVG or rendered frames. Keep test instrumentation out of shipped modules. Each change must pass its own scoped tests and close its part of the Task 5 matrix.

### Task 8 · Geode facets and mineral veins

**Files** — `site/visualizations/geode.js`, `tests/geode.spec.js` and scoped CSS.

- [ ] Write “veins preserve facet clarity”. Include `expect(after.polygons).toEqual(before.polygons)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/geode.spec.js` and capture the failing case.
- [ ] Rebalance the seed grid in `facets` and constrain the last row to usable height. Give each feed a stable crystal texture. Add internal reflections and edge dispersion behind sharp text.
- [ ] Trace the inner gold vein with a restrained glint. Compare identical seed boundaries, weight-driven frost and bevels at both light extremes.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 9 · Cutout letterpress and editorial marks

**Files** — `site/visualizations/cutout.js`, `tests/cutout.spec.js` and scoped CSS.

- [ ] Write “editor marks survive clipping”. Include `expect(Math.abs(lead.centerY - scene.centerY)).toBeLessThanOrEqual(1)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/cutout.spec.js tests/photos.spec.js` and capture the failing case.
- [ ] Repartition `paper` around the centered horizontal leader in every sort. Keep the phone lead full width. Add letterpress impressions, misregistration and variable ink. Apply monochrome hatching to permitted prints with attribution intact.
- [ ] Use dark ink on yellow matched ranges and a red margin asterisk even for hidden matches. Coordinate a single roller and edge registration effect per arrival batch. Check image failure, opt-out and no repeated requests.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 10 · Pinboard office lighting and attachments

**Files** — `site/visualizations/pinboard.js`, `tests/pinboard.spec.js` and scoped CSS.

- [ ] Write “a highlighted note keeps its angle and pin size”. Include `expect(after.pins.map(p => p.radius)).toEqual(before.pins.map(p => p.radius))` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/pinboard.spec.js tests/photos.spec.js` and capture the failing case.
- [ ] Reserve rotated corners and hardware before photos. Add dimensional clips, staples, magnets and tape with shadows. Derive daylight, blinds and lamplight from local time. Age corners, ink and stains from publication time with a neutral undated case.
- [ ] Draw a distinct red pin head, translucent stroke and exclamation point. Test morning, afternoon and evening under a controlled clock. Keep same-feed threads and bound attachments away from both text lines.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 11 · Warp flight paths and binary stars

**Files** — `site/visualizations/warp.js`, `tests/warp.spec.js` and scoped CSS.

- [ ] Write “an orbit leaves the label and primary star fixed”. Include `expect(visibleLinks).toBe(80)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/warp.spec.js` and capture the failing case.
- [ ] Replace the `24000 × count / width` height floor in `spiral` with radii constrained by the usable width and height. Reserve the outer labels first. Preserve cruise and flight phases. Vary planets and nebula palettes by system.
- [ ] Add a gold companion and a thin orbit with a short trail. Use the current encounter schedule for stations, derelicts, monoliths and wormholes. Force each event and confirm a changed destination, stationary text and both stars in Still.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 12 · Blueprint buildings and revision clouds

**Files** — `site/visualizations/blueprint.js`, `tests/blueprint.spec.js` and scoped CSS.

- [ ] Write “revision clouds preserve floor area”. Include `expect(after.rooms).toEqual(before.rooms)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/blueprint.spec.js` and capture the failing case.
- [ ] Fit wings and halls to the available rectangle. Retain area proportional to `0.58 + 1.76 × power^1.55`. Use stable office, hospital, hotel, research and museum plans with matching furniture, dimensions, scale and compass marks.
- [ ] Inset orange scallops without changing door clearance. Extend routes for meetings, lift queues and stairs. Force each building type, verify connected routes and monotonic room area in all sorts, and keep occupants clear of text.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 13 · Neon street depth and marquees

**Files** — `site/visualizations/neon.js`, `tests/neon.spec.js` and scoped CSS.

- [ ] Write “marquee bulbs leave letters readable”. Include `expect(minimumContrast).toBeGreaterThanOrEqual(4.5)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/neon.spec.js` and capture the failing case.
- [ ] Fit the two sign banks by narrowing the street before compressing type. Retain sunset and the clear vanishing point. Layer windows, elevated roads, vents, rooftop tanks and steam. Add taxis, drones and occasional aircraft.
- [ ] Chase warm-white bulbs around the perimeter. Rotate original koi, dragon, jellyfish, lucky cat and phoenix art on the shared schedule. Sample the brightest frame during arrivals and rain. Keep the mobile skyline above signs and omit the umbrella figure.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 14 · Pulse rank history and feed graph

**Files** — `site/visualizations/pulse.js`, `tests/pulse.spec.js` and scoped CSS.

- [ ] Write “rank history breaks across missing minutes”. Include `expect(feedTotals).toEqual(observedBins)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/pulse.spec.js tests/activity.spec.js` and capture the failing case.
- [ ] Use Task 7 history in `graph` and the existing activity refresh. Stack 60 bins by feed color with accessible feed totals. Draw rank sparklines with high ranks above low, a dot for a lone sample and breaks across gaps. Keep them tied to the URL through Random sorting.
- [ ] Choose column count by both width and row capacity. Test four columns of 20 at the larger monitor size and one list on phones. Add an amber double spike and distinct rank marker. Keep rank, delta and arrival ripple separately legible.
- [ ] Rerun the scoped command and review the desktop and phone captures.

### Task 15 · Kraken depth and bioluminescence

**Files** — `site/visualizations/kraken.js`, `tests/kraken.spec.js` and scoped CSS.

- [ ] Write “pearls stay separate from burst and gaze”. Include `expect(after.armAssignments).toEqual(before.armAssignments)` and verify the static cue survives reduced motion.
- [ ] Run `npm test -- tests/kraken.spec.js tests/activity.spec.js` and capture the failing case.
- [ ] Reserve labels before fitting the mantle and arms. Keep the winding phone path. Cycle from sunlit water through twilight, midnight and abyss and gradually return. Draw local wrecks, vents, reefs and ruins.
- [ ] Curl a tendril around a gold pearl with occasional bubbles. Vary rays, whales, anglerfish, giant jellyfish and submarines by depth. Drive pigment patterns from existing activity states. Test focus, all five states, no false ink and return from a hidden tab.
- [ ] Rerun the scoped command and review the desktop and phone captures.

## Phase 3 · Acceptance, independent review and cleanup

### Task 16 · Integrated acceptance

**Files** — Extend `tests/density.js`, `tests/fixtures.js` and `tests/{views,mobile,transitions,shuffle,settings,live}.spec.js` where the scenarios belong. Inspect `playwright.config.js`, `playwright.live.config.js` and `.github/workflows/pages.yml`. Preserve test discovery and deployment triggers.

- [ ] Add “matching survives every view and sort” to the existing matrix. Assert `expect(new Set(urls).size).toBe(80)`, `expect(combinations.size).toBe(23)` and `expect(problems).toEqual([])`. Exercise loaded, failed and disabled images with controlled responses. Check all three density choices, nearby aspect ratios, toolbar fit and no hidden source lines. Compare Cutout in Weights to the supplied screenshot.
- [ ] Run `npm test -- tests/views.spec.js tests/mobile.spec.js`. Resolve any remaining per-view failures at their source. Repeat the touch anchor case with `npm test -- tests/mobile.spec.js --project="Pixel 7" -g "touch defers" --repeat-each=12`. Require 12 passes.
- [ ] Extend the existing directed transition and ten-round resource checks. Assert `expect(pairs).toHaveLength(56)` in both motion modes and `expect(finalResources).toEqual(warmResources)` at the same settled view. Include a held panel, delayed imports, changing terms, interrupted arrivals, photo opt-out, pause, offline recovery, clock changes and teardown. Confirm unique links and no stale panels.
- [ ] Run `npm test -- tests/transitions.spec.js tests/shuffle.spec.js tests/motion.spec.js`. Check keyboard focus, one-tap opening, swipe suppression and settings on iPhone SE, iPhone 13, Pixel 7 and iPad Mini in portrait and landscape. Check desktop hover at the four edges.
- [ ] Run `npm test` and the loopback live check below. Keep real network requests outside deterministic CI. Confirm all default feeds, eight views, Hacker News removal and restoration and both direct replacements with Rappler Philippines and iGaming Business Philippines.
- [ ] Obtain a fresh whole-feature review against the approved design. Follow failures into callers and correct them before cleanup. Record the green baseline, capture locations, changed-file inventory and outstanding external limitations.

### Task 17 · Final dedicated cleanup subagent

**Scope** — Compare the complete working tree against `0d71f07`, including tracked and untracked files in `site/` and `tests/`, shipped assets, package manifests, configs and the Pages artifact. This is the last delegated task.

- [ ] Start from the recorded green checks. List every candidate with the former caller or replacement and evidence it is unreachable. Trace generated import paths, class names, CSS variables, keyframes, SVG IDs, event names, templates, media queries and test-only consumers. A text search alone cannot establish that a dynamic dependency is unused.
- [ ] Remove confirmed vestiges such as superseded hover expansion, obsolete sizing branches, duplicate match code, unused scene effects, timers, listeners, image URLs, old fixtures, abandoned artwork and temporary captures or servers introduced by this work. Remove dependencies only with proof they have no surviving use. Preserve migration handling, CDN integrity, accessibility, reduced-motion and plain-link fallbacks, historical docs and unrelated files.
- [ ] Verify all eight lazy views and referenced resources under a simulated `/headline-pulse/` path. Check for missing files, unexpected requests and debug output. Recheck affected entry points, `git diff --check`, `git status --short` and `npm test`. Require zero broken asset requests and zero test failures.
- [ ] Return the removal inventory, ambiguous items deliberately retained, subpath evidence and test results. Leave commits, pushes and publishing to the lead.

## Lead verification and handoff

The lead reviews the cleanup diff and handles any final fixes directly. Repeat affected checks after fixes. From the repo root, verify a clean dependency install, full local suite and automatic CI subset.

```powershell
npm ci
npx playwright install chromium webkit
npm test
npm test -- --project=desktop --project="Pixel 7"
git diff --check
git status --short
```

For each loopback preflight, run `python -m http.server 4288 --bind 127.0.0.1 --directory site` in a dedicated session. In a second session run the following. Stop the server afterward and leave Tailnet serving off.

```powershell
$env:PAGES_URL = 'http://127.0.0.1:4288/'
try { npm run test:live -- --workers=3 }
finally { Remove-Item Env:PAGES_URL }
```

Require all deterministic suites to pass. Report live feed failures separately from rendering failures. Include screenshot findings, any remaining risks and cleanup evidence. Plan approval alone gives no commit, push, PR or merge permission. After authorized publication and merge, use `gh` to verify the Pages run for the exact merged SHA, then repeat the live suite with GitHub's published URL. Keep WebKit optional in Actions. No physical-device testing is required.

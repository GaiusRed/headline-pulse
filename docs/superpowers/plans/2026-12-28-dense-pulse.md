# Dense Headline Pulse Implementation Plan

**Approved for implementation · 28 December 2026 · `fix/dense-headlines` · base `1d567c3`**

> **For agentic workers:** Use Superpowers subagent-driven-development. Read the approved spec and this plan together. Check off steps only after verification.

**Goal:** Deliver six dense, interchangeable views of the same weighted stories, with publisher subtitles, optional timed shuffle and usable mobile layouts.

**Architecture:** Rank once in the browser. Keep the existing feed readers, polling, storage key and lazy view registry. Share native article links, interaction handling and one view switch path. Each view owns only its layout and motion.

**Tech Stack:** Existing JavaScript modules, CSS, SVG, pinned Anime.js 5.1.0, Playwright Chromium and WebKit, GitHub Actions and GitHub Pages. No new runtime libraries or build step.

**Spec:** [Approved six-view design](../specs/2026-12-28-dense-pulse-design.md)

## Global constraints

- With eight sufficiently populated feeds, all six layouts show the same 80 distinct links and subtitles at 1920 × 1080, 100% zoom. Keep titles at least 14 px, sources 12 px and text contrast at least 4.5:1. On phones all stories remain reachable by vertical scrolling.
- Preserve all eight defaults, Hacker News detection, publisher deadlines, retries, optional per-feed proxy, client-only preferences and direct article links. No feed requests on view changes or local score ticks.
- Pulse stays first and retains its ID. Retire Spotlight. Shuffle starts at zero. The six IDs are `pulse`, `tapestry`, `exchange`, `river`, `constellation` and `broadsheet`.
- Work in the existing checkout. No worktrees, delegated Git changes or publishing. The lead handles any explicitly authorized commits and remote operations. Approval of this plan alone does not authorize commits or merging into main.

## Review focus

1. A full section must not claim the URL another section needs for its tenth item. Test in task 1.
2. A renamed feed can keep every article URL unchanged. Refresh source text without an arrival animation in task 2.
3. A slow import can resolve after a manual override or source removal. Prevent stale content and duplicate links in task 5.
4. Overlapping pause reasons must not restart the countdown early. Test Settings, backgrounding and touch together in task 7.
5. A burst arriving during a swipe must not open a link or move the reader to a different story. Test in tasks 6 and 8.

## Execution and ownership

Use a fresh implementation subagent per task and an independent reviewer for each handoff. The lead owns integration, shared-file edits during parallel work and final whole-branch review. Tasks 3 and 4 can run alongside each other after task 2. Their implementers own separate modules and tests. Each implementer supplies its view-specific CSS to the lead for integration into `site/style.css`. The lead registers the new IDs and integrates styles in sequence before the corresponding browser checks. Serialize test runs that share the local Playwright server. Other tasks run in order.

For each task, write the named failing checks first, run the task command and confirm the expected failure, implement the smallest change that passes, then rerun and review. Check callers and fixtures as well as the changed file. Keep the existing `mount(container)` lifecycle with `update(groups)`, `pause()`, `resume()` and `destroy()`. Add shared code only when there are actual callers. Record the command, result and any unresolved issue at each handoff.

### 1. Rank and allocate stories

**Files** — Modify `site/feeds.js` and `tests/feeds.spec.js`. Create `site/ranking.js` and `tests/ranking.spec.js`.

- [ ] Capture the original one-based RSS item, Atom entry or Algolia hit position before filtering. Test a malformed first item followed by a valid second one. Verify the second retains position 2. Keep existing URL validation.
- [ ] Write fixed-clock tests for `rankFeeds(sources, previousGroups, nowMs)`. Assert `expect(scores.map(n => n.toFixed(2))).toEqual(['86.25', '75.12', '59.32'])` for the three examples. Check future timestamps, missing dates, ties, changing order and a leader losing to a fresher fifth item after six hours.
- [ ] Implement `55 / (1 + ageHours / 6) + 45 / Math.sqrt(position)` with nonnegative ages and zero freshness for undated entries. Keep the full precision. Break cross-feed ties by configured order and within-feed ties by previous visible order, position, then URL.
- [ ] Return groups in configured order with source URL, heading, availability and stories carrying title, URL, publishedAt, position, publisher and score. Allocate in descending score order. Only accepted links claim URLs. Stop each group at ten. Verify backfill, short feeds, repeated URLs, removal of a winning feed and a duplicate beyond a full group’s cutoff.
- [ ] Run `npm test -- tests/feeds.spec.js tests/ranking.spec.js`. Verify deterministic results without live requests.

### 2. Integrate dense Pulse, attribution and Spotlight removal

**Files** — Modify `site/app.js`, `site/style.css`, `site/visualizations/{index,pulse}.js`, `tests/fixtures.js` and `tests/{views,polling,settings,proxy,live}.spec.js`. Delete `site/visualizations/spotlight.js`.

- [ ] Add a reusable eight-feed fixture with twelve unique articles per source, wrapping titles and known dates. In `tests/views.spec.js` check `await expect(page.locator('main a')).toHaveCount(80)`, ten links per section and a source description for every link. Test empty, short and extra sections. Replace global-lead assertions with section-specific ones.
- [ ] Replace the global sort in `app.js` with task 1’s groups. Render the first results promptly. Batch later arrivals. Recalculate once a minute locally and after successful reads. Preserve stale data through failures. Respect pause, explicit removals, focus holds and publisher timing. Verify a score tick alone sends no new request.
- [ ] Extend `article(story)` to render safe title and source nodes in a single link. Keep the title as accessible name and the publisher as description. Use short default names, custom feed title or hostname, and destination hostname plus “via Hacker News”. Reuse this markup in plain fallback. Test a label-only update, both click targets and script-like text.
- [ ] Replace Pulse’s global fitting loop with four columns by two feed sections, 24 px headers, ten 48 px rows, a local dotted trace and coral lead. Verify a 300 ms ripple and roughly 400 ms reorder for one changed section. No replay on identical data. Preserve keyed links, keyboard focus and reduced motion.
- [ ] Remove Spotlight registration, styles, timer, module and dedicated tests. Use the existing unknown-ID fallback. Load saved Spotlight preferences and verify Pulse, all sources, proxy choices and interval survive. Assert zero Spotlight requests. Reassign reusable lifecycle tests to the first new view when registered. Keep live default and replacement checks valid throughout.
- [ ] Run `npm test` and inspect Pulse at 1920 × 1080 and 1366 × 768. Verify the controls do not obscure links. Confirm legacy feed, privacy and outage tests still pass.

### 3. Build Tapestry, Constellation and Broadsheet

**Files** — Create `site/visualizations/tapestry.js`, `constellation.js` and `broadsheet.js` in that directory and `tests/sections.spec.js`. Lead integrates `site/visualizations/index.js` and `site/style.css`.

- [ ] Use the task 2 fixture and link renderer. Test that every view presents Pulse’s same URL set. Reuse the four-by-two feed layout. Keep DOM and keyboard order by rank even when positions differ visually.
- [ ] Tapestry pairs adjacent ranks. Clamp width shares to 45–55%, allocate five 88 px bands plus 40 px by pair score and split zero totals equally. Test odd counts, zero and extreme weights. Round geometry and suppress subpixel-only changes.
- [ ] Constellation positions five pairs in 96 px bands with ranks 1 and 2 nearest the hub. Test nonoverlapping labels, inert SVG connectors and local arrival motion. Collapse to one spine on narrow screens.
- [ ] Broadsheet fits an 84 px lead and nine 44 px briefs. Test a lead swap, rule spacing, wrapped text and a single section crossfade. Use natural heights on phones.
- [ ] Run `npm test -- tests/sections.spec.js`. Inspect normal, empty and partially filled sections. Verify view destruction removes animations and observers.

### 4. Build Exchange and River

**Files** — Create `site/visualizations/exchange.js`, `site/visualizations/river.js` and `tests/streams.spec.js`. Lead integrates the registry and stylesheet named in task 3.

- [ ] Exchange uses eight columns with a 30 px heading and ten 99 px rows. Test that initial load shows no arrows, later rank changes compare against the last settled order, and indicators clear after motion. Keep arrows outside the accessible article name.
- [ ] River uses eight 124 px lanes, a 120 px label rail and ten 180 px slots. Test left-to-right order, horizontal promotion and a stationary baseline after settling. Wrap into rows on small screens. No idle scrolling.
- [ ] Run `npm test -- tests/streams.spec.js`. After both view tasks are integrated locally, the lead runs `npm test` and checks the picker lists exactly six views in spec order. Test the same ordered URLs in every section and no fetch on switching.

### 5. Transition between every pair of views

**Files** — Modify `site/app.js`, `site/visualizations/index.js`, `site/style.css` and `tests/views.spec.js`. Create `tests/transitions.spec.js`.

- [ ] Generate every ordered pair except self. Assert `expect(pairs).toHaveLength(30)`. Exercise each with motion enabled and reduced. Check unique links, picker focus, the same URL set, no additional polls and no orphaned layers. Test the initial paint and same-view choice separately.
- [ ] Replace the destroy-before-import behavior in `loadView()` with one asynchronous `switchView(id, automatic)` path for both triggers. Keep the old view until the latest request is ready. Use the existing selection counter to discard obsolete completions. Retain the last working view on failure, report the error and allow retry.
- [ ] Freeze the current snapshot during handoff. Match by URL, translate title and source together over about 450 ms, and crossfade large moves, changed wrapping and decorations. Keep outgoing copies inert and hidden from assistive technology. Never scale lettering. Finish instantly for pause or reduced motion.
- [ ] Settle once, release old resources and apply only the latest queued groups. Test rapid overrides, pause during handoff, delayed and rejected imports, a removed feed, a burst during motion and blocked or corrupt Anime.js. A plain ranked list remains usable if no module mounts.
- [ ] Run `npm test -- tests/transitions.spec.js tests/views.spec.js`. Repeat switches with a controlled clock to catch stray callbacks.

### 6. Preserve mobile reading position and touch behavior

**Files** — Modify `site/index.html`, `site/style.css`, `site/app.js` and the affected view modules. Create `tests/mobile.spec.js`. Extend `playwright.config.js` with touch projects for the matrix in task 8.

- [ ] Reproduce a burst during touch scrolling, a keyboard-focused resize and a removed scroll anchor. Assert the same first visible URL and screen offset within rounding tolerance where possible. Otherwise select the next surviving story. Cover opening and closing Settings halfway down a feed.
- [ ] Use one column until each section has at least 320 CSS px. Keep unclamped mobile rows, 44 × 44 px minimum targets, zoom, safe-area spacing, visible controls and independent dialog scrolling. Implement the six adaptations in the spec, including stacked Tapestry pairs below 200 px per field.
- [ ] Track the first visible URL and offset before changing the layout. Hold automatic updates from touch-down through the end of momentum scrolling. Retain the latest pending groups, then apply once and restore the anchor. Keep reads active. Share this reading state with task 7. Ignore sticky touch hover. Keep real mouse and keyboard holds local to their section.
- [ ] Keep desktop and touch suites separate using project test filters. Run `npx playwright install chromium webkit`, then `npm test -- tests/mobile.spec.js`. Check tapping either line opens exactly one article, swiping opens none, and rotating mid-transition preserves the anchor without reloading.

### 7. Add timed shuffle

**Files** — Modify `site/index.html`, `site/app.js` and `site/style.css`. Create `site/shuffle.js` and `tests/shuffle.spec.js`. Extend `tests/settings.spec.js`.

- [ ] Test the exact label “Randomize view every”, seconds unit and help “0 keeps the current view.” Reject blanks, fractions, negatives and nonnumeric input inline. Save valid `shuffleSeconds` under the existing storage key. Invalid or missing saved data yields zero. Do not change the feed refresh interval.
- [ ] Keep a shuffled queue of registry IDs. Exclude the starting view in round one. Include all six in later rounds, with no repeat across the boundary. Test `expect(new Set(firstRound).size).toBe(6)`. Do not depend on one particular random order.
- [ ] Use one countdown based on remaining dwell time. Start after the view settles. At zero cancel pending automatic work. At ten seconds assert no change at 9,999 ms and one switch at 10,000 ms. Combine pause, hidden tab, Settings, touch, hover and focus holds. Resume only after the last hold clears, without catch-up.
- [ ] Route changes through task 5. Manual selection wins, restarts the round and persists. Automatic changes update the picker only. Skip failed views for that round, wait the full interval after failure and allow manual retry. Reload into the last manual view, including after unrelated settings changes.
- [ ] Run `npm test -- tests/shuffle.spec.js tests/settings.spec.js tests/transitions.spec.js`. Verify independent polling and countdowns and no accumulating timers.

### 8. Verify desktop, mobile and release readiness

**Files** — Extend `tests/mobile.spec.js`, `tests/fixtures.js`, `tests/live.spec.js`, `playwright.config.js`, `playwright.live.config.js` and `.github/workflows/pages.yml`. Keep the existing npm commands.

- [ ] Parameterize six layouts × four touch profiles × two orientations. Use WebKit at 320 × 568, 390 × 844 and 768 × 1024, Chromium at 412 × 839 and swapped dimensions for landscape. Override viewport explicitly. Scope projects so desktop tests run once and live tests remain separate.
- [ ] For each of the 48 combinations scroll through 80 reachable links and subtitles. Test long words, mixed scripts, enlarged text and in-place rotation. Assert no horizontal page overflow, covered targets or inaccessible last row. Inspect screenshots for clipping and visual hierarchy. Check desktop density at 1920 × 1080 with bounding boxes, not DOM counts alone.
- [ ] On both phone engines run all 30 directed transitions in both motion modes. Repeat pause, shuffle, foreground return, offline, CDN failure, Settings persistence, Hacker News restore and both direct Philippine replacements. Confirm no mocked feeds in the live suite.
- [ ] Update the Actions test job to install both engines with `npx playwright install --with-deps chromium webkit`. Preserve the existing artifact path, permissions and main-only push deployment. Run `npm ci`, `npx playwright install chromium webkit` and `npm test`. Require a clean run and an independent whole-branch review against the spec.
- [ ] Run the live suite against the candidate on a local HTTP server first. Record this as preflight. Before release, check `git diff --check`, new files and the reviewed diff. Keep publication separate from implementation. Do not dispatch a production deployment from the fix branch.
- [ ] After authorized integration into main, follow the Actions run for the released SHA with `gh run watch`. Set `PAGES_URL` to the returned project URL and run `npm run test:live` on desktop Chromium, phone WebKit and phone Chromium. Verify direct sources, all views, both replacement scenarios, lazy loading and a full shuffle round. Separate short or unavailable feeds from rendering failures.
- [ ] On available physical hardware, check iPhone Safari and Android Chrome for keyboard reachability, browser bars, cutouts, pinch zoom, momentum scrolling, background return and new tabs. Record device, OS, browser and outcome. Explicitly list missing devices as unverified.

## Completion evidence

Report the reviewed branch and commit if created, local and CI results, the 48 layout combinations, transition coverage, actual Pages URL and released SHA when published, and physical-device results separately. Include any remaining regressions or live source failures. A local run cannot establish production or physical-device behavior.

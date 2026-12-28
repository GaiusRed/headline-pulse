# Headline Pulse Implementation Plan

**Approved for implementation · 28 December 2026**

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a hands-free headline display at [GaiusRed/headline-pulse](https://github.com/GaiusRed/headline-pulse) through GitHub Actions and verify it on GitHub Pages.

**Architecture:** The browser reads RSS, Atom and Hacker News, keeps preferences locally and renders the same ordered stories in two views. Actions tests and publishes only the static site. Feed refreshes require no builds or server.

**Tech Stack:** HTML, CSS, browser JavaScript modules, SVG, CDN-hosted Anime.js and Playwright Test with Chromium. The matching npm bundle supplies local test data. No production build step is required.

**Spec:** [Approved Headline Pulse design](../specs/2026-12-28-headline-pulse-design.md)

## Global Constraints

- Keep the eight default sources and URLs in the spec. Hacker News alone uses Algolia. No built-in proxy endpoint.
- Check on load and every 5 seconds by default. Offer 5, 15, 30 and 60 seconds. Publisher limits take precedence.
- No credentials, referrers, analytics, accounts or cloud sync. Store preferences in localStorage. Keep feed responses in memory.
- Render only headline text in native article links. Use relative paths for site assets so the site works under /headline-pulse/.
- Use one checkout. A fresh implementer handles each task in order. A fresh reviewer checks the diff against the spec and clean-code-principles, then verifies the tests. Fix findings before handing off. No delegated commits, worktrees or pushes.
- The lead owns integration and the authorized initial commit and publication. Review the whole change before publishing. Track task results and unresolved findings with the handoff.

## Review Focus

1. A URL containing a trusted hostname must never redirect a request to the wrong service. Test in task 1.
2. Removing one of two sources carrying the same article must preserve the other copy. Test in task 2.
3. Corrupt or inaccessible storage must leave a usable session. Test in task 3.
4. A late proxy response must never replace results after an endpoint change. Test in task 4.
5. A viewport resize or new batch must never move a focused link under the reader. Test in task 5.

## File ownership and test conventions

Only `site/` ships. Each task owns the files listed below until review. The next task may extend the same entry point. Keep shared code in its first caller until a second caller needs it.

Run tests from the repository root. Use Playwright request interception for fixed responses and its clock for time. Test browser modules through dynamic imports from a same-origin page. Use inline fixtures unless several tests share them. For every task, first run the named check and confirm it fails for the missing behavior. Rerun after implementation, then run the complete local suite. Live checks use a separate configuration with no request interception.

### Task 1 — Read the eight sources and validate article links

**Create** `site/index.html`, `site/feeds.js`, `tests/feeds.spec.js`, `package.json`, `package-lock.json`, `playwright.config.js` and `.gitignore`.

**Interface** — Export `defaults` as an array of sources with url and label. Use the normalized feed URL as identity and the Hacker News homepage as its single identity. Export `sourceFor(input)` returning a source, and `parseFeed(source, text)` returning a feed title and stories. Each story has title, url and publishedAt in milliseconds or null.

- [ ] Install @playwright/test as a dev dependency and Chromium. Set npm test to playwright test and exclude tests/live.spec.js via testIgnore. Start Python 3’s standard HTTP server on loopback serving site/ through Playwright webServer. Ignore dependencies, reports and test results. Supply a minimal HTML entry point with a relative module path when the module exists.
- [ ] Write “only article links survive” and “only exact HN hosts select Algolia”. Assert `expect(defaults).toHaveLength(8)` and `expect(sourceFor('news.ycombinator.com').url).toBe(sourceFor('https://news.ycombinator.com/rss').url)`. Cover section URLs, deceptive hosts, credentials, query strings, missing links, malformed XML and title markup.
- [ ] Run `npm test -- tests/feeds.spec.js`. Confirm the missing feed module fails the tests.
- [ ] Implement the spec’s URLs, HTTPS validation and exact hostname matching. Parse RSS items and Atom entries with DOMParser. Prefer explicit canonical links, resolve relative article URLs against the feed and reject unsafe, self, channel, GUID and enclosure destinations. Parse Algolia hits using title, url and created_at. Skip discussions. Preserve undated entries.
- [ ] Rerun the feed tests. Verify both formats, unsafe inputs and Algolia pass.

### Task 2 — Poll, merge and recover

**Create** `site/app.js` and `tests/polling.spec.js`. **Modify** `site/index.html` and `site/feeds.js`.

**Interface** — `readFeed(source, signal)` returns a promise of the task 1 result. In app.js, `refresh()` checks due sources and `render(stories)` initially draws plain links. Keep each source’s active request, next eligible time, results and error together.

- [ ] Write “one in-flight read per source”, “shared article survives a source update” and “recover without losing headlines”. Assert `expect(requestsForSlowFeed).toHaveLength(1)` after two ticks and `expect(page.getByRole('link', {name: 'Shared'})).toHaveCount(1)` after one source drops the story. Task 3 tests the same behavior through the removal controls.
- [ ] Run `npm test -- tests/polling.spec.js`. Confirm the page makes no requests yet.
- [ ] Fetch directly with omitted credentials, no referrer and cache revalidation. Use the fixed Algolia query. Respect feed TTL, cache freshness and readable Retry-After. Abort stalled reads after 15 seconds. Double the delay on repeated failures up to five minutes, honoring longer publisher waits. Resume eligible reads on visibility return.
- [ ] Merge the last good results by article URL, newest first with stable ties and undated stories last. Coalesce updates within a frame. Use textContent and safe new-tab links. Expose feed errors without clearing good stories. Test partial failure, offline recovery and unchanged responses.
- [ ] Rerun the polling tests with the controlled clock. Confirm a slow publisher does not delay faster ones.

### Task 3 — Manage feeds and local preferences

**Modify** `site/index.html` and `site/app.js`. **Create** `site/style.css` and `tests/settings.spec.js`.

**Interface** — A native Settings dialog edits sources and interval. `saveSettings()` persists enabled sources, interval and view under `headline-pulse`. Removing a source aborts its request and discards its state. Check request identity before accepting results.

- [ ] Write the two approved scenarios using the ordinary feed input. Start each in an isolated browser context. Assert active counts of 8 → 7 → 8 for Hacker News and 8 → 6 → 7 → 8 for Nation and Sports. Verify `expect(algoliaRequestsThisTick).toHaveLength(1)` and `expect(proxyRequests).toHaveLength(0)`.
- [ ] Run `npm test -- tests/settings.spec.js`. Confirm the missing controls fail the scenarios.
- [ ] Implement add, remove, restore and duplicate detection. Show the Hacker News preview before adding. Use the returned feed title for custom feeds. Preserve the NYT Health source when removing NYT U.S. Distinguish no sources, offline and failed reads. Validate stored values and warn when persistence is unavailable.
- [ ] Exercise reloads, removal during an outstanding read, removing and re-adding the same URL, corrupt storage and denied writes. Verify direct Rappler Philippines and iGaming Business Philippines requests and article tabs with controlled responses.
- [ ] Rerun settings and polling tests. Confirm removed sources stay silent after reload.

### Task 4 — Add the optional per-feed proxy

**Modify** `site/index.html`, `site/app.js` and `site/feeds.js`. **Create** `tests/proxy.spec.js`.

**Interface** — Extend `readFeed(source, signal, template)` with an optional template passed only for opted-in XML feeds. Keep original source identity and link resolution.

- [ ] Write “proxy needs explicit consent” and “changing the endpoint cancels old results”. Assert `expect(proxyRequests).toHaveLength(0)` before opt-in and `expect(new URL(proxyRequests[0]).searchParams.get('url')).toBe(feedUrl)` for a URL with multiple parameters.
- [ ] Run `npm test -- tests/proxy.spec.js`. Confirm the opt-in control is missing.
- [ ] Validate a fixed HTTPS host and exactly one {url} in the path or query. Reject credentials and fragments. Explain exposure, encode the URL once, persist selections and offer direct retry. Exclude Algolia. Changing or clearing the endpoint resets selections and invalidates pending reads.
- [ ] Rerun proxy and settings tests. Verify malformed XML, late responses, reload, direct article navigation and both proxy-free replacement feeds.

### Task 5 — Load independent visualizations and animate Pulse and Spotlight

**Create** `site/visualizations/index.js`, `site/visualizations/pulse.js`, `site/visualizations/spotlight.js`, `tests/views.spec.js` and `tests/fixtures.js`. **Modify** `site/index.html`, `site/style.css`, `site/app.js`, the local browser specs, `package.json` and `package-lock.json`.

**Interface** — Export a registry of IDs, labels and lazy imports from `visualizations/index.js`. Populate the picker from it. Each module exports `mount(container)` returning `update(headlines)`, `pause()`, `resume()` and `destroy()`. Pass the ordered task 1 stories unchanged. Keep links keyed by article URL. Retain task 2’s plain links for startup and failure.

**CDN pin** — Add this script once in `site/index.html`. Update the version, integrity digest and test dependency together.

```html
<script async crossorigin="anonymous" referrerpolicy="no-referrer"
  src="https://cdn.jsdelivr.net/npm/animejs@5.1.0/dist/bundles/anime.umd.min.js"
  integrity="sha384-iPkoX31NHApkZUo1M77l5rNrymIkzvnQjSznutsIvMYvMGwEC/ZpycN6St1yfny5"></script>
```

- [ ] Run `npm install -D --save-exact animejs@5.1.0`. In `tests/fixtures.js`, fulfill the exact CDN URL from `node_modules/animejs/dist/bundles/anime.umd.min.js` with JavaScript content type and cross-origin permission. Import the fixture in local browser specs only.
- [ ] Write “last selection wins” and “CDN failure preserves links”. Delay an import, switch views and resolve it last. Assert one mounted view, unchanged polling count and no Spotlight advance after switching away. Test paused switching, a blocked request, corrupted script bytes and a rejected module separately. Verify settings and fresh article links remain usable.
- [ ] Write “a burst moves once”, “focused stories hold position”, “reduced motion is immediate” and “Spotlight advances after 12 seconds”. Assert `expect(visibleOverlaps).toBe(0)` at 390×844 and 1920×1080. Check a long wrapped headline, resize, pointer hover and keyboard focus during a refresh.
- [ ] Run `npm test -- tests/views.spec.js`. Confirm the static links fail the motion and view tests.
- [ ] Start polling independently of script readiness. Check for an already loaded window.anime and listen for load or error. Use only registry imports. Ignore stale completions, destroy the previous instance, mount the latest selection and apply the current stories and pause state. Keep plain links usable during waits or failures.
- [ ] Use Anime.js for Pulse’s ripple and Spotlight’s halo. Release each view’s animations, timers, observers and event handlers on destroy. Load any future view-specific dependency from its module only.
- [ ] Implement the spec’s near-black canvas, warm white headline hierarchy and coral crest with decorative SVG dots. Measure wrapping and fit complete headlines. Animate a 300 ms rising ripple and 40 ms stagger, settling within about 900 ms. Leave unchanged lists still. Defer rearrangement during hover or focus and honor reduced motion.
- [ ] Implement Spotlight’s halo, ten-story rotation and next-turn priority for a fresh lead. Add pointer, touch and keyboard access to view, pause, settings and status. Pause motion and polling together. Resume immediately subject to source limits.
- [ ] Rerun the suite and inspect both views in Playwright at phone and monitor sizes. Verify no collisions, focus loss or page reloads and confirm a new tab opens the article.

### Task 6 — Publish and verify GitHub Pages

**Create** `.github/workflows/pages.yml`, `playwright.live.config.js` and `tests/live.spec.js`. **Modify** `package.json` to add the live test command. The deployment subagent prepares files. The lead performs all remote changes.

**Interface** — `npm run test:live` consumes the deployed URL from `PAGES_URL`. Select only tests/live.spec.js in the live config, with no webServer. Use the workflow’s Pages URL output, including its project subpath. Run in clean contexts against actual publishers.

- [ ] Write “published defaults refresh”, “restore Hacker News” and “replace Nation and Sports directly”. Assert `expect(usableSources.size).toBe(8)` from successful responses and usable article URLs. Confirm active sources, rendered links, request hosts and repeated eligible reads across reloads. Check both replacement feeds before and after reload. No mocks or proxy.
- [ ] Extend the live checks to verify the real CDN bundle loads once per page, both views animate when selected and unused visualization libraries stay unloaded.
- [ ] Run the live command without PAGES_URL. Require an explicit missing-target error so it cannot pass against localhost.
- [ ] Configure push to main and manual dispatch. On Ubuntu, check out the commit, set up Node 24 and Python 3, run npm ci, install Chromium with system dependencies and run npm test. Upload only site/ using the [GitHub Pages actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages). Deploy the tested artifact in the github-pages environment with pages write and id-token write permissions, contents read and serialized deployments. No scheduled jobs.
- [ ] Run `npm ci`, `npx playwright install chromium` and `npm test` locally. Require all deterministic tests to pass. Have a fresh reviewer compare the full change against the approved spec. Stage only reviewed source, tests, configuration, lockfile and project docs. Inspect staged files and run `git diff --cached --check` before the authorized initial commit.
- [ ] The lead creates the authorized initial commit and pushes main to the existing public origin. Inspect Pages with `gh api repos/GaiusRed/headline-pulse/pages`. If absent, enable workflow-based Pages using `gh api --method POST repos/GaiusRed/headline-pulse/pages -f build_type=workflow`. If the first push ran before setup, dispatch `gh workflow run pages.yml --ref main` after setup.
- [ ] Locate the run for the pushed SHA with `gh run list --workflow pages.yml` and follow it with `gh run watch RUN_ID --exit-status`. Confirm the deployed SHA and URL. Set PAGES_URL to the returned URL and run `npm run test:live`. Verify assets load under /headline-pulse/ and all three live checks pass.
- [ ] Report the site, repository, Actions run and test results. Identify any failing source and HTTP or browser error. A successful deployment alone does not complete acceptance. Keep live publisher failures visible and never substitute a proxy or fixture to pass them.

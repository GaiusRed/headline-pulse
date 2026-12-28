# Headline Pulse · Six dense views and weighted headlines

Approved design · 28 December 2026 · `fix/dense-headlines`

## What changes

A second monitor should answer three questions at a glance. What changed? Which stories still matter? Who published them?

Redesign Pulse in place. Add Tapestry, Exchange, River, Constellation and Broadsheet. Remove Spotlight. Every view shows the same ranked selection with the publisher beneath each headline. Readers can switch views manually or opt into a timed shuffle. The default is **Pulse with shuffle off**.

This revision supersedes the [original design](2026-12-28-headline-pulse-design.md) for display, ranking and view changes. Keep the eight default sources, Hacker News API exception, feed management, optional proxy, local preferences and static GitHub Pages deployment. No new data service, account or scheduled job.

## The display contract

At a 1920 × 1080 CSS-pixel viewport and 100% zoom, show **ten distinct articles per feed, 80 at once** when eight feeds supply enough unique stories. Count links and subtitles simultaneously visible at rest. A story offscreen, on a later rotation or hidden behind a control does not count. A view change never changes the selected stories.

Reserve 60 px for the existing controls and status. Leave 12 px between sections. In a four-by-two layout this gives each section 471 × 504 px including a 24 px heading and 480 px of stories. The near-black canvas, warm white type and coral arrival signal carry across views. Keep headline type at least 14 px and attribution at least 12 px, with 4.5:1 text contrast. Use placement and typography as well as color to show rank.

Use category headings for defaults and feed titles for custom sections. Preserve configured feed order. A short feed shows only what it has. Keep the last successful results during a temporary failure and show the error through the existing status control. Never pad with duplicates. Expand sections for fewer feeds. Continue below the first eight for additional feeds.

At smaller sizes or increased zoom, reduce columns and permit vertical scrolling. Preserve ten accessible links per sufficiently populated feed. River wraps a lane into shorter rows. Constellation collapses to a single spine. No horizontal page scrolling, sideways text or shrinking below the type minimum. Constrain unusually long titles within their slots and reveal the full text on focus or hover without moving other links. Use unclamped rows on narrow touch displays. Keep the complete accessible name and normal one-tap article navigation.

### Mobile reading and touch

On a phone, all 80 stories remain available in one vertically scrolling page. Show one feed across on narrow screens. Use two or more sections side by side on tablets and landscape displays only when each has at least 320 CSS px available. Keep the same feed order, selected articles and source subtitles. Let text wrap and rows grow. Allow browser zoom.

| View | Small-screen layout |
| --- | --- |
| Pulse | Put the dotted trace in the left margin of a single ranked list per feed. |
| Tapestry | Stack pairs when either field would be narrower than 200 px. Use tint and type weight to preserve rank. |
| Exchange | Stack the feed columns. Keep rank and change indicators beside the headline. |
| River | Wrap each lane into rows in rank order. Use one story per row if two cannot fit comfortably. Keep the current inside the section. |
| Constellation | Place labels on one side of a vertical spine. Keep the hub and connectors clear of text. |
| Broadsheet | Keep a full-width lead above nine briefs. Allow the lead and briefs to grow with the text. |

Keep view selection, pause and Settings discoverable without hover. Reserve space for controls outside the reading area and account for display cutouts, browser bars and bottom gestures. Give interactive targets at least 44 × 44 CSS px. Allow Settings to scroll independently so the onscreen keyboard never traps the feed field, shuffle interval, submit button or close control. Return to the same reading position on close.

A tap on either line opens the article once. A swipe scrolls without opening it. From touch-down through momentum scrolling, defer automatic reordering and shuffle. Keep collecting eligible updates. After scrolling settles, apply the latest order once and resume the remaining countdown. Ignore sticky touch hover. Preserve the first visible article and its screen offset across reflow, rotation and view changes where space permits. If it disappears, anchor to the next surviving article in reading order.

### Source subtitles

Use one native link containing a title and a separate, quieter source line. Keep the title as the accessible name and the source as its description. Either line opens the same validated article in a new tab. Use a short publisher name for defaults, the feed title for custom feeds and the article hostname when no title exists. For Hacker News use the destination hostname followed by “via Hacker News”. Display feed text as plain text. Update a renamed source without animating it as a new story. Apply the same rules to the plain-link fallback.

## Six views

Each sketch describes one feed. Numbers identify rank and are not extra UI. Each number represents a headline with its own source line.

### 1. Pulse · Follow arrivals

```text
  ●── 01  Port reopens after storm
  ⋮       The Straits Times
   •─ 02
  •── 03
  ⋮   … through 10
```

Use four columns and two rows of feeds. Replace the oversized wave with a narrow dotted trace at the left of each section. Ten 48 px rows each allow two 17 px title lines and a 14 px source line. Give the lead a stronger weight and brighter crest. New visible stories send a 300 ms coral ripple up the local trace. Slide retained links into position over about 400 ms and fade departures. Other feeds stay still.

### 2. Tapestry · Compare prominence

```text
┌──────────────┬──────────┐
│ 01           │ 02       │
├───────────┬──┴──────────┤
│ 03        │ 04          │
└───────────┴─────────────┘  × five pairs total
```

Use four-by-two feed sections. Within each, arrange five horizontal pairs in descending rank. Split each pair’s width proportionally to its two scores, clamped to 45–55% so both remain readable. Give each pair 88 px, then divide the spare 40 px proportionally to the pairs’ combined scores. Split evenly when the relevant total is zero. Use softly tinted, borderless fields. Interpolate boundaries and reflow text without scaling letters. These bounds keep low-ranked stories visible even under an extreme score imbalance.

### 3. Exchange · Track changes in rank

```text
 World     Nation    Business   …   Health
 01 ↑      01        01 ↑           01
 02 ↓      02        02             02
 …         …         …              …
 10        10        10             10
```

Give each feed one full-height column. Eight columns with 12 px gutters leave about 229 px each. Allow a 30 px header and ten 99 px rows. Align ranks across feeds. Use tabular numerals and a compact change indicator. Compare with the last settled ranking, roll promoted stories up, dim demotions briefly and clear indicators after the transition. Show no change arrows on first load.

### 4. River · Scan across feeds

```text
 World      01   02   03   04   05   06   07   08   09   10
 Nation     01   02   03   04   05   06   07   08   09   10
 … six more lanes
```

Use eight horizontal lanes. A 120 px label rail leaves ten 180 px slots per lane. With 4 px lane separators, each lane has 124 px for up to six 17 px title lines and a 14 px source line. Keep the current lead at the left. When rank changes, slide displaced stories horizontally and let the new entry settle into its assigned position. Keep a subtle current moving along the baseline only during updates. Continuous scrolling would hide stories and make links harder to select.

### 5. Constellation · See groups and their centers

```text
 09 ·╲       ╱· 10
 05 ·─╲     ╱─· 06
 01 ·─── ◉ ───· 02
 03 ·─╱     ╲─· 04
 07 ·╱       ╲· 08
```

Use four-by-two feed regions. Anchor ten horizontal labels in two banks of five around a central filament. Place the two highest scores nearest the hub. Reserve five 96 px bands, with about 188 px of text width per side. A brighter node indicates higher weight. Animate the path and node when a new story appears. Bound movement to its region and keep connectors clear of text. Lines indicate feed membership only. Fixed anchors avoid overlapping labels and ongoing physics calculations.

### 6. Broadsheet · Read in editorial order

```text
 WORLD ━━━━━━━━━━━━━━━━━━━━━━━━━
 01  Lead story in larger serif type
     The Straits Times
 ──────────────────────────────
 02  Secondary story
     The Straits Times
 …   Eight more briefs
```

Use four-by-two editorial sections with fine rules and restrained serif typography. Allow 84 px for a lead, then nine 44 px briefs. Briefs have two 15 px lines and a 14 px source. Give the lead room for three 22 px lines and its subtitle. When the lead changes, recompose only its section. Crossfade the type treatment as the old lead takes its new position.

### Feasibility check

A Chromium text measurement on 28 December 2026 used the first ten usable titles from each default feed. At representative text widths of 430, 200, 212, 164, 188 and 435 px respectively, the longest titles took 2, 4, 4, 5, 4 and 2 lines in Arial at 14–15 px. These are sizing estimates. Verify the final fonts, source lines and motion in all six rendered layouts.

## Ranking options and recommendation

[NewsMap.JS](https://github.com/IJMacD/newsmap-js/blob/5c1f475feb7dbb40992cce6b445894fa0d97133f/newsmap-js/src/Components/useCategoryItems.js) supports age, source count, source count divided by position, and inverse position. Its [default](https://github.com/IJMacD/newsmap-js/blob/5c1f475feb7dbb40992cce6b445894fa0d97133f/newsmap-js/src/Components/App.jsx) uses age. Our feeds lack a shared story identifier or a reliable count of independent reports.

| Approach | What stays prominent | Limitation |
| --- | --- | --- |
| Age alone | The latest updates | A routine update can displace a major story immediately. |
| Feed position plus age | Stories still near the top of a feed, with a declining advantage | Some publishers simply order by time. |
| Add a cross-publisher coverage bonus | Stories reported by multiple outlets | Matching by words misses paraphrases and can merge unrelated developments. |
| Coverage first | Widely reported events | Sports, music and other specialist stories have fewer chances to match. |

**Proposed starting rule** — Blend feed position and age. In one sample of the first ten usable entries per default feed, four feeds had at least one older item above a newer one. All 80 article URLs were distinct. A conservative title comparison found no cross-feed matches. This favors a rule that works with a single source. Treat position as a prominence signal, never as proof of editorial judgment.

Score all valid stories within their own feed before taking ten. Use a one-based position in the returned feed, before chronological sorting. Hacker News uses the returned Algolia order. Use the same scale for all sources.

```text
score = 55 / (1 + ageHours / 6) + 45 / sqrt(position)
```

| Example in one feed | Score |
| --- | ---: |
| Two hours old, position 1 | 86.25 |
| Just published, position 5 | 75.12 |
| Six hours old, position 2 | 59.32 |

A fresh first item scores 100. After six hours, a story still in first place scores 72.50, so a new fifth-place item can pass it. The weights and six-hour half-value are tuning choices for review. They require no user settings.

Use the publisher’s timestamp. Clamp future ages to zero. Undated items receive only position points. Recompute when the feed changes and once a minute locally. Break ties by previous visible order, then feed position and URL. Do not persist scores or refresh the network just to age them. When a publisher drops an item it leaves the candidate pool.

### Duplicate articles

Consider eligible articles in descending score order across all feeds. Break cross-feed ties by configured feed order. Skip a candidate if its feed already has ten stories or another section has claimed the resolved article URL. Only displayed stories claim URLs. Continue down each feed to backfill any duplicate slots. If a source disappears, let another source carrying the same article take over. Keep differently linked reports separately clickable.

## Timed shuffle

In Settings add **Randomize view every** with a numeric input labeled in seconds. Helper text reads “0 keeps the current view.” Default to **0**, including for existing users. Accept zero or a positive whole number of seconds. Reject negative, fractional, blank and nonnumeric input with an inline explanation. Keep the prior value on invalid input. Save the interval separately from the feed refresh interval.

- **Off.** Zero cancels the pending switch immediately. Keep the visible view. Manual changes always work.
- **On.** After the current view settles, show it for the full configured interval. At expiry pick a different view. Shuffle the five alternatives without replacement. After all six have appeared, shuffle a new round of six, avoiding a repeat at the boundary.
- **Manual override.** A manual choice wins over any pending automatic switch. Start a new round from the chosen view and reset its full interval. Save the last manually chosen view. Automatic selections update the picker without replacing that preference. Reload starts on the saved manual choice.
- **Reading and pause.** Suspend the countdown while paused, the tab is hidden, Settings is open, or a headline is hovered or focused. Resume with the remaining time. Never catch up missed switches. A changed interval starts a fresh countdown. Use a single timer independent of polling. Starting a transition cancels the old timer.
- **Slow or unavailable views.** Keep the current view usable while importing the destination. If a load fails, show the error in status, skip that view for the round and wait another full interval. A manual selection can retry. If no alternative loads, stay put until the next full interval. Do not repeatedly retry in a tight loop.

The shuffle policy and dwell-time semantics are proposed defaults. Each view gets one turn per round.

## Transitions between views

Use the same transition for manual choices and timed switches. All **30 directed pairs** must work. Selecting the active view does nothing. Initial load paints immediately.

1. Keep the outgoing view visible while loading the requested module. Only the latest request can take over. Hold the current ranked snapshot for the handoff. Continue normal feed reads and queue the newest results.
2. Match links by resolved article URL. Measure old and new positions. Move the title and source together from old to new bounds over about 450 ms. Crossfade changed wrapping and decoration. Fade entering and leaving stories. For large moves that would obscure other text, crossfade in place. Do not distort letterforms.
3. Keep one interactive, accessible link per article. Any temporary visual copies are inert and hidden from assistive technology. Preserve picker focus. Avoid blank frames, page reloads, duplicate polling and scroll jumps.
4. Destroy outgoing timers, listeners, observers, animation handles and decoration. Apply the latest pending snapshot once, then start the next dwell period. A superseding choice cancels stale imports and animations. Pausing during a handoff settles it immediately. Explicit view changes while paused show the frozen data without restarting polling.

Reduced motion uses instant changes and static indicators. It preserves an explicitly chosen shuffle interval. Failure of the animation CDN or an unsupported animation feature must leave navigation and headlines usable. If no view can mount, render the ranked links with source subtitles.

## Updates within a view

Render the first results as they arrive. Batch subsequent changes at the existing display refresh cadence without waiting for a stalled publisher. Animate a burst once per affected feed. Recompute scores locally each minute and on successful feed changes. Do not animate when the visible selection, order and displayed emphasis are unchanged. In Tapestry, round geometry to pixels and ignore changes smaller than one pixel.

Hold a hovered or keyboard-focused section steady while others update. Apply the latest pending order on release. Preserve focus on resize. Pause freezes automatic changes and polling. An explicit feed removal takes effect immediately even while paused. Respect publisher TTL, cache freshness, backoff and the existing proxy rules.

## Scope and compatibility

- In `site/feeds.js` retain original feed order and publisher identity. In `site/app.js` replace the global newest-first merge with one shared selection step. Give every view ordered feed groups, each with stable source identity, label, availability and up to ten ranked stories. Each story carries its title, URL, timestamp, publisher, position and score. No view fetches or ranks stories itself.
- Keep the existing lazy registry in `site/visualizations/index.js`. Use stable IDs `pulse`, `tapestry`, `exchange`, `river`, `constellation` and `broadsheet`. Keep Pulse first. Reuse the shared article renderer, module lifecycle and pinned Anime.js. Use CSS and SVG for the bounded layouts. No extra CDN dependency is planned.
- Delete `site/visualizations/spotlight.js`, its registry entry, halo styles, rotation timer and dedicated tests. The existing unknown-view fallback sends saved `spotlight` values to Pulse. Preserve feed choices, proxy selections and refresh interval. Write the corrected ID on the next settings save. A missing or invalid shuffle value resolves to zero.
- Update `site/index.html` and `site/style.css` for the controls, common typography and layouts. Update browser tests that assume bare link text, a global lead, one SVG signal or Spotlight. Keep the same GitHub Pages subpath and deployment steps. Extend the test job to install Chromium and WebKit and run mobile checks before publishing.

## Mobile test matrix

Add touch-enabled Playwright projects in `playwright.config.js` and a shared `tests/mobile.spec.js` suite using controlled feeds. Keep the desktop suite. Run the following profiles in portrait and landscape for **all six views**. Dimensions are CSS pixels for the portrait test viewport. Explicitly override the profile viewport where needed.

| Profile | Engine | Portrait | Main risk |
| --- | --- | --- | --- |
| iPhone SE | WebKit | 320 × 568 | Narrow controls and long headlines |
| iPhone 13 | WebKit | 390 × 844 | Touch scrolling and view changes |
| Pixel 7 | Chromium | 412 × 839 | Android-sized layout and form input |
| iPad Mini | WebKit | 768 × 1024 | Column changes and orientation |

For each combination, load eight feeds with at least ten unique stories each. Scroll from the first headline to the last. Verify all 80 links and source lines can be brought into view, with no horizontal page overflow, clipped text, overlap or covered tap targets. Repeat with mixed scripts, long unbroken words and enlarged text. Check layout again after rotating in place without a reload.

On both phone engines, exercise the following with touch input.

1. Tap a title and then a subtitle in separate checks. Assert one new tab each time and the correct URL. Swipe across a link during a burst and verify no tab opens, the anchor stays in place and updates resume after scrolling.
2. Exercise all 30 directed transitions, including reduced motion. Rotate during a transition. Verify one active view and no lost focus, extra feed requests or jump to the top. Test shuffle at zero and ten seconds, pause and resume, and background and foreground changes.
3. Open Settings halfway down the page. Restore Hacker News and repeat the two Philippine replacements without a proxy. Change the interval, close Settings and reload. Confirm preferences persist and the control strip remains usable.
4. Simulate lost connectivity, recovery and a failed CDN request. Verify the last usable headlines or plain links remain readable and a return to the foreground does not trigger a burst of missed polls.

After deployment, run live mobile smoke checks against the Pages URL on Chromium and WebKit with real publisher responses. Separately check Safari on a physical iPhone and Chrome on a physical Android phone for the soft keyboard, browser chrome, safe areas, pinch zoom, momentum scrolling, background return and link handling. Record device, OS, browser and result. Mark unavailable hardware as unverified. Emulation alone cannot establish these behaviors on a real device.

## Acceptance checks

| Check | Passing result |
| --- | --- |
| Density | In each view, load eight controlled feeds of twelve unique stories at 1920 × 1080. Count 80 visible article links and 80 visible source lines. Verify ten per feed, identical URL sets, no resting overlap, no clipping of normal fixtures, no control obstruction and no scrolling. |
| Reading | Test long titles and publisher names, mixed scripts, keyboard focus, touch and reduced motion. Verify full accessible titles, source descriptions, safe text and correct article destinations. Test 390 × 844 and 1366 × 768 without horizontal page overflow. |
| Ranking | Use a fixed clock to reproduce the score table. Test tie stability, future and missing dates, rank changes without new URLs, extreme scores, duplicate ownership, backfill, short feeds, outages and removal. |
| Motion | Inject a burst into one feed in each view. Only that section moves. Verify the view-specific cue, focus hold, pause, resize and unchanged responses. |
| Transitions | Exercise all 30 ordered pairs with motion enabled and reduced. Verify a transition for each enabled pair, one active view afterward, no orphaned controls, no extra feed requests and no duplicate accessible links. Repeat with delayed imports, failed loads, rapid choices and a feed change mid-transition. |
| Shuffle | With a controlled clock verify zero stays put, a 10-second interval switches after ten settled seconds, all six views appear before repeats, boundary repeats are avoided, manual overrides reset the round and returning from pause never skips ahead. Disable while scheduled and reload. |
| Migration | Load saved Spotlight settings including custom feeds and proxy choices. Confirm Pulse opens, all other preferences survive, shuffle defaults to zero and the browser never requests Spotlight. |
| Regression | Remove and restore Hacker News. Replace Nation and Sports with Rappler Philippines and iGaming Business Philippines without a proxy. Test CDN failure, blocked feeds and plain links. |
| Release | Run local Playwright tests and verify the published Pages URL after deployment. Check all six views against real feeds, distinguishing a short feed from layout loss. Observe a full automatic round with no reload and no growth in active timers. |

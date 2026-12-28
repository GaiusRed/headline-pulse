# Headline Pulse · Eight visualizations

**Approved design** · 29 December 2026 · `fix/visual-exploration`

## Decision

A reader should be able to glance at a second monitor, spot new stories, recognize which older stories still carry weight and identify the publisher. Keep the text still while the scene around it changes. A reader can leave any one view running indefinitely.

Keep the eight views selected in preview round five. Apply the agreed improvements below. Replace the six-view presentation in the [dense headlines design](2026-12-28-dense-pulse-design.md). Retain the [original feed and deployment design](2026-12-28-headline-pulse-design.md) wherever this document leaves it unchanged.

The preview established the compositions and controls. It was a disposable experiment. Production uses the existing lazy view registry, one shared article renderer and one feed and ranking pipeline. A separate renderer for every feed forced the earlier views into lists. Each new view receives the entire selection so it can place stories across the whole screen. Pulse is the deliberate list view.

### Defaults

These defaults apply to new readers.

| Setting | First visit |
| --- | --- |
| View | Geode, first in the preview order |
| Sort | Categorized, with Weights for Pulse |
| Motion | Normal, with a 30 fps ambient animation cap |
| Randomize view every | 0 seconds, off |
| Refresh interval | 5 seconds, subject to publisher limits |
| Decorative photography | On for Cutout and Pinboard, with an off switch in Settings |

Keep existing preferences on upgrade. Readers who saved Pulse stay on Pulse. Map retired or unknown view IDs to Pulse, including Spotlight, Tapestry, Exchange, River, Constellation and Broadsheet. Preserve feed order, custom sources, per-feed proxy choices, proxy template, refresh interval and shuffle interval. Extend the existing `headline-pulse` localStorage entry. Validate each new field independently. If storage fails, continue in memory and show the existing warning.

## The reading surface

At 1920 × 1080 and default browser zoom, show 80 distinct stories when eight feeds each supply ten usable articles. Fit all titles and source lines in the viewport with the controls visible. Photographs, ornaments and status messages must never displace a story. Omit optional artwork first when space is tight. A short feed contributes what it has. With additional feeds, extend vertically. With fewer, use the available space.

Use a native link for each title and its quieter source subtitle. Both lines open the same validated publisher article in a new tab with opener and referrer protection. Keep the complete title as the accessible name and the publisher as the description. For Hacker News show the destination hostname and preserve “via Hacker News” in the description. Use the feed title or hostname for custom feeds. Render all feed text as plain text.

Keep titles at least 14 CSS px, subtitles at least 12 CSS px and contrast at least 4.5 to 1 throughout each animation. Reserve space for sources before fitting titles. At desktop density, clamp exceptional titles and expose the full title and source on hover or focus without shifting neighbors. At narrow widths or increased zoom, grow the layout vertically before text becomes too small. Wrap full titles on touch screens. Prevent sideways scrolling. Article targets and controls have at least 44 × 44 CSS px of usable space.

Keep the view picker, sort, Pause and Settings available at every width. Use the compact picker on smaller screens. Open each view by its lowercase name in the URL fragment, such as `#kraken`. A valid fragment takes precedence on load. Manual selection updates the fragment. Automatic shuffle leaves it alone. Support the numbered shortcuts below and left/right arrows when focus is outside controls and dialogs. Preserve keyboard focus by URL. A tap opens one article. A drag or momentum scroll opens none. Keep the first visible story and its offset across rotation, resizing and view changes where possible. If it disappears, anchor to the next surviving story.

## Selection, order and weight

Keep the eight direct defaults, Hacker News API exception, canonical link validation, deduplication, backfill, cache limits, retries and last successful results on temporary errors. Only explicitly configured feeds use the optional proxy. Feed refresh and visual changes run on separate clocks.

1. Use the existing score `55 / (1 + ageHours / 6) + 45 / sqrt(position)`. Position starts at one in the source feed. Clamp future ages to zero and give undated stories zero freshness. Retain the existing tie and duplicate rules. Select up to ten unique articles per feed.
2. Compute one global rank across the selected stories, highest score first. Preserve prior order at ties, then use feed order, source position and URL. Recompute on feed changes and at the existing one-minute aging tick. A change of view or sort leaves membership, score and rank intact.
3. Use a continuous display weight for all eight views. For rank `r` among `N` stories, use `0.78 × (N − r) / (N − 1) + 0.22 × (score − min) / max(1, maxScore − min)`, where `min` is the lowest selected score. A sole story gets 1. This preserves the preview’s broad visual range even when scores cluster. It never feeds back into ranking.
4. Apply the chosen sort. Size, contrast and other weight cues still follow the story. Keep stable geometry on unchanged reads. Follow visual reading order in the keyboard tab sequence and preserve the focused link when reordering. Only move a headline when selection, rank, explicit controls or viewport geometry require it.

The button beside Pause displays the current order and cycles **Categorized → Weights → Random → Categorized**. Categorized places stories from each feed near each other in configured feed order, without section headers. Weights gives the most prominent positions to the highest scores. Random assigns a stable random key per URL for the round. New arrivals get new keys, retained stories keep theirs, and reselecting Random starts a new arrangement. Pulse has a separate saved choice, Weights or Random. Returning from Pulse restores the shared sort.

## The eight views

Each view has a specific way to show a newly visible URL. Initial loading, restoring an unchanged feed, switching views, sorting and resizing never count as arrivals.

### 1 · Geode

Fit irregular polygonal facets together across the viewport. Use feed hue, increasing clarity, bevel depth and typography to distinguish the full weight range. Strong stories look polished. Low-ranked facets look frosted while their text stays sharp. A slow light source refracts across the bevels. A new story sends a fading wave through neighboring facets. Keep the existing facet boundaries stable where the available area permits.

### 2 · Cutout

Reserve a wide, horizontal rectangle at the geometric center for the global number one story in every sort. Give it a distinctive headline face, a drop cap where the script supports it, rules and a strong ink treatment. Use an unbroken title for assistive technology. On phones the lead spans the content width at the center of the scrollable composition.

Fill the surrounding space with weighted, upright clippings. Vary area, ink density, type weight and warm paper tones continuously. Add fine grain, halftones and slight print misregistration to decorative layers. Interleave up to five monochrome photographs at standard density. On arrival a roller inks the affected clipping without obscuring the words. When the leader changes, exchange the center occupant and retain a single link per URL.

### 3 · Pinboard

Pin angled notes, clippings and up to seven separate snapshots to cork. Vary the paper size, warmth, pin size and type treatment by weight. Mix readable typefaces, folded corners, torn edges, tape, paper clips, coffee rings and occasional emoji stickers. Keep the source line consistent. Shift light through blinds and let dust move in the gaps.

Thread connects notes from the same feed. A new note receives a brief hand-drawn circle, highlight, underline, arrow or stamp. Keep marks clear of the title and source. Defer automatic entity matching. Shared words alone cannot establish a relationship between articles.

### 4 · Warp

Place stable labels around a moving vanishing point. Increase star size, brightness, type weight and warmth with story weight. Use near, middle and distant particle layers, curved trails, expanding rings and parallax. Cycle through cruise, acceleration, hyperspace and deceleration. Occasionally pass a planet, nebula, asteroid field or distant galaxy. Bend background light around strong stories. An arrival produces a short local star flare. Keep the text plane fixed throughout the flight.

### 5 · Blueprint

Allocate floor area in proportion to `0.58 + 1.76 × weight^1.55` after reserving space for circulation. Keep the same ink color across ranks. A higher weight produces a larger room. Preserve that relationship through every sort. On small screens extend the floor plan to accommodate the smallest usable room.

Connect wings with a main passage, named side corridors, doors with swing arcs, windows, stairwells and elevators. Vary the plan with atriums or courtyards when space allows. Add furniture outlines, columns and exits in spare space. Generate a stable plan per selection and viewport. A drafting pen traces new walls. Small illuminated occupants travel along connected corridors and through doors, visiting larger rooms more often. Keep them outside the text area.

### 6 · Neon

Keep the two walls of illuminated signs, sunset skyline and wet street from round five. Remove the pedestrian and umbrella. Leave the central vanishing point clear. On narrow screens put the skyline above the signs. Vary sign dimensions, tube brightness and typography with weight. Use visible brackets, exposed tubing, wires, chasing bulbs and occasional localized sputters.

Move headlights, distant traffic and reflections through the street. An elevated train occasionally crosses the skyline. Vary drizzle, rain, fog and clear conditions. Keep distant lightning diffuse. Add small original animated signs, with a large neon koi as the landmark. A new story lights its sign from the edges inward. Letters remain readable even during electrical effects. The weather is fictional and requires no location or weather service.

### 7 · Pulse

Flow a single ungrouped list down the screen and across columns. Use four columns at 1080p and one on narrow phones. Show global rank, source, a weight marker and the shared ECG rail. In Random order, the printed number still reports global rank. Compare each retained URL with its previous settled rank. Briefly show an up or down arrow and the number of positions gained or lost. Skip arrows on initial load, sort changes and ties without movement.

A new story sends a ripple along the rail and leaves a fading background highlight. Fade departures. Add a thin graph of arrival counts over the last hour, with one bin per minute. Keep the graph within the density budget. Distinguish an empty observation interval from an observed minute with zero arrivals. Pulse remains the quietest view.

### 8 · Kraken

Keep the illustrated octopus, moving eyes, breathing mantle, tapering arms and illuminated suckers. At standard density each arm serves ten story positions. In Categorized order, assign one arm per default feed. Keep short feeds short and use additional vertical groups for more than eight feeds. In other sorts distribute stories across arms in the chosen order. On phones use the illustrated header and a winding central path with readable labels on both sides.

Animate skin texture, muscle contractions and individual suckers. Hover or keyboard focus directs the eyes toward the story and lights the associated arm. Add drifting plankton, bubbles, distant fish and jellyfish, and refracted light. Skin gradually picks up the colors of the most active feeds. A new story sends a light impulse from its position toward the head. During a major burst, let ink spread and dissipate behind the links.

## What counts as activity

Pulse and Kraken consume the same in-memory arrival history. Collect it at the shared selection step while any view is active. Record a URL once when a healthy refresh introduces it to the displayed selection. Seed the baseline silently on first load, feed addition, feed replacement and recovery from failure or a hidden tab. Exclude arrivals caused solely by removing a feed, backfill after removal, aging, duplicate reassignment or a user action. Suppress repeat counts for a URL already counted or observed in the previous hour. Keep bins across view changes. Discard history on reload and remove expired entries. No telemetry leaves the browser.

Use the following activity thresholds. Count arrivals over a rolling minute, summed across feeds. A burst takes priority over the minute count. Begin at Normal until a full minute of observation is available, unless a burst occurs.

| State | Trigger | Behavior |
| --- | --- | --- |
| Quiet | 0 in the last minute | Half-closed eyes, slow breathing, relaxed arms |
| Normal | 1–2 | Curious eyes, gentle movement |
| Increasing | 3–5 | Faster breathing, brighter markings |
| Breaking | 6 or more | Larger pupils and waves of light |
| Burst | 5 or more within 10 seconds | One ink bloom and a faster color response |

These states measure arrival volume. They make no claim about editorial urgency. Limit ink blooms to one per minute. Return to the rolling state when the trigger expires. Coalesce simultaneous arrivals into a single coordinated effect and keep every new link available. Do not replay events missed while paused or hidden. After a gap, resume at Normal with a fresh observation minute. Retain earlier graph bins and mark missing intervals as unobserved.

## Images and privacy

Cutout and Pinboard may use an image already identified by RSS media or enclosure metadata or an Atom image link. Associate a publisher photo only with its own article. Use HTTPS image URLs, reject embedded credentials, omit referrers and avoid sending cookies. Fetch only for a visible photo slot. Never load article HTML, execute feed markup or send image requests through the RSS proxy.

When publisher images are absent or fail, use a separate decorative [Lorem Picsum](https://picsum.photos/) print marked “Picsum”. Use random seeds unrelated to feed data and keep them stable during a session. External image hosts can see the requesting IP address. Explain this in Settings. Turning photography off prevents both publisher and Picsum requests. Reclaim photo space on failure or when space is tight. Article links, subtitles and ranking work independently of all image requests.

## Motion, transitions and performance

Use the pinned, integrity-checked Anime.js dependency for timing, staggered effects and paths. Keep links and controls in the DOM. Use SVG, CSS or Canvas for decoration, hidden from assistive technology and pointer hit testing. Preserve the existing mount, update, pause, resume and destroy lifecycle. Load a view on demand, and release its listeners, timers, frames and pending artwork when it is no longer active.

| Motion setting | Ambient scene | Arrivals and view changes |
| --- | --- | --- |
| Still | Static artwork | Instant placement with a static new-story cue |
| Subtle | Slow local movement | Short fades and restrained cues |
| Normal | Continuous movement and occasional events | Full view-specific cues and themed transitions |
| Cinematic | More layers and more frequent events | Stronger effects within the same readability limits |

System reduced motion overrides the saved setting with Still. Apply changes immediately. Pause freezes feed updates, ranking changes, shuffle and scene animation. Manual view selection remains available. While reading, hold automatic rearrangements and shuffle through hover, focus, Settings, touch and momentum scrolling. Apply the latest pending data once the hold clears. Keep the remaining shuffle time. A hidden tab suspends rendering and polling. Refresh eligible feeds once on return.

Use one bounded ambient event schedule per active view. Vary timing and avoid consecutive repeats when alternatives exist. Use ranges of 90–180 seconds for Subtle, 40–100 for Normal and 20–60 for Cinematic. Skip optional events when an arrival, transition or reading hold takes priority. Never strobe or flash the full screen.

Offer 15, 30 and 60 fps caps for ambient art. Reduce particles, render resolution and optional layers when frame times exceed the budget. Draw only the visible portion of tall scenes. Preserve type quality, responsive input and all story links. Under sustained load, fall back to a static scene.

Support all 56 directed view changes. Match retained URLs and let outgoing and incoming art share a visual motif. For example, trace blueprint walls into neon tubes or turn Warp stars into Kraken plankton. Use a shared fade for pairs without a bespoke effect. Keep a single accessible set of links throughout. Settle the latest manual choice on interruption. Never refetch feeds for a view change. A failed import leaves the previous view or plain links usable, reports the failure and allows retry. If Anime.js fails, retain controls, polling and readable static headlines.

Preserve “Randomize view every” in whole seconds. Reject invalid inputs. Give every available view one turn before repeating, avoid repeats at round boundaries and begin timing after the transition settles. A manual choice restarts the round and persists. An automatic choice leaves the saved manual view intact. Skip failed views for the round.

## Boundaries and delivery

Keep the client-only static site, relative paths under the GitHub Pages project URL and existing GitHub Actions deployment on successful pushes to `main`. No server, scheduled ingestion, new account, analytics, extra animation CDN or physical-device requirement. Retire superseded view modules, styles, fixtures and tests during implementation. Exclude the preview switchboard, discarded studies and development server from the release.

The builder can choose exact palettes, easing curves, drawing techniques, layout breakpoints and internal module boundaries. The eight identities, ranking and sorting rules, privacy behavior and acceptance checks define the result. The prototype illustrates the compositions. The refinements in this document still require implementation.

## Acceptance checks

- **Density and weight.** Use eight controlled feeds of twelve unique stories each. Verify identical sets of 80 links, ten per feed, with 80 source subtitles in every view. Measure resting bounds, legibility and contrast at 1920 × 1080. At 1366 × 768 allow vertical scrolling. Test sparse feeds, additional feeds, outages, ties and long mixed-script titles. Confirm continuous weight cues through the middle ranks and monotonic Blueprint room area.
- **Views and sorting.** Exercise 23 combinations per profile. Check category proximity, stable random keys, weight order, Pulse’s independent sort, Cutout’s center leader and Kraken focus tracking. Verify preference migration, keyboard controls, saved manual selection and recovery after a rejected module load.
- **Arrivals.** Use controlled time and injected URLs. Verify every arrival cue, Pulse rank changes, minute-bin expiry and each Kraken threshold. Repeated reads, initial loads, feed edits, recovery and presentation changes must produce no false burst.
- **Motion.** Exercise all 56 transitions with motion and reduced motion. Interrupt one with a feed update, another with rapid manual choices and another with rotation. Verify pause, hidden-tab recovery, shuffle at 0 and 10 seconds, a full eight-view round and no recurring task growth across ten rounds. Check all frame caps and adaptive degradation. Review the eight scenes at rest and in motion.
- **Mobile.** Run Playwright desktop Chromium plus iPhone SE, iPhone 13 and iPad Mini WebKit and Pixel 7 Chromium. Use portrait and landscape on touch profiles. Check the first and last links, source taps, swipe suppression, zoom, orientation changes, sticky controls and Settings with the keyboard open. Use the viewport dimensions from the dense headlines design.
- **Network.** Run with blocked images, disabled photography, offline feeds and an unavailable CDN. Inspect requests for privacy and accidental proxy use. Restore Hacker News through its API. Replace Nation and Sports with Rappler Philippines and iGaming Business Philippines directly.
- **Release.** Keep automatic CI on desktop and Pixel Chromium. WebKit remains optional in Actions and part of the full local suite. Before merging, run the deterministic suite and live preflight against the local candidate. After an authorized merge, verify the deployed SHA and run live checks against Pages on desktop Chromium, phone Chromium and phone WebKit. Report unavailable sources separately from layout failures.

See the [implementation plan](../plans/2026-12-29-eight-visualizations.md) for the proposed task order and verification steps.

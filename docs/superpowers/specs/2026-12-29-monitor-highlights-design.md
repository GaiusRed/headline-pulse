# Headline Pulse · Second-monitor layouts and highlights

**Approved · 29 December 2026 · `feature/monitor-highlights` · base `0d71f07`**

A reader should be able to leave any of the eight views on a second monitor, spot subjects they follow and read a clipped headline without leaving the page. The headline's weight still answers how it ranks among the selected stories. A highlight answers whether it matches the reader's interests.

This design extends the [eight-view design](2026-12-29-eight-visualizations-design.md). Keep its selection, sorting, arrival history, settings, motion, accessibility and delivery rules except where this document changes them.

## Approaches

| Approach considered | Tradeoff |
| --- | --- |
| Automatic density alone | Adjusts to the window but gives the reader no way to choose more breathing room. |
| Fixed density presets | Predictable spacing, but the reader must adjust it when the window changes shape. |
| **Adaptive layout with a manual override, selected** | Each scene fits the available rectangle. The reader can adjust spacing independently of browser zoom. Each scene needs checks at several aspect ratios. |

The reader accepts zooming out. Preserve the **14 CSS px title minimum** and **12 CSS px source minimum** at every setting. The site respects the browser's zoom. It never forces a zoom level or scales down a finished scene to hit a count.

## The second monitor

The supplied screenshot includes browser chrome and a sidebar. The estimated content viewport is **1032 × 872** at 100% and roughly **1540 × 1302** CSS pixels at 67%. Both are close to 1.18:1 before the site toolbar. Use these estimates as test sizes. Adapt to the available space on any device.

In a Playwright reproduction with 80 fixture stories, Weights order, reduced motion and unavailable imagery, the current Cutout fit 38 links at the smaller size. At the larger size Warp fit 66 and Pulse 75. Geode and Pinboard fit 80 links but extended a few pixels below the viewport. Counting anchors alone misses clipped sources, obstructed controls and unnecessary scrollbars.

**Default Auto behavior**

- At 1032 × 872, keep a balanced composition, clear source lines and reachable controls. Allow vertical scrolling. Preserve all selected stories and avoid horizontal scrolling, clipped controls, overlapping labels and dead space left by a wide-screen layout.
- At 1540 × 1302 and 1920 × 1080, fit all 80 standard stories and their source lines below the toolbar without scrolling. This applies to every sort in Auto. Clamping long desktop titles remains acceptable with the reading panel below. Additional feeds may extend the scene vertically.
- Measure usable width and height after the toolbar, insets and scrollbar. Adapt to resizing, sidebars and zoom without checking the monitor model. Use the compact picker before the controls collide. Keep Pause, Sort and Settings reachable. Retain the first visible story and offset where possible.
- Adjust scene geometry first. Reduce optional art, margins and gaps before clamping titles. Keep 44 × 44 CSS px minimum targets, 4.5:1 text contrast, and full wrapping on touch devices. Never hide a story to fit a decoration.

**Proposed controls.** Add Density to Settings with Auto as the default. Comfortable permits more vertical scrolling for more of each headline. Dense trims whitespace and optional art to fit more lines and stories. Both still adapt to the viewport and respect the same minimums. Store the choice locally. Keep the current mobile reading behavior in every mode.

## Highlights in Settings

```text
Density        [ Auto                 ▾ ]

Highlights
[ Word or phrase                ] [ Add ]
[ Philippines × ] [ Casino × ] [ AI × ]
Matches any part of a headline, ignoring case.
```

Start with an empty list. Add one literal word or phrase with Enter or Add. Trim outer whitespace, ignore blank entries and prevent case-insensitive duplicates. Preserve the first spelling for display. Give each removal button a name such as “Remove Casino highlight”. Wrap long terms and keep keyboard focus near the edit. Removing the last term clears all visual marks.

Match the **full headline** before truncation, even if a match is beyond the ellipsis. Any matching term qualifies. For example, `AI` matches `OpenAI` and `rail`, and `C++` matches those literal characters. Search titles only. Use Unicode-aware case-insensitive literal comparisons. Treat input and feed text as plain text. Keep the original display text, merge overlapping match ranges for emphasis and show one scene cue per matching article. There is no match quota. Every article may match.

Save the list and density in the existing `headline-pulse` settings entry. Validate both independently on load. Preserve old preferences, handle malformed values and reuse the in-memory fallback and warning if storage fails. Keep terms and match history off the network. Editing highlight terms never triggers a feed or image request.

Apply edits immediately to the visible selection, including while paused. Recheck changed titles at the same URL and new stories on refresh. Preserve membership, score, rank, power, geometry, sort, random keys, focus, arrival counts and remaining shuffle time when highlights change. A highlight never triggers an arrival effect. Expose the match in the link's accessible description alongside its publisher. Keep its full title as the accessible name.

## Reading a clipped headline

Hovering or focusing either line of a clipped article opens one floating panel. Display the full title and publisher with every matched substring emphasized. The article remains the only link. Clicking it still opens the canonical URL in a new tab.

```text
┌─────────────────────────────────────────────┐
│ Hong Kong home prices ease for a second     │
│ month in a row                              │
│ CNA                                         │
└─────────────────────────────────────────────┘
            ▾
  Hong Kong home prices ease for a second month in…
```

The text illustrates the interaction. Use the exact feed title in production. Match the scene's palette and typography with an opaque, high-contrast backing. Place the panel outside clipped scene layers. Prefer space above or below the link, then shift it inward at an edge. Keep it clear of the toolbar and pointer. Wrap long words. For an exceptionally long title, constrain the panel to the viewport and allow scrolling.

Keep it open while hovered or focused, including while the pointer crosses into the panel. Dismiss with Escape, on leaving both areas or when the story disappears. Reposition on resize and dismiss on a view change. Preserve the existing reading hold and remaining shuffle time. Avoid duplicate screen-reader text, extra tab stops and layout shifts. Touch readers get the full wrapped title and one-tap navigation.

## The eight views

Each match has a persistent shape or texture so it remains recognizable in Still mode. Preserve the original weight cues and keep the words stationary. Use subtle movement only where it adds information. When many stories match, share animation timing and limit simultaneous moving accents. Every static mark stays visible.

### Geode

**Highlight.** Trace a gold mineral vein just inside the facet perimeter. A small glint can travel along it. Keep the bevel and frost level tied to weight.

**Further improvements.** Give each feed a consistent crystal structure, such as quartz, obsidian, amethyst or emerald. Refract the moving light through internal planes, with slight color separation at edges. Keep the text area sharp. Rebalance the seed grid for near-square screens so the last row fits without shaving pixels off its labels.

### Cutout

**Highlight.** Draw a fluorescent yellow marker stroke behind matched text and a red editorial asterisk in the margin. Keep the asterisk visible even when the matched word is clipped. Use dark ink over the marker.

**Further improvements.** Add letterpress impressions, uneven ink and subtle registration errors. Render permitted publisher and Picsum images as monochrome engravings with crosshatching or dithering. Keep Picsum attribution. On a batch of arrivals, let one press roller reveal fresh ink with registration marks at the page edges. Keep the global leader centered in a horizontal clipping in every sort. Repartition the surrounding columns to suit the aspect ratio.

### Pinboard

**Highlight.** Use a red pushpin with a distinct head shape, a translucent marker stroke and a hand-drawn exclamation point. Preserve pin size as a weight cue.

**Further improvements.** Shift from morning blinds to afternoon shadows and evening desk light using local time. Add dimensional binder clips, staples, magnets and tape with contact shadows. Let older notes yellow, curl at the corners and develop faded ink or coffee stains. Use publication age when known and a neutral treatment for undated headlines. Keep the text contrast intact. Reserve room for rotated corners and attachments before placing snapshots.

### Warp

**Highlight.** Give the existing star a smaller gold companion with a fine orbit and a short trail. In Still mode, show both stars and the orbit.

**Further improvements.** Travel between procedurally varied systems with different planets and nebula colors. Occasionally pass a station, derelict spacecraft or monolith. A wormhole folds the background into concentric tunnels and reveals the next system. Keep labels fixed during flight. Fit the spiral to independent horizontal and vertical radii, reserving the outermost labels before allocating the central flight path.

### Blueprint

**Highlight.** Trace an orange scalloped revision cloud along the inside of the room boundary. Leave the wall dimensions, usable area and door routes intact.

**Further improvements.** Vary the floor plan among offices, hospitals, hotels, research facilities and museums. Use furniture and symbols appropriate to each building. Let occupants meet, wait for lifts and take stairs. Fill spare space with scale marks, dimensions, compass roses and drafting annotations. Keep the building stable through identical reads. Fit wings and corridors to the viewport while preserving the approved relationship between room area and weight.

### Neon

**Highlight.** Ring a matching sign with warm-white marquee bulbs. Chase a short run of bulbs around the edge without flashing the letters.

**Further improvements.** Keep the permanent sunset and clear central street. Add layered skylines, elevated highways, rooftop water tanks, vents and windows that light independently. Vary street activity with taxis, delivery drones, steam and occasional flying vehicles. Rotate original animated landmarks among the existing koi, a dragon winding between buildings, a jellyfish, a lucky cat and a phoenix. Narrow the street before squeezing the sign text. Keep the skyline above the signs on phones. Leave the umbrella figure out.

### Pulse

**Highlight.** Show an amber double spike in the ECG rail and a distinctive rank marker. Keep the global rank numeral visible and distinguish the double spike from an arrival ripple.

**Further improvements.** Stack the existing 60 one-minute arrival bins by feed. Retain gaps, observed zeros and the accessible summary. Add a small rank sparkline to each story, with better ranks higher. Keep the graph compact and reserve title and publisher space first. Choose the column count from available width and row capacity. Four columns of 20 rows are a candidate for the zoomed second monitor. Retain the single phone list.

**Proposed history rules.** Keep up to one hour of in-memory history across views. Count each arrival once using the existing activity rules. Store the last settled global rank per URL per observed minute, updating the current minute as rankings change. Show a dot for one sample and a break for absence or an observation gap. Sort and highlight changes add no rank movement. Expire old samples and clear history on reload. Identify feeds in the graph by their existing colors and provide a text breakdown.

### Kraken

**Highlight.** Place a gold pearl in a small curling tendril beside the headline. A few luminous bubbles can escape from it. Keep the normal arm and gaze response on hover and focus.

**Further improvements.** Descend through sunlit water, twilight, midnight and the abyss, then return gradually. Vary encounters by depth with rays, whales, anglerfish, giant jellyfish and distant submarines. Reveal wrecks, vents, ruins and luminous reefs behind the arms. Animate individual pigment cells in traveling patterns driven by the existing feed activity states. Preserve the distinction between a match, a genuine burst and a passing creature. Fit the mantle and arm paths around reserved labels and keep the winding phone layout.

## Shared behavior and boundaries

Use the existing shared selection, native article renderer, lazy scene modules, activity history and motion controller. Compute matches once per title and term set. Pass the result to each scene and the reading panel. Keep highlight updates separate from geometry changes so a term edit cannot reposition stories, regenerate a scene or restart photos. The plain-link fallback must remain readable and indicate matches.

Use the existing motion levels, frame caps, pause, hidden-tab suspension, reading holds and system reduced-motion override. Reuse the current ambient event schedule for encounters. Animate only visible decoration. Under load, drop optional particles, reflections and scenery before compromising input, text or static highlights. Share one animation clock across the articles. Keep illustrations original and local, with no new external service, permissions or runtime dependency.

Preserve the existing eight sources, feed editing, Hacker News API, optional proxy, canonical links, photo privacy settings, all 23 view and sort combinations, 56 directed transitions and GitHub Pages deployment. No ranking changes, filtering, alerts, user accounts or synchronized preferences. Exact artwork, easing, breakpoints and internal module boundaries remain implementation choices.

## Acceptance checks

1. **Monitor fit.** Use eight controlled feeds with twelve items each. Check all 23 combinations at 1032 × 872, 1540 × 1302, 1366 × 768 and 1920 × 1080. Exercise nearby aspect ratios, resize, sidebar changes and all density settings. At both large targets in Auto, measure 80 distinct links, 80 source lines and controls within the viewport. Check the smaller sizes for readable scrolling. Verify actual text bounds, hit targets and contrast with imagery loaded, disabled and blocked. Review Cutout in Weights against the supplied composition.
2. **Matching.** Exercise empty, duplicate, mixed-case, partial, phrase, overlapping, punctuation, Unicode and markup-like terms. Test zero, one, several and all 80 matching articles, including one URL with a changed title. Check add, remove, reload, old or corrupt preferences, denied storage and live edits while paused. Verify no term leaves the browser and no extra requests result.
3. **Independence.** Compare URLs, positions, scores, ranks, weights, source lines, room areas, random keys, graph counts and active timers before and after term edits. Test matches beyond the ellipsis. Review every treatment in motion and Still with low, middle and high weights.
4. **Reading.** Check hover and keyboard focus at all four edges, including the centered lead, angled notes and long unbroken titles. Verify the whole title and publisher remain reachable, the panel dismisses reliably, and neither hover nor focus shifts neighboring links. Test Escape, one-click opening, held updates, resize, shuffle and removal.
5. **Scene behavior.** Use controlled time for lighting, note aging, encounters, transitions through ocean depths, arrival effects and history expiry. Check rank gaps, feed totals, no replay after pause and no growth in listeners, animation loops or retained history over repeated view changes.
6. **Release.** Run the existing local Playwright matrix on desktop Chromium, Pixel 7, iPhone SE, iPhone 13 and iPad Mini profiles. Cover portrait and landscape, touch scrolling, wrapping, one-tap links and compact Settings. Keep automated Actions on desktop and Pixel Chromium, WebKit optional in Actions, and the existing live preflight and post-merge Pages checks. Physical devices are outside scope.

# Headline Pulse

Approved design · 28 December 2026

Leave the page open on a second monitor. A glance should answer two questions. What just broke? What else came in recently? The headline itself opens the publisher’s article.

## Pulse view

Use a near-black canvas with a thin vertical wave of luminous dots running down the left quarter of the screen. Each visible story has a crest on the wave. Its headline starts just beyond that crest. The newest headline sits near the upper third in large warm white type, with a coral crest. Older headlines trace a shallow curve down the screen, gradually shrinking to a readable minimum. No tiles, article summaries, timestamps, badges or thumbnails.

    ·
      ·
          •────  Observatory releases first images of a newborn star
        ·
      •──  Coastal rail line reopens after winter storms
     ·
       •──  City turns unused parking lots into gardens
      ·
     •──  Solar ferry begins first passenger service
    ·

The sketch shows resting positions. Motion carries the signal, inspired by the staggered sequences on [Anime.js](https://animejs.com/).

1. A new arrival sends a coral ripple up the dots over 300 ms. The incoming headline rises a short distance into focus as a whole, so readers can read it immediately.
2. Older headlines glide down to their next positions, starting 40 ms apart. The bottom story fades out. Settle within about 900 ms.
3. A burst produces one wave and one rearrangement. The newest story leads. Late stories enter at their chronological rank. A repeated response produces no motion.

Keep text horizontal. Measure wrapped lines to prevent collisions. Show as many complete headlines as fit. On narrow screens the wave contracts into the margin. Freeze rearrangement while a link has keyboard focus or the pointer rests on it. Honor reduced motion with instant changes.

## Spotlight view

**Spotlight** centers one large headline inside a loose halo of dots. Every 12 seconds the halo contracts and expands as the next of the ten most recent headlines appears. A fresh lead takes the next turn. This view favors distance reading. Pulse favors scanning several stories at once.

A small control strip appears on pointer movement, touch or keyboard focus. It offers view selection, pause and settings. Pause freezes polling and motion. Resume checks immediately. Keep failures visible through a small status control with details in settings.

## Visualization modules

Ship Pulse and Spotlight as separate modules under `site/visualizations/`. A registry in `index.js` supplies the picker label, stable ID and lazy import for each view. Adding a view requires one module and one registry entry. The app owns polling, preferences, pause state and the ordered headlines.

Each module exports `mount(container)` returning an instance with `update(headlines)`, `pause()`, `resume()` and `destroy()`. Switch views without restarting polling or losing the current stories and pause state. Destroy the previous instance’s animations, timers, observers, listeners and DOM. Only the latest selection may mount, even when imports finish out of order.

Use [Anime.js](https://animejs.com/) for both views. Load one pinned copy asynchronously from jsDelivr with an integrity check. Omit credentials and referrers from the CDN request. Never send feed URLs or preferences to the CDN. Show usable headline links while the library loads. If the CDN or selected module fails, keep the links, settings and polling working without animation. Preserve the saved selection and respect reduced motion.

Load additional libraries only when a view needs them. D3, Three.js and PixiJS are candidates for future views. The first release makes no requests for them.

## Default sources

Start with eight sources. Show categories and feed controls in Settings. Readers can remove any source and restore individual defaults. Custom feeds use their feed titles and do not need to fit a default category.

| Category | Source |
| --- | --- |
| World | [The Straits Times World](https://www.straitstimes.com/news/world/rss.xml) |
| Nation | [The New York Times U.S.](https://rss.nytimes.com/services/xml/rss/nyt/US.xml) |
| Business | [CNA Business](https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6936) |
| Technology | [Hacker News front page via Algolia](https://hn.algolia.com/api/v1/search?tags=front_page) |
| Entertainment | [Pitchfork News](https://pitchfork.com/feed/feed-news/rss) |
| Sports | [ESPN](https://www.espn.com/espn/rss/news) |
| Science | [WIRED Science](https://www.wired.com/feed/category/science/latest/rss) |
| Health | [The New York Times Health](https://rss.nytimes.com/services/xml/rss/nyt/Health.xml) |

**Hacker News API exception.** Use the same Algolia front-page request for the Technology default and for Hacker News added in Settings. Before fetching XML, parse the submitted URL and match the exact hostname news.ycombinator.com. Accept the bare hostname too. Show “Hacker News · Front page (API)” before adding it, including for section URLs. Treat all such entries as one source. Re-enable a removed default instead of duplicating it. Keep other hosts on the standard feed path.

Send only the fixed front-page query to Algolia. Never forward the submitted URL or its parameters. Read title, url and created_at from each hit. Skip missing titles, absent or unsafe URLs and Hacker News discussion links. Apply the usual deduplication, refresh, backoff and stale-result rules. Disable the XML proxy option for this source.

## Article links

Read RSS item links and Atom entry HTML alternate links. Prefer an explicit publisher canonical link when supplied. Resolve relative links, reject unsafe schemes, feed URLs and XML self links, and skip entries without a usable article destination. Render titles as plain text in native links opening a new tab. Never fall back to a channel homepage, GUID or enclosure. A feed can supply a redirect or tracking parameters. The browser cannot reliably inspect every destination’s canonical metadata across origins.

## Optional CORS proxy

In Settings, let the reader enter one HTTPS proxy URL template such as `https://proxy.example/feed?url={url}`. Require exactly one `{url}` in the path or query and a fixed host. Reject embedded credentials and fragments. Substitute the percent-encoded feed URL. The endpoint must allow cross-origin reads and return raw RSS or Atom XML.

Each feed starts in Direct mode. If a read fails, offer “Use my proxy” for that feed after configuration. Explain that the operator can see the full feed URL and change the returned content. Use only public feed URLs and endpoints that require no secrets. Never forward a feed automatically. Store the template and per-feed choices locally. Changing or clearing the endpoint resets those choices to Direct and discards pending proxy responses.

Apply the same timeouts, retry limits, credential and referrer policy, XML validation and link checks to both modes. Resolve relative links against the original feed URL. Open articles directly. Report proxy errors on the affected feed and offer a return to Direct.

## Refresh and privacy

Check enabled feeds on load and every 5 seconds by default. Offer 5, 15, 30 and 60 seconds. Revalidate cached responses, avoid overlapping requests per feed, time out stalled reads and back off on failures or rate limits. Respect publisher polling requirements. Browsers can throttle background tabs. Check again on return.

Merge by article URL and sort newest first with stable ties. Put undated items last. Keep the last successful entries in memory through temporary failures. Explain blocked feeds, offline status and empty selections separately. Retry transient failures automatically.

Settings lets readers remove and restore defaults and add or remove public HTTPS feeds. Save choices, interval and view in localStorage. Continue in memory with a warning if storage fails. Removing a feed clears its results and ignores outstanding responses. Omit credentials and referrers. Direct requests go to the selected feed hosts or Algolia. Only explicitly selected feeds go to the configured proxy. No analytics, accounts or cloud sync.

## Deployment

Serve static HTML, CSS and JavaScript from the GaiusRed/headline-pulse GitHub Pages subpath. GitHub Actions deploys on push or manual dispatch. The browser fetches feeds and updates the display without reloading. Keep headline links in the DOM and draw decorative dots separately.

## Feed management acceptance tests

Start each scenario independently with empty local storage, eight enabled defaults and no proxy. Check the active sources in Settings and the browser’s network requests. Use controlled responses with distinct recent headlines so the results are visible in Pulse.

### 1. Remove and add Hacker News

1. Remove Hacker News. Confirm seven active sources. Its headlines disappear immediately, late responses stay discarded and subsequent checks omit Algolia.
2. Reload and confirm Hacker News stays removed. Add `news.ycombinator.com` through the ordinary feed field. Confirm the preview identifies the front-page API and the count returns to eight.
3. Add `https://news.ycombinator.com/rss` again. Confirm a single Technology entry and one Algolia request per eligible refresh. No RSS or proxy request should go to Hacker News. Open a headline and verify the external article opens in a new tab.
4. Reload and confirm the restored source still uses the API. Check that a lookalike hostname or a URL containing the domain only in its query never selects Algolia.

### 2. Replace Nation and Sports with Philippine news and casino coverage

1. Remove The New York Times U.S. and ESPN. Confirm six sources remain, including The New York Times Health. Both removed feeds stop polling and their stories disappear. A late response cannot restore them.
2. Add [Rappler Philippines](https://www.rappler.com/philippines/feed/) directly. Confirm the seventh source supplies Philippine headlines and links open on Rappler.
3. Add [iGaming Business Philippines](https://igamingbusiness.com/region/asia/philippines/feed/) directly. Confirm eight active sources. Open a casino headline and verify it goes to an article on igamingbusiness.com.
4. Reload. Confirm the six retained defaults and both replacements persist. Verify the browser fetches both replacement feeds directly and makes no requests to the removed feeds.

Repeat this scenario on GitHub Pages with no proxy configured. Both live feeds must return usable headlines before and after reload. A blocked direct request fails this check.

## Other release checks

- Switch views repeatedly, including while paused and during a slow import. Verify one active view, one polling loop and no leftover animations or rotation timers.
- Block the CDN, serve a bundle that fails integrity validation and fail a view import in separate tests. Confirm fresh headlines still appear as working links and Settings remains accessible.
- Verify the published site loads Anime.js once per page, requests only selected view modules and animates both views.
- On the published Pages site, verify all eight defaults supply usable article links without a proxy. Observe repeated browser requests without a deployment.
- Test missing Hacker News links, API errors and recovery.
- Test RSS and Atom fixtures with article, channel, self, invalid and duplicate links. Verify the headline opens the article in another tab.
- Simulate one arrival, a burst and an unchanged poll. Verify ordering, a single transition per batch and no collisions at desktop and phone widths.
- Verify both views, keyboard operation, reduced motion, pause, saved choices, blocked feeds and recovery.
- Test a blocked feed with a mock proxy. Verify no disclosure before opt-in, correct encoding of query parameters, persistence, endpoint reset, malformed responses and direct article navigation. Confirm other feeds stay direct.

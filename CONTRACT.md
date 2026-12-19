# The Placecard kit contract

This page is what `@pincast/placecard-kit` promises the apps that use it: what goes in and what comes out, the faces, the theme tokens, the events, what the kit never does, and how versions move. The version number protects everything listed here. For the full detail, read the types in `contract/` and the `.d.ts` file beside each module.

## 1. What the kit is

- One card table that every app shares: piles, filters, sorts, the card-size slider, the hand, the open card and the planner. It behaves the same everywhere, and each app brings its own data, faces, theme and words.
- Pincast's own apps use the kit exactly as any other app does, through `createTabletop(config)`.
- It's plain Vue and JavaScript with TypeScript types, and it brings no Nuxt, router, auto-imports, mapbox-gl or keys. It sets nothing on `<head>` or `<html>` except through the host hooks (section 2).

## 2. The entry: `createTabletop(config)`

```js
import { createTabletop, Tabletop } from '@pincast/placecard-kit/vue'

const tabletop = createTabletop(config)   // throws one TypeError that lists every config problem
// <Tabletop :tabletop="tabletop" />, with TtTable's slots
```

It returns:

- `contractVersion`, and `config` as given.
- `collection`: a shallow ref, null until loaded. `loading` and `error` are refs.
- `load()`: runs `config.source.load()`, one call at a time (a second call while one runs gets the same promise). It checks the collection, and on a problem it sets `error` and returns null. Otherwise it adds `faces: config.faces` when the collection has none, then keeps the collection and returns it.
- `table`: a shallow ref of the mounted table's handle (`t`, `T`, `change`, `openCard`, `deal`, `openNest`, `closeNest`, `over`, `pop`). `Tabletop` sets it on mount and clears it on unmount.
- `hand`: the hand under `config.hand`: `hand`, `ready`, `key`, `count`, `has`, `add`, `remove`, `move`, `toggle`, `restore`, `clear`.
- `plan(input, meta)`: the planning mode's solver. `day` returns a plan record (meta gives `id`, `set` and `madeAt`); `path` returns a promise of `{ record, geometry, timingError }`, plus `vias` and `transit` when the input asks for them (section 8). It throws when the config has no planning mode.
- `Tabletop`: the component. Its props are `tabletop` and `autoload` (default true: `load()` on mount when there's no collection yet). Its root is `TtTable`, so a class, listeners and any `TtTable` prop the config doesn't hold reach the table, and every slot passes through.

  **Slots and Vue's production build.** `Tabletop` hands its slots to `TtTable` from a render function. When `Tabletop` renders again (the collection loading is the first time), Vue 3.3 drops the marker that says the slots are compiled, so from then on `TtTable` patches them with a full diff. Earlier fast patches can leave static elements nested inside a slot without their DOM node, and the first full patch that inserts or removes something inside one throws. After that the table stops updating. GTFO's hand bar hit this on 12-09: its fan, a `v-for` inside static wrappers, never showed the first card added, and Wrap & Send never reached the wrap screen. Keep a slot's changing markup (`v-for`, `v-if`) out of static wrappers, or put the slot's insides in their own component, as GTFO's `GtfoHandTray` does. Vue's development build keeps those nodes, so vitest and `nuxt dev` never show the bug: check such a slot on a preview or production build by adding a card and watching the console. The VeryThere planner's slots pass this check.

- `dispose()`: stops the hand's watchers. Inside a component's setup they stop with the component anyway.

### Config keys

`ttConfigErrors` refuses an unknown key at any level below, and a value of the wrong kind.

| Key | Required | What it is |
|---|---|---|
| `contract` | yes | The contract major the app was built for, a whole number. A different major from the kit's throws. |
| `app` | yes | The app's id: lowercase letters, digits and hyphens, 1 to 32 (`TT_APP_ID_RE`, `/^[a-z0-9-]{1,32}$/`), the shape of a Placecard registry id. `TT_APP_IDS` (`treehopper`, `verythere`, `studio`) names Pincast's own apps as examples and gates nothing. |
| `source` | yes | `{ load }`: returns the collection, or a promise of it. The kit fetches nothing itself. |
| `faces` | yes | The faces the cards may take: an object keyed by face id, or a list of `{ id }`. A kit face (`TT_FACES`: `stop`, `destination`, `treehopper`, `studio`) takes `{}`, and never a `base` or a `component`. The app's own face, under an id of `TT_FACE_ID_RE` (`/^[a-z][a-z0-9-]{0,31}$/`), gives `base` (a kit face draws it) or `component` (the app's Vue component draws it); given both, the component draws. Any entry may set `print` (a boolean), the open card's print motion for that face, and `feel` (a boolean, 1.24.0), where the light and the press land on it. Every face the cards take goes here, the default included: `stop` for a card that names none and whose set names none, `destination` for a card from the `registry` subpath unless its set or app names another. `createTabletop` refuses an empty `faces`, and `load()` refuses a card whose face isn't here, so an app whose registry cards all take the default still writes one line: `faces: { destination: {} }`. Declare them once; the collection doesn't need to repeat them. See section 6. |
| `theme` | yes | `{ class, fonts?, htmlAttrs? }`: the class on the table root that supplies the theme tokens (section 5; never `tt`), its font stylesheets (https URLs, or `{ key, href }`) and its `<html>` attributes. Left out, `fonts` is the Card room's, the fonts the theme tokens name; `fonts: []` turns them off. The table hands the fonts and attributes to the host's `head`. `TT_CARDROOM_THEME` is the Card room's. |
| `hand` | yes | `{ key, scope, store? }`: the storage key and the hand's scope (each a string, a ref or a getter), and a `{ get, set, remove }` store (default `safeLocal`, localStorage that never throws). The kit keeps the stored shape, `{ v: HAND_V, zone, entries }`. |
| `modes` | yes | `collection: true`, `planning`, or both. `planning` is `{ solver: 'day', rules }` (rules: the app's `DayRules`) or `{ solver: 'path', directions?, transit?, transitAsk? }` (`transit`: the app's `TransitRouter`; `transitAsk`, 1.10.0: how the path asks it; section 8). |
| `table` | no | `{ key, widths: { phone, laptop }, stacked, only }`: the storage key of the remembered view, the starting card widths in px, whether piles open stacked, and the table's own filter (a function of a card). |
| `labels` | no | The table's words, each a string, and `groups`: `{ [group id]: label }`. Unset, the kit's English. |
| `links` | no | `{ back: { label, href }, empty: [{ label, href }] }`. |
| `groups` | no | The groupings offered, from `TT_GROUP_IDS` (`set`, `app`, `kind`, `rarity`, `area`, `none`). The first is the starting one. Unset, all of them but `area` (1.20.0), which a host names to offer. |
| `sorts` | no | The sorts offered, from `TT_SORT_IDS` (`newest`, `rarest`, `name`, `number`). `newest` starts when offered, else the first. |
| `filters` | no | `{ facets, missing, search }`: which of `TT_FACET_IDS` (`from`, `set`, `rarity`, `kind`, `interests`, `area`, `flag`) get chips; `missing: false` drops the Missing chip; `search: false` drops the search. `area` and `flag` (1.20.0) read the card fields `area` and `flags`, so they show no chip on cards without them. |
| `map` | no | A component that draws a day or the cards' marks from the kit's query. |

### The collection

`source.load()` returns:

```js
{
  apps: [{ id, name, color, site }],         // color: the app's mark, any CSS color
  sets: [{ id, app, name, meta: { face } }],
  rarities: { [appId]: ['Common', 'Rare'] }, // each app's rarity names, in order
  cards: [{ id, app, set, face, title, rarity, number, held }],
  faces,                                     // optional: the faces, as in config.faces
}
```

- A card's face is its own `face` when that names a kit face or one of the app's own faces, else its set's `meta.face` by the same test, else `stop` (`ttFaceOf`). The app's own faces are the collection's `faces`, which `load()` fills from `config.faces` when the collection has none.
- `load()` checks the lists, `rarities`, and that every card's face and every set's `meta.face` is in `config.faces` (`ttCollectionErrors`, at most 20 lines and a count of the rest). It reads each card's face the way the table will, so a card that takes the app's own face from its set passes with that face declared only in the config.
- `held: false` is a missing card. The table counts it under the Missing chip once the person holds another card from its set.
- The card fields the kit reads are typed in `core/core.d.ts` (`TtCoreCard`). The Studio face also reads `find`, `place` and `inset`. A held Studio card with no `find` stamps its first-find date alone, centered where the number goes, with no "No." and no number box, and one with neither a `find` nor a date gets no stamp, as `ttStamp` (1.19.0). The date-alone stamp is for the kit's own "No.": a face whose `labels.no` is another word (GTFO's "Gift") keeps the number layout with its word and an empty box, as 1.18.0 drew it, unless the card sets `find: false`. `find: false` marks a card that is never numbered: its empty spot prints no "No." and no rule for one (1.19.0). Unset, the spot is as before.
- `openBack: true` on a Studio card with `held: false` opens its back for an editor (1.19.0): the stat values and the story show, and no lock. The found line still reads "Not yet found", the punch stays off and the front keeps its empty spot, with no stamp and no date. The root takes `data-open`. The app sets it on its server, for an editor only; the kit never decides who is one. On a held card, a card without it and every other face, nothing changes.
- Two card fields give a card the timeline back (1.23.0): `backMode: 'timeline'` and `timeline`, a list of `{ when, text }` rows, oldest first as written. Such a card has no narration (`ttNarrated` is false), and every face draws the rows on its back under `labels.timeline` (section 6), cleaned as `ttTimeline` cleans them (section 3). Rows without `backMode: 'timeline'` draw nothing, and any other `backMode`, or none, is the back as before.
- A card's dates print the date part as given. A card that sets `tz`, an IANA time zone (`'America/New_York'`), prints a time with `Z` or an offset on its day in that zone: a card collected at 8:56 PM in New York, stored as `2026-12-05T01:56:00Z`, prints 4 Dec. A bare day (`2026-12-04`) and a time with neither never move, and a zone the runtime doesn't know leaves the date as given (`ttDayIn`, `ttTzOk`). Without `tz`, every date prints as it did before 1.17.0.
- Three photo fields, each off until a card sets it (1.18.0): `imgFocus` is the photo's focus point, percents or keywords only (`'50% 30%'`, `'center top'`; `ttImgFocus`), drawn as its `object-position`; `caption` is a chip on a photo front's foot, above the credit, two lines at most, gone on a tile; `creditHref` (http or https; a bare host takes https) makes the credit a link, on the art and on the back, on a face `TtCard` or `TtStage` draws. A table's tiles keep the credit as text.
- An app's mark is its `color` in `apps`. The Studio face always prints the app's `name` and `site` on its foot, the site without `https://`. On an open card the name links to the site, in a new tab.

### Host hooks

Once per app, before the first table renders, `setTtHost({ head, distUnit, lock })` (from `vue`) gives the kit:

- `head(entry)`: your app's way to add a link or `<html>` attributes to the page. The table hands it the theme's fonts and attributes, and each face's fonts once a card that needs them is on the table. A collection that arrives after the table renders, as `Tabletop`'s does, brings those face fonts in one more entry. The kit calls `head` while one of its components is the current instance (in its setup or a lifecycle hook), so `useHead` works as your `head`.
- `distUnit`: `{ unit, toggle }`, your app's stored distance unit and its toggle.
- `lock(on)`: your page lock, called while an open card, a day or a path covers the table. `ttHtmlLock` is the Card room's: it sets `data-tt-locked` on `<html>`, which `table.css` reads.

With no host, there are no head entries, the distance unit is `mi` for the page, and nothing locks.

## 3. The subpaths

| Subpath | Holds |
|---|---|
| `core` | Framework-free ESM: the table's logic, piles, filters, the hand, face logic, map marks, the config and collection checks, the token and class lists, safe storage, the pack's look, the emergence's box and frames, the card's feel and turn (`ttFeelOn`, `ttPrint`, `ttTurn`, 1.24.0). Runs in Node. |
| `vue` | `createTabletop`, `Tabletop`, `TtTable`, `TtFace`, `TtCard`, `TtStage`, `TtRail`, `TtRuler`, `TtSearch`, `TtDay`, `TtPath`, `TtPack`, `TtEmerge`, the moderation parts (`TtReport`, `TtModChip`, `TtModHide`, `TtModSwitches`, `TtModQueue`), `TtEditorTag`, `useTtTable`, `useTtHand`, `useTtStory` and the host hooks. Vue `>=3.3.4 <4` is the one peer; the `.vue` files ship as source. `vue/*.vue` and `vue/*.js` import one file at a time. |
| `css/*` | `table.css` (the mechanics tokens and every rule; reads tokens only), `themes/cardroom.css` (the Card room theme), `cardroom.css` (the two joined; `TtTable` loads it), `moderation.css` (the moderation parts, `--tt-mod-*` tokens only). |
| `planner` | The plan record (version 2), its validator and `upgradeV1()`, the `path` and `day` solvers, `planInput`, `DayRules`, the Directions adapter's interface, the transit router's interface and its OpenTripPlanner helpers (`buildOtpPlanQuery`, `otpPlanToLegs`, `decodePolyline`), and the clock helpers the time rule reads (`wallOf`, `epochOf`, `clockAt`, 1.8.0). Server-safe, no map library. |
| `contract` | TypeScript types: the config, the collection, the record, theme token names, the moderation shapes. |
| `nav` | `createNavFollower(map, opts)`: a walking camera that turns the map to the route ahead and moves the camera and the person's dot in the same frame. `arriveCamera(map, lngLat, at, opts)`: the move that frames a stop as its card comes up (below). `createMoveHeading(opts)` (1.21.0): a walker's real direction from recent GPS fixes, for a page that turns the map while the walking camera is stopped. Its only dependencies are seven `@turf/*` packages. |
| `arrival` | One arrival check for every app, with each app's rule as config: `checkArrival`, `holdArrival`, `arrivalStep`, `observeArrival`, landing by linger and tap (`landBand`, `landStep`, `holdLanded`, `checkLanded`, on by default, below), and Placecard's own rule (`placecardRule`, `pcCollectCheck`). Server-safe. |
| `conformance` | `ttConformance`, the shared vitest suite every app runs, its framework-free checks, and `modConformance` for an app's moderation wiring. |
| `moderation` | Framework-free ESM for your server: the moves and states, `createModeration`, `ntfyAlert`, with types. |
| `registry` | Framework-free ESM with types: Placecard registry data mapped into the kit's cards and collections (below). Fetches nothing. |
| `share` | Framework-free ESM with types: one-tap Share, the device's share sheet with a card's image as a file and a caption with its link (below). |
| `gift` | Framework-free ESM with types: a walk given as a gift, the platform default every app uses. Its From, To, contact and note fields cleaned and checked (`giftFields`, with error codes), and the text message and email links that send it (below). Sends nothing. |
| `sql/*` | `moderation.sql`, the moderation core's Postgres tables, as text. |

Every JavaScript subpath exports `CONTRACT_VERSION`, and a kit test fails when any of them differs from `package.json`'s version.

What stays in each app: its source adapters (for registry data, its `registry` options), its `DayRules` values, its map, its theme, its words, the numbers in its arrival rules, and the code that reads its own routes.

### Landing: linger and tap

Two more ways to reach a place besides the reach, on for every app unless its rule turns them off. Both read the distance on a live reading only, at any accuracy, and both only land the player: what landing does (the card comes up, In range shows) is the app's, and a collect after it is still the player's own press.

- **Linger:** inside the reach plus `linger.padM` for `linger.s` seconds.
- **Tap:** inside the reach plus `tap.padM` for `tap.s` seconds, and a tap on the place's mark. A tap before the time waits for it.
- A band's clock starts inside its edge and keeps running `slackM` past it, so a reading that wobbles across the line doesn't start it again. Landed, the arrival holds `holdPastM` past that.
- The default, `ARRIVAL_LAND`, is Treehopper's: linger 7 m past the reach for 15 s, tap 17 m for 5 s, slack 5 m, hold 7 m past. On Treehopper's 8 m reach that is linger inside 15 m, tap inside 25 m, kept to 20 m and 30 m, held to 27 m and 37 m.
- A rule's `land` sets its own numbers (a band left out keeps the default's), `land: { tap: false }` turns one band off, and `land: false` turns landing off.
- `landStep(state, { key, distanceM, live, t, tap }, rule)` is the page's call: with each reading, with `tap: true` on a tap on the mark, and about once a second while it answers `ticking`. It returns `landed` (`'linger'` or `'tap'`) once per place, and `tapOn` while the mark should answer taps. `landBand`, `landClock` and `landDue` are the parts, for a page that keeps its own clocks.
- `holdLanded(kind, distanceM, rule)` is `holdArrival` for a player who landed. `checkLanded({ distanceM, accuracyM, kind }, rule)` is a server's check of a landing a page reports: the distance, less the rule's accuracy allowance, within the band's hold. The server sees one reading, not the clock.
- `checkArrival`, `observeArrival`, `holdArrival`, `arrivalStep` and `pcCollectCheck` never read `land`: no verdict of theirs changes.

### Emergence: the card rises from the map

When a player reaches a stop, the card comes up out of the stop's pin over the live map, and goes back into it when the player moves on. Three parts, one per subpath, each usable alone:

- **The box:** `ttCardRect(vw, vh, { top, bottom, chrome })` in `core` is the card's place over the map, always 8:15, and the point the stop goes to (`dotX`, `dotY`). On a phone the card sits at the foot of the screen under a strip of map, with the stop in the strip; from 761 px wide it stands centered with the stop to its left. `top` and `bottom` are the safe area, `chrome` the page's own top bar (60 px unset).
- **The camera:** `arriveCamera(map, lngLat, { x, y }, { ms, reduced, hold })` in `nav` glides the stop to that point in 1100 ms and holds the camera while it does, so nothing else moves the map. Stop the walking camera (`createNavFollower`'s `stop()`) first. It lets go 150 ms after the move, or with `hold: true` when you call `release()`, and never holds past 1000 ms after the move unless you asked it to.
- **The card:** `TtEmerge` in `vue` grows whatever is in its slot (a `TtPack` with the card inside, a `TtCard`, or your own) out of a 30 px disc at the stop, after `delay` ms (`ttEmergeDelay()`: the camera's move and an 80 ms pause). The `dot` slot is the pin's face on the disc. Nothing shows before it starts, and it takes taps only while at rest, so the map around it stays live. `leave()` files it back into the pin. `grow(from)` grows it from a smaller card on screen, as when the pack's card becomes the full card. With reduced motion, `animate: false` or no point, it fades in and out in 200 ms.
- The kit never moves your map on its own and never hides your player's dot: hide it while the card is up, so it doesn't cover the pin the card grows from.

### The card's dynamics (1.18.0)

What a walk app's stop card does around its turn, in the kit, each opt-in. A host that sets none of it renders 1.17.0's markup byte for byte.

- **The photo** (`TtFace` props, which `TtCard` passes on): `imgFor(card, { w, h, dpr })` returns the photo's URL for its box. The face measures its art box from layout once it is laid out, never while its card turns, and asks again only when the box grows. Until then the img has no `src` (a server's render too), so the original is never fetched first. `imgHero` loads the photo first (`fetchpriority="high"`, `loading="eager"`). The card fields are in section 2.
- **The stamp lands** (`TtCard` `stampIn`): the Studio stamp, the Treehopper stamp, or the chip that carries the card's number lands from scale 1.6 and -6 degrees in 200 ms, at mount; none under reduced motion. `stamp()` runs it when you choose, as when `TtEmerge` lands a card grown unseen.
- **The back keeps its taps** (`TtCard` `readBack: 'all'`): a tap anywhere on the shown back is the reader's; a swipe, Enter and Space still turn it. `true` keeps 1.2.0's rule (the back's body only).
- **The turn starts in the gesture** (`TtCard` emits `turnstart`, section 7): inside the person's tap, Enter or Space, or swipe release, before the turn's first frame, so a sound can be primed on iOS. None while `hold` is on, and none for `flip()` or `v-model:side`. `turning()` says whether the card is turning.
- **The story** (`useTtStory(source, { autoplay, lead, back, buzz, card, preload })` in `vue`): one audio element for a card's story. Hand `turnstart` to it (`@turnstart="story.turnstart"`): its first statement primes the element. With `autoplay` (off unless you pass it) the voice starts 950 ms after the back lands, timed from the tap, and never before the back has landed when you pass the card's ref. A turn to the front pauses the card's story; a page out of view during the count-in holds it, and it starts 700 ms after the page is back; a turn on a failed story asks for the clip again; a 10 ms vibrate marks its end where `navigator.vibrate` exists. A story plays on when you move to the next card, until that card turns to its back or you call `stop()`. `state` is `{ ready, playing, current, duration, played, failed, src }`; `play()`, `pause()`, `toggle()`, `seek(s)`. No element is made on a server or in setup.
- **The timeline back** (1.23.0, in `core`): `ttTimeline(card)` returns the rows a back draws, `[]` unless `card.backMode` is `'timeline'` and `card.timeline` is a list. A row needs both a `when` (a string or a number: `1884`, `'1890s'`, `'Dec 2026'`) and a `text`; each is cleaned by `ttClean` and cut, `when` to 24 characters and `text` to 280, and a row missing either is dropped. The first 8 rows that pass are drawn (`TT_TIMELINE_LIMITS`, `{ rows: 8, when: 24, text: 280 }`, frozen). `ttNarrated(card)` is false for a timeline card and for no card. A timeline card has no story, and `useTtStory` never sees the card, so the host decides: pass it `() => ttNarrated(card) ? card.story : null`.
- **Keys** (`TtCard` `keyFocus`): after a turn by Enter or Space, focus moves to the side's first link or button; a back with none focuses its body, which scrolls by keys (arrows 60 px, Space and the Page keys 85% of its height, smooth unless reduced motion).
- **Larger text** (`largeText` on `TtFace` and `TtCard`): the small type reads larger, labels at 12 px at least and reading text at 17 px at least (a size under 12 px at 12, one of 12 to 14 px at 17). Names, a stamp's figures and your controls keep their sizes. The back from 150 px wide, the front from 240 px. The kit stores nothing: keep the choice yourself.

### The card feel (1.24.0)

How every card moves under the hand: the turn, the light and the press. The kit owns it. Since 1.25.0 every card feels unless the host turns it off with `feel: false` on a card, a face entry, `TtCard` or `TtTable`.

- **`ttFeelOn(card, data)`** (in `core`): whether a card feels, that is, where the light and the press land. The card's own `feel` (a boolean) wins, its face entry's `feel` comes next, and otherwise it is `true` (1.25.0; in 1.24.0 it was `ttPrintOn`). `TtFace` marks a card that feels with `data-feel` on its root, beside `data-print`, which now draws only the printed stock.
- **`ttTurn({ el, side, ... })`** (in `core`): the turn of `TtCard`, framework-free, for an app that keeps its own card shell. A tap, Enter or Space turns the card. A sideways swipe follows the thumb, shows the other side past 90 degrees, and finishes the way it went on a release past 64 px (or 18% of the width, if less) or past 50 degrees; short of that it settles back. A click right after a swipe is swallowed, and a control inside keeps its own tap and keys. It takes `readBack` and `hold` as `TtCard` does, and under reduced motion the two sides crossfade in 180 ms. Hooks hand the side, the lift and the thumb's angle to the host's own rendering (`show`, `lift`, `drag`, `angle`, `fading`), and `change` and `turnstart` say what the person did. It returns `flip()`, `to(side)`, `side()`, `turning()` and `stop()`. `ttTurnTransform(deg)` is the turning card's transform. `TtCard` turns by it.
- **`feel`** (a prop of `TtCard` and `TtTable`): `true`, `false` or the options of `ttPrint`. It starts the light and the press (`ttPrint`) on the cards that feel, in place of `print`. Unset, the light and the press run anyway (1.25.0), with `print`'s options when `print` is an object (`{ tilt: false }`, say). `false` turns them off.
- **`light`** (an option of `ttPrint`): `'phone'` (or `true`, the default) follows the phone's tilt and else the finger. `'finger'` follows the finger only, so iOS never asks for motion access and nothing listens to the phone's tilt. `false` gives no light.

### The `registry` subpath

`@pincast/placecard-kit/registry` turns Placecard registry data into the kit's cards and collections. It's plain JavaScript with types and runs anywhere. It never fetches and never signs anyone in: you fetch the data, and it maps it.

- `ttFromAppSet(set, collects, options)` is where an outside app starts. `set` is your set as you sent it to `PUT /v1/sets/:set`, with its `id` and your `app` id added. `collects` is the answer of `GET /v1/sets/:set/collects` for one person, or `null` when no one is signed in. Out comes `{ apps, sets, rarities, cards }`, ready for `source.load()` to return. The person's cards are held (`collected` is the day of the first collect, and `added` counts the order they came in), and once they hold one, the rest of the set waits under the Missing chip. A retired card shows only when it's held, and an `experience` card never shows.
- `ttFromRegistry`, `ttSetFromRegistry` and `ttFromMeCards` map one registry row or `/me/cards` tile, one set, or a whole `/me/cards` response.
- The options, none of them required:
  - `apps`: your app's record, `{ id, name, color, site, face }`. Its `color` is your cards' accent and your mark on the table; its `face` is the face your cards take when their set names none.
  - `faces`: your own faces, the ones a set's `meta.face` may name. Pass your config's `faces`.
  - `face`: the face when nothing else names one.
  - `photo(url, fields)`: the address the table shows for a card's image.
  - `rarities` (`{ [kind]: words }`, low to high) and `ladder` (the words a card ranks on when its set's kind has no list).
  - `rules`: hooks per app id (`face`, `set`, `card`, `offTable`) for whatever your app does differently.
  - `base`: Placecard's home, `TT_PLACECARD_BASE` (`https://placecard.io`) unless you pass another.
  - `tz`: your app's IANA time zone (`'America/New_York'`). A held card's `collected` is then the collect's day in that zone; without it, the date part as given, or a `Date`'s day in UTC. A zone the runtime doesn't know is refused. A host that learns its zone only after the first draw keeps the collect's full time: it builds the cards again with `tz` once it knows the zone, or keeps `collected_at` (or `sort_at`) whole on the card and sets the card's `tz` (section 2). Without `tz` the subpath keeps only the date part, a bare day never moves, and a zone learned later can't correct it: a card collected at 11:03 PM in New York on 4 Dec then prints 5 Dec.
- By default, a card takes its set's `meta.face` when that's a kit face or one you declared, else your app's `face`, else `destination` (`TT_REG_DEFAULT_FACE`). A `rules[app].face` hook that answers comes before all three. The card's accent is your app's color, its rarity ranks on Placecard's order (`TT_PLACECARD_RARITIES`, Widespread to Unique) unless you pass `rarities` or `ladder`, and its link is its Placecard card page, `<base>/card/<app>/<set>/<key>`.
- A set keeps its `meta.face` only when that's a kit face or one you declared, and `load()` then checks it against `config.faces`. So pass the subpath and `createTabletop` the same faces.
- Bad input throws one `TypeError` that lists every problem, and a field the subpath doesn't read is never a problem. `ttAppSetErrors` and `ttRegOptionsErrors` return the same list without throwing. Lookups by app id or kind read only the options' own keys, so an app called `constructor` is an app like any other.

### The `share` subpath

`@pincast/placecard-kit/share` opens the device's own share sheet in one tap, with the card's image as a file and a caption that ends with the card's link. The kit draws no Share button: your app keeps its button, its caption and its link, and calls these functions.

- `fileFrom(url, name, fetcher?)` fetches the image and returns it as a `File` named `name`, with the name's ending set by the image's type (`nameForType`), or `null` when the fetch fails, is refused or comes back empty. Call it when the card opens, ahead of the tap: Safari opens the sheet only inside the tap, and drops it after anything awaited.
- `shareInTap({ file, text }, nav?)` calls `navigator.share` at once. Call it first in the tap's handler, with nothing awaited before it. It shares the file and the text where `navigator.canShare` takes the file, and the text alone otherwise. It resolves `true` once the sheet reports a share, and `false` when the sheet is closed unsent (an `AbortError`, which it doesn't log) or refused. Don't wait on it: on a phone the answer can fail to come back after the person picks another app.
  - With `onCopy` (`shareInTap({ file, text, onCopy })`), a share that carries the file also puts the text on the clipboard, asked for just before the sheet opens, and calls `onCopy` once it's there. Show a short label then, such as "Caption copied". Some apps keep the image and drop the text sent with it (Instagram takes no caption from another app, and Bluesky keeps only the image), so the person can paste the caption there. Without `onCopy` the clipboard is left alone.
- `copyInTap(text, nav?, doc?)` puts the text on the clipboard: `navigator.clipboard.writeText`, or the old select and copy where the clipboard is missing or refuses. It resolves `true` once the text is there. Call it inside a tap: a browser writes the clipboard only in one, and the share sheet uses the tap up, so ask for the copy before the sheet.
- `canShareFiles(nav?)` is `true` where the browser's share sheet takes an image file. Where it's `false` (most desktop browsers, and Node), keep your own share sheet.
- `captionWithLink(caption, link)` puts the link on its own line after the caption.
- `nameForType(name, type)` sets a file name's ending by the image type: `.jpg`, `.png` or `.webp`, added when the name has none. Any other type keeps the name. An address can end in `.png` for the JPEG it serves, and a phone can save the shared file by its name.

With a share that carries no file, the link's preview carries the image, so give the link a preview image.

### The `gift` subpath

`@pincast/placecard-kit/gift` is the platform default for a walk given as a gift, the same in every app: it cleans and checks the From, To, contact and note fields, and builds the text message and email links that send the gift to the person it's for. It's plain JavaScript with types and runs anywhere, on the page and on your server. Nothing in it is an app's to override: the limits, the cleaning, the checks and the links are the kit's. Your app supplies only its own words, and draws its own fields and buttons. The kit draws no field or button and sends nothing.

- `giftFields(input, options?)` takes `{ from, to, contact, note }` as the person gave them and returns `{ from, to, contact, email, phone, note, errors, ok }`: each value cleaned, the contact again as `email` or as `phone` (the other one `''`), the errors by field, and `ok` when there are none. Run it on the page as the person fills the fields in, and again on your server before it keeps them: the same function on both sides, so the page and the server never disagree.
  - From and To are required; the contact and the note are optional. A contact, when given, is an email address or a phone number. For a step that doesn't ask for a name, pass `{ requireFrom: false }` or `{ requireTo: false }`.
  - `errors` holds one code per failing field: `required` (From or To left empty), `too_long` (longer than its limit once cleaned) or `not_contact` (a contact that is neither an email address nor a phone number). They are codes, not sentences: say each one in your own words, beside your own field. Your server can send the same `errors` back, for the page to say the same way.
- `GIFT_LIMITS` is `{ name: 80, contact: 255, note: 600 }`, frozen: the longest From or To, contact and note once cleaned, counted as JavaScript counts a string's length. Size your fields and your columns to it.
- `cleanName(s)` takes control characters out, makes each run of spaces and line breaks one space, and trims. `cleanNote(s)` keeps the note's line breaks, at most two in a row, and takes out control characters and each line's trailing spaces. `giftFields` runs both; call them yourself to show a value as it will be kept.
- `isEmail(s)` and `isPhone(s)` read a contact. An email address is text, `@`, text, a dot and text, with no spaces. A phone number has at least seven digits, with spaces, dots, dashes, brackets and `+` allowed, and an email address is never one.
- `smsHref(phone, body, nav?)` is a text message link with `body` filled in: `sms:<number>&body=` on Apple's devices, which `isApple(nav?)` tells (an iPhone, iPad or iPod, or Safari on a Mac), and `sms:<number>?body=` elsewhere. The number keeps only its digits and `+`, and is left out when `phone` isn't a phone number, so the person picks who it goes to. Set `location.href` to it inside the tap that sends, since a browser can refuse to open the messages app from anything but a tap. The phone opens its own messages app with the text ready, and the person sends it.
- `mailHref(to, subject, body)` is `mailto:<address>?subject=&body=` with both filled in, the address left out when `to` isn't an email address. Give it to an `<a href>`: the tap opens the person's own mail app with the email ready.

## 4. What apps override, and what they never override

**Apps override:** the data (`source`, and the `registry` options that map it), the time zone a card's dates print in (`tz`, section 2), the faces (the kit's, or their own by `base` or `component`), the theme tokens, the map, the labels, the links, the solver rules (`DayRules`), the arrival rules (`ArrivalRule`), what is offered (modes, groups, sorts, filters, starting widths), and the hand's store and key.

**Landing's named overrides.** Linger and tap are on for every app with `ARRIVAL_LAND`'s numbers. An app that differs says so in its rule's `land`, and is listed here:

- **Placecard** (`placecardRule`, `PC_LAND`): linger 20 m past the card's trigger for 15 s, tap 40 m past it for 5 s (60 m and 80 m at the default 40 m trigger); the slack and the hold are the default's. A place's trigger is five times a tree's 8 m and its edge is a building's or a park's, so its bands sit farther out.

**The Guestbook and the creator's Edit** (platform defaults Andrew ruled on 2026-12-19). Both live in the platform's shared Studio layer, not in the kit, and both are on for every experience until someone switches them off:

- **The Guestbook** (H1194 A: "A, and the approval queue is run by the trek creator, but the admin also has access to the approval queue."): on by default on every experience. The experience's creator can switch it off for that experience. GTFO's gift quests never carry it. The creator runs the approval queue, and the platform's admins have it too. Visitor cards come after it, as new work with their own Studio switch (H1193 B: "B: Guestbook, then visitors").
- **The creator's Edit** (H1196 A: "A: on, live, Undo (Recommended)"): on by default for every Studio experience. Its creator edits a card from inside the walk, and a save goes live at once with one-tap Undo. An app can turn it off: GTFO's gifts do.

**Apps never override:**

- the mechanics and motion: piles, the deal, the flip, the slider's stops and snap, gestures, reduced motion, the layout breakpoint
- the feel: the light, the press, the turn's direction and thresholds, reduced motion (`ttFeelOn`, `ttPrint`, `ttTurn`, section 3): it is on by default (1.25.0); an app turns it on or off for a card, a face or a table, and never redraws it
- the card and hand shapes, and the record's shape
- what a filter means (an app may hide a facet, never redefine it)
- the `tt-` and `ttf-` class names (`TT_CLASSES`), and the 15 mechanics tokens (section 5)
- a gift's limits, cleaning, checks and send links (the `gift` subpath, section 3): an app gives only its own words, and draws its own fields and buttons
- the timeline back's limits and cleaning (`TT_TIMELINE_LIMITS`, `ttTimeline`), and that a timeline card carries no narration: an app gives only its heading (`labels.timeline`) and restyles the rows under the `ttf-bk-tl` classes
- the Guestbook's rules (H1195 A: "A: Old Louisville rules (Recommended)"): a person posts on a card only after collecting it and only within 150 m of it, and nothing they post shows before it is approved

A new app keeps its own classes out of the `tt-` and `ttf-` namespaces. Conformance's `own` option lists any it already has there.

## 5. Theme tokens

A theme is a set of CSS custom properties on the table root: `.tt` together with the theme's class.

- **Theme tokens (22, `TT_THEME_TOKENS`; a theme supplies every one):**
  - ground and lines: `--ground`, `--ground-2`, `--surface`, `--backdrop`, `--line`, `--line-2`
  - chrome: `--chrome`, `--chrome-2`, `--chrome-3`
  - accents: `--gold`, `--gold-2`, `--spot`, `--grain`, `--grain-a`
  - type: `--font-display`, `--font-text`, `--font-mono`
  - shape: `--r-1`, `--r-2`, `--r-3`, `--r-pill`, `--shadow-card`
- **Mechanics tokens (15, `TT_MECHANICS_TOKENS`; the kit's, never set by a theme):**
  - motion: `--e-out`, `--e-in`, `--e-end`, `--e-settle`, `--d-fast`, `--d-med`
  - layout: `--card-w`, `--gap`, `--sat`, `--sab`, `--padl`, `--padr`, `--top-h`, `--strip-h`, `--dock-h`
- **Tokens with a default (`TT_DEFAULTED_TOKENS`):** every other token the kit reads. Each has a default equal to the value it replaced, so a theme may set it or leave it. They cover the table (`--tt-ground`, `--tt-scheme`, the pile, edge and shadow tokens, chip and segment padding), the print face (`--pc-*`) and the Treehopper face (`--thf-*`).
- **Moderation tokens (16, `TT_MOD_TOKENS`, `--tt-mod-*`):** read by `moderation.css`, with defaults. Set them where you mount the moderation parts.
- **Legacy app marks:** `--mark-th`, `--mark-vt` and `--mark-pc` (`TT_LEGACY_MARK_TOKENS`). The Card room theme still declares them, so CSS that reads them keeps working, but no theme needs to supply them. An app's mark is its `color` in the collection's `apps`.

Faces read no table token, with one exception: the print face's `--pc-*` and the Treehopper face's `--thf-*` tokens, which an app's theme sets on its table.

`css/themes/cardroom.css` is the Card room theme. `css/cardroom.css` is that theme followed by `table.css`, and `TtTable` loads it, so every table has the Card room tokens underneath an app's own. An app that supplies all 22 tokens itself can build on `table.css` alone. Either way, a theme missing a token fails conformance (`base: 'cardroom'` or `base: 'table'`).

## 6. Faces

A face draws a card, front and back. `TtFace` draws every face, and `TtTable`, `TtStage` and `TtCard` use it.

- **The kit's faces (`TT_FACES`):** `stop` and `destination` (a typographic card, or one with a photograph), `treehopper` (a printed species card) and `studio` (Placecard's board card).
- **An app's own face, by `base`:** the named kit face draws it, and the card is that kit face in every respect (theme, print motion, foot, classes, fonts) except its root's `data-face`, which is the app's face id. Restyle it under `.ttf[data-face="<id>"]`.
- **An app's own face, by `component`:** the app's Vue component draws inside the kit's card, on both sides. It gets the props `card`, `side` (`'front'` or `'back'`), `data`, `labels` and `look` (`ttLook`, whose `base` is null and whose `theme` is `'own'`), and the slots `art`, `head`, `foot` and `more` pass through. The root carries the class `ttf-own`.
- **Reading a face in code:** `core` has `ttFaceEntry` (a face's entry), `ttFaceBase` (the kit face that draws it, or null for a component) and `ttFaceComponent`. `ttLook(card).base` is the same drawing face. In the types, `TtAppId` and `TtFaceId` are any string, and `TtKitFaceId` is the four kit faces.
- **The timeline back** (1.23.0, `card.backMode: 'timeline'`, section 2): every kit face draws the card's rows on its back, a box with a heading (lucide History, `TT_ICON.history`, and `labels.timeline`, "Timeline" by default; `''` prints no heading) over a ruled list, one row per date: `span.ttf-bk-tl` > `span.ttf-bk-tl-h` and `span.ttf-bk-tl-list[role=list]` > `span.ttf-bk-tl-row[role=listitem]` > `span.ttf-bk-tl-when` + `span.ttf-bk-tl-text`. The dates share one column. On the `stop`, `destination` and `treehopper` backs the box sits after the back's text and before the collected line; on the `studio` back it sits after the text and before the credit, and only on a held card or an open back (`openBack`), never under the lock. A long back scrolls to its last row. A face drawn by `component` gets the card and reads `ttTimeline` itself.
- **The print motion** (`ttPrintOn`): on by default for faces drawn by `treehopper` or `studio` and for the `studio` app's cards. The card's own `print` wins over everything; its face entry's `print` comes next. Since 1.24.0 it draws the printed stock alone. Since 1.25.0 the feel no longer follows it (below).
- **The feel** (`ttFeelOn`, 1.24.0): where the light and the press land, apart from the printed stock. A face that feels carries `data-feel` on its root; the light's layer keys on it, on the open card only, and the press leans it. The card's own `feel` wins, its face entry's `feel` comes next, and otherwise a card feels (1.25.0; in 1.24.0 a card felt where it printed). A host turns it off with `feel: false` on a card or a face entry, and `feel: false` on `TtCard` or `TtTable` stops the light and the press there. So a face can print and not feel, or feel and not print. The turn is the same on every card that feels or prints (`ttTurn`, section 3).
- **Fonts:** the table hands the host's `head` `TT_FACE_FONTS` with the table, and `TT_TH_FONTS` or `TT_PC_FONTS` when the collection holds a card drawn by the Treehopper or Studio face.
- **The pack** (`TtPack`, `ttPackLook`), the pack a collected card comes out of: its band is the `tint` you pass, so pass your app's `color`. With no tint, Pincast's three apps get their own colors (`TT_PACK_TINTS`) and any other app gets the Studio's green, `#006638`.

## 7. Events

| Component | Emits |
|---|---|
| `Tabletop`, `TtTable` | `nest` (the open set's parent id, or null), `landed` (the id of the `landing` card, once it has dropped onto its pile) |
| `TtStage` | `closed` (the closed card's id) |
| `TtCard` | `update:side` (`'front'` or `'back'`), `turnstart` (`{ to }`, 1.18.0: inside the person's gesture that turns it) |
| `TtRail` | `group`, `chip`, `missing`, `query`, `opening` |
| `TtSearch` | `query`, `opening` |
| `TtRuler` | `preview`, `commit` (the card width) |
| `TtDay` | `close`, `deal`, `map`, `card` (a card's key) |
| `TtPath` | `close`, `home`, `minutes`, `start`, `end`, `card` (a card's key); 1.8.0: `mode` (the mode picked), `when` (`{ kind: 'now' \| 'at' \| 'by', time: 'HH:MM' \| null }`), `move` (`{ from, to }`, indexes in the order given), `remove` (a via's index), `add-open`, `add-close`; 1.11.0: `no-destination` (`true` or `false`, the check's new state) |
| `TtPack` | `done`, once, when the card is out of the pack |
| `TtEmerge` | `landed` (`{ animated }`, once, when the card is at rest), `left` (once it has filed back into the pin) |
| `TtReport` | `reported` (`{ kind, ref, reason, already }`) |
| `TtModHide` | `moved` (`{ move, kind, ref, result }`) |
| `TtModQueue` | `update:tab`, `counts`, `moved` (`{ move, row, result }`), `denied` |
| `TtModSwitches` | `load`, `change`, `denied` |

### The planner's route controls (`TtPath`, 1.8.0)

Each is off until the app passes its prop, so an app that passes none of them gets 1.7.0's markup, byte for byte (`test/vue/path180gold.test.js`). As everywhere in the kit, the structure, the classes, the events and the words are the kit's, and the look is the app's CSS.

- **By:** `modeOptions` (any of `walk`, `run`, `bike`, `transit`; never a car) and `mode` (`walk` by default): a chip row under From, above Time. The summary's word follows the mode once modes are offered (`labels` `walking`, `running`, `biking`, `byTransit`).
- **When:** `whenOptions` (any of `now`, `at`, `by`) and `when` (`{ kind, time }`): a chip row after Time. The picked Leave at or Arrive by chip holds its time ("Leave 3:15 PM") and wraps a native time input, `input.tt-path-time`, for the app to lay over the chip; a pick with no time yet takes the next quarter hour on the place's clock (`tz`, or the device's). Times read on a 12-hour clock unless the app gives `clockFmt(minutes past midnight)`. The rule itself is the app's to send: the planner's `when` (section 8).
- **Unmet:** `whenError` (`{ code, earliestArrival }`, a `WhenError`'s fields): with `code` `unmet`, the summary adds `labels.unmet` ("Leave now · Arrive 2:40 PM" since 1.9.0; 1.8.0 read "Leave now, arrive 2:40 PM"), from `earliestArrival.at`, or `labels.unmetNone` ("Leave now") with no arrival.
- **The clocks line** (1.9.0): with a time rule picked (`when` not Now), no `whenError` and a plan with stops, the summary's second line, `span.tt-path-clocks`, reads `labels.leaveArrive` ("Leave 9:00 PM · Arrive 10:00 PM"): the record's `clock.startAt`, and `startAt` plus `totals.totalMin` (the outing with its minutes at the stops), rounded up. It reads the record only, so the start is whatever the planner (or the app) solved. The summary's serif number stays the moving minutes.
- **The player's own stops:** `vias` (the plan's via passes) and `stopsEditable`. The list is one list with one numbering: each via after the cards placed before it, as `li.is-via` with an × (`remove`) and a drag handle at its end (`button.tt-path-drag`: a pointer drag on the handle, or its arrow keys; `move`). Card rows never drag. An open end's last via is the list's last row, with the finish leg. A via whose pass has a `leg` (1.9.0) shows it like a card's ("0.1 mi · 4 min"), between its name and the ×, on the same running total, so the list's legs add up to the summary; a pass with none shows no leg. The `map` slot's `rows` (`{ n, kind: 'card' | 'via', at }`) follow the list's numbering.
- **Add stop** (`stopsEditable`): since 1.9.0 the stops list's last row (after the finish row, above Didn't fit), `li.tt-path-add`: `span.tt-path-n.is-add` holding "+" in the number's place, then a button reading `labels.addStop` ("Add stop") that opens the `add` slot (`{ close }`) in its place (the row gets `is-on`; `add-open`, and `add-close` when it closes). Escape closes an open search before the panel. The list shows with only this row when the plan has no stops or there is none yet, so an app turns `stopsEditable` on once it can plan. 1.8.0 put Add stop in a Stops row under End; that row and `labels.stops` are gone (a host's `labels.stops` is accepted and not read).
- **Transit legs:** `trips` (the app's trip for each leg of the line, or null): a leg with a trip reads a badge per ride (`span.tt-path-badge`, the route's short name in its color and text color, or `is-plain`), the rides' minutes and the walk's ("walk 4 min"). The summary keeps the record's minutes.
- **The time picker on the first tap** (1.11.0, `whenPicker`): every Leave at and Arrive by chip is a `label.tt-path-when` over its own `input.tt-path-time`, picked or not (Now stays a button; a chip not picked reads "Leave at" or "Arrive by" and has no `is-on`). The chip's input holds the time set, or the next quarter hour, freshened as the tap starts, so the one tap picks the chip with that time (`when`) and opens the picker while the tap still counts as the player's (`showPicker()` where the browser has it; on iOS the tap's focus opens the wheel). A tap on the picked chip only opens its picker. Off, the When row is 1.8.0's: only the picked chip wraps an input.
- **The destination first** (1.11.0, `destinationFirst`): a To row under From, `div.tt-path-row.tt-path-to`, holding `div.tt-path-dest`: the `to` slot (the app's destination search) and a `label.tt-path-nodest` with `input.tt-path-check` (a checkbox) and `labels.noDestination` ("No destination"). Then By and When; no Time row and no End row, so the end is the destination the app sets. With a destination first, a plan with no card on the way still reads as a trip: the summary's minutes, distance and "0 of N", the list with its finish row, and the clocks line with a time rule. A destination the mode cannot reach (`tooFar`) reads the mode's words (`labels.farWalk`, `farRun`, `farBike`: "Too far to walk", "run", "bike"; transit keeps `labels.failed`, "No route") with no list and no clocks line. Start stays off with no card (1.12.0's `startEmpty` turns it on for the trip).
- **No destination** (1.11.0, `noDestination`, read only with `destinationFirst`): the check is checked, the `to` slot is gone, and Time and End come back right under To (End without its Destination chip, with the `end` slot after it), then By and When. The summary is 1.10.0's ("None in 30 min"). Ticking the box emits `no-destination` with its new state, and the box keeps the prop's state until the app passes the new one.
- With none of 1.11.0's three props, `TtPath` renders 1.10.0's markup byte for byte, the 1.8.0 to 1.10.0 props on as well as off (`test/vue/path1110gold.test.js`, its goldens written on 1.10.0).
- **A trip with no card starts** (1.12.0, `startEmpty`, read with `destinationFirst` and a destination, not `noDestination`): a plan with no card on the way enables Start, and a tap emits `start` with the plan as before, so the trip itself is the answer. Not while `busy`, `tooFar` or `failed`, nor with no plan; with No destination checked, Start still needs a card.
- **Arrive by fitted to the trip** (1.12.0, `arriveFit`): Arrive by's first time (its chip not picked and no time set yet: the input's value with `whenPicker`, and the time a tap on it picks, with or without `whenPicker`) is now plus the shown plan's `totals.totalMin`, rounded up, then the next quarter hour after that (2:07 PM and a 47 min plan: 2:54 PM, so 3:00 PM; a sum on a quarter hour goes to the next one, as Leave at's does), so the plan behind the picker is one the player can make. Leave at keeps the next quarter hour; a time already set still carries over from the other chip; with no plan shown it is the next quarter hour.
- With neither of 1.12.0's two props, `TtPath` renders 1.11.0's markup byte for byte and its When chips take 1.11.0's times, the 1.8.0 to 1.11.0 props on as well as off (`test/vue/path1120gold.test.js`, its goldens written on 1.11.0).
- **The headline counts the stops** (1.13.0, `headTotal`): the summary's serif number is the shown plan's `totals.totalMin` rounded up (the trip with its minutes at the stops), the same rounding as the clocks line's Arrive and `arriveFit`'s first time, so the three show one total (29.4 reads "30 min", 87.8 reads "1 h 28 min"). The list's legs stay moving minutes, and the word after the number still names the mode. Without it, the number is the legs' moving minutes and the markup is 1.12.0's (`test/vue/path1110gold.test.js`, `test/vue/path1120gold.test.js` unchanged; `test/vue/path1130.test.js`).
- **New labels:** `by`, `walk`, `run`, `bike`, `transit`, `running`, `biking`, `byTransit`, `when`, `now`, `leaveAt`, `arriveBy`, `leaveTime`, `arriveTime`, `unmet`, `unmetNone`, `stops`, `addStop`, `via`, `moveStop`, `removeStop`, `walkMin`, `ride`; 1.9.0: `leaveArrive` (and `unmet`'s new words; `stops` no longer read); 1.11.0: `to`, `noDestination`, `farWalk`, `farRun`, `farBike`.

## 8. The plan record, version 2

A plan is a plain object, the same for both solvers, with its keys in this order. The validator checks the exact key sets on the record, on each stop and on the totals.

```
{ id, app, set, madeBy, madeAt, planVersion: 2,
  solver: { id: 'path' | 'day' },
  clock: { tz, date, startAt } | null,
  start, end, mode, minutes, order,
  stops, finish, totals, leftOver, ext }
```

- `solver.id`: `path` is a walk through places; `day` is a timed day from a hand of cards.
- `clock`: the wall clock the plan runs on (an IANA `tz`, `date` as YYYY-MM-DD, `startAt` in minutes past midnight). Every minute in the record counts from `startAt`. A timed day has one. A path may have one: a path planned with a time rule (`when`, below) carries its solved start, and a path planned without one has `null`, as every path did before 1.7.0.
- `mode` is `walk`, `run`, `bike` or `transit`, and `walk` when the request names none. There is no car mode, and the solver throws on any mode not in `MODES`. `run` asks the Directions adapter for the walk's streets (`walk`) and times each leg's meters at `MODES.run`'s pace; the adapter is only ever asked for `walk` or `bike`. `transit` is timed by the app's `TransitRouter` (`modes.planning.transit`, or `solvePath(input, directions, { transit })`), one leg at a time, and with none, or when it fails, the estimate stands at the walk's pace. A transit path picks its cards at the walk's pace; when the router's rides ran faster than that and time is left, it picks again at the rides' pace (at most three more lines timed, each once) and keeps the plan with more stops when the router's times fit the time, so a far destination still gets cards. The cards it then leaves over are sorted at the rides' pace.
- The path request may carry `when`: `{ kind: 'now', tz }`, `{ kind: 'leaveAt', tz, at, date? }` or `{ kind: 'arriveBy', tz, at, date? }`, with `at` in minutes past midnight on `tz`'s clock. With no `date`, `at` is its next time on that clock: an arrive by that has passed today is tomorrow's, and so is a leave at that passed more than `LEAVE_GRACE_MIN` (15) minutes ago, while one that passed within them means leave now. With a `date`, it is that day's: an arrive by that has passed, or a leave at more than 15 minutes ago, throws a `WhenError` with `code: 'passed'`, and a leave at within them means leave now. Leave now or at: the start is that time. Arrive by: the time allowed is cut to the minutes left before it, and the start is solved back from it; a transit path asks the router to arrive by it. With an open end the walk ends at its last stop, so an arrive by counts that stop's minutes too: the walk is over by the time. An arrive by the plan cannot make (its start would come before now) throws a `WhenError` with `code: 'unmet'` and `earliestArrival`: leaving now, when the plan reaches its end (an open end's: when its last stop's minutes are up), as `{ ms, tz, date, at }` with `at` rounded up to the minute, or `null` when no way was found. So the app can offer to leave now. The rule itself is planner input only; the record keeps the solved `clock`.
- The path request may carry `vias`, the player's own stops (`{ lat, lon, label? }`), passed in the order given, with cards filling in between them to fit the time (a planned order only). The record's stops are still only cards, and with an open end the last via is the end, recorded as a destination named by its label. Where the line passes each via comes back beside the record, in the plan's `vias`: `{ n, at, label, arriveMin, after, leg? }`. Since 1.9.0 each pass carries `leg`, the way to it from the point before (the start, a card or a via), and a card's leg (or the finish's) runs on from the via before it, so the cards' legs, the middle passes' and the finish's sum to the totals; an open end's last via is the end, and its `leg` is the finish's. In 1.7.0 and 1.8.0 a card's leg ran through the vias before it and a pass had no `leg`, which is why `leg` is optional in `ViaPass`. A request with no vias plans exactly as before.
- A transit path's rides (route names and colors, headsigns, stops, times and lines) come back beside the record, in the plan's `transit`, one entry a leg of the line; they never go into the record's stops.
- How a transit path asks the router (1.10.0): `solvePath(input, directions, { transit, transitAsk })`, or `modes.planning.transitAsk`, is `{ walkUnderM?, walk?, arriveByRetry? }`, each part off until it is given. With none, or `transitAsk` left out, the router is asked as in 1.9.0: every leg, once, and the plans are 1.9.0's byte for byte (`planner/test/k1100.test.ts`, its golden written on 1.9.0).
  - `walkUnderM`: a leg shorter than this many metres in a straight line is walked, and the router is not asked. Its way is one `WALK` leg from `Origin` to `Destination`, a straight line, timed on `walk`: it leaves at the time the leg would have been asked for, to the second (arrive by: it arrives then). `0` or `null` asks every leg. A router of OpenTripPlanner's kind rarely picks a ride for a short hop, and a plan through cards a short walk apart asks it many times, so this is the faster plan.
  - `walk`: `{ baseS, sPerM, baseM, mPerM }`, the walk's seconds (`baseS + sPerM` a straight metre) and its path's metres (`baseM + mPerM` a straight metre). `TRANSIT_WALK` when left out: OpenTripPlanner's own walks fitted on the straight line, 23 s + 1.15 s a metre, the path 18 m + 1.31 m a metre.
  - `arriveByRetry`: an arrive by the router finds no way for is asked again as leave at, half the leg's walk before the time, then a quarter more than its walk before it, and the way that leaves last and arrives by the time (with the minute's grace every arrive by has) is kept. With no way still, the leg has none, as before. OpenTripPlanner's arrive by finds nothing for some legs its leave at can make. What an arrive by means is unchanged: the start is still solved back from the time, and the minutes are still cut to those left before it.
  - Each throws an Error naming the field (`opts.transitAsk.walkUnderM` and so on) when it cannot be read.
- A pace for the cards (1.11.0): `solvePath(input, directions, { paceMin })` carries at most one card for each `paceMin` minutes of the path's travel that is not on a vehicle, rounded down: `floor(minutes counted / paceMin)`. Left out, `null` or `0` is off, and the plans and the adapter's and router's calls are 1.10.0's byte for byte (`planner/test/k1110-off.test.ts`, its golden written on 1.10.0). A planned order only; a fixed or placed order is never capped.
  - What is counted: with a destination, or the player's own stops, the line from the start through those stops to the end, timed as the plan is timed (walk and bike: the Directions adapter; run: the walk's streets at the running pace; transit: the router, on a timer of its own, counting only the legs that are not rides), and on the estimate at the mode's pace when that timing fails. Counting the line asks the adapter, or the router, once more. With no destination and no stops of the player's own, the request's `minutes` (a walk of 30 minutes at 7 carries at most 4), never the minutes an arrive by cuts them to. With neither, nothing is counted and nothing is capped.
  - A line under `paceMin` minutes carries no card: its plan has the player's stops and the end, and every card wanted is left over.
  - How it holds: the solver picks greedily, so the cards it would keep are always the first of the order it takes them in. The planner works that order out on the same pool and, when the pool holds more than the cap, hands the solver only its first cards: the plan is the one the solver would make, stopped at the cap. Cards past the cap are left over as the time limit leaves them (`no time left`). A transit path's pick at the rides' pace keeps the cap too.
  - The count comes back beside the record, in the plan's `pace`: `{ paceMin, baseMin, base, cap }`, with `base` one of `timed`, `estimate` or `minutes`. Nothing in the record changes.
  - It throws an Error naming `opts.paceMin` when it is not a number of 0 or more.
  - Spaced (1.12.0, `opts.paceSpaced: true`, read only with `paceMin` on): the cards are kept apart as well as capped. No two are nearer each other than `gapM` metres in a straight line, `paceMin` x the mode's metres a minute x 1.15 (a street service walks a little faster than the planner's 80 m a minute, and a whole-minute running total shows a leg rounded either way), so a walk at 7 minutes a card keeps 644 m between cards and no leg from one card to the next is under 7 minutes. The first card may be any distance from the start. With a line, it is cut into `cap` equal stretches and each stretch carries at most one card, the one that adds the least to the line at the gap or more from every card picked. With no line (an open end, or back to the start), the nearest card first, then the nearest to it at the gap or more, so the cards spread over about the minutes asked for. The solver is always handed this pick, however small the pool, and a transit refill picks the same way. The count stays at most `floor(minutes counted / paceMin)`, and `pace` adds `gapM`. Off (left out, `null` or `false`), every plan and call is 1.11.0's byte for byte (`planner/test/k1120-off.test.ts`, its golden written on 1.11.0); anything else throws an Error naming `opts.paceSpaced`.
  - The limit, as the gap is straight: on real streets a leg from one card to the next runs about 7.6 to 10 minutes at 7, and a line holds at most `floor(length / gapM) + 1` cards, so a plan can carry fewer than the cap (a 2,800 m walk with a cap of 6 carries 4). The cap is a most, so the rule holds. Transit counts the line straight too: the minutes on a ride between two cards are not taken off.
  - Arrival to arrival (1.13.0, `opts.paceArrive: true`, read only with `paceSpaced` on): the gap is counted on the planner's estimate (the straight line x the mode's factor, at its metres a minute) from arriving at one card to arriving at the next, the card's stop included. No leg between two cards takes under `legMin` = (`paceMin` - `dwellMin`) x 1.04 minutes on the estimate (`ARRIVE_MARGIN`; a whole-minute total shows a leg rounded either way), and `gapM` is that leg's straight-line metres: at 3.5 a card with a 1-minute stop, 2.6 minutes and 160 m. Every pair is kept apart, as in 1.12.0, so any order the solver takes them in keeps it. `pace` adds `legMin`. A street service that walks faster than the estimate shows a leg shorter than `legMin`: the gap is on the estimate, as the straight gap was on the straight line.
  - On the way (1.13.0, `opts.paceAddMin`, minutes, read only with `paceSpaced` on, on a line): the stretches are 1.12.0's, and in each, start to end, the card kept is the one that adds the least to the trip planned so far, on the estimate: est(prev -> card) + est(card -> next) - est(prev -> next), prev the start, a stop of the player's own or the last card kept (whichever comes last before it along the line) and next the stop of the player's own or the end after it. A card is kept only when it adds `paceAddMin` minutes or less and is at the gap or more from every card kept, and a card past the line's end (it comes nearest the line beyond the end) is never kept. The adds sum to the walking the cards add on the estimate; the stops' minutes are not in them. With no line `paceAddMin` is not read. `pace` adds `addMin`.
  - Each 1.13.0 option off (left out, `null`, `false` or `0`): every plan and call is 1.12.0's byte for byte (`planner/test/k1130-off.test.ts`, its golden written on 1.12.0). Anything else throws an Error naming `opts.paceArrive` or `opts.paceAddMin`.
- `buildOtpPlanQuery` takes an optional `walkSpeed` (1.8.0, metres a second), the speed of the walks between rides, for a host that paces its walks; OpenTripPlanner's own speed when it is left out, and then the query and its variables are 1.7.0's, byte for byte.
- A stop is `{ n, kind, card, place, leg, arriveMin, dwellMin, status, label, meal, fromHand, alts }`, with `kind` one of `see`, `eat` or `event`, and `place` either `{ id, lat, lon }` or null.
- `totals` is `{ stops, m, walkMin, totalMin, timing, leftOver }`. `timing` is `mapbox`, `route` (an app's own router, and a transit router's times) or `estimate`.
- `leftOver` lists `{ key, kind, reason }` for each card wanted and not placed.
- `ext` holds app-only fields. The kit never reads them.
- Version 1 records stay as they were written and are read through `upgradeV1()`.

## 9. What the kit never does

- **Fetch your data.** `source.load()` hands the table its collection, and the `registry` subpath maps data you fetched yourself. Three parts make requests, and only when your app uses them: the moderation components call your own endpoints (`TT_MOD_ENDPOINTS`, or your `request` function), `ntfyAlert` posts to ntfy when your server calls it with a topic, and `share`'s `fileFrom` fetches the image address your app passes it.
- **Hold a key or sign anyone in.** The person, their session and every key stay with your app. A call that needs a key goes through your server. The transit router is yours too: the kit builds the OpenTripPlanner query and reads its answer, and your server sends it, with its own base URL and secret.
- **Write to the page on its own.** Fonts, `<html>` attributes and the page lock go through the host hooks. The share sheet opens only when your app calls `shareInTap`, and the clipboard is written only when your app passes `onCopy` or calls `copyInTap`. A gift's text message or email opens only when your app sets `location.href` to `smsHref` or the person taps your `mailHref` link, and the person sends it.
- **Read a plan's `ext`**, or any field an app keeps for itself.
- **Refuse an arrival.** `arrival` returns verdicts. It never refuses, throws, stores or fetches; what a verdict does is the app's call.
- **Bring a server framework or a database driver.** The `moderation` core takes your database client, does no sign-in and never reads your content tables. `gift`'s `giftFields` checks a gift on your server and keeps nothing: your server stores it.

## 10. Versions

- `CONTRACT_VERSION` is the package's semver, exported by every JavaScript subpath and returned by `createTabletop` as `contractVersion`.
- An app's config names the contract major it was built for (`contract: 1`). `createTabletop` throws on a different major.
- **Major:** a config key removed or renamed, a record field changed, a `tt-` class or a token renamed, a golden that changes because a mechanic changed, or a change a host must act on to keep what it had.
- **Minor:** a new subpath or component, a new optional key, prop or label (its default is today's word), a new token with a default, a new solver, a new face. A host that passes nothing new renders what the version before rendered. A platform default Andrew rules for every card is a minor too (1.25.0's feel): it changes what a host renders on its bump, and the host keeps the old with the named override (`feel: false`).
- **Patch:** a fix that leaves every golden as it is.
- The plan record carries its own `planVersion`: 1 is the original path record, 2 is this page's.

What each version added:

- **1.0.0:** the first stable contract: `createTabletop` as the one entry, the conformance suite, and the page lock moved to the host (`setTtHost({ lock })`).
- **1.1.0:** the `moderation` subpath and its components, `TtCard`, and the table's fixed words as labels.
- **1.2.0:** opt-in card fields, props, slots, labels and tokens for the Treehopper face and the table; declaration files for `core`.
- **1.3.0:** a back that fades while there's more to read (`card.backFade`), the newest find dropping onto its pile (`landing`, `landed`), and the planner's home button (`labels.home`).
- **1.4.0:** the `studio` face. `vitest` and `@electric-sql/pglite` are no longer peers: an app that runs conformance installs them as dev dependencies.
- **1.5.0:** the pack a collected card comes out of (`TtPack`, `ttPackLook`), the `arrival` subpath, a Studio card's accent, and three moderation additions: a report while a change waits, a forced review, and an approve that checks the version the admin saw.
- **1.6.0:** the open kit and the registry.
  - Any app id of the registry's shape, and an app's own faces by `base` or `component`.
  - An app's mark from its `color` in the collection's `apps`, so `TT_THEME_TOKENS` lists 22 tokens where it listed 25.
  - The collection check reads `config.faces` when the collection has none, so an app declares its own faces once, in the config.
  - The `registry` subpath.
  - A theme with no `fonts` gets the Card room's, the fonts its tokens name; `fonts: []` turns them off.
  - A face's fonts reach the head once a card that needs them arrives, so a Studio or Treehopper card on a `createTabletop` table gets its own type.
  - A registry card with its own `url` (http or https) opens that page, in a new tab, and its button reads "Open in" and the app's name. With no `url` it opens Placecard's card page. A set's own `action` still wins.
  - The Studio foot always prints the app's name and site, drops the site's `https://`, and links the name to the app on an open card.
- **1.6.1:** the table's head says "1 Card" at one card, where it said "1 Cards" (`labels.card`; an app that sets `labels.cards` alone keeps its word). No face changes.
- **1.6.2:** the moderation parts' buttons take their own type again: Report, Hide, Restore and Retry at .8125em and weight 600, the sheet's and the queue's buttons at .875em, all in `--tt-mod-font-label`. A tab not chosen and a switch at Off read `--tt-mod-ink-2`, and a tab sits on the tabs' rule. Retry in a failure line takes the line's own size. `css/moderation.css` only. No face changes.
- **1.7.0:** routing.
  - Two more modes, `run` (the walk's streets at 160 m a minute) and `transit` (the app's `TransitRouter`); never a car. `walk` is still the default.
  - A path's time rule, `when`: leave now, leave at, arrive by. Its solved start is the record's `clock`, so a path may now have one. A rule that cannot stand throws a `WhenError`, `code` `passed` or `unmet`. An arrive by with an open end is over by its time, the last stop's minutes included.
  - The player's own stops, `vias`, in the player's order, with cards filling in between; the plan's `vias` says where the line passes each.
  - Transit: `modes.planning.transit` (or `solvePath`'s `{ transit }`), and pure helpers for an OpenTripPlanner 2.x server: `buildOtpPlanQuery`, `otpPlanToLegs`, `decodePolyline`. The kit still fetches nothing. When the rides run faster than walking and leave time, the plan is picked again at their pace (up to three more lines timed).
  - A request that names none of these plans as 1.6.2 did, and every golden is as it was.
  - `Mode` has two more members, so a host's exhaustive `Record<Mode, ...>` fails its type check until it adds `run` and `transit`. Nothing changes at run time.
  - A 1.6.2 validator rejects a record whose mode is `run` or `transit`, so an app that validates other apps' records moves to 1.7.0 before any app writes those modes.
- **1.8.0:** the planner's route controls.
  - `TtPath`: By (`modeOptions`, `mode`), When (`whenOptions`, `when`, `tz`, `clockFmt`), the unmet line (`whenError`), the player's own stops in the list (`vias`, `stopsEditable`, the `add` slot, `move`, `remove`) and transit legs (`trips`). Each is off until its prop is given, and a host that passes none of them renders what 1.7.0 rendered.
  - The `map` slot also gets `rows`, the list's numbering.
  - `planner` exports the clock helpers, `wallOf`, `epochOf` and `clockAt`.
  - `buildOtpPlanQuery` takes an optional `walkSpeed`; without it the query is 1.7.0's.
  - Nine more `tt-path-` classes in `TT_CLASSES`. No record, mechanic or golden changes; no face changes.
- **1.9.0:** the route controls after their design review.
  - `stopsEditable`'s Add stop moved from the controls into the stops list: it is now the list's last row (`li.tt-path-add`, "+" in the number's place), opening the `add` slot in its place. The Stops row under End and `labels.stops` are gone. Escape closes an open search before the panel.
  - The player's own stops get their own legs: `ViaPass.leg` (optional in the type), the way to each from the point before, and a card's leg after a via runs on from it. `TtPath` shows a via's leg like a card's. Records with vias change their cards' legs accordingly; with no vias every record is 1.8.0's, byte for byte (`planner/test/k190.test.ts`, its golden written on 1.8.0).
  - The clocks line: with a time rule picked, the summary adds "Leave 9:00 PM · Arrive 10:00 PM" from the record's clock and totals (`labels.leaveArrive`, `span.tt-path-clocks`), and the unmet line reads "Leave now · Arrive 2:40 PM". Display only: how the planner solves a start or cuts the minutes is unchanged.
  - One more class, `tt-path-clocks`. A host that passes none of 1.8.0's props renders what 1.7.0 and 1.8.0 rendered (`test/vue/path180gold.test.js`). No face changes.
- **1.10.0:** how a transit path asks the router (`transitAsk`, section 8).
  - `walkUnderM`: legs shorter than it are walked on an estimate (`walk`, `TRANSIT_WALK` by default) and the router is not asked.
  - `arriveByRetry`: an arrive by the router finds no way for is asked again as leave at, keeping a way that arrives in time.
  - `solvePath`'s `opts.transitAsk`, the config's `modes.planning.transitAsk`, and `planner` exports `TRANSIT_WALK` and the types `TransitAsk` and `TransitWalkFit`. Each part is off until it is given: with none, the router's requests and every plan are 1.9.0's. No record, class or face changes.
- **1.11.0:** a pace for a path's cards, and a planner that asks for the destination first.
  - `solvePath`'s `opts.paceMin` (section 8): at most one card for each `paceMin` minutes of the path off a vehicle, rounded down, counted on the line to the destination, or the minutes asked for with none. The count comes back as the plan's `pace`, and `planner` exports the type `PaceRead`. Off until it is given: with it off, every plan and every call is 1.10.0's.
  - `TtPath`: `whenPicker` (Leave at and Arrive by open the time picker on the first tap), `destinationFirst` (a To row with the `to` slot and a No destination check; a trip with no card on the way reads as a trip, and too far reads the mode's words) and `noDestination` (the check's state: Time and End back under To, End without Destination), with the emit `no-destination` and the labels `to`, `noDestination`, `farWalk`, `farRun` and `farBike` (section 7). Each is off until its prop is given, and a host that passes none of them renders 1.10.0's markup (`test/vue/path1110gold.test.js`).
  - Four more `tt-path-` classes in `TT_CLASSES`: `tt-path-to`, `tt-path-dest`, `tt-path-nodest`, `tt-path-check`. No record or mechanic changes; no face changes.
- **1.12.0:** cards spaced along the pace, a trip with no card that starts, and Arrive by fitted to the trip.
  - `solvePath`'s `opts.paceSpaced` (section 8, read with `paceMin` on): no two cards nearer each other than `gapM` (`paceMin` x the mode's metres a minute x 1.15, 644 m on a walk at 7), at most one in each of the cap's equal stretches on a line, nearest at the gap or more with no line. The plan's `pace` adds `gapM`. Off until it is given: with it off, every plan and every call is 1.11.0's.
  - `TtPath`: `startEmpty` (with a destination first, Start works at 0 cards) and `arriveFit` (Arrive by's first time is now plus the trip as planned, then the next quarter hour) (section 7). Each is off until its prop is given, and a host that passes neither renders 1.11.0's markup with 1.11.0's times (`test/vue/path1120gold.test.js`).
  - No new class, label, emit, record field or face.
- **1.13.0:** the pace counted arrival to arrival, a line's cards on the way, and a headline that counts the stops.
  - `solvePath`'s `opts.paceArrive` (section 8, read with `paceSpaced` on): the gap on the estimate from arriving at one card to arriving at the next, its stop included, no leg between cards under (`paceMin` - `dwellMin`) x 1.04 minutes. The plan's `pace` adds `legMin`, and `gapM` is its leg's metres.
  - `solvePath`'s `opts.paceAddMin` (section 8, read with `paceSpaced` on, on a line): in each stretch the card that adds the least to the trip planned so far, only when it adds `paceAddMin` minutes or less on the estimate, and none past the line's end. The plan's `pace` adds `addMin`.
  - `TtPath`: `headTotal` (the summary's number is the trip with its stops, rounded up as the clocks line is) (section 7). Off until its prop is given: without it the number and markup are 1.12.0's.
  - No new export: `PaceRead` gains the two fields. Each option is off until it is given: with all three off, every plan, call and markup is 1.12.0's. No record, class, label, emit or face changes.
- **1.14.0:** one-tap Share, the `share` subpath (section 3).
  - `fileFrom`, `shareInTap`, `canShareFiles`, `captionWithLink`, `nameForType` and `copyInTap`: the device's share sheet with a card's image as a file and a caption with its link, from Treehopper's collection. With `onCopy`, the caption is also copied for the apps that drop it.
  - The kit draws no Share button, and nothing changes until an app calls the functions. No record, class, label, emit, face or golden changes.
- **1.15.0:** landing by linger and tap, on by default (section 3, "Landing: linger and tap").
  - `ArrivalRule` takes an optional `land`; with none, the default `ARRIVAL_LAND` (Treehopper's numbers) applies to the new functions: `landBand`, `landClock`, `landDue`, `landFresh`, `landStep`, `holdLanded` and `checkLanded`, with the types `LandKind`, `LandBand`, `LandBandRule`, `ArrivalLand`, `LandState`, `LandReading` and `LandStepResult`.
  - `placecardRule` returns Placecard's landing as `land` (`PC_LAND`, a named override in section 4). A host that deep-compares its result sees the new key.
  - `checkArrival`, `observeArrival`, `holdArrival`, `arrivalStep` and `pcCollectCheck` never read `land`: every verdict and both arrival goldens are 1.14.0's byte for byte.
  - `arrivalRuleErrors` accepts and checks `land`, `false` included. A 1.14.0 validator reports `land` as not a rule key, so an app that validates other apps' rules moves to 1.15.0 before any app writes `land`.
  - The 1.6 line carries the same landing as 1.6.3, on npm under the tag `kit-1-6`, for apps that stay on that line.
  - No record, class, label, emit or face changes.
- **1.16.0:** the emergence, the card rising from the map (section 3, "Emergence: the card rises from the map"). New parts only, so a host that uses none of them renders what it rendered before.
  - `core`: `ttCardRect`, `ttEmergeOrigin`, `ttEmergeRadius`, `ttDiscFrom`, `ttEmergeFrames`, `ttGrowFrom`, `ttEmergeDelay`, `TT_EMERGE_MS`, `TT_EMERGE_EASE`, `TT_EMERGE_DISC` and `TT_EMERGE_WIDE`, with types.
  - `nav`: `arriveCamera` and `ARRIVE_MS`, with types.
  - `vue`: `TtEmerge`, with the classes `tt-em`, `tt-em-box`, `tt-em-card` and `tt-em-dot` and the emits `landed` and `left`. `TtPack` and `TtCard` are unchanged.
  - The 1.6 line carries the same emergence as 1.6.4, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.17.0:** a card's dates in its time zone, off until an app sets one (section 2, the collection, and section 3, the `registry` subpath).
  - A card's `tz`: `ttFmtDate`, `ttStampDate` and `ttStampDateLong` take it as a second argument, and `ttStamp` and `TtFace` read it from the card. New in `core`: `ttDayIn` and `ttTzOk`, with types.
  - The `registry` options' `tz`: a held card's `collected` is the collect's day in that zone, in `ttFromAppSet`, `ttFromRegistry` and `ttFromMeCards`. `ttRegOptionsErrors` refuses a zone the runtime doesn't know.
  - With no `tz`, every date, face and collection is 1.16.0's byte for byte. No record, class, label, emit or face changes.
  - The 1.6 line carries the same as 1.6.5, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.18.0:** the card's dynamics (section 3, "The card's dynamics"), each opt-in. A host that sets none of them renders 1.17.0's markup byte for byte, on the server and in the browser.
  - Card fields `imgFocus`, `caption` and `creditHref` (section 2), with `ttImgFocus` in `core` and types.
  - `TtFace` props `imgFor`, `imgHero`, `largeText` and `creditLink`; the root's `data-large`; the classes `ttf-art-foot` and `ttf-caption`.
  - `TtCard` props `stampIn`, `keyFocus`, `imgFor`, `imgHero` and `largeText`; `readBack` also takes `'all'`; the emit `turnstart`; exposed `stamp()` and `turning()`.
  - `vue`: `useTtStory` and `TT_STORY_MS`, with types. Core stays pure: the audio lives in `vue`.
  - The 1.6 line carries the same as 1.6.6, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.19.0:** fixes to the Studio face, two optional card fields and the EDITOR tag. With `openBack` unset, every face renders 1.18.0's markup byte for byte except the stamp of a held Studio card with no find number under the kit's own "No." and a card that sets `find: false`.
  - The Studio back's copyright line clips only at its sides. Its letters' tops and tails no longer cut off at widths from 150 to 274 px, and a long copyright still ends in an ellipsis. CSS only.
  - A held Studio card with no `find` stamps its first-find date alone, centered where the number goes, with no "No." and no number box. With neither a `find` nor a date it gets no stamp, as `ttStamp`.
  - A face whose `labels.no` is a word other than the kit's "No." keeps 1.18.0's stamp on a card with no `find`: its word in the number slot over an empty box (GTFO's gift card reads "Gift"). Only `find: false` gives such a card the date-alone stamp.
  - Card field `find: false` (section 2): a card that is never numbered. Its empty spot prints no "No." and no rule for one, and held, it stamps its date alone (1.18.0 read `false` as the number 0). `find` is typed on `TtCoreCard`.
  - Card field `openBack` (section 2): `true` on a Studio card with `held: false` opens its back for an editor, with its stat values and story and no lock. The found line, the punch and the front stay as they are, and the root takes `data-open`. The app sets it on its server, for an editor only. `openBack` is typed on `TtCoreCard`.
  - `vue`: `TtEditorTag`, the EDITOR tag beside an editor's name on a post, with the class `tt-mod-editor` and the label `editor` ("EDITOR"; an empty word renders no tag). The host mounts it on an editor's post only.
  - `css/moderation.css`: the tag's tokens `--tt-mod-editor` (its ground; unset, the text's colour) and `--tt-mod-editor-ink` (its word; unset, `Canvas`). `Canvas` follows the page's `color-scheme`, not the surface under the tag, so a host that shows the tag on a dark surface inside a light page sets `--tt-mod-editor-ink`.
  - The `registry` subpath's `tz`: what a host does when it learns its zone only after the first draw (section 3). Docs only.
  - No record or emit changes.
  - The 1.6 line carries the same as 1.6.7 and 1.6.8, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.20.0:** the 1.6 line's 1.6.9 on the main line: an ordered and editable route hand, `area` grouping, the `area` and `flag` facets, the planner's `dealPath` and `TtPath`'s editable mode, each opt-in. A host that uses none of them renders 1.19.0's markup byte for byte, and no face changes.
  - `core/hand`: `HandEntry` takes an optional `meta` object, left out when empty, so a hand with none saves as 1.19.0 saved it. New: `handReplace` (an entry swapped in place, its `meta` kept when the new one has none) and `handSetMeta` (a shallow merge; `null` or `undefined` removes a key). `useTtHand` adds `reorder`, `replace` and `setMeta`.
  - `core`: the `area` grouping (`TT_GROUP_IDS` adds `'area'`; offered only when the host's `groups` names it) and the `area` and `flag` facets (`TT_FACET_IDS` adds `'area'` and `'flag'`), read from the card fields `area` (a string) and `flags` (a list of ids). `area`'s options are the areas the cards carry, sorted, or in the order of the collection's `areas`; `flag`'s are the collection's `flags` that a card carries. A chip shows only with two or more options or while on, except a `flag` facet with one option, a one-tap toggle chip in `TtTable`; cards without `area` or `flags` get no new chip. Unset, `useTtTable`'s `facetOptions` lists all seven ids. A facet's chip and popover take `labels[facet]` as their word when the host sets it as a string.
  - `planner`: `dealPath(cards, opts)`, a deterministic walkable route dealer: `count` stops (4, from 2 to 6) around an anchor or an `area`, `interests` to favour, a `requireFlag` stop placed last, `diverseKinds`, `maxRadiusM`, `maxAlts` swap alternatives for each stop, and a `seed`. Types `DealableCard`, `DealPathOptions` and `DealPathResult`.
  - `TtPath`: the `editable` prop gives each card row up, down, Swap and Remove (`span.tt-path-ed`, `button.tt-path-eb`; the emits `reorder` { from, to }, `swap` and `remove` with the card's key; the labels `swap` and `remove`), and the slots `stop-actions` and `stop-body` ({ stop, index, row }) sit on card rows. With `vias`, a via row keeps its own x and handle, `remove` from it still carries the via's index (a number, where a card row's is its key, a string), and the indexes count the list's rows, vias included. Two more classes in `TT_CLASSES`: `tt-path-ed`, `tt-path-eb`.
  - No record, mechanic, token or face changes.
  - The 1.6 line carries the same as 1.6.9, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.21.0:** the 1.6 line's 1.6.10 on the main line: the walking camera (`nav`, `createNavFollower`) can follow again on its own, and real walking beats the route; `createMoveHeading` is new (DM-031). No face, markup, class, token, label, record or emit changes, and the camera golden (`test/nav/goldens/navfollow.json`) holds frame for frame. One default changes: the second bullet applies to every walk player that uses the follower, with no option.
  - `createNavFollower` options `onRelock`, `relockMs` and `relockM`: while the page has the camera unlocked (`isLocked()` false), the follower calls `onRelock` on a fix once nobody has touched the map for `relockMs` (8000 ms) and the walker has gone `relockM` (10 m) since the last touch. A touch is a gesture on the map (a move or wheel the person made), or a finger or mouse button down; a finger resting on the map holds it for up to 30 s, and lifting it starts the count again. A camera the page unlocked with no touch counts from the first fix the follower sees unlocked. The follower's own camera moves are not touches. The page passes its Recenter; if the camera is still unlocked after the call, the count starts again from the next fix. Unset, the follower never relocks by itself and adds no listeners (1.20.0's behaviour); `stop()` takes them off. `NavFollowerOptions` types the three.
  - Real walking beats the route, for every walk player: within 30 m of the route, where the follower takes the route's heading, when the last 15 m of real travel (read as `createMoveHeading` reads it) runs 60 degrees or more off the route ahead and carried the walker less than half that far along the route, the map turns to the walker's own direction and the dot shows the GPS fix, not the point on the route. The route takes back over once the travel is under 40 degrees off it, or once the walker follows it again (at least 0.8 of the distance moved is progress along the route). Following the route round a corner never counts, so the map still turns early at corners. Standing still changes nothing: the heading holds.
  - `nav`: `createMoveHeading(opts)`, the walker's real direction from recent GPS fixes, for a page that turns the map while the follower is stopped. `push([lng, lat], t)` on every fix answers `{ heading, from, meters }` or `null`; also `reset()` and `size`. It answers only for travel: the newest earlier fix at least `minM` (15 m) away, at least two steps between them, a path at most `straightness` (1.5) times the straight line, an average pace at most `maxSpeed` (3 m/s), and that fix no older than `maxAgeMs` (45000 ms). Types `MoveHeadingOptions`, `MoveHeading` and `MoveHeadingTracker`.
  - The 1.6 line carries the same as 1.6.10, on npm under the tag `kit-1-6`, for apps that stay on that line.
- **1.22.0:** a walk given as a gift, the `gift` subpath (section 3): the platform default every app uses, lifted from GTFO in NYID (H853 A).
  - `giftFields(input, options?)` cleans and checks the From, To, contact and note fields and returns the clean values, the contact again as `email` or `phone`, errors by field as codes (`required`, `too_long`, `not_contact`) and `ok`. From and To are required unless `requireFrom: false` or `requireTo: false`; a contact, when given, is an email address or a phone number. A null `input` or `options` counts as left out, so a server can pass a JSON body of `null` as it is. Apps run it on the page and again on the server, and say the codes in their own words.
  - `GIFT_LIMITS` (`{ name: 80, contact: 255, note: 600 }`, frozen), `cleanName`, `cleanNote`, `isEmail` and `isPhone`.
  - `smsHref(phone, body, nav?)` and `mailHref(to, subject, body)` build the text message and email links that send a gift (`sms:<number>&body=` on Apple, which `isApple(nav?)` tells, `?body=` elsewhere); the page opens the first with `location.href` inside the tap and the second as an `<a href>`. Types for all of it, `GiftInput`, `GiftFieldsOptions`, `GiftFieldsResult`, `GiftField`, `GiftError` and `GiftLimits` among them.
  - Nothing in it is an app's to override: an app gives only its own words and draws its own fields and buttons. The kit draws no field or button, stores nothing and sends nothing, and nothing changes until an app calls the functions. No record, class, label, emit, face or golden changes.
  - Section 2: a warning under `Tabletop` about slots and Vue's production build (H873), from GTFO's hand bar on 12-09. Docs only.
- **1.23.0:** the timeline back, a platform default (Andrew, 2026-12-19: "This no-audio/narration mode should be an option across all cards throughout Pincast"), lifted from the Bed-Stuy walk's stop card in NYID.
  - Card fields `backMode` and `timeline` (section 2): `backMode: 'timeline'` gives a card no narration, and its back draws `timeline`'s dated rows in place of a story.
  - `core`: `ttTimeline`, `ttNarrated` and `TT_TIMELINE_LIMITS` (section 3), the `history` icon in `TT_ICON`, and types (`TtTimelineRow` and both card fields).
  - `vue`: `TtFace` draws the rows on every kit face's back under `labels.timeline` (section 6), in six new `ttf-bk-tl` classes (`TT_CLASSES`). A locked Studio card shows none of them.
  - With neither field set, the browser markup is 1.22.0's byte for byte, and every golden holds. Server rendering adds one thing: Vue's empty fragment marker, `<!--[--><!--]-->`, once on each back. The rows sit in a `v-for` over one item or none, and in server rendering Vue marks the empty list. It prints nothing on the page and hydrates as before. The face proof (`test/vue/k123gold.test.js`, 31 scenes written on 1.22.0) holds the browser markup to 1.22.0's, and the server markup to 1.22.0's with exactly that one marker more per back.
  - `useTtStory` is unchanged: the host passes it a timeline card's story only when `ttNarrated(card)` is true.
- **1.24.0:** the card feel, one behavior for every card: the turn, the light and the press, apart from the printed stock (a platform default, Andrew, 2026-12-19: "Why is it that the correct card flipping direction, light shift, corner depression features and related card behavior features are not consistently present across all placecard-based cards?").
  - `core`: `ttFeelOn`, `ttTurn` and `ttTurnTransform` (section 3), `ttPrint`'s `light` option (`'phone'` or `'finger'`), and types (`feel` on a card and on a face entry, `TtTurnOptions`, `TtTurn`).
  - `vue`: `TtFace` puts `data-feel` on the root of a face that feels, and the light's layer moves from `data-print` to `data-feel`. `TtCard` and `TtTable` take `feel`. `TtCard` turns by `ttTurn`, with its rules and its tests unchanged.
  - `css`: the press keys on `data-feel`. The wrap's shadow, its spread on the lift and the card's depth key on a face that prints or feels, and the stock's edge on the turn stays with `data-print`.
  - The default is 1.23.0's: a card feels where it prints, so no card changes. The browser and server markup are 1.23.0's but for `data-feel` on each face root that prints. The face proof (`test/vue/k124gold.test.js`, 30 scenes written on 1.23.0: every kit face, both sides, print on and off, alone and in `TtCard`) drops that attribute and holds the rest byte for byte. It checks that `data-feel` sits exactly where `data-print` does. An app's conformance golden that holds a printing face gains `data-feel` once (write it again with `UPDATE_GOLDENS=1` and read the diff).
- **1.25.0:** the feel on every card, a platform default (Andrew, 2026-12-19, H1192 A: "A: tilt light (Recommended)").
  - `core`: `ttFeelOn` is `true` by default: a card feels unless its own `feel` or its face entry's `feel` is `false`. `ttPrintOn` is unchanged, so a face can still print and not feel, or feel and not print.
  - `vue`: `TtFace` puts `data-feel` on every face root that feels, printing or not. `TtCard` and `TtTable` run `ttPrint` with `feel` unset: with `print`'s options when `print` is an object, else with its defaults, so the light follows the phone's tilt (`light: 'phone'`). `feel: false` turns it off.
  - `css`: no rule changes. Faces that did not print (`stop`, `destination`, an app's own face that prints nothing) now carry `data-feel`, so they get the light, the press, the card's depth and the wrap's print shadow, at rest and on the lift. The printed stock (`data-print`) stays where it was.
  - On iOS the first tap on a button or a card on a page asks for motion access. Safari decides how long it keeps the answer, and Apple doesn't say: WebKit keeps it for the page, and a reload is reported to keep it, so a later visit may ask again. `light: 'finger'` never asks.
  - Section 4 names two more platform defaults he ruled the same day, the Guestbook and the creator's Edit. They live in the shared Studio layer, so the kit's code doesn't change for them.
  - To keep 1.24.0: `feel: false` on a card or a face entry takes `data-feel` off its faces, and `feel: false` on `TtCard` or `TtTable` stops the light and the press there.
  - Goldens: the browser markup is 1.24.0's but for `data-feel` on every face root and `ttPrint`'s `data-tt-light="on"` and `data-tt-tilt="on"` on a mounted `TtCard` or `TtTable` root. The server markup gains only `data-feel`. The face proof (`test/vue/k124gold.test.js`, 30 scenes written on 1.23.0) checks where those attributes sit, drops them and holds the rest byte for byte. With `feel: false` on the card and on `TtCard`, it holds 1.23.0's markup byte for byte with nothing dropped. The older goldens drop them the same way (`test/vue/asOf123.js`). The kit's sample conformance goldens were written again: 6 face roots gain `data-feel` and 4 table roots gain the two attributes, and nothing else changes. An app's conformance golden changes the same way (write it again with `UPDATE_GOLDENS=1` and read the diff).

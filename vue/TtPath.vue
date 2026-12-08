<template>
  <Transition name="tt-path" :css="!reduced" :duration="{ enter: 360, leave: 240 }">
    <div v-if="open" class="tt-path" role="dialog" aria-modal="true" :aria-label="L.title">
      <header class="tt-path-top">
        <button v-if="!L.home" :ref="setBack" class="tt-back" type="button" @click="emit('close')">
          <svg class="tt-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg><span>{{ L.back }}</span>
        </button>
        <button v-else class="tt-back tt-path-home" type="button" @click="emit('home')"><span>{{ L.home }}</span></button>
        <h2 class="tt-path-h">{{ L.title }}</h2>
        <button v-for="x in (L.home ? [1] : [])" :key="x" :ref="setBack" class="tt-back tt-path-back" type="button" @click="emit('close')"><span>{{ L.back }}</span></button>
      </header>

      <div class="tt-path-map"><slot name="map" :plan="shown" :rows="mapRows" /></div>

      <div ref="scrollEl" class="tt-path-p">
        <div class="tt-path-row">
          <span class="tt-path-lab">{{ L.from }}</span>
          <span class="tt-path-from">{{ from.label }} · {{ from.n }}</span>
        </div>
        <template v-for="r in rowOrder" :key="r">
          <div v-if="r === 'to'" class="tt-path-row tt-path-to">
            <span class="tt-path-lab">{{ L.to }}</span>
            <div class="tt-path-dest">
              <template v-for="x in toSlot" :key="x"><slot name="to" /></template>
              <label class="tt-path-nodest">
                <input class="tt-path-check" type="checkbox" :checked="noDestination" @change="pickNoDest">
                <span>{{ L.noDestination }}</span>
              </label>
            </div>
          </div>
          <div v-else-if="r === 'by'" class="tt-path-row">
            <span class="tt-path-lab">{{ L.by }}</span>
            <div class="tt-path-chips" role="group" :aria-label="L.by">
              <button
                v-for="m in modeOptions" :key="m" class="tt-chip" type="button"
                :class="{ 'is-on': m === mode }" :aria-pressed="m === mode ? 'true' : 'false'"
                @click="pickMode(m)"
              >{{ L[m] }}</button>
            </div>
          </div>
          <div v-else-if="r === 'time'" class="tt-path-row">
            <span class="tt-path-lab">{{ L.time }}</span>
            <div class="tt-path-chips" role="group" :aria-label="L.time">
              <button
                v-for="m in minuteOptions" :key="m" class="tt-chip" type="button"
                :class="{ 'is-on': m === minutes, 'is-dim': dim.has(m) }" :aria-pressed="m === minutes ? 'true' : 'false'"
                @click="pickMinutes(m)"
              >{{ m }} min</button>
            </div>
          </div>
          <div v-else-if="r === 'when'" class="tt-path-row">
            <span class="tt-path-lab">{{ L.when }}</span>
            <div class="tt-path-chips" role="group" :aria-label="L.when">
              <template v-for="k in whenOptions" :key="k">
                <label v-if="k !== 'now' && (k === whenKind || whenPicker)" class="tt-chip tt-path-when" :class="{ 'is-on': k === whenKind }">
                  <span>{{ k === whenKind ? whenWord(k) : chipWord(k) }}</span>
                  <input
                    :ref="setTimeEl" class="tt-path-time" type="time" :value="k === whenKind ? whenValue : (whenValue || firstTime(k))" :aria-label="chipWord(k)"
                    @pointerdown="freshTime(k, $event)" @click="tapTime(k, $event)" @change="onTime(k, $event)"
                  >
                </label>
                <button
                  v-else class="tt-chip" type="button" :class="{ 'is-on': k === whenKind }"
                  :aria-pressed="k === whenKind ? 'true' : 'false'" @click="pickWhen(k)"
                >{{ chipWord(k) }}</button>
              </template>
            </div>
          </div>
          <template v-else>
            <div class="tt-path-row">
              <span class="tt-path-lab">{{ L.end }}</span>
              <div class="tt-path-chips" role="group" :aria-label="L.end">
                <button
                  v-for="k in endShown" :key="k" class="tt-chip" type="button"
                  :class="{ 'is-on': k === end }" :aria-pressed="k === end ? 'true' : 'false'"
                  @click="pickEnd(k)"
                >{{ L[k] }}</button>
              </div>
            </div>
            <slot name="end" :end="end" />
          </template>
        </template>

        <div v-if="sum" class="tt-path-sum" :class="{ 'is-busy': busy }" aria-live="polite">
          <template v-if="sum.head">
            <b class="tt-path-far">{{ sum.head }}</b>
            <button v-if="sum.wider" class="tt-chip tt-path-wider" type="button" @click="pickMinutes(sum.wider.minutes)">{{ sum.wider.minutes }} min · {{ sum.wider.stops }}</button>
          </template>
          <template v-else-if="sum.timed">
            <b>{{ sum.time }}</b><span>{{ sum.word }}</span><span>{{ sum.dist }}</span><span>{{ sum.count }}</span>
          </template>
          <template v-else>
            <b>{{ sum.dist }}</b><span>{{ sum.count }}</span>
          </template>
          <span v-for="u in unmetLine" :key="u" class="tt-path-unmet">{{ u }}</span>
          <span v-for="u in clocksLine" :key="u" class="tt-path-clocks">{{ u }}</span>
        </div>

        <ol v-if="rows.length || addLi.length || finListed" ref="listEl" class="tt-path-stops">
          <template v-for="(r, idx) in rows" :key="r.id">
            <li
              v-if="r.via" class="is-via" :class="{ 'is-drag': !!drag && drag.from === r.via.i }"
              :style="drag && drag.from === r.via.i ? { '--tt-drag-y': `${drag.dy}px` } : undefined"
            >
              <span class="tt-path-n">{{ r.n }}</span>
              <span class="tt-path-nm">{{ r.title }}</span>
              <span v-if="r.trip" class="tt-path-leg is-transit"><span class="tt-path-badges"><span v-for="(b, j) in r.trip.badges" :key="j" class="tt-path-badge" :class="{ 'is-plain': !b.bg }" :style="b.bg ? { background: b.bg, color: b.fg || undefined } : undefined">{{ b.name }}</span></span><span v-for="t in r.trip.words" :key="t" class="tt-path-ride">{{ t }}</span></span>
              <span v-else class="tt-path-leg">{{ r.leg }}</span>
              <button class="tt-path-x" type="button" :aria-label="fillName(L.removeStop, r.title)" @click="emit('remove', r.via.i)">
                <svg class="tt-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
              <button
                :ref="setHandle(r.via.i)" class="tt-path-drag" type="button" :aria-label="fillName(L.moveStop, r.title)"
                @pointerdown="dragStart($event, r.via.i)" @pointermove="dragMove" @pointerup="dragEnd" @pointercancel="dragCancel"
                @keydown="dragKey($event, r.via.i)"
              >
                <svg class="tt-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14" /></svg>
              </button>
            </li>
            <li v-else>
              <span class="tt-path-n">{{ r.n }}</span>
              <button class="tt-path-nm" type="button" @click="emit('card', r.key)">{{ r.title }}</button>
              <slot name="rarity" :stop="r.stop"><span v-if="r.rarity" class="tt-path-r">{{ r.rarity }}</span></slot>
              <span v-if="r.trip" class="tt-path-leg is-transit"><span class="tt-path-badges"><span v-for="(b, j) in r.trip.badges" :key="j" class="tt-path-badge" :class="{ 'is-plain': !b.bg }" :style="b.bg ? { background: b.bg, color: b.fg || undefined } : undefined">{{ b.name }}</span></span><span v-for="t in r.trip.words" :key="t" class="tt-path-ride">{{ t }}</span></span>
              <span v-else class="tt-path-leg">{{ r.leg }}</span>
              <template v-for="x in (editable || $slots['stop-actions'] ? [1] : [])" :key="x">
                <slot name="stop-actions" :stop="r.stop" :index="idx" :row="r">
                  <span class="tt-path-ed">
                    <button type="button" class="tt-path-eb" :disabled="idx === 0" :aria-label="`Move ${r.title} up`" @click="emit('reorder', { from: idx, to: idx - 1 })">↑</button>
                    <button type="button" class="tt-path-eb" :disabled="idx === rows.length - 1" :aria-label="`Move ${r.title} down`" @click="emit('reorder', { from: idx, to: idx + 1 })">↓</button>
                    <button type="button" class="tt-path-eb" :aria-label="`Swap ${r.title}`" @click="emit('swap', r.key)">{{ L.swap }}</button>
                    <button type="button" class="tt-path-eb" :aria-label="`Remove ${r.title}`" @click="emit('remove', r.key)">{{ L.remove }}</button>
                  </span>
                </slot>
              </template>
              <template v-for="x in ($slots['stop-body'] ? [1] : [])" :key="x"><slot name="stop-body" :stop="r.stop" :index="idx" :row="r" /></template>
            </li>
          </template>
          <li v-if="fin" class="tt-path-fin">
            <span class="tt-path-n" />
            <b class="tt-path-nm">{{ fin.title }}</b>
            <span v-if="fin.trip" class="tt-path-leg is-transit"><span class="tt-path-badges"><span v-for="(b, j) in fin.trip.badges" :key="j" class="tt-path-badge" :class="{ 'is-plain': !b.bg }" :style="b.bg ? { background: b.bg, color: b.fg || undefined } : undefined">{{ b.name }}</span></span><span v-for="t in fin.trip.words" :key="t" class="tt-path-ride">{{ t }}</span></span>
            <span v-else class="tt-path-leg">{{ fin.leg }}</span>
          </li>
          <li v-for="x in addLi" :key="x" class="tt-path-add" :class="{ 'is-on': adding }">
            <span class="tt-path-n is-add" aria-hidden="true">+</span>
            <slot v-if="adding" name="add" :close="closeAdd" />
            <button v-else class="tt-path-nm" type="button" aria-expanded="false" @click="openAdd">{{ L.addStop }}</button>
          </li>
        </ol>

        <section v-if="left.length" class="tt-path-df">
          <h3 class="tt-path-df-h">{{ L.didntFit }}<b>{{ left.length }}</b></h3>
          <ul class="tt-path-df-l">
            <li v-for="l in left" :key="l.key">
              <button class="tt-path-nm" type="button" @click="emit('card', l.key)">{{ l.title }}</button>
              <span class="tt-path-why">{{ l.reason }}</span>
            </li>
          </ul>
        </section>
      </div>

      <footer class="tt-path-f">
        <button class="tt-path-go" type="button" :disabled="!canStart" @click="canStart && emit('start', shown)">{{ L.go }}</button>
      </footer>
    </div>
  </Transition>
</template>

<script setup>
/**
 * The day planner's path variant (the planner behaves the same in every app): a route
 * through the cards a hand or a pile wants, in a set time, ending open, back at the start or at a
 * destination. Markup and behavior only, as TtDay: the app's CSS draws it (Treehopper's on
 * .tt-path*, a full-screen layout). Escape and Back close it; the page locked while open (host.js);
 * Back takes focus and the panel scrolls to the top on each open.
 *
 * Props: open; plan (a v2 path record or null, kit contract/record); from { label, n, kind: 'hand' |
 * 'pile' } (what the route was asked for, and how many); minutes and minuteOptions; end ('open' |
 * 'start' | 'destination') and endOptions; busy (a plan is on its way: the last one stays, dimmed);
 * failed (the app's request failed); tooFar (a destination past the time); wider ({ minutes, stops }:
 * the first longer time that plans, or null); cardFor({ card }) gives { title, rarity } for a stop or
 * a card left off; labels (every word, below); reduced.
 * Head: Back with its chevron, then the title. With labels.home set (1.3.0; '' by default), the head
 * is Home, the title, then Back, with no chevrons; Home emits home, Back emits close and takes the
 * open focus. Unset, the head is 1.2.0's markup exactly.
 * Slots: map ({ plan, rows }), end ({ end }: after the End chips, the app's destination search), rarity
 * ({ stop }: the app's rarity chip; the rarity word by default), add ({ close }, 1.8.0, below), to (1.11.0,
 * below: the app's destination search in the To row), stop-actions and stop-body (1.20.0, below).
 * Emits: close, home (labels.home set), minutes (m), end (kind), start (plan), card (key); 1.8.0: mode,
 * when, move, remove, add-open, add-close; 1.11.0: no-destination (true or false); 1.20.0: reorder, swap
 * (and remove with a card's key, below).
 *
 * Summary: timed (timing 'mapbox' or 'route') reads walking minutes, distance and "N of M"; an
 * estimate reads distance and "N of M". Each leg's minutes round on the running total, at least 1,
 * and the summary's minutes are their sum, so the legs add up to it. No stops: "None in N min"
 * (the wider chip beside it) or, with tooFar, "Too far for N min"; the minutes that cannot plan dim.
 * Didn't fit lists the hand's cards left off, with why; a pile shows only "N of M".
 *
 * 1.8.0, each off until its prop is given, so a host that passes none of them gets 1.7.0's markup:
 * - By (modeOptions, e.g. ['walk', 'run', 'bike', 'transit']; mode, 'walk' by default): a chip row
 *   under From, above Time. A pick emits mode. The summary's word follows the mode (walking, running,
 *   biking, by transit); with no modeOptions it reads walking, as before.
 * - When (whenOptions, any of 'now', 'at', 'by'; when { kind, time: 'HH:MM' | null }): a chip row
 *   after Time. Now, Leave at and Arrive by; the picked Leave at or Arrive by chip holds its time
 *   ("Leave 3:15 PM", "Arrive by 3:00 PM") and wraps a native time input (input.tt-path-time, which
 *   the app lays over the chip), so a tap opens the picker; showPicker() is called where the browser
 *   has it. A pick emits when { kind, time }: Now with time null; Leave at or Arrive by keeps the
 *   time already set, or takes the next quarter hour after now on the place's clock (tz, the
 *   device's when null: at 2:07 PM, 2:15 PM; at 2:15 PM, 2:30 PM). A time picked emits when with it.
 *   Times read on a 12-hour clock; clockFmt(minutes past midnight) gives the app's own.
 * - whenError ({ code, earliestArrival: { at } } or null, the app's answer to a time rule): with code
 *   'unmet' the summary adds "Leave now · Arrive 2:40 PM" (1.9.0's words; 1.8.0 read "Leave now,
 *   arrive 2:40 PM"), from earliestArrival's at (minutes past midnight), or "Leave now" when it is null.
 * - The player's own stops: vias (the plan's ViaPass list, null by default) and stopsEditable. With
 *   vias, the list is one list with one numbering, matching the map: each via sits after the cards
 *   placed before it (its after), its row li.is-via with its label (or "Stop"), an × (emits remove,
 *   the via's index in the order given) and a drag handle at the row's end (button.tt-path-drag:
 *   pointer drag on the handle alone, so the panel still scrolls, or ArrowUp and ArrowDown on it;
 *   emits move { from, to }, both indexes in the order given). While a row is dragged it carries
 *   is-drag and --tt-drag-y, the pointer's offset. Card rows never drag; the app plans again and the
 *   cards fill in around the new order. An open end's last via is the end: its row is the list's
 *   last, with the finish leg, in place of the finish row. A via row shows its own leg when its pass
 *   has one (1.9.0, below); a 1.8.0 pass has none, and the card after it shows the way through it.
 *   stopsEditable: the Add stop row (1.9.0, below; 1.8.0 put it in a Stops row under End).
 *   The map slot's rows ({ n, kind: 'card' | 'via', at }) follow the list's numbering.
 * - Transit legs: trips (the app's trip for each leg of the line, start to the first point and on to
 *   the end, null where there is none). A leg with a trip reads its rides and its walk: a badge per
 *   ride (span.tt-path-badge, the route's short name in the route's color and text color, or
 *   is-plain with no color for the app to draw), the rides' minutes, then "walk 4 min". The
 *   summary's minutes stay the record's legs.
 *
 * 1.9.0, only where a 1.8.0 prop is on, so a host that passes none of them still gets 1.7.0's markup:
 * - Add stop moved from the controls into the list. With stopsEditable, the stops list's last row
 *   (after the finish row, above Didn't fit) is li.tt-path-add: span.tt-path-n.is-add holding "+"
 *   in the number's place (the app draws it, a dashed square for Treehopper), then the name, a
 *   button reading "Add stop". The button opens the add slot ({ close }) in its place (li gets
 *   is-on; emits add-open), and close puts the button back (emits add-close); Escape closes an open
 *   search before the panel. The list shows with only this row when the plan has no stops or there
 *   is no plan yet, so the app turns stopsEditable on once it can plan (it knows where the player
 *   stands). The Stops row and labels.stops are gone.
 * - A via's own leg: a pass with leg { m, min } (the planner's, 1.9.0) shows it like a card's
 *   ("0.1 mi · 4 min"), between the name and the ×, its minutes on the same running total, so the
 *   list's legs add up to the summary.
 * - The clocks line: with a time rule picked (when not Now), no whenError and a plan with stops, the
 *   summary's second line reads "Leave 9:00 PM · Arrive 10:00 PM" (span.tt-path-clocks): the
 *   record's clock.startAt and startAt plus totals.totalMin (the outing with its minutes at the
 *   stops), rounded up. It reads the record only; the start is whatever the planner (or the app)
 *   solved. The serif number stays the moving minutes.
 *
 * 1.11.0, each off until its prop is given, so a host that passes none of them gets 1.10.0's markup
 * (test/vue/path1110gold.test.js):
 * - whenPicker: every Leave at and Arrive by chip is a label.tt-path-when over its own input.tt-path-time,
 *   picked or not (Now stays a button). A chip not picked reads "Leave at" or "Arrive by"; its input
 *   holds the time set, or the next quarter hour, freshened on pointerdown, so one tap picks the chip
 *   with that time (emits when) and opens the picker while the tap still counts (showPicker where the
 *   browser has it; on iOS the tap's focus opens the wheel). A tap on the picked chip only opens it.
 * - destinationFirst: a To row under From (div.tt-path-row.tt-path-to > span.tt-path-lab, then
 *   div.tt-path-dest: the to slot, then label.tt-path-nodest holding input.tt-path-check, a checkbox,
 *   and "No destination"), then By and When, with no Time or End row. A plan with no card on the way
 *   reads as a trip: the summary's minutes, distance and "0 of N", the list with its finish row, the
 *   clocks line with a time rule. tooFar reads the mode's words (labels farWalk, farRun, farBike;
 *   transit keeps failed, "No route"), with no list and no clocks line. Start stays off with no card
 *   (1.12.0's startEmpty turns it on for the trip).
 * - noDestination (read with destinationFirst): the check checked, the to slot gone, and Time and End
 *   right under To (End without its Destination chip, the end slot after it), then By and When; the
 *   summary is 1.10.0's. A tick emits no-destination with the box's new state, and the box keeps the
 *   prop's state until the app passes the new one.
 * - Labels to, noDestination, farWalk, farRun, farBike; classes tt-path-to, tt-path-dest,
 *   tt-path-nodest, tt-path-check.
 *
 * 1.12.0, each off until its prop is given, so a host that passes neither gets 1.11.0's markup and times
 * (test/vue/path1120gold.test.js):
 * - startEmpty (read with destinationFirst and a destination, not noDestination): a trip with no card on
 *   the way enables Start (it emits start with the plan as before), so the trip itself is the answer.
 *   Not while busy, too far or failed; with No destination checked Start still needs a card.
 * - arriveFit: Arrive by's first time (its chip not picked and no time set yet, the input's value, the
 *   time a tap picks) is now plus the shown plan's totals.totalMin, rounded up, then the next quarter hour
 *   after that, so the plan behind the picker is one the player can make. Leave at keeps the next quarter
 *   hour; a time already set still carries over from the other chip; with no plan shown it is the next
 *   quarter hour.
 *
 * 1.13.0, off until its prop is given, so a host that does not pass it gets 1.12.0's markup and times:
 * - headTotal: the summary's serif number is the trip's whole time, its minutes at the stops included
 *   (the shown plan's totals.totalMin, rounded up as the clocks line's Arrive is), so it matches Leave
 *   and Arrive and Arrive by's first time: 29.4 reads "30 min", 87.8 reads "1 h 28 min". The list's
 *   legs stay the moving minutes, so they no longer add up to it. Unset, the number is the legs' sum.
 *
 * 1.20.0, off until its prop or slot is given, so a host that passes none of them renders what it did before:
 * - editable: each card row ends in span.tt-path-ed holding four button.tt-path-eb: up and down (emit
 *   reorder { from, to }, the row's index and the one above or below it; up is off on the first row,
 *   down on the last), Swap (emits swap with the card's key) and Remove (emits remove with the card's
 *   key, a string; a via row's x still emits remove with the via's index, a number). Labels swap and
 *   remove. The indexes are the list's rows, vias included when vias are given, as its numbering is.
 * - Slots stop-actions ({ stop, index, row }: in place of the four buttons, and shown without editable
 *   when the host gives it) and stop-body ({ stop, index, row }: after them), on card rows only.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { durLabel, fmtDist } from '../core/dayMap.js'
import { ttDistUnit, ttLock } from './host.js'

const LABELS = {
  back: 'Collection', home: '', title: 'Route', from: 'From', time: 'Time', end: 'End',
  open: 'Open', start: 'Back here', destination: 'Destination',
  walking: 'walking', go: 'Start', didntFit: "Didn't fit",
  none: 'None in {n} min', far: 'Too far for {n} min', failed: 'No route', planning: 'Planning',
  // 1.8.0
  by: 'By', walk: 'Walk', run: 'Run', bike: 'Bike', transit: 'Transit',
  running: 'running', biking: 'biking', byTransit: 'by transit',
  when: 'When', now: 'Now', leaveAt: 'Leave at', arriveBy: 'Arrive by', leaveTime: 'Leave {t}', arriveTime: 'Arrive by {t}',
  unmetNone: 'Leave now',
  addStop: 'Add stop', via: 'Stop', moveStop: 'Move {name}', removeStop: 'Remove {name}',
  walkMin: 'walk {n} min', ride: 'Ride',
  // 1.9.0 (unmet's words changed with the clocks line; labels.stops is no longer read)
  unmet: 'Leave now · Arrive {t}', leaveArrive: 'Leave {a} · Arrive {b}',
  // 1.11.0
  to: 'To', noDestination: 'No destination', farWalk: 'Too far to walk', farRun: 'Too far to run', farBike: 'Too far to bike',
  // 1.20.0
  swap: 'Swap', remove: 'Remove',
}
// The summary's word for each mode
const MODE_WORD = { walk: 'walking', run: 'running', bike: 'biking', transit: 'byTransit' }
// 1.11.0: a destination the mode cannot reach (transit keeps No route)
const FAR_WORD = { walk: 'farWalk', run: 'farRun', bike: 'farBike', transit: 'failed' }

const props = defineProps({
  open: { type: Boolean, default: false },
  plan: { type: Object, default: null },
  from: { type: Object, default: () => ({ label: '', n: 0, kind: 'pile' }) },
  minutes: { type: Number, default: 30 },
  minuteOptions: { type: Array, default: () => [15, 30, 60, 90] },
  end: { type: String, default: 'open' },
  endOptions: { type: Array, default: () => ['open', 'start', 'destination'] },
  busy: { type: Boolean, default: false },
  failed: { type: Boolean, default: false },
  tooFar: { type: Boolean, default: false },
  wider: { type: Object, default: null },
  cardFor: { type: Function, default: () => null },
  labels: { type: Object, default: () => ({}) },
  reduced: { type: Boolean, default: false },
  // 1.8.0 (above): each off by default
  modeOptions: { type: Array, default: () => [] },
  mode: { type: String, default: 'walk' },
  whenOptions: { type: Array, default: () => [] },
  when: { type: Object, default: () => ({ kind: 'now', time: null }) },
  whenError: { type: Object, default: null },
  tz: { type: String, default: null },
  clockFmt: { type: Function, default: null },
  vias: { type: Array, default: null },
  stopsEditable: { type: Boolean, default: false },
  trips: { type: Array, default: null },
  // 1.11.0 (above): each off by default
  whenPicker: { type: Boolean, default: false },
  destinationFirst: { type: Boolean, default: false },
  noDestination: { type: Boolean, default: false },
  // 1.12.0 (above): each off by default
  startEmpty: { type: Boolean, default: false },
  arriveFit: { type: Boolean, default: false },
  // 1.13.0 (above): off by default
  headTotal: { type: Boolean, default: false },
  // 1.20.0 (above): off by default
  editable: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'home', 'minutes', 'end', 'start', 'card', 'mode', 'when', 'move', 'remove', 'add-open', 'add-close', 'no-destination', 'reorder', 'swap'])

const L = computed(() => ({ ...LABELS, ...props.labels }))
const fill = (t, n) => String(t).replace('{n}', String(n))
const cap = t => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')
const { unit } = ttDistUnit()
const dist = m => fmtDist(m, unit.value)

// Back, the open focus: the chevron Back or, with labels.home, the Back at the head's end (a function ref, so the
// v-for one is not an array)
const backBtn = ref(null)
const setBack = (el) => { backBtn.value = el }
const scrollEl = ref(null)

// A failed request shows no route; while busy the last plan stays up
const shown = computed(() => (props.failed ? null : props.plan))
const stops = computed(() => (shown.value && shown.value.stops) || [])
const none = computed(() => !!shown.value && !stops.value.length)
const timed = computed(() => !!shown.value && ['mapbox', 'route'].includes(shown.value.totals && shown.value.totals.timing))
const finLeg = computed(() => {
  const p = shown.value
  return p && p.finish && p.end && p.end.kind !== 'open' ? p.finish.leg : null
})

// The list's entries in order before their words: the cards, each via placed after the cards before it
// (its after), then the end. A via with no leg of its own (a 1.8.0 pass) takes no leg.
const order = computed(() => {
  const mids = passes.value.filter(v => v !== endVia.value)
  const out = []
  stops.value.forEach((s, i) => {
    for (const v of mids) if (v.after === i) out.push({ via: v })
    out.push({ stop: s })
  })
  for (const v of mids) if (v.after >= stops.value.length) out.push({ via: v })
  return out
})

// Each leg's minutes on the running total, at least 1, so the shown legs add up to the summary; the
// legs in the list's order (each card's, each via's own, then the finish's), one per entry, null for
// an entry with none
const legMin = computed(() => {
  const legs = order.value.map(e => (e.via ? (e.via.leg || null) : e.stop.leg)).concat(finLeg.value ? [finLeg.value] : [])
  const out = []
  let cum = 0, shownSum = 0
  for (const l of legs) {
    if (!l) { out.push(null); continue }
    cum += Number(l.min) || 0
    const d = Math.max(1, Math.round(cum) - shownSum)
    out.push(d)
    shownSum += d
  }
  return { each: out, sum: shownSum }
})
const legText = (leg, i) => dist(leg.m) + (timed.value ? ` · ${durLabel(legMin.value.each[i])}` : '')

const sum = computed(() => {
  if (props.failed) return { head: L.value.failed }
  const p = shown.value
  if (!p) return props.busy ? { head: L.value.planning } : null
  if (none.value && destOn.value) {
    // 1.11.0: a trip to a destination with no card on the way is still a trip; too far is the mode's
    if (props.tooFar) return { head: farWord.value }
  } else if (none.value) {
    if (props.tooFar) return { head: fill(L.value.far, props.minutes) }
    return { head: fill(L.value.none, props.minutes), wider: props.wider && props.wider.minutes ? props.wider : null }
  }
  return {
    timed: timed.value,
    time: durLabel(props.headTotal ? Math.ceil(Number(p.totals && p.totals.totalMin) || 0) : legMin.value.sum),
    word: modeWord.value,
    dist: dist(p.totals.m),
    count: `${stops.value.length} of ${props.from.n}`,
  }
})

// The minutes that cannot plan: past a too-far destination's walk, or at and under an empty time
const dim = computed(() => {
  if (!shown.value || !none.value) return new Set()
  if (props.tooFar) {
    const f = shown.value.finish
    return new Set(f ? props.minuteOptions.filter(m => f.leg.min > m) : [])
  }
  return new Set(props.minuteOptions.filter(m => m <= props.minutes))
})

// 1.8.0: the summary's word follows the mode once the app offers modes
const modeWord = computed(() => (props.modeOptions.length ? (L.value[MODE_WORD[props.mode]] || L.value.walking) : L.value.walking))
const farWord = computed(() => L.value[FAR_WORD[props.modeOptions.length ? props.mode : 'walk']] || L.value.farWalk)

// Times on the place's clock, as minutes past midnight
const toMin = t => (typeof t === 'string' && /^\d{1,2}:\d{2}/.test(t) ? (+t.split(':')[0] % 24) * 60 + +t.split(':')[1].slice(0, 2) : null)
const toHHMM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const clock12 = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  const hr = Math.floor(m / 60)
  return `${hr % 12 || 12}:${String(m % 60).padStart(2, '0')} ${hr < 12 ? 'AM' : 'PM'}`
}
const clock = min => (props.clockFmt ? props.clockFmt(min) : clock12(min))
const fillT = (t, v) => String(t).replace('{t}', v)
const fillName = (t, v) => String(t).replace('{name}', v)
const nowMin = () => {
  const d = new Date()
  if (!props.tz) return d.getHours() * 60 + d.getMinutes()
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: props.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]))
  return (+p.hour % 24) * 60 + +p.minute
}
// The next quarter hour after now: 2:07 PM is 2:15 PM, 2:15 PM is 2:30 PM
const nextQuarter = () => toHHMM(((Math.floor(nowMin() / 15) + 1) * 15) % 1440)
// A Leave at or Arrive by chip's first time, when no time is set yet: the next quarter hour. 1.12.0, arriveFit:
// Arrive by's is now plus the trip as planned (the shown plan's totals.totalMin, rounded up), then the next quarter
// hour after that, so the plan behind the picker is one the player can make. Leave at keeps the next quarter hour
const firstTime = (k) => {
  const p = shown.value
  if (k !== 'by' || !props.arriveFit || !p) return nextQuarter()
  const trip = Math.ceil(Number(p.totals && p.totals.totalMin) || 0)
  return toHHMM(((Math.floor((nowMin() + trip) / 15) + 1) * 15) % 1440)
}

// The rows in their order (a v-for over the keys shown, so an unset row leaves no mark): By when the app offers
// modes, Time, When when it offers time rules, End. 1.11.0, destinationFirst: To first, then By and When; with No
// destination checked, Time and End right under To, End without its Destination chip
const destFirst = computed(() => !!props.destinationFirst)
const destOn = computed(() => destFirst.value && !props.noDestination)
const rowOrder = computed(() => {
  const by = props.modeOptions.length ? ['by'] : []
  const when = props.whenOptions.length ? ['when'] : []
  if (!destFirst.value) return [...by, 'time', ...when, 'end']
  return props.noDestination ? ['to', 'time', 'end', ...by, ...when] : ['to', ...by, ...when]
})
const toSlot = computed(() => (destOn.value ? ['to'] : []))
const endShown = computed(() => (destFirst.value ? props.endOptions.filter(k => k !== 'destination') : props.endOptions))
const addLi = computed(() => (props.stopsEditable ? ['add'] : []))

// When: the chips, the picked one's time, the native picker
const whenKind = computed(() => (props.when && props.when.kind) || 'now')
const whenValue = computed(() => { const m = toMin(props.when && props.when.time); return m == null ? '' : toHHMM(m) })
const chipWord = k => (k === 'at' ? L.value.leaveAt : k === 'by' ? L.value.arriveBy : L.value.now)
const whenWord = (k) => {
  const m = toMin(props.when && props.when.time)
  if (m == null) return chipWord(k)
  return fillT(k === 'by' ? L.value.arriveTime : L.value.leaveTime, clock(m))
}
const timeEl = ref(null)
const setTimeEl = (el) => { timeEl.value = el }
const openPicker = (ev) => {
  const el = (ev && ev.currentTarget) || timeEl.value
  if (!el || typeof el.showPicker !== 'function') return
  try { el.showPicker() } catch { /* no user activation, or the browser draws its own */ }
}
// 1.11.0, whenPicker: a tap on a Leave at or Arrive by not yet picked lands on its own time input. The input takes the
// time set, or the next quarter hour as the tap starts; the tap picks the chip with that time and opens the picker
// while the tap still counts as the player's (on iOS the tap's focus opens the wheel)
const freshTime = (k, ev) => {
  const el = ev && ev.currentTarget
  if (!el || k === whenKind.value) return
  el.value = whenValue.value || firstTime(k)
}
const tapTime = (k, ev) => {
  if (k !== whenKind.value) {
    const el = ev && ev.currentTarget
    const m = toMin(el && el.value)
    emit('when', { kind: k, time: m == null ? (whenValue.value || firstTime(k)) : toHHMM(m) })
  }
  openPicker(ev)
}
const pickNoDest = async (ev) => {
  const el = ev && ev.target
  emit('no-destination', !!(el && el.checked))
  await nextTick()
  if (el) el.checked = !!props.noDestination // the app's state stands
}
const pickMode = (m) => { if (m !== props.mode) emit('mode', m) }
const pickWhen = async (k) => {
  if (k === whenKind.value) return
  const time = k === 'now' ? null : (whenValue.value || firstTime(k))
  emit('when', { kind: k, time })
  if (k === 'now') return
  await nextTick()
  openPicker()
}
const onTime = (k, ev) => {
  const v = ev && ev.target ? ev.target.value : ''
  if (toMin(v) == null) return
  if (k === whenKind.value && v === whenValue.value) return
  emit('when', { kind: k, time: toHHMM(toMin(v)) })
}

// Unmet: an arrive by the plan cannot make, planned from now
const unmetLine = computed(() => {
  const e = props.whenError
  if (!e || e.code !== 'unmet') return []
  const ea = e.earliestArrival
  const m = ea == null ? null : (Number.isFinite(ea.at) ? ea.at : toMin(ea.time))
  return [m == null ? L.value.unmetNone : fillT(L.value.unmet, clock(m))]
})

// 1.9.0, the clocks line: with a time rule (when not Now) and no whenError, the record's start and its
// end on the place's clock, read from the record alone: clock.startAt, and startAt plus
// totals.totalMin (the outing, its minutes at the stops included), rounded up as an arrival is
const clocksLine = computed(() => {
  const p = shown.value
  if (!p || (none.value && (!destOn.value || props.tooFar)) || props.whenError || whenKind.value === 'now') return []
  const c = p.clock
  if (!c || !Number.isFinite(c.startAt)) return []
  const total = Number(p.totals && p.totals.totalMin) || 0
  return [String(L.value.leaveArrive).replace('{a}', clock(c.startAt)).replace('{b}', clock(c.startAt + Math.ceil(total)))]
})

// A trip's words: a badge per ride, the rides' minutes, the walk's
const tripOf = (t) => {
  if (!t || !Array.isArray(t.legs)) return null
  const legs = t.legs
  const rides = legs.filter(l => l && l.ride)
  const rideMin = rides.reduce((a, l) => a + (Number(l.min) || 0), 0)
  const walkMin = legs.filter(l => l && !l.ride).reduce((a, l) => a + (Number(l.min) || 0), 0)
  const badges = rides.map((l) => {
    const r = l.route || {}
    return { name: r.shortName || L.value.ride, bg: r.color || null, fg: r.textColor || null }
  })
  const words = []
  if (rides.length) words.push(durLabel(Math.max(1, Math.round(rideMin))))
  if (walkMin > 0) words.push(String(L.value.walkMin).replace('{n}', String(Math.max(1, Math.round(walkMin)))))
  return { badges, words }
}
const tripAt = i => (Array.isArray(props.trips) ? tripOf(props.trips[i]) : null)

// The player's stops: the plan's via passes, each after the cards placed before it. An open end's last
// via is the end (the record names it as a destination at its place, reached at the finish)
const passes = computed(() => (shown.value && Array.isArray(props.vias) ? props.vias : []))
const endVia = computed(() => {
  const p = shown.value, list = passes.value
  const v = list[list.length - 1]
  if (!p || !v || !p.end || p.end.kind !== 'destination' || !p.end.at || !p.finish) return null
  const same = v.at && v.at.lat === p.end.at.lat && v.at.lon === p.end.at.lon
  return same && v.after === stops.value.length && v.arriveMin === p.finish.arriveMin ? v : null
})

const rows = computed(() => {
  const out = []
  const via = v => ({ id: `via:${v.n}`, via: { i: v.n - 1 }, at: v.at, title: v.label || L.value.via, leg: '' })
  order.value.forEach((e, k) => {
    if (e.via) { out.push({ ...via(e.via), leg: e.via.leg ? legText(e.via.leg, k) : '' }); return }
    const s = e.stop
    const c = props.cardFor(s) || {}
    out.push({ id: `${s.n}:${s.card}`, key: s.card, stop: s, at: s.place, title: c.title || s.card, rarity: c.rarity || '', leg: legText(s.leg, k) })
  })
  const e = endVia.value
  if (e && finLeg.value) out.push({ ...via(e), leg: legText(finLeg.value, order.value.length) })
  return out.map((r, i) => ({ ...r, n: i + 1, trip: tripAt(i) }))
})
const fin = computed(() => {
  if (!finLeg.value || endVia.value) return null
  const p = shown.value
  const title = p.end.kind === 'start' ? L.value.start : (p.end.name || L.value.destination)
  return { title, leg: legText(finLeg.value, order.value.length), trip: tripAt(rows.value.length) }
})
// 1.11.0: with a destination first, a trip with no card on the way still lists its end
const finListed = computed(() => destOn.value && !props.tooFar && !!fin.value)
// The map's discs, in the list's numbering
const mapRows = computed(() => rows.value.map(r => ({ n: r.n, kind: r.via ? 'via' : 'card', at: r.at || null })))

// Add stop: the list's last row; its name opens the app's search in its place
const adding = ref(false)
const openAdd = () => { if (!adding.value) { adding.value = true; emit('add-open') } }
const closeAdd = () => { if (adding.value) { adding.value = false; emit('add-close') } }

// Moving a stop: the handle's pointer drag, or its arrow keys; indexes in the order given
const listEl = ref(null)
const handles = new Map()
const setHandle = i => (el) => { if (el) handles.set(i, el); else handles.delete(i) }
const drag = ref(null) // { from, to, y0, dy, id }
const viaLis = () => (listEl.value ? Array.from(listEl.value.children).filter(el => el.classList && el.classList.contains('is-via')) : [])
const dragStart = (ev, i) => {
  if (ev.button != null && ev.button > 0) return
  if (ev.preventDefault) ev.preventDefault()
  const el = ev.currentTarget
  try { if (el && el.setPointerCapture && ev.pointerId != null) el.setPointerCapture(ev.pointerId) } catch { /* jsdom, an old browser */ }
  drag.value = { from: i, to: i, y0: Number(ev.clientY) || 0, dy: 0 }
}
const dragMove = (ev) => {
  const d = drag.value
  if (!d) return
  const y = Number(ev.clientY) || 0
  let to = 0
  viaLis().forEach((li, j) => {
    if (j === d.from) return
    const r = li.getBoundingClientRect()
    if (r.top + r.height / 2 < y) to++
  })
  drag.value = { ...d, to, dy: y - d.y0 }
}
const refocus = ref(null)
const dragEnd = (ev) => {
  const d = drag.value
  if (!d) return
  if (ev && ev.clientY != null) dragMove(ev)
  const { from, to } = drag.value
  drag.value = null
  if (to !== from) emit('move', { from, to })
}
const dragCancel = () => { drag.value = null }
const dragKey = (ev, i) => {
  const n = passes.value.length
  const to = ev.key === 'ArrowUp' ? i - 1 : ev.key === 'ArrowDown' ? i + 1 : null
  if (to == null) return
  ev.preventDefault()
  if (to < 0 || to >= n) return
  refocus.value = to
  emit('move', { from: i, to })
}
// After a keyboard move, the handle keeps the focus once the new order is in
watch(() => props.vias, async () => {
  if (refocus.value == null) return
  const i = refocus.value
  refocus.value = null
  await nextTick()
  const el = handles.get(i)
  if (el) el.focus({ preventScroll: true })
})

// Didn't fit: the hand's cards the route left off, with why (a pile has no Didn't fit)
const left = computed(() => {
  if (props.from.kind !== 'hand' || !shown.value) return []
  return (shown.value.leftOver || []).filter(l => l.kind === 'card').map((l) => {
    const c = props.cardFor({ card: l.key, kind: l.kind, reason: l.reason }) || {}
    return { key: l.key, title: c.title || l.key, reason: cap(l.reason) }
  })
})

// Start needs a card on the way. 1.12.0, startEmpty: with a destination first and one set, a trip with no card on the
// way starts too (the trip is the answer), unless it is too far or failed; No destination keeps needing a card
const tripOnly = computed(() => !!props.startEmpty && destOn.value && none.value && !!shown.value.finish && !props.tooFar)
const canStart = computed(() => (stops.value.length > 0 || tripOnly.value) && !props.busy)
const pickMinutes = (m) => { if (m !== props.minutes) emit('minutes', m) }
const pickEnd = (k) => { if (k !== props.end) emit('end', k) }

// Open: lock the page, focus Back, scroll the panel to the top, Escape closes
const lock = ttLock // the host's page lock (host.js)
const onKey = (ev) => {
  if (ev.key !== 'Escape') return
  ev.preventDefault()
  if (adding.value) closeAdd() // 1.9.0: an open search closes first
  else emit('close')
}
const opened = async (v) => {
  lock(v)
  if (typeof document === 'undefined') return
  if (v) {
    document.addEventListener('keydown', onKey)
    await nextTick()
    if (scrollEl.value) scrollEl.value.scrollTop = 0
    if (backBtn.value) backBtn.value.focus({ preventScroll: true })
  } else {
    document.removeEventListener('keydown', onKey)
  }
}
watch(() => props.open, opened)
onMounted(() => { if (props.open) opened(true) })
onBeforeUnmount(() => {
  if (typeof document !== 'undefined') document.removeEventListener('keydown', onKey)
  if (props.open) lock(false)
})
</script>

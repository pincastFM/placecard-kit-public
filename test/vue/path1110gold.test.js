// @vitest-environment jsdom
/**
 * TtPath 1.11.0 unset: with none of 1.11.0's props (whenPicker, destinationFirst, noDestination), each scene renders
 * 1.10.0's markup byte for byte, the 1.8.0 to 1.10.0 props on as well as off. test/vue/goldens/p1110/*.html were
 * written by these scenes on the kit at 1.10.0 (0df385b) with P1110_WRITE=1. The new behavior is path1110.test.js.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TtPath, setTtHost, ttLock } from '../../vue/index.js'

const START = { lat: 40.7359, lon: -73.9911 }
const DEST = { lat: 40.74, lon: -73.98 }
const stop = (n, card, m, min) => ({ n, kind: 'card', card, place: { id: `t${n}`, lat: 40.73 + n / 1000, lon: -73.99 }, leg: { m, min }, arriveMin: 0, dwellMin: 1, status: 'planned', label: null, meal: null, fromHand: true, alts: [] })
const plan = (o = {}) => ({
  id: 'p1', app: 'treehopper', set: 'treecount', madeBy: null, madeAt: '2026-10-29T00:00:00Z', planVersion: 2, solver: 'path', clock: null,
  start: START, end: { kind: 'start', at: START, name: null }, mode: 'walk', minutes: 30, order: 'planned',
  stops: [stop(1, 'red-maple', 180, 2.4), stop(2, 'pin-oak', 190, 2.4), stop(3, 'ginkgo', 170, 2.4)],
  finish: { leg: { m: 200, min: 2.6 }, arriveMin: 13.8 },
  totals: { stops: 3, m: 740, walkMin: 9.8, totalMin: 12.8, timing: 'route', leftOver: 1 },
  leftOver: [{ key: 'yew', kind: 'card', reason: 'no time left' }],
  ext: {},
  ...o,
})
const empty = (o = {}) => plan({ stops: [], finish: null, end: { kind: 'open', at: null, name: null }, totals: { stops: 0, m: 0, walkMin: 0, totalMin: 0, timing: 'route', leftOver: 4 }, leftOver: [], ...o })
const dest = (o = {}) => plan({ end: { kind: 'destination', at: DEST, name: 'Union Square' }, ...o })
const NAMES = { 'red-maple': ['Red Maple', 'Common'], 'pin-oak': ['Pin Oak', 'Widespread'], ginkgo: ['Ginkgo', 'Numerous'], yew: ['English Yew', 'Rare'] }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card][0], rarity: NAMES[s.card][1] } : null)
const HAND = { label: 'Hand', n: 4, kind: 'hand' }
const PILE = { label: 'Missing', n: 5, kind: 'pile' }
const MODES = ['walk', 'run', 'bike', 'transit']
const WHENS = ['now', 'at', 'by']
const TZ = 'America/New_York'
const VIAS = [
  { n: 1, at: { lat: 40.731, lon: -73.995 }, label: 'Coffee', arriveMin: 2, after: 0, leg: { m: 150, min: 2 } },
  { n: 2, at: { lat: 40.733, lon: -73.993 }, label: null, arriveMin: 6, after: 1, leg: { m: 120, min: 1.6 } },
  { n: 3, at: { lat: 40.736, lon: -73.990 }, label: 'Park gate', arriveMin: 12, after: 3, leg: { m: 210, min: 2.8 } },
]
const walk = min => ({ mode: 'WALK', ride: false, route: null, headsign: null, from: null, to: null, startTime: 0, endTime: 0, m: min * 80, min, stops: 0, geometry: [] })
const ride = (name, min, color, textColor) => ({ mode: 'BUS', ride: true, route: name == null ? null : { shortName: name, color, textColor }, headsign: 'Ocean Beach', from: 'Market St', to: 'Park', startTime: 0, endTime: 0, m: min * 300, min, stops: 6, geometry: [] })
const trip = legs => ({ startTime: 0, endTime: 0, m: 0, min: 0, walkM: 0, waitMin: 0, transfers: 0, legs })
const TRIPS = [trip([walk(3.2), ride('5', 12.4, '#005B95', '#FFFFFF'), walk(0.6)]), null, trip([walk(1), ride('K', 6, '#B2C8E5', null), ride(null, 4, null, null), walk(2.4)]), trip([walk(5)])]
// the input's value is the browser's (and a quarter hour after now when the app sets none): markup only
const markup = html => html.replace(/(<input\b[^>]*?) value="[^"]*"/g, '$1')

const mountAt = async (props = {}, slots) => {
  const w = mount(TtPath, { props: { open: true, plan: plan(), from: PILE, minutes: 30, cardFor, reduced: true, ...props }, slots, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const html = (w) => { const s = markup(w.find('.tt-path').html()); w.unmount(); return s }
const path = async (props, slots) => html(await mountAt(props, slots))
const SLOTS = { map: '<i class="x-map">map</i>', end: '<i class="x-end">search</i>', rarity: '<i class="x-r">r</i>', add: '<i class="x-add">find</i>' }
const ON = { modeOptions: MODES, whenOptions: WHENS, tz: TZ, stopsEditable: true }

afterEach(() => {
  vi.useRealTimers()
  setTtHost({ distUnit: null })
  ttLock(false)
  document.body.innerHTML = ''
})

const SCENES = {
  // 1.7.0's props alone
  'pile-back-here': () => path(),
  'hand-didnt-fit': () => path({ from: HAND }),
  'home-labels': () => path({ labels: { home: 'Hunt', back: 'Hand', title: 'Plan', walking: 'on foot' } }),
  'estimate': () => path({ plan: plan({ totals: { stops: 3, m: 740, walkMin: 9.8, totalMin: 12.8, timing: 'estimate', leftOver: 1 } }) }),
  'open-end': () => path({ end: 'open', plan: plan({ end: { kind: 'open', at: null, name: null }, finish: null }) }),
  'destination': () => path({ end: 'destination', plan: dest() }),
  'none-wider': () => path({ plan: empty(), wider: { minutes: 60, stops: 4 } }),
  'none-destination': () => path({ end: 'destination', plan: empty({ end: { kind: 'destination', at: DEST, name: 'Union Square' }, finish: { leg: { m: 900, min: 11.2 }, arriveMin: 11.2 } }) }),
  'too-far': () => path({ plan: empty({ end: { kind: 'destination', at: { lat: 40.8, lon: -73.9 }, name: 'Far' }, finish: { leg: { m: 6000, min: 75 }, arriveMin: 75 } }), tooFar: true, end: 'destination' }),
  'failed': () => path({ failed: true }),
  'busy-no-plan': () => path({ plan: null, busy: true }),
  'no-plan': () => path({ plan: null }),
  'busy-with-plan': () => path({ busy: true }),
  'slots': () => path({}, SLOTS),
  async 'km'() { setTtHost({ distUnit: () => ({ unit: ref('km'), toggle() {} }) }); return path() },
  // 1.8.0 to 1.10.0's props on
  'modes-walk': () => path({ modeOptions: MODES }),
  'modes-bike-dest': () => path({ modeOptions: MODES, mode: 'bike', end: 'destination', plan: dest({ mode: 'bike' }) }, SLOTS),
  'modes-too-far-run': () => path({ modeOptions: MODES, mode: 'run', plan: empty({ end: { kind: 'destination', at: { lat: 40.8, lon: -73.9 }, name: 'Far' }, finish: { leg: { m: 6000, min: 75 }, arriveMin: 75 } }), tooFar: true, end: 'destination' }),
  'transit-trips': () => path({ modeOptions: MODES, mode: 'transit', trips: TRIPS }),
  'when-now': () => path({ ...ON }),
  'when-at': () => path({ ...ON, when: { kind: 'at', time: '15:15' }, plan: plan({ clock: { tz: TZ, date: '2026-11-28', startAt: 915 } }) }),
  'when-by': () => path({ ...ON, mode: 'transit', when: { kind: 'by', time: '15:00' }, end: 'destination', plan: dest({ clock: { tz: TZ, date: '2026-11-28', startAt: 885 } }), trips: TRIPS }),
  'when-by-12h-app': () => path({ ...ON, when: { kind: 'by', time: '21:00' }, clockFmt: m => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`, plan: plan({ clock: { tz: TZ, date: '2026-11-28', startAt: 1200 } }) }),
  'when-at-no-time': () => path({ ...ON, when: { kind: 'at', time: null } }),
  'unmet': () => path({ ...ON, when: { kind: 'by', time: '14:00' }, whenError: { code: 'unmet', earliestArrival: { at: 880 } } }),
  'unmet-none': () => path({ ...ON, when: { kind: 'by', time: '14:00' }, whenError: { code: 'unmet', earliestArrival: null }, plan: null }),
  'vias-loop': () => path({ ...ON, vias: VIAS }, SLOTS),
  'vias-open-end': () => path({ ...ON, end: 'open', vias: [VIAS[0], { ...VIAS[2], after: 3, arriveMin: 13.8 }], plan: plan({ end: { kind: 'destination', at: VIAS[2].at, name: 'Park gate' } }) }),
  'vias-dest-hand': () => path({ ...ON, from: HAND, end: 'destination', vias: VIAS.slice(0, 2), plan: dest() }, SLOTS),
  'editable-no-plan': () => path({ ...ON, plan: null }, SLOTS),
  'editable-none-dest': () => path({ ...ON, end: 'destination', plan: empty({ end: { kind: 'destination', at: DEST, name: 'Union Square' }, finish: { leg: { m: 900, min: 11.2 }, arriveMin: 11.2 } }) }, SLOTS),
  async 'adding'() {
    const w = await mountAt({ ...ON }, { add: () => h('i', { class: 'x-add' }, 'find a place') })
    await w.find('.tt-path-add button.tt-path-nm').trigger('click')
    await nextTick()
    return html(w)
  },
  async 'picked-at'() {
    // a tap on Leave at at 2:07 PM in New York: the chip becomes the label over its input, at 2:15 PM
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-28T19:07:00Z'))
    const w = await mountAt({ ...ON })
    await w.find('.tt-path-chips[aria-label="When"]').findAll('button')[1].trigger('click')
    const ev = w.emitted('when')[0][0]
    await w.setProps({ when: ev })
    await flushPromises()
    return html(w)
  },
}
const GOLD = resolve(__dirname, 'goldens/p1110')
describe('1.11.0 unset: each scene is 1.10.0\'s markup, byte for byte', () => {
  for (const [name, scene] of Object.entries(SCENES)) {
    it(name, async () => {
      const out = await scene()
      const file = resolve(GOLD, `${name}.html`)
      if (process.env.P1110_WRITE) { mkdirSync(GOLD, { recursive: true }); writeFileSync(file, out) }
      expect(out).toBe(readFileSync(file, 'utf8'))
    })
  }
})

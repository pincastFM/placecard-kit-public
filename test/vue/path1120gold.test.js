// @vitest-environment jsdom
/**
 * TtPath 1.12.0 unset: with neither of 1.12.0's props (startEmpty, arriveFit), each scene renders 1.11.0's markup
 * byte for byte, and the When chips' times (each input's value and what a tap emits) are 1.11.0's, the 1.8.0 to
 * 1.11.0 props on as well as off. test/vue/goldens/p1120/*.html were written by these scenes on the kit at 1.11.0
 * (65b63a6) with P1120_WRITE=1. The new behavior is path1120.test.js.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { TtPath, setTtHost, ttLock } from '../../vue/index.js'

const START = { lat: 40.7359, lon: -73.9911 }
const DEST = { lat: 40.74, lon: -73.98 }
const FAR = { lat: 40.8, lon: -73.9 }
const TZ = 'America/New_York'
const stop = (n, card, m, min) => ({ n, kind: 'card', card, place: { id: `t${n}`, lat: 40.73 + n / 1000, lon: -73.99 }, leg: { m, min }, arriveMin: 0, dwellMin: 1, status: 'planned', label: null, meal: null, fromHand: true, alts: [] })
const plan = (o = {}) => ({
  id: 'p1', app: 'treehopper', set: 'treecount', madeBy: null, madeAt: '2026-10-29T00:00:00Z', planVersion: 2, solver: 'path', clock: null,
  start: START, end: { kind: 'destination', at: DEST, name: 'Union Square' }, mode: 'walk', minutes: 30, order: 'planned',
  stops: [stop(1, 'red-maple', 180, 2.4), stop(2, 'pin-oak', 190, 2.4), stop(3, 'ginkgo', 170, 2.4)],
  finish: { leg: { m: 200, min: 2.6 }, arriveMin: 13.8 },
  totals: { stops: 3, m: 740, walkMin: 9.8, totalMin: 12.8, timing: 'route', leftOver: 0 },
  leftOver: [], ext: {},
  ...o,
})
// A destination with no card on the way: the finish is the whole trip, 11.2 min
const bare = (o = {}) => plan({ stops: [], finish: { leg: { m: 900, min: 11.2 }, arriveMin: 11.2 }, totals: { stops: 0, m: 900, walkMin: 11.2, totalMin: 11.2, timing: 'route', leftOver: 5 }, ...o })
const far = (o = {}) => bare({ end: { kind: 'destination', at: FAR, name: 'Far' }, finish: { leg: { m: 6000, min: 75 }, arriveMin: 75 }, totals: { stops: 0, m: 6000, walkMin: 75, totalMin: 75, timing: 'route', leftOver: 5 }, ...o })
const empty = (o = {}) => plan({ stops: [], finish: null, end: { kind: 'open', at: null, name: null }, totals: { stops: 0, m: 0, walkMin: 0, totalMin: 0, timing: 'route', leftOver: 5 }, ...o })
const openEnd = (o = {}) => plan({ end: { kind: 'open', at: null, name: null }, finish: null, ...o })
// A long trip, 47 min: the plan an Arrive by would be fitted to
const long = (o = {}) => plan({ totals: { stops: 3, m: 3400, walkMin: 44, totalMin: 47, timing: 'route', leftOver: 0 }, ...o })
const NAMES = { 'red-maple': ['Red Maple', 'Common'], 'pin-oak': ['Pin Oak', 'Widespread'], ginkgo: ['Ginkgo', 'Numerous'] }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card][0], rarity: NAMES[s.card][1] } : null)
const PILE = { label: 'Missing', n: 5, kind: 'pile' }
const MODES = ['walk', 'run', 'bike', 'transit']
const WHENS = ['now', 'at', 'by']
const ON = { modeOptions: MODES, whenOptions: WHENS, tz: TZ }
const FIRST = { ...ON, destinationFirst: true, end: 'destination' }
const PICK = { ...FIRST, whenPicker: true }
const SLOTS = { to: '<i class="x-to">search</i>', end: '<i class="x-end">end search</i>' }
// the inputs' values are the browser's: the markup leaves them out, and the scene's times line records them
// Vue 3.5 also writes a checked box's attribute (checked=""), where 3.3.4 sets the property alone (CI run
// 46208117968): the markup drops it, and each scene's No destination box is checked on its own (lastCheck)
const markup = s => s.replace(/(<input\b[^>]*?) value="[^"]*"/g, '$1').replace(/(<input\b[^>]*?) checked=""/g, '$1')
let lastCheck = null

afterEach(() => {
  vi.useRealTimers()
  setTtHost({ distUnit: null })
  ttLock(false)
  document.body.innerHTML = ''
})

// 2:07 PM in New York, and 2:41 PM (a trip of 47 min then ends at 3:28 PM)
const pin = (iso = '2026-11-28T19:07:00Z') => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)) }
const mountAt = async (props = {}, slots) => {
  const w = mount(TtPath, { props: { open: true, plan: plan(), from: PILE, minutes: 30, cardFor, reduced: true, ...props }, slots, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
// The markup, then a line with Start's state, each time input's value and what the scene's taps emitted
const record = (w) => {
  const go = w.find('.tt-path-go')
  const times = w.findAll('input.tt-path-time').map(i => i.element.value)
  const box = w.find('input.tt-path-check')
  lastCheck = box.exists() ? box.element.checked : null
  const s = markup(w.find('.tt-path').html())
    + `\n<!-- start ${go.exists() ? (go.element.disabled ? 'off' : 'on') : 'none'}; times ${JSON.stringify(times)}; when ${JSON.stringify(w.emitted('when') || [])}; start-emits ${(w.emitted('start') || []).length} -->\n`
  w.unmount()
  return s
}
const path = async (props, slots) => record(await mountAt(props, slots))
// A click on Start, then the record
const startTap = async (props, slots) => {
  const w = await mountAt(props, slots)
  await w.find('.tt-path-go').trigger('click')
  return record(w)
}
// A tap on a When chip not picked (index among the chips: 1 Leave at, 2 Arrive by), then the record
const whenTap = async (props, i, iso) => {
  pin(iso)
  const w = await mountAt(props)
  const el = w.find('.tt-path-chips[aria-label="When"]').element.children[i]
  if (el.tagName === 'LABEL') {
    const inp = el.querySelector('input')
    inp.showPicker = () => {}
    inp.dispatchEvent(new Event('pointerdown'))
    inp.click()
  } else {
    el.click()
  }
  await flushPromises()
  return record(w)
}

const SCENES = {
  // 1.10.0's planner (no destinationFirst)
  'pile-back-here': () => path({ end: 'start', plan: plan({ end: { kind: 'start', at: START, name: null } }) }),
  'none-open': () => path({ end: 'open', plan: empty() }),
  'none-destination-110': () => path({ end: 'destination', plan: bare() }),
  'start-tap-cards': () => startTap({}),
  'start-tap-none-110': () => startTap({ end: 'destination', plan: bare() }),
  // 1.11.0's destination first
  'first-cards': () => path({ ...FIRST }, SLOTS),
  'first-bare': () => path({ ...FIRST, plan: bare() }, SLOTS),
  'first-bare-start-tap': () => startTap({ ...FIRST, plan: bare() }, SLOTS),
  'first-bare-busy': () => path({ ...FIRST, plan: bare(), busy: true }, SLOTS),
  'first-too-far': () => path({ ...FIRST, plan: far(), tooFar: true }, SLOTS),
  'first-failed': () => path({ ...FIRST, failed: true }, SLOTS),
  'first-no-plan': () => path({ ...FIRST, plan: null }, SLOTS),
  'first-transit-bare': () => path({ ...FIRST, mode: 'transit', plan: bare({ mode: 'transit' }) }, SLOTS),
  'nodest-empty': () => path({ ...FIRST, noDestination: true, end: 'open', plan: empty() }, SLOTS),
  'nodest-cards': () => path({ ...FIRST, noDestination: true, end: 'open', plan: openEnd() }, SLOTS),
  'nodest-empty-start-tap': () => startTap({ ...FIRST, noDestination: true, end: 'open', plan: empty() }, SLOTS),
  // the When chips' times: the picker's labels, and 1.10.0's buttons
  'picker-now': () => whenTap({ ...PICK }, 2),
  'picker-now-long': () => whenTap({ ...PICK, plan: long() }, 2, '2026-11-28T19:41:00Z'),
  'picker-now-bare': () => whenTap({ ...PICK, plan: bare() }, 2),
  'picker-now-leave': () => whenTap({ ...PICK, plan: long() }, 1),
  'picker-at-carry': () => whenTap({ ...PICK, when: { kind: 'at', time: '15:15' }, plan: long({ clock: { tz: TZ, date: '2026-11-28', startAt: 915 } }) }, 2),
  'picker-no-plan': () => whenTap({ ...PICK, plan: null }, 2),
  'picker-midnight': () => whenTap({ ...PICK, plan: long() }, 2, '2026-11-29T04:50:00Z'),
  'buttons-by': () => whenTap({ ...ON, plan: long() }, 2),
  'buttons-at': () => whenTap({ ...ON, plan: long() }, 1),
  'buttons-first-by': () => whenTap({ ...FIRST, plan: long() }, 2),
}
const GOLD = resolve(__dirname, 'goldens/p1120')
describe('1.12.0 unset: each scene is 1.11.0\'s markup and times, byte for byte', () => {
  for (const [name, scene] of Object.entries(SCENES)) {
    it(name, async () => {
      const out = await scene()
      const file = resolve(GOLD, `${name}.html`)
      if (process.env.P1120_WRITE) { mkdirSync(GOLD, { recursive: true }); writeFileSync(file, out) }
      expect(out).toBe(readFileSync(file, 'utf8'))
      if (name.startsWith('nodest')) expect(lastCheck).toBe(true)
      else expect(lastCheck).not.toBe(true)
    })
  }
})

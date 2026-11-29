// @vitest-environment jsdom
/**
 * TtPath 1.13.0, only under its own prop: headTotal (the summary's number is the trip's whole time with the
 * minutes at the stops, rounded up as the clocks line's Arrive is). Unset, the number is the legs' sum, as in
 * 1.12.0 (path1120gold.test.js holds that markup).
 */
import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { TtPath, setTtHost, ttLock } from '../../vue/index.js'

const START = { lat: 40.7359, lon: -73.9911 }
const DEST = { lat: 40.7536, lon: -73.9832 }
const TZ = 'America/New_York'
const stop = (n, card, m, min) => ({ n, kind: 'card', card, place: { id: `t${n}`, lat: 40.73 + n / 1000, lon: -73.99 }, leg: { m, min }, arriveMin: 0, dwellMin: 2, status: 'planned', label: null, meal: null, fromHand: true, alts: [] })
// h101's open 30 min sample: 4 trees, legs 4.2 5.2 5.6 6.4 walking (21.4), 29.4 with the stops
const open30 = (o = {}) => ({
  id: 'p1', app: 'treehopper', set: 'treecount', madeBy: null, madeAt: '2026-11-28T00:00:00Z', planVersion: 2, solver: 'path', clock: null,
  start: START, end: { kind: 'open', at: null, name: null }, mode: 'walk', minutes: 30, order: 'planned',
  stops: [stop(1, 'red-maple', 170, 4.2), stop(2, 'pin-oak', 210, 5.2), stop(3, 'ginkgo', 220, 5.6), stop(4, 'elm', 256, 6.4)],
  finish: null,
  totals: { stops: 4, m: 856, walkMin: 21.4, totalMin: 29.4, timing: 'route', leftOver: 0 },
  leftOver: [], ext: {},
  ...o,
})
// Bryant Park's shape: walking 71.8, 87.8 with the stops
const bryant = (o = {}) => open30({
  end: { kind: 'destination', at: DEST, name: 'Bryant Park' },
  finish: { leg: { m: 900, min: 50.4 }, arriveMin: 87.8 },
  totals: { stops: 4, m: 2871, walkMin: 71.8, totalMin: 87.8, timing: 'route', leftOver: 0 },
  ...o,
})
const NAMES = { 'red-maple': ['Red Maple', 'Common'], 'pin-oak': ['Pin Oak', 'Widespread'], ginkgo: ['Ginkgo', 'Numerous'], elm: ['Elm', 'Common'] }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card][0], rarity: NAMES[s.card][1] } : null)
const PILE = { label: 'Missing', n: 583, kind: 'pile' }
const ON = { modeOptions: ['walk', 'run', 'bike', 'transit'], whenOptions: ['now', 'at', 'by'], tz: TZ }

const at = async (props = {}) => {
  const w = mount(TtPath, { props: { open: true, plan: open30(), from: PILE, minutes: 30, cardFor, reduced: true, ...props }, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const head = w => w.find('.tt-path-sum b').text()
const legs = w => w.findAll('.tt-path-stops li').map(li => li.text()).filter(t => / min/.test(t)).map(t => t.match(/· (\d+) min/)[1]).map(Number)

afterEach(() => {
  setTtHost({ distUnit: null })
  ttLock(false)
  document.body.innerHTML = ''
})

describe('headTotal: the summary is the trip with its stops', () => {
  it('off: the number is the walking legs, as in 1.12.0 (21 min under a 30 min pick)', async () => {
    const w = await at(ON)
    expect(head(w)).toBe('21 min')
  })

  it('on: the open 30 min plan reads 30 min (29.4 rounded up), and the legs stay walking minutes', async () => {
    const w = await at({ ...ON, headTotal: true })
    expect(head(w)).toBe('30 min')
    expect(legs(w)).toEqual([4, 5, 6, 6])
    expect(w.find('.tt-path-sum').text()).toContain('walking')
  })

  it('on: Bryant Park reads 1 h 28 min', async () => {
    const w = await at({ ...ON, headTotal: true, end: 'destination', plan: bryant() })
    expect(head(w)).toBe('1 h 28 min')
  })

  it('on: Leave at and the clocks line span the same minutes as the number', async () => {
    const w = await at({ ...ON, headTotal: true, when: { kind: 'at', time: '21:00' }, plan: open30({ clock: { startAt: 21 * 60 } }) })
    expect(head(w)).toBe('30 min')
    expect(w.find('.tt-path-clocks').text()).toBe('Leave 9:00 PM · Arrive 9:30 PM')
  })

  it('on: Arrive by, its start solved back from the arrival, spans the same minutes', async () => {
    // the app solves startAt = 10:00 PM less ceil(87.8) = 8:32 PM
    const w = await at({ ...ON, headTotal: true, end: 'destination', when: { kind: 'by', time: '22:00' }, plan: bryant({ clock: { startAt: 22 * 60 - 88 } }) })
    expect(head(w)).toBe('1 h 28 min')
    expect(w.find('.tt-path-clocks').text()).toBe('Leave 8:32 PM · Arrive 10:00 PM')
  })

  it('on: an estimate (no timing) still reads distance only', async () => {
    const w = await at({ ...ON, headTotal: true, plan: open30({ totals: { stops: 4, m: 856, walkMin: 21.4, totalMin: 29.4, timing: 'estimate', leftOver: 0 } }) })
    expect(head(w)).toMatch(/mi|km|m$/)
  })
})

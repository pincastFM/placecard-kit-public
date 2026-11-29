// @vitest-environment jsdom
/**
 * TtPath 1.12.0, each change only under its own prop (path1120gold.test.js holds the unset markup and times to
 * 1.11.0's): startEmpty (with a destination first, a trip with no card on the way can start) and arriveFit (Arrive by's
 * first time is now plus the trip as planned, then the next quarter hour).
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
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
const bare = (o = {}) => plan({ stops: [], finish: { leg: { m: 900, min: 11.2 }, arriveMin: 11.2 }, totals: { stops: 0, m: 900, walkMin: 11.2, totalMin: 11.2, timing: 'route', leftOver: 5 }, ...o })
const far = (o = {}) => bare({ end: { kind: 'destination', at: FAR, name: 'Far' }, finish: { leg: { m: 6000, min: 75 }, arriveMin: 75 }, totals: { stops: 0, m: 6000, walkMin: 75, totalMin: 75, timing: 'route', leftOver: 5 }, ...o })
const empty = (o = {}) => plan({ stops: [], finish: null, end: { kind: 'open', at: null, name: null }, totals: { stops: 0, m: 0, walkMin: 0, totalMin: 0, timing: 'route', leftOver: 5 }, ...o })
const openEnd = (o = {}) => plan({ end: { kind: 'open', at: null, name: null }, finish: null, ...o })
const long = (min = 47, o = {}) => plan({ totals: { stops: 3, m: 3400, walkMin: min - 3, totalMin: min, timing: 'route', leftOver: 0 }, ...o })
const NAMES = { 'red-maple': ['Red Maple', 'Common'], 'pin-oak': ['Pin Oak', 'Widespread'], ginkgo: ['Ginkgo', 'Numerous'] }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card][0], rarity: NAMES[s.card][1] } : null)
const PILE = { label: 'Missing', n: 5, kind: 'pile' }
const MODES = ['walk', 'run', 'bike', 'transit']
const WHENS = ['now', 'at', 'by']
const ON = { modeOptions: MODES, whenOptions: WHENS, tz: TZ }
const FIRST = { ...ON, destinationFirst: true, end: 'destination' }
const PICK = { ...FIRST, whenPicker: true }

const at = async (props = {}) => {
  const w = mount(TtPath, { props: { open: true, plan: plan(), from: PILE, minutes: 30, cardFor, reduced: true, ...props }, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const go = w => w.find('.tt-path-go').element
// New York's clock: 2:07 PM unless given
const pin = (et = '14:07') => {
  const [h, m] = et.split(':').map(Number)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(Date.UTC(2026, 10, 28, h + 5, m))) // EST, UTC-5
}
const inputs = w => w.findAll('.tt-path-chips[aria-label="When"] input.tt-path-time')
const chipEls = w => w.find('.tt-path-chips[aria-label="When"]').element.children
// A tap on a chip's input as a finger makes it: pointerdown, then click
const tap = async (inp) => {
  inp.element.showPicker = vi.fn()
  await inp.trigger('pointerdown')
  await inp.trigger('click')
}

afterEach(() => {
  vi.useRealTimers()
  setTtHost({ distUnit: null })
  ttLock(false)
  document.body.innerHTML = ''
})

describe('startEmpty: a trip to a destination with no card on the way starts', () => {
  it('off: Start stays off with no card, as in 1.11.0', async () => {
    expect(go(await at({ ...FIRST, plan: bare() })).disabled).toBe(true)
  })

  it('on: Start is on at 0 cards, and a tap emits start with the plan', async () => {
    const w = await at({ ...FIRST, startEmpty: true, plan: bare() })
    expect(go(w).disabled).toBe(false)
    await w.find('.tt-path-go').trigger('click')
    expect(w.emitted('start')).toHaveLength(1)
    expect(w.emitted('start')[0][0].stops).toEqual([])
    expect(w.emitted('start')[0][0].finish.leg.min).toBe(11.2)
  })

  it('on, by every mode the planner reaches, transit too', async () => {
    for (const mode of MODES) expect(go(await at({ ...FIRST, startEmpty: true, mode, plan: bare({ mode }) })).disabled).toBe(false)
  })

  it('on, but not while busy, too far, failed, or with no plan', async () => {
    expect(go(await at({ ...FIRST, startEmpty: true, plan: bare(), busy: true })).disabled).toBe(true)
    expect(go(await at({ ...FIRST, startEmpty: true, plan: far(), tooFar: true })).disabled).toBe(true)
    expect(go(await at({ ...FIRST, startEmpty: true, plan: bare(), failed: true })).disabled).toBe(true)
    expect(go(await at({ ...FIRST, startEmpty: true, plan: null })).disabled).toBe(true)
  })

  it('a tap while off emits nothing', async () => {
    const w = await at({ ...FIRST, startEmpty: true, plan: far(), tooFar: true })
    await w.find('.tt-path-go').trigger('click')
    expect(w.emitted('start')).toBeUndefined()
  })

  it('No destination checked keeps needing a card', async () => {
    expect(go(await at({ ...FIRST, startEmpty: true, noDestination: true, end: 'open', plan: empty() })).disabled).toBe(true)
    expect(go(await at({ ...FIRST, startEmpty: true, noDestination: true, end: 'open', plan: openEnd() })).disabled).toBe(false)
  })

  it('read only with destinationFirst: the 1.10.0 planner keeps Start off at 0 cards', async () => {
    expect(go(await at({ ...ON, startEmpty: true, end: 'destination', plan: bare() })).disabled).toBe(true)
  })

  it('cards on the way start as before, on or off', async () => {
    expect(go(await at({ ...FIRST, startEmpty: true })).disabled).toBe(false)
    expect(go(await at({ ...FIRST, startEmpty: true, busy: true })).disabled).toBe(true)
  })

  it('Start follows the plan: on when the trip comes in, off when it goes too far', async () => {
    const w = await at({ ...FIRST, startEmpty: true, plan: null, busy: true })
    expect(go(w).disabled).toBe(true)
    await w.setProps({ plan: bare(), busy: false })
    expect(go(w).disabled).toBe(false)
    await w.setProps({ plan: far(), tooFar: true })
    expect(go(w).disabled).toBe(true)
  })
})

describe('arriveFit: Arrive by\'s first time is now plus the trip, then the next quarter hour', () => {
  it('off: Arrive by\'s first time is the next quarter hour, as in 1.11.0', async () => {
    pin()
    const w = await at({ ...PICK, plan: long() })
    expect(inputs(w).map(i => i.element.value)).toEqual(['14:15', '14:15'])
  })

  it('on: 2:07 PM and a 12.8 min plan: 2:20 PM, so Arrive by reads 2:30 PM; Leave at keeps 2:15 PM', async () => {
    pin()
    const w = await at({ ...PICK, arriveFit: true })
    expect(inputs(w).map(i => i.element.value)).toEqual(['14:15', '14:30'])
  })

  it('a tap on Arrive by picks the fitted time and opens the picker', async () => {
    pin('14:41')
    const w = await at({ ...PICK, arriveFit: true, plan: long(47) })
    const ab = inputs(w)[1]
    ab.element.value = '09:00' // left over from an earlier picker
    await tap(ab)
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '15:30' }]])
    expect(ab.element.showPicker).toHaveBeenCalledTimes(1)
  })

  it('a trip ending on a quarter hour goes to the next one, as nextQuarter does', async () => {
    pin('14:43')
    const w = await at({ ...PICK, arriveFit: true, plan: long(47) })
    expect(inputs(w)[1].element.value).toBe('15:45')
  })

  it('the trip\'s minutes are rounded up before the quarter: 46.2 min from 2:43 PM is 3:30 PM, so 3:45 PM', async () => {
    pin('14:43')
    const w = await at({ ...PICK, arriveFit: true, plan: long(46.2) })
    expect(inputs(w)[1].element.value).toBe('15:45')
  })

  it('a trip with no card on the way is fitted to its own minutes', async () => {
    pin()
    const w = await at({ ...PICK, arriveFit: true, plan: bare() })
    await tap(inputs(w)[1])
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '14:30' }]])
  })

  it('a tap on Leave at still picks the next quarter hour', async () => {
    pin()
    const w = await at({ ...PICK, arriveFit: true, plan: long() })
    await tap(inputs(w)[0])
    expect(w.emitted('when')).toEqual([[{ kind: 'at', time: '14:15' }]])
  })

  it('the 1.10.0 buttons (no whenPicker) take the fitted time too', async () => {
    pin()
    const w = await at({ ...ON, arriveFit: true, plan: long() })
    chipEls(w)[2].click()
    await flushPromises()
    chipEls(w)[1].click()
    await flushPromises()
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '15:00' }], [{ kind: 'at', time: '14:15' }]])
  })

  it('a time already set carries over from Leave at, as in 1.11.0', async () => {
    pin()
    const w = await at({ ...PICK, arriveFit: true, plan: long(), when: { kind: 'at', time: '15:15' } })
    expect(inputs(w)[1].element.value).toBe('15:15')
    await tap(inputs(w)[1])
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '15:15' }]])
  })

  it('with no plan shown (none yet, or failed) it is the next quarter hour', async () => {
    pin()
    expect(inputs(await at({ ...PICK, arriveFit: true, plan: null }))[1].element.value).toBe('14:15')
    expect(inputs(await at({ ...PICK, arriveFit: true, plan: long(), failed: true }))[1].element.value).toBe('14:15')
  })

  it('past midnight it wraps: 11:50 PM and 47 min is 12:37 AM, so 12:45 AM', async () => {
    pin('23:50')
    const w = await at({ ...PICK, arriveFit: true, plan: long(47) })
    expect(inputs(w)[1].element.value).toBe('00:45')
  })

  it('the first time follows the plan as it changes', async () => {
    pin()
    const w = await at({ ...PICK, arriveFit: true, plan: bare() })
    expect(inputs(w)[1].element.value).toBe('14:30')
    await w.setProps({ plan: long(47) })
    expect(inputs(w)[1].element.value).toBe('15:00')
    await tap(inputs(w)[1])
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '15:00' }]])
  })
})

describe('both props with 1.11.0\'s', () => {
  it('a destination, no card on the way, the picker: Start on, Arrive by fitted to the trip', async () => {
    pin()
    const w = await at({ ...PICK, startEmpty: true, arriveFit: true, plan: bare() })
    expect(go(w).disabled).toBe(false)
    expect(inputs(w).map(i => i.element.value)).toEqual(['14:15', '14:30'])
  })
})

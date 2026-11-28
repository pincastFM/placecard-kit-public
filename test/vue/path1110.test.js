// @vitest-environment jsdom
/**
 * TtPath 1.11.0, each change only under its own prop (path1110gold.test.js holds the unset markup to 1.10.0's):
 * whenPicker (Leave at and Arrive by open the time picker on the first tap), destinationFirst (a To row with the
 * to slot and a No destination check), noDestination (the duration and End rows back, End without Destination).
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, nextTick } from 'vue'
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
// A destination the mode cannot reach
const far = (o = {}) => bare({ end: { kind: 'destination', at: FAR, name: 'Far' }, finish: { leg: { m: 6000, min: 75 }, arriveMin: 75 }, totals: { stops: 0, m: 6000, walkMin: 75, totalMin: 75, timing: 'route', leftOver: 5 }, ...o })
// No destination, no card in the time
const empty = (o = {}) => plan({ stops: [], finish: null, end: { kind: 'open', at: null, name: null }, totals: { stops: 0, m: 0, walkMin: 0, totalMin: 0, timing: 'route', leftOver: 5 }, ...o })
const NAMES = { 'red-maple': ['Red Maple', 'Common'], 'pin-oak': ['Pin Oak', 'Widespread'], ginkgo: ['Ginkgo', 'Numerous'] }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card][0], rarity: NAMES[s.card][1] } : null)
const PILE = { label: 'Missing', n: 5, kind: 'pile' }
const MODES = ['walk', 'run', 'bike', 'transit']
const WHENS = ['now', 'at', 'by']
const ON = { modeOptions: MODES, whenOptions: WHENS, tz: TZ }
const FIRST = { ...ON, destinationFirst: true, end: 'destination' }
const SLOTS = { to: '<i class="x-to">search</i>', end: '<i class="x-end">end search</i>' }

const at = async (props = {}, slots) => {
  const w = mount(TtPath, { props: { open: true, plan: plan(), from: PILE, minutes: 30, cardFor, reduced: true, ...props }, slots, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const labs = w => w.findAll('.tt-path-row > .tt-path-lab').map(x => x.text())
const chips = (w, group) => w.find(`.tt-path-chips[aria-label="${group}"]`)
const endWords = w => chips(w, 'End').findAll('button').map(b => b.text())
const sumText = w => w.find('.tt-path-sum').text().replace(/\s+/g, ' ').trim()
const check = w => w.find('input.tt-path-check')
// 2:07 PM in New York on the day the goldens were written
const pin = () => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-28T19:07:00Z')) }
const whenEls = w => chips(w, 'When').element.children

afterEach(() => {
  vi.useRealTimers()
  setTtHost({ distUnit: null })
  ttLock(false)
  document.body.innerHTML = ''
})

describe('destinationFirst: the rows in their order', () => {
  it('off: By, Time, When, End as in 1.10.0, and noDestination alone changes nothing', async () => {
    expect(labs(await at({ ...ON }))).toEqual(['From', 'By', 'Time', 'When', 'End'])
    expect(labs(await at({ ...ON, noDestination: true }))).toEqual(['From', 'By', 'Time', 'When', 'End'])
    expect((await at({ ...ON, noDestination: true })).find('.tt-path-to').exists()).toBe(false)
  })

  it('a destination first: To under From, then By and When; no Time or End row', async () => {
    expect(labs(await at({ ...FIRST }))).toEqual(['From', 'To', 'By', 'When'])
    expect(labs(await at({ destinationFirst: true }))).toEqual(['From', 'To'])
  })

  it('No destination checked: Time and End right under To, then By and When', async () => {
    expect(labs(await at({ ...FIRST, noDestination: true, end: 'start', plan: empty() }))).toEqual(['From', 'To', 'Time', 'End', 'By', 'When'])
    expect(labs(await at({ destinationFirst: true, noDestination: true, end: 'start' }))).toEqual(['From', 'To', 'Time', 'End'])
  })

  it('the To row: its label, then the to slot, then the check, all in tt-path-dest', async () => {
    const w = await at({ ...FIRST }, SLOTS)
    const row = w.find('.tt-path-row.tt-path-to')
    expect(row.find('.tt-path-lab').text()).toBe('To')
    const dest = row.find('.tt-path-dest')
    expect(Array.from(dest.element.children).map(e => e.className)).toEqual(['x-to', 'tt-path-nodest'])
    const lab = dest.find('label.tt-path-nodest')
    expect(lab.find('input').attributes('type')).toBe('checkbox')
    expect(lab.find('input').classes()).toContain('tt-path-check')
    expect(lab.find('span').text()).toBe('No destination')
    expect(check(w).element.checked).toBe(false)
  })

  it('the to slot shows only while unchecked; the end slot only with the End row', async () => {
    const on = await at({ ...FIRST }, SLOTS)
    expect(on.find('.x-to').exists()).toBe(true)
    expect(on.find('.x-end').exists()).toBe(false)
    const off = await at({ ...FIRST, noDestination: true, end: 'start', plan: empty() }, SLOTS)
    expect(off.find('.x-to').exists()).toBe(false)
    expect(off.find('.x-end').exists()).toBe(true)
    expect(check(off).element.checked).toBe(true)
    // the 1.10.0 markup has neither the To row nor the to slot
    const old = await at({ ...ON, end: 'destination' }, SLOTS)
    expect(old.find('.x-to').exists()).toBe(false)
    expect(old.find('.x-end').exists()).toBe(true)
  })

  it('under the check, End offers its chips without Destination', async () => {
    expect(endWords(await at({ ...ON }))).toEqual(['Open', 'Back here', 'Destination'])
    expect(endWords(await at({ ...FIRST, noDestination: true, end: 'start', plan: empty() }))).toEqual(['Open', 'Back here'])
    expect(endWords(await at({ ...FIRST, noDestination: true, end: 'open', plan: empty(), endOptions: ['start', 'destination'] }))).toEqual(['Back here'])
  })

  it('the labels to and noDestination are the app\'s to set', async () => {
    const w = await at({ ...FIRST, labels: { to: 'Going to', noDestination: 'Just wander' } })
    expect(labs(w)[1]).toBe('Going to')
    expect(w.find('.tt-path-nodest span').text()).toBe('Just wander')
  })
})

describe('the No destination check', () => {
  it('checking emits no-destination true; the box follows the prop, not the tap', async () => {
    const w = await at({ ...FIRST })
    const box = check(w)
    box.element.checked = true
    await box.trigger('change')
    expect(w.emitted('no-destination')).toEqual([[true]])
    await nextTick()
    expect(box.element.checked).toBe(false)
    await w.setProps({ noDestination: true, plan: empty() })
    expect(check(w).element.checked).toBe(true)
    expect(labs(w)).toEqual(['From', 'To', 'Time', 'End', 'By', 'When'])
  })

  it('unchecking emits no-destination false, and the box stays checked until the app says', async () => {
    const w = await at({ ...FIRST, noDestination: true, end: 'start', plan: empty() })
    const box = check(w)
    box.element.checked = false
    await box.trigger('change')
    expect(w.emitted('no-destination')).toEqual([[false]])
    await nextTick()
    expect(box.element.checked).toBe(true)
  })
})

describe('whenPicker: Leave at and Arrive by open the picker on the first tap', () => {
  it('off: only the picked chip is a label over its input, as in 1.10.0', async () => {
    const w = await at({ ...ON })
    expect(Array.from(whenEls(w)).map(e => e.tagName)).toEqual(['BUTTON', 'BUTTON', 'BUTTON'])
  })

  it('on: Now stays a button; Leave at and Arrive by are labels over their own time inputs, picked or not', async () => {
    pin()
    const w = await at({ ...ON, whenPicker: true })
    const els = Array.from(whenEls(w))
    expect(els.map(e => e.tagName)).toEqual(['BUTTON', 'LABEL', 'LABEL'])
    expect(els[0].textContent).toBe('Now')
    expect(els[0].classList.contains('is-on')).toBe(true)
    const [, la, ab] = els
    expect(la.querySelector('span').textContent).toBe('Leave at')
    expect(ab.querySelector('span').textContent).toBe('Arrive by')
    expect(la.classList.contains('is-on')).toBe(false)
    expect(ab.classList.contains('is-on')).toBe(false)
    for (const l of [la, ab]) {
      expect(l.classList.contains('tt-path-when')).toBe(true)
      const inp = l.querySelector('input.tt-path-time')
      expect(inp.type).toBe('time')
      expect(inp.value).toBe('14:15')
    }
    expect(la.querySelector('input').getAttribute('aria-label')).toBe('Leave at')
    expect(ab.querySelector('input').getAttribute('aria-label')).toBe('Arrive by')
  })

  it('a tap on Leave at not yet picked picks it at the next quarter hour and opens the picker', async () => {
    pin()
    const w = await at({ ...ON, whenPicker: true })
    const inp = chips(w, 'When').findAll('input.tt-path-time')[0]
    const showPicker = vi.fn()
    inp.element.showPicker = showPicker
    inp.element.value = '09:00' // a value left over from an earlier picker
    await inp.trigger('pointerdown')
    expect(inp.element.value).toBe('14:15')
    await inp.trigger('click')
    expect(w.emitted('when')).toEqual([[{ kind: 'at', time: '14:15' }]])
    expect(showPicker).toHaveBeenCalledTimes(1)
  })

  it('a tap on Arrive by carries the time set over', async () => {
    pin()
    const w = await at({ ...ON, whenPicker: true, when: { kind: 'at', time: '15:15' } })
    const labels = chips(w, 'When').findAll('label.tt-path-when')
    expect(labels[0].classes()).toContain('is-on')
    expect(labels[0].find('span').text()).toBe('Leave 3:15 PM')
    expect(labels[1].find('span').text()).toBe('Arrive by')
    const inp = labels[1].find('input')
    expect(inp.element.value).toBe('15:15')
    inp.element.showPicker = vi.fn()
    await inp.trigger('pointerdown')
    await inp.trigger('click')
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '15:15' }]])
    expect(inp.element.showPicker).toHaveBeenCalledTimes(1)
  })

  it('a tap on the picked chip opens its picker and emits nothing', async () => {
    const w = await at({ ...ON, whenPicker: true, when: { kind: 'by', time: '17:30' } })
    const inp = chips(w, 'When').findAll('input.tt-path-time')[1]
    inp.element.showPicker = vi.fn()
    await inp.trigger('pointerdown')
    expect(inp.element.value).toBe('17:30')
    await inp.trigger('click')
    expect(w.emitted('when')).toBeUndefined()
    expect(inp.element.showPicker).toHaveBeenCalledTimes(1)
  })

  it('a click with no pointerdown (a key) still picks the chip at its input\'s time', async () => {
    pin()
    const w = await at({ ...ON, whenPicker: true })
    const inp = chips(w, 'When').findAll('input.tt-path-time')[1]
    await inp.trigger('click')
    expect(w.emitted('when')).toEqual([[{ kind: 'by', time: '14:15' }]])
  })

  it('the picker\'s change emits the time, on the picked chip and on the other', async () => {
    const w = await at({ ...ON, whenPicker: true, when: { kind: 'at', time: '15:15' } })
    const [la, ab] = chips(w, 'When').findAll('input.tt-path-time')
    la.element.value = '16:30'
    await la.trigger('change')
    ab.element.value = '17:00'
    await ab.trigger('change')
    expect(w.emitted('when')).toEqual([[{ kind: 'at', time: '16:30' }], [{ kind: 'by', time: '17:00' }]])
  })

  it('Now goes back to now', async () => {
    const w = await at({ ...ON, whenPicker: true, when: { kind: 'at', time: '15:15' } })
    await chips(w, 'When').find('button').trigger('click')
    expect(w.emitted('when')).toEqual([[{ kind: 'now', time: null }]])
  })
})

describe('destinationFirst: a trip with no card on the way', () => {
  it('reads as a trip: its minutes, its distance, 0 of N, and the list with its end', async () => {
    const w = await at({ ...FIRST, plan: bare() })
    const s = w.find('.tt-path-sum')
    expect(s.find('b').text()).toBe('11 min')
    expect(s.findAll('span').map(x => x.text())).toContain('walking')
    expect(s.findAll('span').map(x => x.text())).toContain('0 of 5')
    const lis = w.findAll('.tt-path-stops > li')
    expect(lis).toHaveLength(1)
    expect(lis[0].classes()).toContain('tt-path-fin')
    expect(lis[0].find('.tt-path-nm').text()).toBe('Union Square')
    expect(lis[0].find('.tt-path-leg').text()).toContain('11 min')
    expect(w.find('.tt-path-go').attributes('disabled')).toBeDefined()
  })

  it('the summary\'s word follows the mode', async () => {
    const w = await at({ ...FIRST, mode: 'bike', plan: bare({ mode: 'bike' }) })
    expect(w.find('.tt-path-sum').findAll('span').map(x => x.text())).toContain('biking')
  })

  it('1.10.0 (no destinationFirst) keeps None in {n} min and no list', async () => {
    const w = await at({ ...ON, plan: bare() })
    expect(sumText(w)).toBe('None in 30 min')
    expect(w.find('.tt-path-stops').exists()).toBe(false)
  })

  it('with No destination checked, an empty time keeps None in {n} min', async () => {
    const w = await at({ ...FIRST, noDestination: true, end: 'open', plan: empty() })
    expect(sumText(w)).toBe('None in 30 min')
    expect(w.find('.tt-path-stops').exists()).toBe(false)
  })

  it('too far reads the mode\'s words, transit keeps No route, and no list shows', async () => {
    const words = { walk: 'Too far to walk', run: 'Too far to run', bike: 'Too far to bike', transit: 'No route' }
    for (const [mode, word] of Object.entries(words)) {
      const w = await at({ ...FIRST, mode, plan: far({ mode }), tooFar: true })
      expect(sumText(w)).toBe(word)
      expect(w.find('.tt-path-stops').exists()).toBe(false)
      w.unmount()
    }
    // with no modes offered the word is the walk's; the app may set each
    expect(sumText(await at({ destinationFirst: true, end: 'destination', plan: far(), tooFar: true }))).toBe('Too far to walk')
    expect(sumText(await at({ ...FIRST, mode: 'run', plan: far({ mode: 'run' }), tooFar: true, labels: { farRun: 'Out of reach' } }))).toBe('Out of reach')
    // 1.10.0's words without destinationFirst
    expect(sumText(await at({ ...ON, mode: 'run', plan: far({ mode: 'run' }), tooFar: true }))).toBe('Too far for 30 min')
  })

  it('a time rule shows the clocks line at 0 cards, not when too far, not in 1.10.0', async () => {
    const when = { kind: 'at', time: '15:15' }
    const clock = { tz: TZ, date: '2026-11-28', startAt: 915 }
    const line = w => (w.find('.tt-path-clocks').exists() ? w.find('.tt-path-clocks').text() : null)
    expect(line(await at({ ...FIRST, when, plan: bare({ clock }) }))).toBe('Leave 3:15 PM · Arrive 3:27 PM')
    expect(line(await at({ ...FIRST, when, plan: far({ clock }), tooFar: true }))).toBe(null)
    expect(line(await at({ ...ON, when, plan: bare({ clock }) }))).toBe(null)
    expect(line(await at({ ...FIRST, plan: bare({ clock }) }))).toBe(null) // Now
  })

  it('with cards on the way the summary is 1.10.0\'s', async () => {
    const a = await at({ ...FIRST })
    const b = await at({ ...ON, end: 'destination' })
    expect(sumText(a)).toBe(sumText(b))
    expect(a.findAll('.tt-path-stops > li')).toHaveLength(4)
    expect(a.find('.tt-path-go').attributes('disabled')).toBeUndefined()
  })
})

describe('the three props together', () => {
  it('a destination first with the picker: To, By, When, the When chips as labels', async () => {
    pin()
    const w = await at({ ...FIRST, whenPicker: true }, { to: () => h('i', { class: 'x-to' }, 'search') })
    expect(labs(w)).toEqual(['From', 'To', 'By', 'When'])
    expect(Array.from(whenEls(w)).map(e => e.tagName)).toEqual(['BUTTON', 'LABEL', 'LABEL'])
    expect(w.find('.x-to').exists()).toBe(true)
  })
})

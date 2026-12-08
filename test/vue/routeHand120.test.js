// @vitest-environment jsdom
/**
 * TtPath's editable mode (1.6.9's, test/vue/routeHand169.test.js) on the main line, where the list also holds the
 * player's own stops (1.8.0's vias). Checked here: the controls and the stop-body slot sit on card rows only, a via
 * row keeps its own x and handle; the indexes are the list's rows, vias included, as its numbering is; remove carries
 * a card's key from a card row and a via's index from a via row; the stop-actions slot alone shows on card rows.
 */
import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h, nextTick } from 'vue'
import { TtPath, ttLock } from '../../vue/index.js'

const START = { lat: 40.7359, lon: -73.9911 }
const stop = (n, card, m, min) => ({ n, kind: 'card', card, place: { id: `t${n}`, lat: 40.73 + n / 1000, lon: -73.99 }, leg: { m, min }, arriveMin: 0, dwellMin: 1, status: 'planned', label: null, meal: null, fromHand: true, alts: [] })
const plan = () => ({
  id: 'p1', app: 'treehopper', set: 'treecount', madeBy: null, madeAt: '2026-10-29T00:00:00Z', planVersion: 2, solver: 'path', clock: null,
  start: START, end: { kind: 'start', at: START, name: null }, mode: 'walk', minutes: 30, order: 'planned',
  stops: [stop(1, 'red-maple', 180, 2.4), stop(2, 'pin-oak', 190, 2.4), stop(3, 'ginkgo', 170, 2.4)],
  finish: { leg: { m: 200, min: 2.6 }, arriveMin: 13.8 },
  totals: { stops: 3, m: 740, walkMin: 9.8, totalMin: 12.8, timing: 'route', leftOver: 0 },
  leftOver: [], ext: {},
})
const NAMES = { 'red-maple': 'Red Maple', 'pin-oak': 'Pin Oak', ginkgo: 'Ginkgo' }
const cardFor = s => (NAMES[s.card] ? { title: NAMES[s.card], rarity: '' } : null)
const VIAS = [
  { n: 1, at: { lat: 40.731, lon: -73.995 }, label: 'Coffee', arriveMin: 2, after: 0 },
  { n: 2, at: { lat: 40.733, lon: -73.993 }, label: null, arriveMin: 6, after: 1 },
  { n: 3, at: { lat: 40.736, lon: -73.990 }, label: 'Park gate', arriveMin: 12, after: 3 },
]
const at = async (props = {}, slots) => {
  const w = mount(TtPath, { props: { open: true, plan: plan(), from: { label: 'Hand', n: 3, kind: 'hand' }, minutes: 30, cardFor, reduced: true, vias: VIAS, ...props }, slots, attachTo: document.body })
  await flushPromises()
  await nextTick()
  return w
}
const lis = w => w.findAll('.tt-path-stops > li')

afterEach(() => {
  ttLock(false)
  document.body.innerHTML = ''
})

describe('TtPath editable with vias (main line)', () => {
  it('the controls sit on card rows only; a via row keeps its x and handle and nothing else', async () => {
    const w = await at({ editable: true })
    const rows = lis(w).map(li => [li.find('.tt-path-nm').text(), li.classes().includes('is-via'), li.find('.tt-path-ed').exists()])
    expect(rows).toEqual([
      ['Coffee', true, false], ['Red Maple', false, true], ['Stop', true, false], ['Pin Oak', false, true],
      ['Ginkgo', false, true], ['Park gate', true, false], ['Back here', false, false],
    ])
    expect(Array.from(lis(w)[0].element.children).map(e => e.className)).toEqual(['tt-path-n', 'tt-path-nm', 'tt-path-leg', 'tt-path-x', 'tt-path-drag'])
  })

  it('off by default: with vias and no editable, no card row has controls', async () => {
    const w = await at()
    expect(w.find('.tt-path-ed').exists()).toBe(false)
    expect(w.find('.tt-path-eb').exists()).toBe(false)
  })

  it('the indexes are the list\'s rows, vias included; up and down are off only on the list\'s first and last rows', async () => {
    const w = await at({ editable: true })
    const red = lis(w)[1].findAll('.tt-path-eb'), ginkgo = lis(w)[4].findAll('.tt-path-eb')
    expect(red[0].attributes('disabled')).toBeUndefined()
    expect(ginkgo[1].attributes('disabled')).toBeUndefined()
    await red[0].trigger('click')
    await ginkgo[1].trigger('click')
    expect(w.emitted('reorder')).toEqual([[{ from: 1, to: 0 }], [{ from: 4, to: 5 }]])
  })

  it('remove: a card row sends the card\'s key, a via row\'s x the via\'s index', async () => {
    const w = await at({ editable: true })
    await lis(w)[3].findAll('.tt-path-eb')[3].trigger('click')
    await lis(w)[2].find('.tt-path-x').trigger('click')
    await lis(w)[1].findAll('.tt-path-eb')[2].trigger('click')
    expect(w.emitted('remove')).toEqual([['pin-oak'], [1]])
    expect(w.emitted('swap')).toEqual([['red-maple']])
  })

  it('stop-actions alone (no editable) and stop-body show on card rows, with the stop and the row\'s index', async () => {
    const seen = []
    const w = await at({}, {
      'stop-actions': p => { seen.push([p.stop.card, p.index]); return h('i', { class: 'mine' }) },
      'stop-body': p => h('em', { class: 'body' }, p.stop.card),
    })
    expect(w.find('.tt-path-ed').exists()).toBe(false)
    expect(lis(w).map(li => li.find('i.mine').exists())).toEqual([false, true, false, true, true, false, false])
    expect(w.findAll('em.body').map(e => e.text())).toEqual(['red-maple', 'pin-oak', 'ginkgo'])
    expect(seen.slice(-3)).toEqual([['red-maple', 1], ['pin-oak', 3], ['ginkgo', 4]])
  })
})

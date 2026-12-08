// @vitest-environment jsdom
// Platform defaults for ordered/editable route hands, area grouping, flag capability facets,
// custom per-app/per-region interests, dealPath, and TtPath editable mode.
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import {
  handAdd, handReplace, handSetMeta, handSave, handRestore,
  ttFilter, ttFacets, ttGroup, TT_GROUP_IDS, TT_FACET_IDS,
} from '../../core/index.js'
import { dealPath } from '../../planner/index.ts'
import TtTable from '../../vue/TtTable.vue'
import TtPath from '../../vue/TtPath.vue'
import { useTtHand } from '../../vue/useTtHand.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
Element.prototype.getAnimations = function () { return [] }
Element.prototype.scrollIntoView = function () {}
window.scrollTo = () => {}

const CARDS = [
  {
    id: 'bk:1', key: 'bk:1', app: 'gtfo', set: 'bk', face: 'destination', title: 'Books Are Magic',
    kind: 'shops', area: 'Cobble Hill', interests: ['books-records', 'local-shop'], flags: ['egift'],
    img: 'https://example.com/bam.jpg', lat: 40.6844, lng: -73.9936, held: true,
    ref: { key: 'bk:1', kind: 'card', lat: 40.6844, lng: -73.9936 },
  },
  {
    id: 'bk:2', key: 'bk:2', app: 'gtfo', set: 'bk', face: 'destination', title: 'Cobble Hill Park',
    kind: 'parks', area: 'Cobble Hill', interests: ['park-stroll'], flags: [],
    img: 'https://example.com/chp.jpg', lat: 40.6879, lng: -73.9956, held: true,
    ref: { key: 'bk:2', kind: 'card', lat: 40.6879, lng: -73.9956 },
  },
  {
    id: 'bk:3', key: 'bk:3', app: 'gtfo', set: 'bk', face: 'destination', title: 'East One Coffee',
    kind: 'cafes', area: 'Carroll Gardens', interests: ['coffee-pastry'], flags: ['egift'],
    img: 'https://example.com/e1.jpg', lat: 40.6805, lng: -73.9958, held: true,
    ref: { key: 'bk:3', kind: 'card', lat: 40.6805, lng: -73.9958 },
  },
  {
    id: 'bk:4', key: 'bk:4', app: 'gtfo', set: 'bk', face: 'destination', title: 'Sahadi\'s',
    kind: 'shops', area: 'Brooklyn Heights', interests: ['local-shop', 'sweet-treat'], flags: ['egift'],
    img: null, lat: 40.6901, lng: -73.9938, held: true,
    ref: { key: 'bk:4', kind: 'card', lat: 40.6901, lng: -73.9938 },
  },
  {
    id: 'bk:5', key: 'bk:5', app: 'gtfo', set: 'bk', face: 'destination', title: 'Brooklyn Bridge Park',
    kind: 'parks', area: 'DUMBO', interests: ['park-stroll', 'art-culture'], flags: [],
    img: 'https://example.com/bbp.jpg', lat: 40.7003, lng: -73.9967, held: true,
    ref: { key: 'bk:5', kind: 'card', lat: 40.7003, lng: -73.9967 },
  },
]

const COLLECTION = {
  apps: [{ id: 'gtfo', name: 'GTFO', color: '#D81B60', site: 'placecard.io/gtfo' }],
  sets: [{ id: 'bk', app: 'gtfo', name: 'Brooklyn', meta: { face: 'destination' } }],
  rarities: {},
  kinds: [
    { id: 'shops', label: 'Shops', group: 'stay', groupLabel: 'Shop' },
    { id: 'parks', label: 'Parks', group: 'see', groupLabel: 'See' },
    { id: 'cafes', label: 'Cafes', group: 'eat', groupLabel: 'Eat' },
  ],
  interests: [
    { id: 'books-records', label: 'Books & vinyl' },
    { id: 'coffee-pastry', label: 'Coffee & pastry' },
    { id: 'park-stroll', label: 'Parks & views' },
    { id: 'local-shop', label: 'Local shops' },
    { id: 'sweet-treat', label: 'Sweet treat' },
    { id: 'art-culture', label: 'Art & culture' },
  ],
  flags: [{ id: 'egift', label: 'eGift ready' }],
  cards: CARDS,
}

describe('ordered hand with optional meta', () => {
  it('replaces in place and stores/restores meta while keeping plain entries clean', () => {
    let h = handAdd([], 'bk:1')
    h = handAdd(h, 'bk:2')
    h = handAdd(h, 'bk:3')
    // Plain entries omit meta for backward compatibility
    expect(handSave(h, 'brooklyn').entries[0]).toEqual({ key: 'bk:1', kind: 'card' })

    h = handSetMeta(h, 'bk:1', { gift: true, unlockAt: 'bk:3' })
    expect(h[0].meta).toEqual({ gift: true, unlockAt: 'bk:3' })

    const replaced = handReplace(h, 'bk:2', 'bk:4')
    expect(replaced.map((e) => e.key)).toEqual(['bk:1', 'bk:4', 'bk:3'])

    const saved = handSave(replaced, 'brooklyn')
    const restored = handRestore(saved, { zone: 'brooklyn', cardKeys: ['bk:1', 'bk:4', 'bk:3'] })
    expect(restored[0].meta).toEqual({ gift: true, unlockAt: 'bk:3' })
    expect(restored[1].meta).toBeUndefined()

    const cleared = handSetMeta(restored, 'bk:1', { gift: null, unlockAt: null })
    expect(cleared[0].meta).toBeUndefined()
  })

  it('useTtHand exposes reorder, replace and setMeta', () => {
    const mem = new Map()
    const store = { get: (k) => mem.get(k) || null, set: (k, v) => mem.set(k, v), remove: (k) => mem.delete(k) }
    const h = useTtHand('brooklyn', { store })
    h.restore({ cardKeys: ['bk:1', 'bk:2', 'bk:3'] })
    h.add('bk:1')
    h.add('bk:2')
    h.reorder(0, 1)
    expect(h.hand.value.map((e) => e.key)).toEqual(['bk:2', 'bk:1'])
    h.replace('bk:2', 'bk:3')
    expect(h.hand.value.map((e) => e.key)).toEqual(['bk:3', 'bk:1'])
    h.setMeta('bk:1', { gift: true })
    expect(h.hand.value[1].meta).toEqual({ gift: true })
  })
})

describe('custom interests, area grouping, and flag capability facets', () => {
  it('registers area and flag in contract lists and filters/groups cleanly', () => {
    expect(TT_GROUP_IDS).toContain('area')
    expect(TT_FACET_IDS).toContain('area')
    expect(TT_FACET_IDS).toContain('flag')

    const facets = ttFacets(CARDS, COLLECTION)
    expect(facets.interests.map((i) => i.id)).toContain('books-records')
    expect(facets.area.map((a) => a.id)).toEqual(['Brooklyn Heights', 'Carroll Gardens', 'Cobble Hill', 'DUMBO'])
    expect(facets.flag).toEqual([{ id: 'egift', label: 'eGift ready' }])

    expect(ttFilter(CARDS, { flag: ['egift'] }).map((c) => c.id)).toEqual(['bk:1', 'bk:3', 'bk:4'])
    expect(ttFilter(CARDS, { area: ['Cobble Hill'] }).map((c) => c.id)).toEqual(['bk:1', 'bk:2'])
    expect(ttFilter(CARDS, { interests: ['books-records'] }).map((c) => c.id)).toEqual(['bk:1'])

    const grouped = ttGroup(CARDS, 'area', COLLECTION)
    expect(grouped.map((g) => g.label)).toEqual(['Brooklyn Heights', 'Carroll Gardens', 'Cobble Hill', 'DUMBO'])
  })

  it('TtTable renders a single flag as a 1-tap toggle chip and supports custom interest labels', async () => {
    const w = mount(TtTable, {
      props: {
        collection: COLLECTION,
        options: { groups: ['area', 'kind', 'none'], facets: ['area', 'interests', 'flag'], missing: false },
        labels: { area: 'Neighborhood', interests: 'Vibe' },
      },
    })
    const flagChip = w.find('button.tt-chip[data-k="flag"]')
    expect(flagChip.exists()).toBe(true)
    expect(flagChip.text()).toContain('eGift ready')
    expect(flagChip.attributes('aria-pressed')).toBe('false')
    await flagChip.trigger('click')
    expect(flagChip.attributes('aria-pressed')).toBe('true')
    expect(w.find('button.tt-chip[data-k="area"]').text()).toContain('Neighborhood')
    expect(w.find('button.tt-chip[data-k="interests"]').text()).toContain('Vibe')
    w.unmount()
  })
})

describe('dealPath walkable route dealer', () => {
  it('deals a deterministic walkable sequence ending at a required flag stop with swap alts', () => {
    const res = dealPath(CARDS, { count: 4, area: 'Cobble Hill', requireFlag: 'egift', interests: ['books-records', 'coffee-pastry'], seed: 7 })
    expect(res.keys.length).toBe(4)
    const finale = CARDS.find((c) => c.id === res.keys[res.keys.length - 1])
    expect(finale.flags).toContain('egift')
    expect(res.estMeters).toBeGreaterThan(0)
    expect(Object.keys(res.alts).length).toBe(4)
  })
})

describe('TtPath editable mode', () => {
  const PLAN = {
    stops: [
      { n: 1, card: 'bk:2', leg: { m: 240, min: 3 } },
      { n: 2, card: 'bk:1', leg: { m: 410, min: 5 } },
    ],
    totals: { m: 650, timing: 'mapbox' },
    end: { kind: 'open' },
    leftOver: [],
  }

  it('keeps markup unchanged when editable is false, and emits reorder/swap/remove when editable is true', async () => {
    const plain = mount(TtPath, {
      props: { open: true, plan: PLAN, from: { label: 'Hand', n: 2, kind: 'hand' }, cardFor: ({ card }) => ({ title: card }) },
    })
    expect(plain.find('.tt-path-ed').exists()).toBe(false)
    plain.unmount()

    const ed = mount(TtPath, {
      props: { open: true, editable: true, plan: PLAN, from: { label: 'Quest', n: 2, kind: 'hand' }, cardFor: ({ card }) => ({ title: card }) },
    })
    expect(ed.find('.tt-path-ed').exists()).toBe(true)
    const btns = ed.findAll('.tt-path-eb')
    await btns[1].trigger('click') // move first stop down
    expect(ed.emitted('reorder')?.[0]).toEqual([{ from: 0, to: 1 }])
    await btns[2].trigger('click') // swap first stop
    expect(ed.emitted('swap')?.[0]).toEqual(['bk:2'])
    await btns[3].trigger('click') // remove first stop
    expect(ed.emitted('remove')?.[0]).toEqual(['bk:2'])
    ed.unmount()
  })
})

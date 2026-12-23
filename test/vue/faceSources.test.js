// @vitest-environment jsdom
// TtFace back sources line: Studio (held, openBack, locked) and shared back (Treehopper, stop, destination),
// validation/dropping of refused entries, four at most, link vs plain text, custom/empty head word, and absent.
import { describe, it, expect, afterEach } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import TtFace from '../../vue/TtFace.vue'

enableAutoUnmount(afterEach)
afterEach(() => { document.body.innerHTML = '' })

const DATA = {
  apps: [
    { id: 'studio', name: 'Studio', color: '#006638', site: 'placecard.io' },
    { id: 'verythere', name: 'VeryThere', color: '#FFB61E' },
    { id: 'treehopper', name: 'Treehopper', color: '#1F6F5B' },
  ],
  sets: [
    { id: 'ny', app: 'studio', name: 'New York', short: 'NEW YORK', total: 2, kind: 'place', trek: 1 },
    { id: 'ol', app: 'verythere', name: 'Old Town', short: 'OLD TOWN', total: 5, kind: 'place', trek: 2 },
    { id: 'dest', app: 'verythere', name: 'Provo', short: 'PROVO', total: 5, kind: 'place' },
    { id: 'th', app: 'treehopper', name: 'Trees', short: 'TREES', total: 10, kind: 'species' },
  ],
  rarities: { place: ['Common', 'Uncommon', 'Rare'], species: ['Common', 'Rare'] },
}

const STUDIO_CARD = (o = {}) => ({
  id: 'pc:1', app: 'studio', set: 'ny', kind: 'place', face: 'studio', title: 'Duffy Square',
  subtitle: 'Manhattan square', type: 'Place', fact: 'Red steps', back: 'Story body text.',
  stats: [{ k: 'Opened', v: '1937' }], number: 1, of: 2, rarity: 'Common',
  img: 'https://example.org/duffy.jpg', credit: 'Photo: Test', held: true, collected: '2026-10-14',
  find: 12, place: 'Duffy Square', collector: { n: 1, of: 2 }, ...o,
})

const STOP_CARD = (o = {}) => ({
  id: 'vt:1', app: 'verythere', set: 'ol', kind: 'place', face: 'stop', title: 'Conrad House',
  subtitle: 'Historic home', type: 'House', fact: 'Built 1895', back: 'Stop story text.',
  stats: [{ k: 'Built', v: '1895' }], number: 1, of: 5, rarity: 'Common',
  img: 'https://example.org/stop.jpg', credit: 'Test', held: true, collected: '2026-10-14', ...o,
})

const DEST_CARD = (o = {}) => ({
  id: 'dest:1', app: 'verythere', set: 'dest', kind: 'place', face: 'destination', title: 'River Trail',
  subtitle: 'Trailhead', type: 'Trail', fact: 'Scenic path', back: 'Destination story text.',
  stats: [{ k: 'Length', v: '2 mi' }], number: 2, of: 5, rarity: 'Common',
  img: 'https://example.org/dest.jpg', credit: 'Test', held: true, collected: '2026-10-14', ...o,
})

const TREE_CARD = (o = {}) => ({
  id: 'th:1', app: 'treehopper', set: 'th', kind: 'species', face: 'treehopper', title: 'White Oak',
  subtitle: 'Quercus alba', type: 'Oak', fact: 'Broad crown', back: 'Species story text.',
  stats: [{ k: 'Height', v: '80 ft' }], number: 3, of: 10, rarity: 'Common',
  img: 'https://example.org/oak.jpg', credit: 'Test', held: true, collected: '2026-10-14', ...o,
})

const SOURCES = [
  { title: 'City Archive', url: 'https://example.org/archive' },
  { title: 'Historic Register', url: 'https://example.org/register' },
]

const mountBack = (card, props = {}) => mount(TtFace, {
  props: { card, side: 'back', data: DATA, fonts: false, ...props },
})

describe('TtFace back sources', () => {
  it('draws sources on Studio, stop, destination, and Treehopper backs after story and timeline and before credit', () => {
    const timeline = [{ when: '1895', text: 'Built' }]
    const cases = [
      ['studio', STUDIO_CARD({ backMode: 'timeline', timeline, sources: SOURCES })],
      ['stop', STOP_CARD({ backMode: 'timeline', timeline, sources: SOURCES })],
      ['destination', DEST_CARD({ backMode: 'timeline', timeline, sources: SOURCES })],
      ['treehopper', TREE_CARD({ backMode: 'timeline', timeline, sources: SOURCES })],
    ]
    for (const [name, card] of cases) {
      const wr = mountBack(card, { creditLink: true })
      const body = wr.find('.ttf-bk-body')
      const src = body.find('.ttf-bk-src')
      expect(src.exists(), name).toBe(true)
      expect(src.find('.ttf-bk-src-h').text(), name).toBe('Sources')
      const links = src.findAll('a.ttf-bk-src-link')
      expect(links.map((a) => [a.text(), a.attributes('href')]), name).toEqual([
        ['City Archive', 'https://example.org/archive'],
        ['Historic Register', 'https://example.org/register'],
      ])
      for (const a of links) {
        expect(a.attributes('target')).toBe('_blank')
        expect(a.attributes('rel')).toBe('noopener noreferrer')
      }

      // DOM order inside .ttf-bk-body: story -> timeline -> sources -> credit
      const kids = [...body.element.children]
      const iStory = kids.findIndex((el) => el.classList.contains('ttf-bk-text') || el.classList.contains('ttf-bk-story'))
      const iTl = kids.findIndex((el) => el.classList.contains('ttf-bk-tl'))
      const iSrc = kids.findIndex((el) => el.classList.contains('ttf-bk-src'))
      const iCredit = kids.findIndex((el) => el.classList.contains('ttf-bk-credit'))
      expect(iStory, name).toBeGreaterThanOrEqual(0)
      expect(iTl, name).toBeGreaterThan(iStory)
      expect(iSrc, name).toBeGreaterThan(iTl)
      expect(iCredit, name).toBeGreaterThan(iSrc)
    }
  })

  it('draws rows as links under creditLink or appLink, and as plain text otherwise', () => {
    const plain = mountBack(STUDIO_CARD({ sources: SOURCES }))
    expect(plain.findAll('a.ttf-bk-src-link')).toHaveLength(0)
    expect(plain.findAll('.ttf-bk-src-text').map((s) => s.text())).toEqual(['City Archive', 'Historic Register'])

    const byCredit = mountBack(STOP_CARD({ sources: SOURCES }), { creditLink: true })
    expect(byCredit.findAll('a.ttf-bk-src-link')).toHaveLength(2)
    expect(byCredit.findAll('.ttf-bk-src-text')).toHaveLength(0)

    const byApp = mountBack(STUDIO_CARD({ sources: SOURCES }), { appLink: true })
    expect(byApp.findAll('a.ttf-bk-src-link')).toHaveLength(2)
    expect(byApp.findAll('.ttf-bk-src-text')).toHaveLength(0)
  })

  it('drops refused entries (including javascript:, http:, blank title, duplicates, non-objects) without throwing, and caps at four', () => {
    const mixed = [
      { title: 'XSS attempt', url: 'javascript:alert(1)' },
      { title: 'Plain http', url: 'http://example.org/insecure' },
      { title: '   ', url: 'https://example.org/blank-title' },
      null,
      'https://example.org/raw-string',
      { title: 'One', url: 'https://Example.ORG:443/one' },
      { title: 'Dup of one', url: 'https://example.org/one' },
      { title: 'Two', url: 'https://example.org/two' },
      { title: 'Three', url: 'https://example.org/three' },
      { title: 'Four', url: 'https://example.org/four' },
      { title: 'Five (over cap)', url: 'https://example.org/five' },
    ]
    const wr = mountBack(STOP_CARD({ sources: mixed }), { creditLink: true })
    const links = wr.findAll('a.ttf-bk-src-link')
    expect(links).toHaveLength(4)
    expect(links.map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['One', 'https://example.org/one'],
      ['Two', 'https://example.org/two'],
      ['Three', 'https://example.org/three'],
      ['Four', 'https://example.org/four'],
    ])
    expect(wr.html()).not.toContain('javascript:')
    expect(wr.html()).not.toContain('XSS attempt')

    // All refused -> no .ttf-bk-src node at all
    const onlyBad = mountBack(STOP_CARD({ sources: [{ title: 'Bad', url: 'javascript:alert(1)' }] }), { creditLink: true })
    expect(onlyBad.find('.ttf-bk-src').exists()).toBe(false)
    expect(onlyBad.html()).not.toContain('javascript:')
  })

  it('on a Studio back, shows sources only when held or openBack, never on a locked back', () => {
    const locked = mountBack(STUDIO_CARD({ held: false, collected: null, find: null, place: null, spot: '0.2 mi', sources: SOURCES }), { creditLink: true })
    expect(locked.find('.ttf-pc-locked').exists()).toBe(true)
    expect(locked.find('.ttf-bk-src').exists()).toBe(false)
    expect(locked.text()).not.toContain('City Archive')

    const open = mountBack(STUDIO_CARD({ held: false, openBack: true, collected: null, find: null, place: null, sources: SOURCES }), { creditLink: true })
    expect(open.find('.ttf-pc-locked').exists()).toBe(false)
    expect(open.find('.ttf-bk-src').exists()).toBe(true)
    expect(open.findAll('a.ttf-bk-src-link')).toHaveLength(2)
  })

  it('respects custom labels.sources and prints no head when labels.sources is empty', () => {
    const custom = mountBack(STOP_CARD({ sources: SOURCES }), { labels: { sources: 'References' } })
    expect(custom.find('.ttf-bk-src-h').text()).toBe('References')

    const empty = mountBack(STOP_CARD({ sources: SOURCES }), { labels: { sources: '' } })
    expect(empty.find('.ttf-bk-src').exists()).toBe(true)
    expect(empty.find('.ttf-bk-src-h').exists()).toBe(false)
    expect(empty.findAll('.ttf-bk-src-row')).toHaveLength(2)
  })

  it('draws no node and no extra SSR markers when sources is absent or empty', async () => {
    for (const sources of [undefined, null, []]) {
      const wr = mountBack(STUDIO_CARD({ sources }))
      expect(wr.find('.ttf-bk-src').exists()).toBe(false)
      const html = await renderToString(createSSRApp({ render: () => h(TtFace, { card: STUDIO_CARD({ sources }), side: 'back', data: DATA, fonts: false }) }))
      expect(html).not.toContain('ttf-bk-src')
    }
  })
})

// @vitest-environment jsdom
/**
 * The editor's parts (1.19.0). TtEditorTag: the EDITOR tag beside an editor's name on a post, its word a label
 * (labels.editor; an empty word, no tag). The open back: openBack: true on a Studio card not held shows its back as a
 * holder reads it (the stat values and the story, no lock), while the found line, the punch and the front stay as
 * they are. Held, unset, any value but true, or on any other face, it changes nothing.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { TtFace, TtEditorTag, setTtHost } from '../../vue/index.js'
import { TT_MOD_LABELS } from '../../vue/moderation.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
Element.prototype.scrollIntoView = function () {}
window.scrollTo = () => {}
beforeEach(() => {
  Element.prototype.animate = function () { return { onfinish: null, oncancel: null, cancel() {}, finish() {} } }
  setTtHost({ head: vi.fn(), distUnit: null })
  try { localStorage.clear() } catch { /* none */ }
})
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = '' })

describe('TtEditorTag', () => {
  it('reads EDITOR, a word inside the tag', () => {
    const w = mount(TtEditorTag)
    expect(TT_MOD_LABELS.editor).toBe('EDITOR')
    expect(w.html()).toBe('<span class="tt-mod-editor"><span>EDITOR</span></span>')
    w.unmount()
  })

  it('takes its word from labels.editor', () => {
    const w = mount(TtEditorTag, { props: { labels: { editor: 'Rédaction' } } })
    expect(w.find('.tt-mod-editor > span').text()).toBe('Rédaction')
    w.unmount()
  })

  it('renders nothing when the word is empty', () => {
    const w = mount(TtEditorTag, { props: { labels: { editor: '' } } })
    expect(w.find('.tt-mod-editor').exists()).toBe(false)
    expect(w.text()).toBe('')
    w.unmount()
  })
})

// A Studio card as a set carries it, not yet found
const STORY = 'Climb the red steps behind the statue of Father Duffy and sit down for an unobstructed view over Times Square.'
const STUDIO = (o = {}) => ({
  id: 'pc:duffy', app: 'studio', set: 'new-york', kind: 'place', face: 'studio', title: 'Duffy Square',
  subtitle: 'Manhattan square', type: 'Place', fact: "Duffy: Army's most highly decorated cleric", back: STORY,
  stats: [{ k: 'Chaplain to', v: '69th Infantry' }, { k: 'Served in', v: 'France, World War I' }],
  number: 1, of: 2, rarity: 'Common', img: 'https://example.org/duffy.jpg', credit: 'Photo: Akashputhraya, CC BY-SA 4.0',
  held: false, collected: null, find: null, place: null, spot: '0.1 mi', ...o,
})
const HELD = (o = {}) => STUDIO({ held: true, collected: '2026-10-14', find: 37, place: 'Duffy Square', ...o })
const DATA = {
  apps: [{ id: 'studio', name: 'Studio', color: '#006638' }, { id: 'vt', name: 'VeryThere', color: '#B4432F' }],
  sets: [
    { id: 'new-york', app: 'studio', name: 'New York', short: 'NEW YORK', total: 2, kind: 'place', trek: 4001 },
    { id: 'walk', app: 'vt', name: 'Old Town', short: 'OLD TOWN', total: 9 },
  ],
  rarities: { place: ['Common', 'Uncommon', 'Rare'] },
}
const face = (card, side = 'front') => mount(TtFace, { props: { card, data: DATA, fonts: false, copyright: '© 2026 Placecard', side } })
const html = (card, side) => { const w = face(card, side); const h = w.html(); w.unmount(); return h }
const without = (c) => { const { openBack, ...rest } = c; return rest }

describe('the open back (openBack, a Studio card not held)', () => {
  it('shows the stat values and the story, with no lock and no bars', () => {
    const w = face(STUDIO({ openBack: true }), 'back')
    expect(w.attributes('data-open')).toBe('')
    expect(w.attributes('data-held')).toBe('false')
    expect(w.findAll('.ttf-cell-v').map(e => e.text())).toEqual(['69th Infantry', 'France, World War I'])
    expect(w.find('.ttf-bk-text').text()).toBe(STORY)
    expect(w.find('.ttf-pc-locked').exists()).toBe(false)
    expect(w.find('.ttf-pc-bar').exists()).toBe(false)
    w.unmount()
  })

  it('keeps "Not yet found" on the found line and the punch off', () => {
    const w = face(STUDIO({ openBack: true }), 'back')
    expect(w.find('.ttf-pc-find.is-not').exists()).toBe(true)
    expect(w.find('.ttf-pc-date').exists()).toBe(false)
    expect(w.find('.ttf-pc-punch').exists()).toBe(true)
    expect(w.find('.ttf-pc-punch').attributes('data-on')).toBeUndefined()
    w.unmount()
  })

  it('locks the same card without it, as before', () => {
    const w = face(STUDIO(), 'back')
    expect(w.attributes('data-open')).toBeUndefined()
    expect(w.find('.ttf-pc-locked').exists()).toBe(true)
    expect(w.find('.ttf-bk-text').exists()).toBe(false)
    expect(w.text()).not.toContain('69th Infantry')
    expect(w.text()).not.toContain('Times Square')
    w.unmount()
  })

  it('leaves the front as the same card without it draws it, but for the root\'s data-open', () => {
    const open = html(STUDIO({ openBack: true }), 'front')
    const shut = html(STUDIO(), 'front')
    expect(open).not.toBe(shut)
    expect(open.replace(' data-open=""', '')).toBe(shut)
    const a = face(STUDIO({ openBack: true }), 'front')
    const b = face(STUDIO(), 'front')
    expect(a.find('.ttf-card').html()).toBe(b.find('.ttf-card').html())
    a.unmount(); b.unmount()
  })

  it.each(['front', 'back'])('changes nothing on a held card (%s)', side => {
    expect(html(HELD({ openBack: true }), side)).toBe(html(HELD(), side))
  })

  it.each(['front', 'back'])('changes nothing on a card whose held is unset (%s)', side => {
    const c = without(STUDIO())
    delete c.held
    expect(html({ ...c, openBack: true }, side)).toBe(html(c, side))
  })

  it.each([[1], ['true'], ['yes'], [false], [null]])('opens on true only: %j renders as without it', v => {
    for (const side of ['front', 'back']) expect(html(STUDIO({ openBack: v }), side)).toBe(html(STUDIO(), side))
  })
})

describe('openBack on the other faces', () => {
  const OTHER = (f, o = {}) => ({
    id: `vt:${f}`, app: f === 'treehopper' ? 'treehopper' : 'vt', set: 'walk', face: f, title: 'The Bell Tower',
    subtitle: 'Tower, 1901', type: 'Stop', fact: 'Rings at noon', back: STORY,
    stats: [{ k: 'Built', v: '1901' }, { k: 'Bells', v: '12' }], number: 3, rarity: 'Common',
    img: 'https://example.org/tower.jpg', credit: 'Photo: A. Walker', held: false, ...o,
  })
  it.each([
    ['stop', 'front'], ['stop', 'back'], ['destination', 'front'], ['destination', 'back'],
    ['treehopper', 'front'], ['treehopper', 'back'],
  ])('a %s card not held renders the same with it (%s)', (f, side) => {
    expect(html(OTHER(f, { openBack: true }), side)).toBe(html(OTHER(f), side))
  })
  it.each(['stop', 'destination', 'treehopper'])('a held %s card renders the same with it', f => {
    for (const side of ['front', 'back']) expect(html(OTHER(f, { held: true, openBack: true }), side)).toBe(html(OTHER(f, { held: true }), side))
  })
})

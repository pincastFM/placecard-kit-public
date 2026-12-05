// @vitest-environment jsdom
// 1.17.0, opt-in: a card's dates in a time zone. A card collected at 8:56 PM in New York is stored as the next day in
// UTC ('2026-12-05T01:56:00Z'); with tz 'America/New_York' it prints 4 Dec. A bare day and a time with no Z or offset
// never move, a zone Intl does not know leaves the date as given, and with no tz every date prints as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { TtFace, setTtHost } from '../../vue/index.js'
import { ttDayIn, ttTzOk, ttFmtDate, ttStampDate, ttStampDateLong, ttStamp } from '../../core/index.js'
import { ttFromAppSet, ttFromMeCards, ttFromRegistry, ttRegOptionsErrors, ttAppSetErrors, ttSetFromRegistry } from '../../registry/index.js'

window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
Element.prototype.getAnimations = function () { return [] }
Element.prototype.animate = function () { return { cancel() {}, finish() {}, onfinish: null, oncancel: null } }
beforeEach(() => { setTtHost({ head: vi.fn(), distUnit: null }) })
afterEach(() => { setTtHost({ head: null, distUnit: null }); document.body.innerHTML = '' })

const NY = 'America/New_York'
const LATE = '2026-12-05T01:56:00Z' // 8:56 PM EST on 4 Dec

// The helpers as they were before 1.17.0, to hold the unset output to them
const OLD = {
  fmt(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return m ? M[Number(m[2]) - 1] + ' ' + Number(m[3]) + ', ' + m[1] : '' },
}
const INPUTS = [
  '2026-12-04', LATE, '2026-12-04T20:56:00-05:00', '2026-12-05T01:56:00', '2026-12-05 01:56:00+00', '2026-13-05',
  '2026-02-30T10:00:00Z', 'x', '', null, undefined, 0, 20261204, new Date(Date.UTC(2026, 11, 5, 1, 56)),
]

describe('ttDayIn and ttTzOk', () => {
  it('a time with Z or an offset takes its day in the zone', () => {
    expect(ttDayIn(LATE, NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-05T01:56:00.123Z', NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-05T01:56Z', NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-05 01:56:00+00', NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-05T01:56:00+0000', NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-04T20:56:00-05:00', NY)).toBe('2026-12-04')
    expect(ttDayIn('2026-12-04T20:56:00-05:00', 'UTC')).toBe('2026-12-05')
    expect(ttDayIn('2026-12-04T23:30:00Z', 'Pacific/Auckland')).toBe('2026-12-05')
    expect(ttDayIn('2026-12-04T23:59:59.999z', 'UTC')).toBe('2026-12-04')
  })

  it('across the clock changes', () => {
    expect(ttDayIn('2026-03-08T04:30:00Z', NY)).toBe('2026-03-07') // 11:30 PM EST
    expect(ttDayIn('2026-03-08T07:30:00Z', NY)).toBe('2026-03-08') // 3:30 AM EDT
    expect(ttDayIn('2026-11-01T03:30:00Z', NY)).toBe('2026-10-31') // 11:30 PM EDT
    expect(ttDayIn('2026-11-01T04:30:00Z', NY)).toBe('2026-11-01') // 12:30 AM EDT
    expect(ttDayIn('2026-11-02T04:30:00Z', NY)).toBe('2026-11-01') // 11:30 PM EST
  })

  it('a bare day, a time with no Z or offset, no tz and a zone Intl does not know never move', () => {
    expect(ttDayIn('2026-12-04', 'Pacific/Kiritimati')).toBe('2026-12-04')
    expect(ttDayIn('2026-12-04', 'Pacific/Pago_Pago')).toBe('2026-12-04')
    expect(ttDayIn('2026-12-05T01:56:00', NY)).toBe('2026-12-05')
    expect(ttDayIn(LATE)).toBe('2026-12-05')
    expect(ttDayIn(LATE, null)).toBe('2026-12-05')
    expect(ttDayIn(LATE, '')).toBe('2026-12-05')
    expect(ttDayIn(LATE, 'Mars/Olympus_Mons')).toBe('2026-12-05')
    expect(ttDayIn(LATE, 5)).toBe('2026-12-05')
    expect(ttTzOk(NY)).toBe(true)
    expect(ttTzOk('UTC')).toBe(true)
    expect(ttTzOk('Mars/Olympus_Mons')).toBe(false)
    expect(ttTzOk('')).toBe(false)
    expect(ttTzOk(null)).toBe(false)
    expect(ttTzOk(5)).toBe(false)
  })

  it('a date that is not one stays as given: its date part, or empty', () => {
    expect(ttDayIn('2026-13-05T01:00:00Z', NY)).toBe('2026-13-05')
    expect(ttDayIn('2026-02-30T01:00:00Z', NY)).toBe('2026-02-30')
    expect(ttDayIn('2026-12-05T25:00:00Z', NY)).toBe('2026-12-05')
    expect(ttDayIn('2026-12-05T01:56:00+25:00', NY)).toBe('2026-12-05')
    expect(ttDayIn('2026-12-05T01:56:00Z trailing', NY)).toBe('2026-12-05')
    expect(ttDayIn('x', NY)).toBe('')
    expect(ttDayIn(null, NY)).toBe('')
    expect(ttStampDate('2026-13-05T01:00:00Z', NY)).toBe('')
    expect(ttFmtDate('2026-13-05T01:00:00Z', NY)).toBe(ttFmtDate('2026-13-05T01:00:00Z'))
  })
})

describe('the face helpers', () => {
  it('print the zone\'s day', () => {
    expect(ttFmtDate(LATE, NY)).toBe('Dec 4, 2026')
    expect(ttStampDate(LATE, NY)).toBe('4 DEC 26')
    expect(ttStampDateLong(LATE, NY)).toBe('4 DEC 2026')
    expect(ttStampDateLong('2026-01-01T03:00:00Z', NY)).toBe('31 DEC 2025')
  })

  it('unset: every input prints as before 1.17.0', () => {
    for (const v of INPUTS) {
      expect(ttFmtDate(v)).toBe(OLD.fmt(v))
      expect(ttFmtDate(v, null)).toBe(OLD.fmt(v))
    }
    expect(ttFmtDate(LATE)).toBe('Dec 5, 2026')
    expect(ttStampDate(LATE)).toBe('5 DEC 26')
    expect(ttStampDateLong(LATE)).toBe('5 DEC 2026')
  })

  it('ttStamp reads the card\'s tz', () => {
    const TH = (o = {}) => ({ id: 'th:oak', number: 404, collected: LATE, ...o })
    expect(ttStamp(TH())).toEqual({ n: 404, no: 'No. 404', date: '5 DEC 26' })
    expect(ttStamp(TH({ tz: NY }))).toEqual({ n: 404, no: 'No. 404', date: '4 DEC 26' })
    expect(ttStamp(TH({ tz: NY, collected: '2026-12-05' }))).toEqual({ n: 404, no: 'No. 404', date: '5 DEC 26' })
    expect(ttStamp(TH({ tz: NY, number: null, dateStamp: true }))).toEqual({ n: null, no: '', date: '4 DEC 26' })
  })
})

describe('TtFace', () => {
  const DATA = { apps: [{ id: 'studio', name: 'Studio', color: '#006638' }], sets: [{ id: 'new-york', app: 'studio', name: 'New York', short: 'NEW YORK', total: 2, kind: 'place' }], rarities: { place: ['Common'] } }
  const CARD = (o = {}) => ({
    id: 'pc:duffy', app: 'studio', set: 'new-york', kind: 'place', face: 'studio', title: 'Duffy Square', type: 'Place',
    back: 'A story.', stats: [], number: 1, of: 2, rarity: 'Common', held: true, collected: LATE, find: 37, place: 'Duffy Square', ...o,
  })
  const html = (card) => { const w = mount(TtFace, { props: { card, data: DATA, fonts: false } }); const s = w.html(); w.unmount(); return s }

  it('the Studio stamp and its label print the zone\'s day with tz, the stored day without', () => {
    const on = html(CARD({ tz: NY }))
    expect(on).toContain('4 DEC 2026')
    expect(on).toContain('Collected stamp, No. 37, 4 DEC 2026')
    expect(on).not.toContain('5 DEC 2026')
    const off = html(CARD())
    expect(off).toContain('5 DEC 2026')
    expect(off).not.toContain('4 DEC 2026')
    // tz is read, never printed: the card with tz on a bare day draws what the card without it draws
    expect(html(CARD({ tz: NY, collected: '2026-12-05' }))).toBe(html(CARD({ collected: '2026-12-05' })))
  })
})

describe('the registry', () => {
  const SET = () => ({ id: 'night-walk', app: 'bird-walk', name: 'Night walk', cards: [
    { key: 'owl', type: 'bird', title: 'Owl' }, { key: 'bat', type: 'bird', title: 'Bat' }, { key: 'moth', type: 'bird', title: 'Moth' },
    { key: 'fox', type: 'bird', title: 'Fox' },
  ] })
  const COLLECTS = () => ({ app: 'bird-walk', set: 'night-walk', cards: [
    { key: 'owl', collectedAt: LATE },
    { key: 'bat', collectedAt: new Date(Date.UTC(2026, 11, 5, 3, 0)) },
    { key: 'moth', collectedAt: Date.UTC(2026, 11, 5, 5, 30) }, // 12:30 AM EST on 5 Dec
    { key: 'fox', collectedAt: '2026-12-05' },
  ] })
  const days = out => out.cards.map(c => [c.ref.key, c.collected])

  it('ttFromAppSet: options.tz takes each collect\'s day there; a bare day stays', () => {
    expect(days(ttFromAppSet(SET(), COLLECTS()))).toEqual([['owl', '2026-12-05'], ['bat', '2026-12-05'], ['moth', '2026-12-05'], ['fox', '2026-12-05']])
    expect(days(ttFromAppSet(SET(), COLLECTS(), { tz: NY }))).toEqual([['owl', '2026-12-04'], ['bat', '2026-12-04'], ['moth', '2026-12-05'], ['fox', '2026-12-05']])
    expect(ttFromAppSet(SET(), COLLECTS(), { tz: null })).toEqual(ttFromAppSet(SET(), COLLECTS()))
  })

  it('ttFromRegistry and ttFromMeCards: a tile\'s sort_at, and a holding\'s collected, in the zone', () => {
    const TILE = { kind: 'card', app: 'bird-walk', set: 'night-walk', key: 'owl', id: 'u1', title: 'Owl', mine: true, sort_at: LATE }
    const set = ttSetFromRegistry({ app_id: 'bird-walk', id: 'night-walk', name: 'Night walk' })
    expect(ttFromRegistry(TILE, { set }).collected).toBe('2026-12-05')
    expect(ttFromRegistry(TILE, { set, tz: NY }).collected).toBe('2026-12-04')
    expect(ttFromMeCards({ tiles: [TILE] }, { tz: NY }).cards[0].collected).toBe('2026-12-04')
    expect(ttFromMeCards({ tiles: [TILE] }).cards[0].collected).toBe('2026-12-05')
    const ROW = { app_id: 'bird-walk', set_id: 'night-walk', card_key: 'owl', card_type: 'bird', title: 'Owl', data: {}, status: 'active' }
    expect(ttFromRegistry(ROW, { set, holding: { collected: LATE }, tz: NY }).collected).toBe('2026-12-04')
    expect(ttFromRegistry(ROW, { set, holding: { collected: new Date(LATE) }, tz: NY }).collected).toBe('2026-12-04')
    expect(ttFromRegistry(ROW, { set, holding: { collected: new Date(LATE) } }).collected).toBe('2026-12-05')
  })

  it('a zone Intl does not know is refused, as any bad option', () => {
    expect(ttRegOptionsErrors({ tz: NY })).toEqual([])
    expect(ttRegOptionsErrors({ tz: null })).toEqual([])
    const bad = "options.tz: an IANA time zone this runtime knows, such as 'America/New_York'"
    expect(ttRegOptionsErrors({ tz: 'Mars/Olympus_Mons' })).toEqual([bad])
    expect(ttRegOptionsErrors({ tz: '' })).toEqual([bad])
    expect(ttRegOptionsErrors({ tz: -5 })).toEqual([bad])
    expect(ttAppSetErrors(SET(), COLLECTS(), { tz: 'Mars/Olympus_Mons' })).toEqual([bad])
    expect(() => ttFromAppSet(SET(), COLLECTS(), { tz: 'Mars/Olympus_Mons' })).toThrow(TypeError)
  })
})

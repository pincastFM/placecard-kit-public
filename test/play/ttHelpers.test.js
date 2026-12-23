// Pure helper rules moved from ttFeed.js (milestone, progress goal, updates mark, and feed groups).
import { describe, it, expect } from 'vitest'
import {
  TT_FEED_LABELS, ttFeedWords, ttFill, ttNumberWord,
  goalState, goalSegments, goalValue, goalNote, goalEntrants, progressGoals, sealGeometry,
  milestoneDue, milestoneReceipt, fanLayout, scallopPath,
  updatesMark, updatesCount, updatesAria, updatesCards, feedIsFresh, feedGroups,
} from '../../play/index.js'

const w = ttFeedWords()
const g = (key, have, of, pending) => ({ key, have, of, pending })

describe('milestone rules', () => {
  it('is due only when one step finishes a goal', () => {
    expect(milestoneDue([g('posts', 2, 3)], [g('posts', 3, 3)])).toEqual(['posts'])
    expect(milestoneDue([g('cards', 11, 12), g('posts', 1, 3)], [g('cards', 12, 12), g('posts', 1, 3)])).toEqual(['cards'])
    expect(milestoneDue([g('cards', 0, 12)], [g('cards', 12, 12)])).toEqual([])
    expect(milestoneDue([g('cards', 2, 3)], [g('cards', 3, 12)])).toEqual([])
    expect(milestoneDue([g('posts', 3, 3)], [g('posts', 3, 3)])).toEqual([])
    expect(milestoneDue([], [g('posts', 3, 3)])).toEqual([])
  })
  it('writes the receipt honestly: posts wait for approval, a full set is entered', () => {
    const p = milestoneReceipt('posts', g('posts', 3, 3, 1), w)
    expect(p.head).toBe('Three posts')
    expect(p.rows.map((r) => [r.k, r.v])).toEqual([['Drawing', 'Posts'], ['Entry', 'Pending approval']])
    expect(milestoneReceipt('posts', g('posts', 3, 3, 0), w).rows[1].v).toBe('Entered')
    const own = milestoneReceipt('posts', g('posts', 3, 3, 0), ttFeedWords({ prize: 'A boat ride' }))
    expect(own.rows.map((r) => r.v)).toEqual(['Posts', 'A boat ride', 'Entered'])
    const c = milestoneReceipt('cards', g('cards', 12, 12), w, 'A night at the inn')
    expect(c).toMatchObject({ head: 'Set complete', num: '12', seal: 'Set seal' })
    expect(c.rows.map((r) => r.v)).toEqual(['Cards', 'A night at the inn', 'Entered'])
    expect(milestoneReceipt('cards', g('cards', 3, 3), w).num).toBe('3')
  })
  it('names counts in words up to twelve', () => {
    expect(ttNumberWord(3)).toBe('Three')
    expect(ttNumberWord(12)).toBe('Twelve')
    expect(ttNumberWord(13)).toBe('13')
  })
  it('spreads the fan by count', () => {
    const twelve = fanLayout(12, false).angles
    expect(twelve).toHaveLength(12)
    expect(twelve[0]).toBeCloseTo(-21)
    expect(twelve[11]).toBeCloseTo(21)
    expect(fanLayout(3, false).angles).toEqual([-9, 0, 9])
    const wings = fanLayout(12, true).angles
    expect(wings.slice(0, 6).map((a) => +a.toFixed(1))).toEqual([-60, -53.2, -46.4, -39.6, -32.8, -26])
    expect(wings.slice(6).map((a) => +a.toFixed(1))).toEqual([26, 32.8, 39.6, 46.4, 53.2, 60])
    expect(fanLayout(3, true).angles.map((a) => +a.toFixed(1))).toEqual([-32.8, -26, 26])
    expect(fanLayout(0, false).angles).toEqual([])
  })
  it('draws a closed scalloped edge', () => {
    const d = scallopPath(50, 50, 45.5, 24, 3)
    expect(d.startsWith('M')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
  })
})

describe('goal rules', () => {
  it('clamps counts and reads done, entered and near', () => {
    expect(goalState({ have: 15, of: 12 })).toMatchObject({ have: 12, left: 0, done: true, entered: true })
    expect(goalState({ have: -2, of: 12 })).toMatchObject({ have: 0, near: false })
    expect(goalState({ have: 9, of: 12 }).near).toBe(true)
    expect(goalState({ have: 8, of: 12 }).near).toBe(false)
    expect(goalState({ have: 2, of: 3 }).near).toBe(true)
    expect(goalState({ have: 3, of: 3, pending: 1 })).toMatchObject({ done: true, entered: false, approved: 2 })
  })
  it('draws pending segments as the newest filled ones, and the last one left as next', () => {
    expect(goalSegments(goalState({ have: 2, of: 3, pending: 1 }))).toEqual(['got', 'pending', 'next'])
    expect(goalSegments(goalState({ have: 1, of: 3 }))).toEqual(['got', 'empty', 'empty'])
  })
  it('writes the value and the note', () => {
    expect(goalValue(goalState({ have: 7, of: 12 }), w)).toBe('7/12')
    expect(goalValue(goalState({ have: 2, of: 3 }), w)).toBe('1 to go')
    expect(goalValue(goalState({ have: 12, of: 12 }), w)).toBe('Entered')
    expect(goalValue(goalState({ have: 3, of: 3, pending: 2 }), w)).toBe('3/3')
    expect(goalNote(goalState({ have: 3, of: 3, pending: 2 }), w)).toEqual({ kind: 'pending', text: '2 pending' })
    expect(goalNote(goalState({ have: 0, of: 3, where: 'At any stop' }), w)).toEqual({ kind: 'where', text: 'At any stop' })
  })
  it('prints an entrant count from 10 up only', () => {
    expect(goalEntrants(goalState({ of: 3, entrants: 9 }), w)).toBe('')
    expect(goalEntrants(goalState({ of: 3, entrants: 64 }), w)).toBe('64 entered')
  })
  it('maps the server progress, posts on send', () => {
    const [c, p] = progressGoals({ cards: { have: 5, of: 12 }, posts: { sent: 4, approved: 2 } }, w)
    expect(c).toMatchObject({ key: 'cards', have: 5, of: 12, prize: '' })
    expect(p).toMatchObject({ key: 'posts', have: 3, pending: 1, of: 3, where: 'At any stop' })
  })
  it('fills holes and keeps a missing one visible', () => {
    expect(ttFill('{n} to go', { n: 2 })).toBe('2 to go')
    expect(ttFill('{n} to go', {})).toBe('{n} to go')
    expect(ttFeedWords({ cards: 'Karten' }).cards).toBe('Karten')
    expect(TT_FEED_LABELS.prize).toBe('')
  })
  it('nests the rings inside the seal', () => {
    const geom = sealGeometry(40, [12, 3])
    expect(geom.rings).toHaveLength(2)
    expect(geom.rings[0].arcs).toHaveLength(12)
    expect(geom.rings[1].arcs).toHaveLength(3)
    expect(geom.rings[1].r).toBeLessThan(geom.rings[0].r)
    expect(geom.center).toBeGreaterThan(0)
    expect(geom.center).toBeLessThan(geom.rings[1].r)
  })
})

describe('updates rules', () => {
  it('reads posts and You, and whether anything shows', () => {
    expect(updatesMark(null)).toMatchObject({ posts: 0, you: false, any: false })
    expect(updatesMark({ posts: 3 })).toMatchObject({ posts: 3, you: false, any: true })
    expect(updatesMark({ posts: 0, you: { replies: 1 } })).toMatchObject({ you: true, any: true })
    expect(updatesMark({ posts: -4, you: { reactions: 'x', approved: 1.7 } })).toMatchObject({ posts: 0, reactions: 0, approved: 1, any: true })
  })
  it('prints real numbers to 99, then 99+', () => {
    expect(updatesCount(7, w)).toBe('7')
    expect(updatesCount(99, w)).toBe('99')
    expect(updatesCount(100, w)).toBe('99+')
  })
  it('writes the screen reader line', () => {
    expect(updatesAria({ posts: 0 }, w)).toBe('')
    expect(updatesAria({ posts: 1 }, w)).toBe('1 new post. Open posts')
    expect(updatesAria({ posts: 3, you: { replies: 2, reactions: 1, approved: 1 } }, w))
      .toBe('3 new posts, 2 replies to you, 1 stamp on yours, Your post approved. Open posts')
  })
  it('counts the cards with news', () => {
    expect(updatesCards({ 1: { posts: 2 }, 2: { posts: 0, you: {} }, 3: { posts: 0, you: { approved: 1 } } })).toBe(2)
    expect(updatesCards(null)).toBe(0)
  })
})

describe('TtFeed groups', () => {
  const since = '2026-11-24T12:00:00.000Z'
  const a = { id: 1, status: 'published', approvedAt: '2026-11-24T13:00:00.000Z' }
  const b = { id: 2, status: 'published', approvedAt: '2026-11-24T11:00:00.000Z' }
  const mine = { id: 3, mine: true, status: 'published', approvedAt: '2026-11-24T13:30:00.000Z' }
  const local = { id: 'local-1', local: true, mine: true, status: 'pending', approvedAt: null }
  it('reads fresh as someone else\'s published post approved after since', () => {
    expect(feedIsFresh(a, since)).toBe(true)
    expect(feedIsFresh(b, since)).toBe(false)
    expect(feedIsFresh(mine, since)).toBe(false)
    expect(feedIsFresh({ ...a, status: 'pending' }, since)).toBe(false)
    expect(feedIsFresh(a, null)).toBe(false)
  })
  it('splits New and Earlier, the viewer\'s just-sent posts first', () => {
    const grps = feedGroups([local, mine, a, b], since)
    expect(grps.map((x) => x.key)).toEqual(['fresh', 'earlier'])
    expect(grps[0].items.map((x) => x.id)).toEqual(['local-1', 1])
    expect(grps[1].items.map((x) => x.id)).toEqual([3, 2])
  })
  it('keeps one unlabelled group with nothing fresh or no since', () => {
    expect(feedGroups([a, b], null)).toEqual([{ key: 'all', label: null, items: [a, b] }])
    expect(feedGroups([b], since)[0].label).toBe(null)
  })
})

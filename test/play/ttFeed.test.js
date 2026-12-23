// @vitest-environment jsdom
// TtFeed, TtFeedHead, TtComposer and TtReaction, and their rules (kit plan stage 1; stage1-ol-plan.md "Settled"
// sections 2 and 3; Tree Log section 7: three viewer states, held posts with no fakes, counts from recorded holders).
import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import TtFeed from '../../vue/TtFeed.vue'
import TtReaction from '../../vue/TtReaction.vue'
import {
  ttFeedWords, feedViewer, feedDistanceM, feedStateAt, feedBody, feedCount, feedWho, feedInitial, feedWhen, feedMark,
  feedCanPost, feedCanReact, feedCanReply, feedCanReport, feedLocal, feedMerge, feedReactSet, feedReactFlip,
} from '../../play/index.js'

const w = ttFeedWords()
const T0 = Date.parse('2026-12-04T15:00:00Z')
const post = (id, o = {}) => ({
  id, mine: false, status: 'published', sample: false, name: 'Ana', text: 'The parlor ceiling', transcript: null,
  photoUrl: null, audioSrc: null, createdAt: '2026-12-04T14:50:00Z', approvedAt: '2026-12-04T14:55:00Z',
  reactions: { count: 0, own: false }, replies: [], ...o,
})
const FILSON = { lat: 38.2366, lng: -85.7566 }

describe('feed rules', () => {
  it('reads the viewer state, and an unknown one as earn', () => {
    expect(['post', 'away', 'earn', 'x', undefined].map(feedViewer)).toEqual(['post', 'away', 'earn', 'earn', 'earn'])
  })
  it('works out post or away from the live fix, and never lifts earn', () => {
    const near = { lat: 38.2370, lng: -85.7566 } // about 45 m
    const far = { lat: 38.2420, lng: -85.7566 } // about 600 m
    expect(Math.round(feedDistanceM(FILSON, near))).toBeGreaterThan(40)
    expect(feedStateAt('away', near, FILSON)).toBe('post')
    expect(feedStateAt('post', far, FILSON)).toBe('away')
    expect(feedStateAt('earn', near, FILSON)).toBe('earn')
    expect(feedStateAt('away', null, FILSON)).toBe('away') // no fix: the server's word stands
    expect(Number.isNaN(feedDistanceM(null, FILSON))).toBe(true)
  })
  it('draws the body from the state and the list', () => {
    expect(feedBody({ state: 'earn', items: [post(1)] })).toBe('locked')
    expect(feedBody({ state: 'post', loading: true, items: [] })).toBe('loading')
    // a read in flight never draws the locked line: the first read can race the card's collect (Seth, 2026-12-03)
    expect(feedBody({ state: 'earn', loading: true, items: [] })).toBe('loading')
    expect(feedBody({ state: 'earn', failed: true, items: [] })).toBe('failed') // a failed first read offers Retry
    expect(feedBody({ state: 'away', failed: true, items: [] })).toBe('failed')
    expect(feedBody({ state: 'away', failed: true, items: [post(1)] })).toBe('list') // a failed refresh keeps what it had
    expect(feedBody({ state: 'post', items: [] })).toBe('empty')
  })
  it('counts recorded holders and published posts only, and prints nothing for the viewer alone', () => {
    const items = [post(1), post(2, { mine: true, status: 'pending' }), post(3, { sample: true })]
    expect(feedCount({ holders: 14, items, state: 'post' }, w)).toBe('Collected by 14 · 1 post')
    expect(feedCount({ holders: 14, items: [post(1), post(2)], state: 'away' }, w)).toBe('Collected by 14 · 2 posts')
    expect(feedCount({ holders: 1, items, state: 'post' }, w)).toBe('')
    expect(feedCount({ holders: 1, items: [], state: 'earn' }, w)).toBe('Collected by 1')
    expect(feedCount({ holders: 0, items: [], state: 'earn' }, w)).toBe('')
  })
  it('names the poster: You, a name, else Guest', () => {
    expect(feedWho(post(1, { mine: true }), w)).toBe('You')
    expect(feedWho(post(1, { name: '  ' }), w)).toBe('Guest')
    expect(feedInitial('ana')).toBe('A')
    expect(feedInitial('')).toBe('')
  })
  it('tells time as now, minutes, hours, then the date', () => {
    expect(feedWhen('2026-12-04T14:59:30Z', T0, w)).toBe('now')
    expect(feedWhen('2026-12-04T14:48:00Z', T0, w)).toBe('12 min')
    expect(feedWhen('2026-12-04T12:00:00Z', T0, w)).toBe('3 h')
    expect(feedWhen('2026-12-02T12:00:00Z', T0, w)).toBe('Dec 2')
    expect(feedWhen('nope', T0, w)).toBe('')
  })
  it('marks only the viewer\'s own unpublished items', () => {
    expect(feedMark(post(1, { mine: true, status: 'pending' }))).toBe('pending')
    expect(feedMark(post(1, { mine: true, status: 'declined' }))).toBe('declined')
    expect(feedMark(post(1, { mine: true, status: 'demo' }))).toBe('demo')
    expect(feedMark(post(1, { mine: true }))).toBe(null)
    expect(feedMark(post(1, { status: 'pending' }))).toBe(null)
  })
  it('reacts from anywhere a holder reads, replies at the place only (H632)', () => {
    expect(feedCanReact(post(1), 'away')).toBe(true)
    expect(feedCanReact(post(1), 'earn')).toBe(false)
    expect(feedCanReact(post(1, { mine: true }), 'post')).toBe(false)
    expect(feedCanReact(post(1, { status: 'pending', mine: true }), 'post')).toBe(false)
    expect(feedCanReply(post(1), 'post')).toBe(true)
    expect(feedCanReply(post(1), 'away')).toBe(false)
    expect(feedCanReport(post(1), 'away', true)).toBe(true)
    expect(feedCanReport(post(1), 'away', false)).toBe(false)
    expect(feedCanReport(post(1, { sample: true }), 'away', true)).toBe(false)
  })
  it('lays the viewer\'s own posts on top until a read carries them', () => {
    const a = feedLocal({ text: 'Mine', name: 'Jo' }, { serverId: 77, nowMs: T0 })
    const b = feedLocal({ photo: 'data:image/jpeg;base64,x' }, { demo: true })
    expect(a).toMatchObject({ mine: true, status: 'pending', text: 'Mine', name: 'Jo', local: true })
    expect(b.status).toBe('demo')
    const items = [post(1)]
    const merged = feedMerge(items, { posts: [a, b], replies: {} })
    expect(merged.map((x) => x.id)).toEqual([b.id, a.id, 1]) // newest local first
    const later = feedMerge([post(77, { mine: true, status: 'pending' }), post(1)], { posts: [a], replies: {} })
    expect(later.map((x) => x.id)).toEqual([77, 1])
    const r = feedLocal({ text: 'Same here' }, { serverId: 80 })
    const withReply = feedMerge([post(1, { replies: [post(5)] })], { posts: [], replies: { 1: [r] } })
    expect(withReply[0].replies.map((x) => x.id)).toEqual([5, r.id])
    const replied = feedMerge([post(1, { replies: [post(5), post(80, { mine: true, status: 'pending' })] })], { posts: [], replies: { 1: [r] } })
    expect(replied[0].replies.map((x) => x.id)).toEqual([5, 80])
  })
  it('sets and flips a reaction', () => {
    expect(feedReactSet([post(1), post(2)], { id: 2, on: true, count: 4 })[1].reactions).toEqual({ count: 4, own: true })
    expect(feedReactFlip({ count: 2, own: false })).toEqual({ count: 3, own: true })
    expect(feedReactFlip({ count: 0, own: true })).toEqual({ count: 0, own: false })
  })
})

enableAutoUnmount(afterEach)
afterEach(() => { document.body.innerHTML = '' })
// A pointer's click carries detail 1; detail 0 is a keyboard press, which moves focus into the composer.
const press = async (el, detail = 1) => { el.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })); await flushPromises() }
const mk = (props) => mount(TtFeed, { props: { title: 'The Filson Historical Society', ...props }, attachTo: document.body })

describe('TtFeed', () => {
  it('at the place: Post, the count line, the list with Reply and the stamp', () => {
    const wr = mk({ viewer: { state: 'post' }, holders: 14, items: [post(1, { reactions: { count: 2, own: false } })] })
    expect(wr.find('.tt-fd-title').text()).toBe('Posts')
    expect(wr.find('.tt-fd-post').text()).toBe('Post')
    expect(wr.find('.tt-fd-count').text()).toBe('Collected by 14 · 1 post')
    expect(wr.findAll('.tt-fd-item')).toHaveLength(1)
    expect(wr.find('.tt-fd-q').text()).toContain('Reply')
    expect(wr.find('.tt-react').attributes('aria-pressed')).toBe('false')
    expect(wr.find('.tt-react-n').text()).toBe('2')
    wr.unmount()
  })
  it('since: New over the posts approved after it, Earlier over the rest; one unlabelled list with nothing new', () => {
    const at = (h) => `2026-11-24T${String(h).padStart(2, '0')}:00:00.000Z`
    const items = [post(3, { approvedAt: at(12) }), post(2, { approvedAt: at(9) }), post(1, { approvedAt: at(8) })]
    const wr = mk({ viewer: { state: 'away' }, holders: 3, items, since: at(10) })
    expect(wr.findAll('.tt-fd-grp').map((e) => e.text())).toEqual(['New', 'Earlier'])
    expect(wr.findAll('.tt-fd-item.is-fresh')).toHaveLength(1)
    expect(wr.findAll('.tt-fd-list > li').map((e) => (e.classes('tt-fd-grp') ? e.text() : e.classes('is-fresh') ? 'fresh' : 'item')))
      .toEqual(['New', 'fresh', 'Earlier', 'item', 'item'])
    wr.unmount()
    const none = mk({ viewer: { state: 'away' }, holders: 3, items, since: at(13) })
    expect(none.find('.tt-fd-grp').exists()).toBe(false)
    expect(none.findAll('.tt-fd-item')).toHaveLength(3)
    none.unmount()
  })
  it('away: the lock and the place label, no Post, no Reply, the stamp still works', () => {
    const wr = mk({ viewer: { state: 'away' }, holders: 3, items: [post(1)] })
    expect(wr.find('.tt-fd-post').exists()).toBe(false)
    expect(wr.find('.tt-fd-where').text()).toBe('At the stop')
    expect(wr.text()).not.toContain('Reply')
    expect(wr.find('.tt-react').exists()).toBe(true)
    wr.unmount()
  })
  it('earn: how to earn the card, a real holder count, no list', () => {
    const wr = mk({ viewer: { state: 'earn', place: 'No. 05' }, holders: 41, items: [] })
    expect(wr.find('.tt-fd-where').text()).toBe('Collect at No. 05')
    expect(wr.find('.tt-fd-count').text()).toBe('Collected by 41')
    expect(wr.find('.tt-fd-label').text()).toBe('Holders only')
    expect(wr.find('.tt-fd-list').exists()).toBe(false)
    wr.unmount()
  })
  it('empty is one label and one action; a failed read offers Retry', async () => {
    const e = mk({ viewer: { state: 'post' }, holders: 1, items: [] })
    expect(e.find('.tt-fd-label').text()).toBe('No posts yet')
    expect(e.find('.tt-fd-count').exists()).toBe(false)
    e.unmount()
    const f = mk({ viewer: { state: 'away' }, failed: true })
    expect(f.find('.tt-fd-label').text()).toContain("Didn't load")
    await f.find('.tt-fd-label .tt-fd-link').trigger('click')
    expect(f.emitted('retry')).toHaveLength(1)
    f.unmount()
  })
  it('shows the viewer\'s own post marked Pending, and nests replies', () => {
    const wr = mk({ viewer: { state: 'away' }, holders: 5, items: [
      post(9, { mine: true, status: 'pending', name: 'Jo' }),
      post(1, { replies: [post(4, { name: 'Lee', text: 'Same' })] }),
    ] })
    const items = wr.findAll('.tt-fd-item')
    expect(items[0].find('.tt-fd-who').text()).toBe('You')
    expect(items[0].find('.tt-mod-chip').text()).toBe('Pending')
    expect(items[0].find('.tt-react').exists()).toBe(false)
    expect(items[1].findAll('.tt-fd-reply')).toHaveLength(1)
    expect(items[1].find('.tt-fd-reply .tt-fd-who').text()).toBe('Lee')
    wr.unmount()
  })
  it('posts through the host, then shows the post at once as Pending', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args]); return { id: 501, pending: true } }
    const wr = mk({ viewer: { state: 'post' }, holders: 2, items: [], request })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    expect(sheet).not.toBeNull()
    expect(document.activeElement && document.activeElement.classList.contains('tt-cmp-ta')).toBe(false) // no focus taken
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Look up at the plaster'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(calls).toEqual([['post', { text: 'Look up at the plaster', photo: null, voice: null, name: null }]])
    expect(wr.emitted('posted')[0][0]).toMatchObject({ kind: 'post' })
    const first = wr.find('.tt-fd-item')
    expect(first.find('.tt-fd-text').text()).toBe('Look up at the plaster')
    expect(first.find('.tt-mod-chip').text()).toBe('Pending')
    expect(document.body.querySelector('.tt-cmp')).toBeNull()
    await wr.setProps({ items: [post(501, { mine: true, status: 'pending', text: 'Look up at the plaster' })] })
    expect(wr.findAll('.tt-fd-item')).toHaveLength(1) // the read replaced the local one
    wr.unmount()
  })
  it('moves focus into the composer when Post is pressed from the keyboard', async () => {
    const wr = mk({ viewer: { state: 'post' }, items: [] })
    await press(wr.find('.tt-fd-post'), 0)
    await flushPromises()
    expect(document.activeElement && document.activeElement.classList.contains('tt-cmp-ta')).toBe(true)
  })
  it('keeps the draft and shows the refusal when a post is refused', async () => {
    const request = async () => { const e = new Error('x'); e.statusCode = 403; throw e }
    const wr = mk({ viewer: { state: 'post' }, items: [], request, refusal: () => 'Not at the stop yet' })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Hello'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(sheet.querySelector('.tt-cmp-err').textContent).toBe('Not at the stop yet')
    expect(sheet.querySelector('.tt-cmp-ta').value).toBe('Hello')
    expect(wr.findAll('.tt-fd-item')).toHaveLength(0)
    wr.unmount()
  })
  it('a demo walk never calls the host and marks its post Demo', async () => {
    let called = false
    const wr = mk({ viewer: { state: 'post' }, items: [], demo: true, request: async () => { called = true } })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Demo post'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(called).toBe(false)
    expect(wr.find('.tt-fd-item .tt-fd-tag').text()).toBe('Demo')
    wr.unmount()
  })
  it('replies through the host with the parent id and nests the reply', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args.parentId]); return { id: 600 } }
    const wr = mk({ viewer: { state: 'post' }, items: [post(1)], request })
    await press(wr.find('.tt-fd-q .tt-fd-link'))
    const sheet = document.body.querySelector('.tt-cmp')
    expect(sheet.querySelector('.tt-cmp-title').textContent).toBe('Reply to Ana')
    expect(sheet.querySelector('.tt-cmp-file')).toBeNull() // a reply takes no photo
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Thanks'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(calls).toEqual([['reply', 1]])
    expect(wr.find('.tt-fd-reply .tt-fd-who').text()).toBe('You')
    wr.unmount()
  })
  it('a stamp shows at once, takes the answer, and goes back on a failure', async () => {
    let fail = false
    const request = async (op, args) => { if (fail) throw new Error('x'); return { id: args.id, on: true, count: 5 } }
    const wr = mk({ viewer: { state: 'away' }, items: [post(1, { reactions: { count: 2, own: false } })], request })
    await wr.find('.tt-react').trigger('click')
    await flushPromises()
    expect(wr.find('.tt-react').attributes('aria-pressed')).toBe('true')
    expect(wr.find('.tt-react-n').text()).toBe('5')
    fail = true
    await wr.find('.tt-react').trigger('click')
    await flushPromises()
    expect(wr.find('.tt-react').attributes('aria-pressed')).toBe('true')
    expect(wr.find('.tt-react-n').text()).toBe('5')
    wr.unmount()
  })
  it('draws Report only when the host can send one', () => {
    const a = mk({ viewer: { state: 'away' }, items: [post(1)] })
    expect(a.find('.tt-mod-report').exists()).toBe(false)
    a.unmount()
    const b = mk({ viewer: { state: 'away' }, items: [post(1)], canReport: true, request: async () => ({}) })
    expect(b.find('.tt-mod-report').exists()).toBe(true)
    b.unmount()
  })
  it('puts Report on replies too, and draws the viewer\'s own report as sent', () => {
    const items = [post(1, { reported: true, replies: [post(2, { name: 'Bo' }), post(3, { mine: true })] })]
    const wr = mk({ viewer: { state: 'away' }, items, canReport: true, request: async () => ({}) })
    const top = wr.find('.tt-fd-item > .tt-fd-row .tt-mod-report')
    expect(top.find('.tt-mod-state').exists()).toBe(true)
    const rr = wr.findAll('.tt-fd-reply')
    expect(rr[0].find('.tt-mod-report').exists()).toBe(true)
    expect(rr[0].find('.tt-mod-state').exists()).toBe(false)
    expect(rr[1].find('.tt-mod-report').exists()).toBe(false)
    wr.unmount()
  })
})

describe('TtReaction', () => {
  it('is one toggle: outline at rest, filled when on, the count beside it', async () => {
    const wr = mount(TtReaction, { props: { on: false, count: 0 } })
    expect(wr.find('.tt-react-n').exists()).toBe(false)
    expect(wr.attributes('aria-label')).toBe('Stamp')
    await wr.setProps({ on: true, count: 1 })
    expect(wr.find('.tt-react-fill').exists()).toBe(true)
    expect(wr.attributes('aria-label')).toBe('Stamp 1')
    await wr.trigger('click')
    expect(wr.emitted('toggle')).toHaveLength(1)
  })
})

// The editor (his request 12-01; SHARED-RULES.md rules 2 to 6 and 9): reads the list whatever they hold, replies to
// any published post from anywhere, and every editor's reply carries EDITOR before the name typed (or EDITOR alone).
describe('the editor', () => {
  it('reads the list whatever they hold, and replies to a published post from anywhere', () => {
    expect(feedBody({ state: 'earn', editor: true, items: [post(1)] })).toBe('list')
    expect(feedBody({ state: 'earn', editor: true, items: [] })).toBe('empty')
    expect(feedBody({ state: 'earn', editor: false, items: [post(1)] })).toBe('locked')
    for (const s of ['post', 'away', 'earn']) expect(feedCanReply(post(1), s, true)).toBe(true)
    expect(feedCanReply(post(1, { status: 'pending', mine: true }), 'earn', true)).toBe(false)
    expect(feedCanReply({ ...feedLocal({ text: 'x' }), status: 'published' }, 'post', true)).toBe(false)
    expect(feedCanReply(post(1), 'away', false)).toBe(false)
    // reacting and reporting stay the player's
    expect(feedCanReact(post(1), 'earn')).toBe(false)
    expect(feedCanReport(post(1), 'earn', true)).toBe(false)
  })
  it('names an editor\'s reply by the name typed, the editor\'s own too, and nothing when none was typed', () => {
    expect(feedWho(post(1, { editor: true, name: 'Jo' }), w)).toBe('Jo')
    expect(feedWho(post(1, { editor: true, mine: true, name: 'Jo' }), w)).toBe('Jo')
    expect(feedWho(post(1, { editor: true, name: '  ' }), w)).toBe('')
    expect(feedWho(post(1, { editor: true, name: null, mine: true }), w)).toBe('')
    expect(w.editor).toBe('EDITOR')
  })
  it('shows an editor\'s reply at once as published, never Pending; a demo walk stays Demo', () => {
    const a = feedLocal({ text: 'The ceiling is 1891', name: 'Jo' }, { editor: true, serverId: 90, nowMs: T0 })
    expect(a).toMatchObject({ status: 'published', editor: true, mine: true, local: true, name: 'Jo', approvedAt: a.createdAt })
    expect(feedMark(a)).toBe(null)
    const d = feedLocal({ text: 'x' }, { editor: true, demo: true })
    expect(d).toMatchObject({ status: 'demo', editor: false })
    expect(feedLocal({ text: 'x' }).editor).toBe(false)
  })
  it('on a card they do not hold: the list, Post (H1078 A), Reply on each post and no stamp', () => {
    const wr = mk({ viewer: { state: 'earn', editor: true, place: 'No. 05' }, holders: 6, items: [post(1, { reactions: { count: 2, own: false } }), post(2)] })
    expect(wr.findAll('.tt-fd-item')).toHaveLength(2)
    expect(wr.find('.tt-fd-post').text()).toBe('Post')
    expect(wr.find('.tt-fd-where').exists()).toBe(false)
    expect(wr.findAllComponents(TtReaction)).toHaveLength(0)
    expect(wr.findAll('.tt-fd-link').map((b) => b.text())).toEqual(['Reply', 'Reply'])
    expect(wr.find('.tt-fd-q .tt-mod-report').exists()).toBe(false)
  })
  it('a player sees no Reply away from the place, and the EDITOR tag first on an editor\'s reply', () => {
    const wr = mk({ viewer: { state: 'away' }, holders: 3, items: [post(1, { replies: [
      post(5, { editor: true, name: 'Jo' }),
      post(6, { editor: true, name: null }),
      post(7, { name: 'Ben' }),
    ] })] })
    expect(wr.findAll('.tt-fd-link').filter((b) => b.text() === 'Reply')).toHaveLength(0)
    const rs = wr.findAll('.tt-fd-reply')
    const first = rs[0].find('.tt-fd-ph').element.children
    expect(first[0].className).toBe('tt-fd-editor')
    expect(first[0].textContent).toBe('EDITOR')
    expect(first[1].textContent).toBe('Jo')
    expect(first[2].tagName).toBe('TIME')
    expect(rs[1].find('.tt-fd-editor').text()).toBe('EDITOR')
    expect(rs[1].find('.tt-fd-who').exists()).toBe(false) // EDITOR alone
    expect(rs[2].find('.tt-fd-editor').exists()).toBe(false)
    expect(rs[2].find('.tt-fd-who').text()).toBe('Ben')
  })
  it('replies through the host from anywhere and shows the reply at once, published, with EDITOR', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args]); return { id: 610, pending: false, editor: true } }
    const wr = mk({ viewer: { state: 'earn', editor: true }, holders: 4, items: [post(1)], request })
    await press(wr.find('.tt-fd-link'))
    const sheet = document.body.querySelector('.tt-cmp')
    expect(sheet).not.toBeNull()
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'The plaster is original'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(calls[0][0]).toBe('reply')
    expect(calls[0][1]).toMatchObject({ parentId: 1, text: 'The plaster is original' })
    expect(wr.emitted('posted')[0][0]).toMatchObject({ kind: 'reply' })
    const r = wr.find('.tt-fd-reply')
    expect(r.find('.tt-fd-editor').text()).toBe('EDITOR')
    expect(r.find('.tt-fd-who').exists()).toBe(false) // no name typed: EDITOR alone
    expect(r.find('.tt-mod-chip').exists()).toBe(false) // never Pending
    expect(r.find('.tt-fd-text').text()).toBe('The plaster is original')
    await wr.setProps({ items: [post(1, { replies: [post(610, { mine: true, editor: true, name: null, text: 'The plaster is original' })] })] })
    expect(wr.findAll('.tt-fd-reply')).toHaveLength(1) // the read replaced the local one
  })
  it('Post: a player at the place on a held card; an editor anywhere, whatever they hold (H1078 A)', () => {
    expect(feedCanPost('post')).toBe(true)
    for (const s of ['away', 'earn', undefined, 'x']) expect(feedCanPost(s)).toBe(false)
    for (const s of ['post', 'away', 'earn', undefined]) expect(feedCanPost(s, true)).toBe(true)
    expect(mk({ viewer: { state: 'away', editor: true }, items: [post(1)] }).find('.tt-fd-post').exists()).toBe(true)
    expect(mk({ viewer: { state: 'away' }, items: [post(1)] }).find('.tt-fd-post').exists()).toBe(false)
    expect(mk({ viewer: { state: 'earn' }, items: [post(1)] }).find('.tt-fd-post').exists()).toBe(false)
  })
  it('posts through the host from anywhere and shows the post at once, published, EDITOR first; posted says editor', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args]); return { id: 620, pending: false, editor: true } }
    const wr = mk({ viewer: { state: 'earn', editor: true }, holders: 4, items: [post(1)], request })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'The turret was added in 1891'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(calls[0][0]).toBe('post')
    expect(calls[0][1]).not.toHaveProperty('parentId')
    expect(wr.emitted('posted')[0][0]).toMatchObject({ kind: 'post', editor: true })
    const it0 = wr.findAll('.tt-fd-item').find((li) => li.text().includes('The turret was added in 1891'))
    const ph = it0.find('.tt-fd-ph').element.children
    expect(ph[0].className).toBe('tt-fd-editor')
    expect(ph[0].textContent).toBe('EDITOR')
    expect(it0.find('.tt-fd-av').exists()).toBe(false) // no name typed: EDITOR alone, no avatar
    expect(it0.find('.tt-fd-who').exists()).toBe(false)
    expect(it0.find('.tt-mod-chip').exists()).toBe(false) // never Pending
  })
  it('an editor\'s post read back: EDITOR, then the avatar and the name typed; the count leaves it out', () => {
    const wr = mk({ viewer: { state: 'away' }, holders: 9, items: [post(1, { editor: true, name: 'Jo', photoUrl: 'https://x/p.jpg' }), post(2, { name: 'Ben' })] })
    const [ed, pl] = wr.findAll('.tt-fd-item')
    const ph = ed.find('.tt-fd-ph').element.children
    expect([ph[0].className, ph[0].textContent]).toEqual(['tt-fd-editor', 'EDITOR'])
    expect(ph[1].className).toBe('tt-fd-av')
    expect(ph[2].textContent).toBe('Jo')
    expect(pl.find('.tt-fd-editor').exists()).toBe(false)
    expect(wr.find('.tt-fd-count').text()).toBe('Collected by 9 · 1 post')
    expect(feedCount({ holders: 9, items: [post(1, { editor: true })], state: 'away' }, w)).toBe('Collected by 9')
    const blank = mk({ viewer: { state: 'away' }, items: [post(3, { editor: true, name: null, photoUrl: 'https://x/p.jpg' })] })
    expect(blank.find('.tt-fd-photo').attributes('alt')).toContain('EDITOR')
  })
  it('a player\'s post answered without editor stays Pending; posted says editor false', async () => {
    const request = async () => ({ id: 621, pending: true })
    const wr = mk({ viewer: { state: 'post', editor: false }, holders: 4, items: [post(1)], request })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Lovely porch'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(wr.emitted('posted')[0][0]).toMatchObject({ kind: 'post', editor: false })
    const mine = wr.findAll('.tt-fd-item').find((li) => li.text().includes('Lovely porch'))
    expect(mine.find('.tt-fd-editor').exists()).toBe(false)
    expect(mine.find('.tt-mod-chip').text()).toBe('Pending')
  })
  it('a player\'s reply answered without editor stays Pending with no tag', async () => {
    const request = async () => ({ id: 611, pending: true })
    const wr = mk({ viewer: { state: 'post', editor: false }, holders: 4, items: [post(1)], request })
    await press(wr.find('.tt-fd-link'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Same here'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    const r = wr.find('.tt-fd-reply')
    expect(r.find('.tt-fd-editor').exists()).toBe(false)
    expect(r.find('.tt-mod-chip').text()).toBe('Pending')
    expect(r.find('.tt-fd-who').text()).toBe('You')
  })
})

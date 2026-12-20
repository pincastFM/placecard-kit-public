// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://likealocal.verythere.com/walk/4004"}
/**
 * Kit 1.26.0, the motion answer on the walker's account (Andrew, 2026-12-19, H1204 "C: account + Treehopper";
 * 2026-12-20, H1214 "C: no runs out after 30 days"). ttMotionAccount(url) keeps the answer on the account through one
 * same-origin url and on the site (ttMotionMemory); the newer wins, a 'no' lapses after 30 days, and any failure of the
 * account leaves the site's answer. Each test reads its own url, since the account is read once per url per page load.
 * Kit 1.13.1 carries this onto the 1.13 line, where the faces are marked data-print.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { ttPrint, ttMotionMemory, ttMotionAccount, TT_MOTION_KEY, TT_MOTION_NO_DAYS } from '../../core/index.js'

const DAY = 86400000
let n = 0
const url = () => '/api/me/motion?case=' + (++n)
window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
beforeEach(() => {
  window.requestAnimationFrame = () => 1
  window.cancelAnimationFrame = () => {}
  try { localStorage.clear() } catch { /* none */ }
  ttMotionMemory.clear()
})
afterEach(() => {
  document.body.innerHTML = ''
  delete window.DeviceOrientationEvent
  delete window.fetch
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const res = (status, body) => ({ status, json: () => Promise.resolve(body) })
// a fake account: GET answers with `get` (a response, or a function returning one), PUT and DELETE with 204
const account = (get) => {
  const f = vi.fn((u, init) => {
    if (!init || init.method === 'GET') return typeof get === 'function' ? get() : Promise.resolve(get)
    return Promise.resolve(res(204))
  })
  window.fetch = f
  return f
}
const calls = (f, method) => f.mock.calls.filter(c => (c[1] && c[1].method) === method)
const body = c => JSON.parse(c[1].body)
const site = v => { localStorage.setItem(TT_MOTION_KEY, v) }
const cookie = () => (document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith(TT_MOTION_KEY + '=')) || '').slice(TT_MOTION_KEY.length + 1)

describe('ttMotionAccount: the newer answer wins, both ways', () => {
  it('an account answer newer than the site is used and written down to the site', async () => {
    const t = Date.now() - 5000
    site('no.' + (t - 1000))
    const f = account(res(200, { motion: 'yes', at: t }))
    const u = url()
    await expect(ttMotionAccount(u).get()).resolves.toBe('yes')
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe('yes.' + t)
    expect(cookie()).toBe('yes.' + t)
    const g = calls(f, 'GET')
    expect(g).toHaveLength(1)
    expect(g[0][0]).toBe(u)
    expect(g[0][1]).toMatchObject({ credentials: 'same-origin', cache: 'no-store' })
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
  it('a site answer newer than the account goes up to it (the answer given before signing in)', async () => {
    const t = Date.now() - 5000
    site('no.' + t)
    const f = account(res(200, { motion: 'yes', at: t - 1000 }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('no')
    const p = calls(f, 'PUT')
    expect(p).toHaveLength(1)
    expect(body(p[0])).toEqual({ motion: 'no', at: t })
    expect(p[0][1]).toMatchObject({ keepalive: true, credentials: 'same-origin' })
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe('no.' + t)
  })
  it('204 (nothing on the account, or signed out): a site answer goes up, none means none', async () => {
    const t = Date.now() - 5000
    site('yes.' + t)
    let f = account(res(204))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
    expect(body(calls(f, 'PUT')[0])).toEqual({ motion: 'yes', at: t })
    localStorage.clear(); ttMotionMemory.clear()
    f = account(res(204))
    await expect(ttMotionAccount(url()).get()).resolves.toBe(null)
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
  it('equal times: nothing moves', async () => {
    const t = Date.now() - 5000
    site('yes.' + t)
    const f = account(res(200, { motion: 'yes', at: t }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
})

describe('ttMotionAccount: a no runs out after 30 days (H1214 C), a yes keeps', () => {
  it('is 30 days', () => { expect(TT_MOTION_NO_DAYS).toBe(30) })
  it('an account no older than 30 days counts as none and is not written down; 29 days still holds', async () => {
    let f = account(res(200, { motion: 'no', at: Date.now() - 31 * DAY }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe(null)
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe(null)
    expect(calls(f, 'PUT')).toHaveLength(0)
    f = account(res(200, { motion: 'no', at: Date.now() - 29 * DAY }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('no')
  })
  it('a lapsed account no newer than an older site yes still asks again', async () => {
    site('yes.' + (Date.now() - 60 * DAY))
    account(res(200, { motion: 'no', at: Date.now() - 31 * DAY }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe(null)
  })
  it('a lapsed site no is not lifted to the account and counts as none', async () => {
    site('no.' + (Date.now() - 31 * DAY))
    const f = account(res(204))
    await expect(ttMotionAccount(url()).get()).resolves.toBe(null)
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
  it('a yes a year old keeps', async () => {
    account(res(200, { motion: 'yes', at: Date.now() - 365 * DAY }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
  })
})

describe('ttMotionAccount: the account never blocks the card', () => {
  it('no answer within about 1.2 s: the site answer, nothing sent up', async () => {
    vi.useFakeTimers()
    site('no.' + (Date.now() - 1000))
    const f = account(() => new Promise(() => {}))
    const got = ttMotionAccount(url()).get()
    await vi.advanceTimersByTimeAsync(1300)
    await expect(got).resolves.toBe('no')
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
  it('a network failure or a 500: the site answer, nothing sent up', async () => {
    site('yes.' + (Date.now() - 1000))
    let f = account(() => Promise.reject(new TypeError('offline')))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
    expect(calls(f, 'PUT')).toHaveLength(0)
    f = account(res(500))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
    expect(calls(f, 'PUT')).toHaveLength(0)
  })
  it('a malformed 200 is a failure: the site answer', async () => {
    site('yes.' + (Date.now() - 1000))
    account(res(200, { motion: 'maybe', at: 'soon' }))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('yes')
  })
  it('a refused PUT (401 signed out) is taken quietly and the site answer stands', async () => {
    const t = Date.now() - 1000
    site('no.' + t)
    window.fetch = vi.fn((u, init) => Promise.resolve(init.method === 'GET' ? res(204) : res(401)))
    await expect(ttMotionAccount(url()).get()).resolves.toBe('no')
    await flushPromises()
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe('no.' + t)
  })
  it('no fetch at all: the site answer, at once', () => {
    site('yes.' + (Date.now() - 1000))
    expect(ttMotionAccount(url()).get()).toBe('yes')
  })
})

describe('ttMotionAccount: once a page, set, keep, clear', () => {
  it('reads the account once however many cards ask, and sends a newer site answer up once', async () => {
    site('no.' + (Date.now() - 1000))
    const f = account(res(204))
    const u = url()
    const got = await Promise.all([ttMotionAccount(u).get(), ttMotionAccount(u).get(), ttMotionAccount(u).get()])
    expect(got).toEqual(['no', 'no', 'no'])
    await ttMotionAccount(u).get()
    expect(calls(f, 'GET')).toHaveLength(1)
    expect(calls(f, 'PUT')).toHaveLength(1)
  })
  it('set keeps it on the site and the account, keepalive, and the page reads it back without asking again', async () => {
    const f = account(res(204))
    const u = url()
    const m = ttMotionAccount(u)
    const t0 = Date.now()
    m.set('yes')
    const p = calls(f, 'PUT')
    expect(p).toHaveLength(1)
    expect(body(p[0]).motion).toBe('yes')
    expect(body(p[0]).at).toBeGreaterThanOrEqual(t0)
    expect(p[0][1].keepalive).toBe(true)
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe('yes.' + body(p[0]).at)
    await expect(m.get()).resolves.toBe('yes')
    expect(calls(f, 'GET')).toHaveLength(0)
    m.set('maybe')
    expect(calls(f, 'PUT')).toHaveLength(1)
  })
  it('clear forgets it on the site and the account', async () => {
    site('no.' + (Date.now() - 1000))
    const f = account(res(204))
    const u = url()
    const m = ttMotionAccount(u)
    m.clear()
    const d = calls(f, 'DELETE')
    expect(d).toHaveLength(1)
    expect(d[0][0]).toBe(u)
    expect(d[0][1]).toMatchObject({ keepalive: true, credentials: 'same-origin' })
    expect(localStorage.getItem(TT_MOTION_KEY)).toBe(null)
    expect(cookie()).toBe('')
    await expect(m.get()).resolves.toBe(null)
  })
  it('keep writes the site answer again, unchanged', () => {
    site('yes.12345')
    ttMotionAccount(url()).keep()
    expect(cookie()).toBe('yes.12345')
  })
})

describe('ttPrint with memory: ttMotionAccount', () => {
  const dom = () => {
    document.body.innerHTML = '<div id="root"><div class="tt-st-card"><div class="ttf ttf-front" data-print=""><span class="art">a</span></div></div></div>'
    const root = document.getElementById('root')
    const feel = root.querySelector('.ttf')
    feel.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 562 })
    return { root, feel }
  }
  const ios = (answer) => {
    const req = vi.fn(() => Promise.resolve(answer))
    window.DeviceOrientationEvent = { requestPermission: req }
    return req
  }
  it("the account's no, given on another phone, means this phone never asks", async () => {
    const { root, feel } = dom()
    const req = ios('granted')
    account(res(200, { motion: 'no', at: Date.now() - 2 * DAY }))
    const stop = ttPrint({ root, memory: ttMotionAccount(url()) })
    await flushPromises()
    feel.click()
    expect(req).not.toHaveBeenCalled()
    stop()
  })
  it("an account no 31 days old: the tap asks again, and a yes goes to the account", async () => {
    const { root, feel } = dom()
    const req = ios('granted')
    const f = account(res(200, { motion: 'no', at: Date.now() - 31 * DAY }))
    const stop = ttPrint({ root, memory: ttMotionAccount(url()) })
    await flushPromises()
    feel.click()
    expect(req).toHaveBeenCalledTimes(1)
    await flushPromises()
    const p = calls(f, 'PUT')
    expect(p).toHaveLength(1)
    expect(body(p[0]).motion).toBe('yes')
    expect(localStorage.getItem(TT_MOTION_KEY)).toMatch(/^yes\.\d+$/)
    stop()
  })
})

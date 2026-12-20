// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://nyid-git-platform-kit-125-pincast.vercel.app/walk/4004"}
/**
 * Kit 1.25.0: under a public suffix (vercel.app) the browser refuses the site's cookie, so ttMotionMemory keeps the
 * answer for this host alone (k125motion.test.js holds the site's cookie on verythere.com).
 * Kit 1.13.1 carries this onto the 1.13 line.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { ttMotionMemory, TT_MOTION_KEY } from '../../core/index.js'

beforeEach(() => {
  try { localStorage.clear() } catch { /* none */ }
  ttMotionMemory.clear()
})
const cookie = () => (document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith(TT_MOTION_KEY + '=')) || '').slice(TT_MOTION_KEY.length + 1)

describe('ttMotionMemory on a preview host', () => {
  it('keeps it on this host (storage and a host-only cookie); no probe is left', () => {
    ttMotionMemory.set('yes')
    expect(localStorage.getItem(TT_MOTION_KEY)).toMatch(/^yes\.\d+$/)
    expect(cookie()).toBe(localStorage.getItem(TT_MOTION_KEY))
    expect(document.cookie).not.toMatch(/pc_motion_p=/)
    // a host-only cookie: removing it by host empties it
    document.cookie = TT_MOTION_KEY + '=; Path=/; Max-Age=0'
    expect(cookie()).toBe('')
    expect(ttMotionMemory.get()).toBe('yes')
    ttMotionMemory.clear()
    expect(ttMotionMemory.get()).toBe(null)
  })
})

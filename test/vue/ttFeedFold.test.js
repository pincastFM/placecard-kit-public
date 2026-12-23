// @vitest-environment jsdom
// TtFeedFold when the form changes under it (a resized window, a turned phone): mid fold it carries on, at rest nothing is lost.
import { it, expect, afterEach, beforeEach } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import TtFeedFold from '../../vue/TtFeedFold.vue'

enableAutoUnmount(afterEach)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const A = { left: 300, top: 60, width: 400, height: 600 }
const at = (s) => document.querySelector(s)
const size = (w, h = 800) => { window.innerWidth = w; window.innerHeight = h; window.dispatchEvent(new Event('resize')) }
const DESK = 1280, PHONE = 600
const fold = async (open, anchor = A) => { const w = mount(TtFeedFold, { props: { open, anchor } }); await wait(30); return w }
beforeEach(() => size(DESK))

for (const [from, to] of [[DESK, PHONE], [PHONE, DESK]]) {
  const name = from === DESK ? 'side to strip' : 'strip to side'
  it(`${name} while opening: carries on to open, once, with a live and unclipped sheet`, async () => {
    size(from)
    const w = await fold(false)
    await w.setProps({ open: true })
    await wait(200)
    size(to)
    await wait(1600)
    expect(w.vm.phase).toBe('open')
    expect(w.emitted('opened')).toHaveLength(1)
    const s = at('.tt-fold-sheet')
    expect(s.hasAttribute('inert')).toBe(false)
    expect(s.style.visibility).toBe('visible')
    expect(s.style.clipPath).toBe('')
    expect(['', '1.000']).toContain(s.style.opacity)
  })
  it(`${name} while closing: carries on to shut and gives the card back`, async () => {
    size(from)
    const w = await fold(true)
    await w.setProps({ open: false })
    await wait(200)
    size(to)
    await wait(1600)
    expect(w.vm.phase).toBe('shut')
    expect(w.emitted('closed')).toHaveLength(1)
    expect(w.emitted('pose').at(-1)[0].hidden).toBe(false)
    expect(at('.tt-fold-sheet').style.visibility).toBe('hidden')
  })
  it(`${name} at rest: the new form is drawn`, async () => {
    size(from)
    const w = await fold(false)
    await w.setProps({ open: true })
    await wait(1300)
    size(to)
    await wait(100)
    expect(w.vm.phase).toBe('open')
    expect(at('.tt-fold-sheet').style.visibility).toBe('visible')
    expect(at('.tt-fold-sheet').style.clipPath).toBe('')
    const pose = w.emitted('pose').at(-1)[0]
    if (to === PHONE) {
      expect(pose.hidden).toBe(true)
      expect(at('.tt-fold-strip').style.visibility).toBe('visible')
    } else {
      expect(pose.hidden).toBe(false)
      expect(Number(at('.tt-fold-gsh').style.opacity)).toBe(1)
    }
  })
}

it('the anchor and open arriving together still open it', async () => {
  const w = await fold(false, null)
  await w.setProps({ open: true, anchor: A })
  await wait(1600)
  expect(w.vm.phase).toBe('open')
  expect(at('.tt-fold-scene').style.visibility).toBe('hidden')
})

// @vitest-environment jsdom
// TtFeedFold and its engine (kit plan TtFeedFold; H644 B the map fold on a desktop, H645 A the strip on a phone).
import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TtFeedFold from '../../vue/TtFeedFold.vue'
import { TT_FOLD, foldForm, foldStep, mapPose, sideGeometry, stripGeometry, stripPose } from '../../play/index.js'

const desk = { left: 750, top: 109, width: 420, height: 787 } // llStopCardRect at 1920 x 920
const phone = { left: 8, top: 144, width: 374, height: 692 }  // and at 390 x 844

describe('the fold engine', () => {
  it('opens the map from shut to flat: the card glides, the panels and the drop lie flat', () => {
    const z = mapPose(0), o = mapPose(1)
    expect(z.card).toBe(0)
    expect(z.a.map(Math.abs)).toEqual([90, 90, 90])
    expect(z.flap).toBe(96)
    expect(o.card).toBe(1)
    expect(o.a.map((x) => Math.abs(x) < 1e-9)).toEqual([true, true, true])
    expect(Math.abs(o.flap)).toBeLessThan(1e-9)
    // the card is home by 62 percent; the drop waits for 40 percent
    expect(mapPose(0.62).card).toBe(1)
    expect(mapPose(0.4).flap).toBe(96)
    // alternate panels turn the other way, as a map's do
    const m = mapPose(0.2).a
    expect(Math.sign(m[0])).toBe(1)
    expect(Math.sign(m[1])).toBe(-1)
  })
  it('closes as the same film backward: a pose is a function of p alone', () => {
    let p = 0
    const up = []
    while (p < 1) { p = foldStep(p, 1, 16, TT_FOLD.sideMs); up.push(p) }
    expect(up.length).toBeGreaterThan(50) // 900 ms at 16 ms frames
    expect(up.at(-1)).toBe(1)
    for (const q of [0.25, 0.4, 0.73]) expect(mapPose(q)).toEqual(mapPose(q))
    // a press mid fold turns it around where it stands
    expect(foldStep(0.5, 0, 90, TT_FOLD.sideMs)).toBeCloseTo(0.5 - 50 / 900, 6) // a long frame counts as 50 ms
  })
  it('runs the strip on the picked timeline', () => {
    const z = stripPose(0, 4), o = stripPose(1, 4)
    expect(z).toMatchObject({ lift: 0, body: 1, head: 1, strip: 0, paper: 0 })
    expect(o).toMatchObject({ lift: 1, body: 0, head: 0, strip: 1, paper: 1 })
    expect(o.pan.every((x) => Math.abs(x.angle) < 1e-9 && x.opacity === 1)).toBe(true)
    expect(stripPose(130 / 700).body).toBe(0) // the body is gone by 130 ms
    expect(stripPose(229 / 700).strip).toBe(0) // the strip comes in from 230 ms
    expect(stripPose(340 / 700).lift).toBe(1) // the lift is done at 340 ms
    expect(Math.abs(stripPose(0, 2).pan[0].angle)).toBe(88)
    expect(Math.sign(stripPose(0.3, 2).pan[0].angle)).toBe(-Math.sign(stripPose(0.3, 2).pan[1].angle)) // a pleat
    expect(stripPose(0.5, 20).pan.length).toBe(9) // at most nine on screen
  })
  it('sets the sheet beside the card where it fits, and the strip where it does not', () => {
    expect(foldForm(1920, desk)).toEqual({ form: 'side', W: 600 })
    expect(foldForm(1440, { ...desk, left: 510 })).toEqual({ form: 'side', W: 540 })
    expect(foldForm(1000, { left: 290, top: 109, width: 420, height: 787 }).form).toBe('side')
    const narrow = foldForm(800, { left: 190, top: 109, width: 420, height: 787 })
    expect(narrow.form).toBe('strip')
    expect(foldForm(390, phone).form).toBe('strip')
    expect(foldForm(1440, null).form).toBe('strip')
    expect(foldForm(1000, { left: 290, top: 0, width: 420, height: 700 }).W % 6).toBe(0)
  })
  it('keeps the pair centered and the sheet a little shorter than the card', () => {
    const g = sideGeometry({ ...desk, left: 510 }, 540)
    expect(g.shift).toBe(262)
    expect(g.sheet.left).toBe(510 + 420 - 16 - 262)
    // the glided card's left gap equals the sheet's right gap
    expect(510 - g.shift).toBe(1440 - (g.sheet.left + g.sheet.width))
    expect(g.sheet.height).toBe(766)
    expect(g.sheet.top).toBe(119)
    // under the page's corner panel, the sheet starts lower and keeps its foot
    const c = sideGeometry({ ...desk, left: 510 }, 540, 187.4)
    expect(c.sheet.top).toBe(188)
    expect(c.sheet.top + c.sheet.height).toBeLessThanOrEqual(109 + 787 - 10)
    expect(c.sheet.height % 2).toBe(0)
  })
  it('puts the strip at the top and the sheet under it', () => {
    const g = stripGeometry(phone, 844, 47)
    expect(g.strip).toEqual({ left: 8, top: 55, width: 374, height: 72 })
    expect(g.sheet.top).toBe(55 + 72 + 6)
    expect(g.sheet.height).toBe(844 - 133)
    expect(g.lift).toBe(144 - 55)
    expect(g.clip).toBe(692 - 72)
  })
})

describe('TtFeedFold', () => {
  let raf
  afterEach(() => { raf?.mockRestore?.(); document.body.innerHTML = '' })
  function frames() {
    // a 16 ms clock
    let t = 0
    const q = []
    raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { q.push(cb); return q.length })
    vi.spyOn(performance, 'now').mockImplementation(() => t)
    return (n = 200) => { for (let i = 0; i < n && q.length; i++) { t += 16; q.shift()(t) } }
  }
  const mk = (props, w = 1440) => {
    window.innerWidth = w
    return mount(TtFeedFold, { props: { anchor: w > 900 ? { ...desk, left: 510 } : phone, kicker: 'Old Louisville · No. 05', title: 'Posts', ...props },
      slots: { default: '<div class="tt-fd-head">Posts</div><ul><li class="tt-fd-item">One</li></ul>', strip: '<b class="s">Strip</b>' }, attachTo: document.body })
  }

  it('opens beside the card and moves the card by the pose, then shows the live sheet', async () => {
    const run = frames()
    const wr = mk({ open: false })
    expect(document.querySelector('.tt-fold.is-side')).not.toBeNull()
    await wr.setProps({ open: true })
    run(3)
    const mid = wr.emitted('pose').at(-1)[0]
    expect(mid.form).toBe('side')
    expect(mid.x).toBeLessThan(0)
    expect(document.querySelectorAll('.tt-fold-pn').length).toBe(6) // three across, three dropping
    run()
    await nextTick()
    const end = wr.emitted('pose').at(-1)[0]
    expect(end.x).toBe(-262)
    expect(wr.emitted('opened')).toBeTruthy()
    expect(document.querySelectorAll('.tt-fold-pn').length).toBe(0) // at rest the live sheet stands alone
    expect(document.querySelector('.tt-fold-sheet').style.visibility).toBe('visible')
    expect(document.querySelector('.tt-fold-kicker').textContent).toBe('Old Louisville · No. 05')
    wr.unmount()
  })
  it('closes on its Close and on Esc, and gives the card back', async () => {
    const run = frames()
    const wr = mk({ open: true })
    await nextTick()
    document.querySelector('.tt-fold-x').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    expect(wr.emitted('update:open').at(-1)).toEqual([false])
    run()
    await nextTick()
    expect(wr.emitted('closed')).toBeTruthy()
    expect(wr.emitted('pose').at(-1)[0]).toMatchObject({ x: 0, y: 0, clip: 0, hidden: false })
    await wr.setProps({ open: true })
    run()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wr.emitted('update:open').at(-1)).toEqual([false])
    wr.unmount()
  })
  it('on a phone lifts the card to the strip, pleats the rows, and hides the card behind the strip at rest', async () => {
    const run = frames()
    const wr = mk({ open: false }, 390)
    expect(document.querySelector('.tt-fold.is-strip .tt-fold-strip .s').textContent).toBe('Strip')
    await wr.setProps({ open: true })
    run(8)
    const mid = wr.emitted('pose').at(-1)[0]
    expect(mid.form).toBe('strip')
    expect(mid.y).toBeLessThan(0)
    expect(mid.clip).toBeGreaterThan(0)
    expect(document.querySelectorAll('.tt-fold-pan').length).toBeGreaterThan(0)
    run()
    await nextTick()
    expect(wr.emitted('pose').at(-1)[0]).toMatchObject({ hidden: true, clip: 692 - 72 })
    expect(document.querySelectorAll('.tt-fold-pan').length).toBe(0)
    wr.unmount()
  })
  it('in reduced motion slides and fades, with no paper', async () => {
    const run = frames()
    const wr = mk({ open: false, reduced: true })
    await wr.setProps({ open: true })
    run(4)
    expect(document.querySelectorAll('.tt-fold-pn').length).toBe(0)
    run()
    expect(wr.emitted('pose').at(-1)[0].x).toBe(-262)
    wr.unmount()
  })
})

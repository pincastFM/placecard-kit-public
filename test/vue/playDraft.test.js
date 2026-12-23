// @vitest-environment jsdom
// The composer's drafts: the mic asked for and never left open, one draft a post and one a replied-to post, nothing
// lost or misfiled while a send or a file read is under way, Esc from anywhere. And TtVoice on a refreshed link.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import TtComposer from '../../vue/TtComposer.vue'
import TtFeed from '../../vue/TtFeed.vue'
import TtFeedFold from '../../vue/TtFeedFold.vue'
import TtVoice from '../../vue/TtVoice.vue'
import { TT_FEED_LABELS } from '../../play/ttFeed.js'

enableAutoUnmount(afterEach)
const at = (s) => document.body.querySelector(s)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const tap = async (s) => { at(s).click(); await flushPromises() }
const type = async (v) => { const t = at('.tt-cmp-ta'); t.value = v; t.dispatchEvent(new Event('input')); await flushPromises() }
const esc = async (el) => { el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await flushPromises() }

const orig = { md: navigator.mediaDevices, mr: window.MediaRecorder, fr: window.FileReader, au: window.Audio }
let mic
beforeEach(() => {
  mic = { asks: [], tracks: [], starts: 0, startThrows: false }
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => new Promise((res, rej) => {
    mic.asks.push({ give: async () => { const t = { stop: vi.fn() }; mic.tracks.push(t); res({ getTracks: () => [t] }); await flushPromises() },
      deny: async () => { rej(new Error('no')); await flushPromises() } })
  }) } })
  window.MediaRecorder = class {
    static isTypeSupported() { return true }
    constructor() { this.mimeType = 'audio/webm' }
    start() { if (mic.startThrows) throw new Error('busy'); mic.starts++ }
    stop() { this.ondataavailable({ data: new Blob(['x']) }); this.onstop() }
  }
})
afterEach(() => {
  document.body.innerHTML = ''
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: orig.md })
  window.MediaRecorder = orig.mr
  globalThis.FileReader = window.FileReader = orig.fr
  globalThis.Audio = window.Audio = orig.au
})
const composer = async (props = {}) => {
  const w = mount(TtComposer, { props: { open: true, title: 'Stop', ...props }, attachTo: document.body })
  await flushPromises()
  return w
}
const REC = 'button.tt-cmp-btn'

describe('the mic', () => {
  const leave = {
    'Close pressed': async () => tap('.tt-cmp-x'),
    'the host closing it': async (w) => { await w.setProps({ open: false }); await flushPromises() },
    'the composer unmounted': async (w) => { w.unmount(); await flushPromises() },
    'the draft reset': async (w) => { w.vm.draft.reset(); await flushPromises() },
    'the kinds dropping voice': async (w) => { await w.setProps({ kinds: ['text'] }); await flushPromises() },
  }
  for (const [name, go] of Object.entries(leave)) {
    it(`${name} before the mic answers: it never records, and its tracks stop`, async () => {
      const w = await composer()
      await tap(REC)
      await go(w)
      await mic.asks[0].give()
      expect(mic.starts).toBe(0)
      expect(mic.tracks[0].stop).toHaveBeenCalled()
    })
    it(`${name} while recording: the mic is let go`, async () => {
      const w = await composer()
      await tap(REC)
      await mic.asks[0].give()
      expect(mic.starts).toBe(1)
      await go(w)
      expect(mic.tracks[0].stop).toHaveBeenCalled()
    })
  }
  it('a second tap while it is asked for opens no second stream', async () => {
    await composer()
    await tap(REC)
    await tap(REC)
    expect(mic.asks).toHaveLength(1)
  })
  it('a refusal that comes after leaving says nothing; one while waiting does, and it can be asked again', async () => {
    const w = await composer()
    await tap(REC)
    w.vm.draft.stop()
    await mic.asks[0].deny()
    expect(at('.tt-cmp-err')).toBeNull()
    await tap(REC)
    await mic.asks[1].deny()
    expect(at('.tt-cmp-err').textContent).toBe('Mic unavailable')
    await tap(REC)
    expect(mic.asks).toHaveLength(3)
  })
  it('a recorder that will not start lets the mic go and says so', async () => {
    mic.startThrows = true
    const w = await composer()
    await tap(REC)
    await mic.asks[0].give()
    expect(mic.tracks[0].stop).toHaveBeenCalled()
    expect(w.vm.draft.recording.value).toBe(false)
    expect(at('.tt-cmp-err').textContent).toBe('Voice note failed')
  })
  it('the voice line is a label like the others', () => { expect(TT_FEED_LABELS.voiceFailed).toBe('Voice note failed') })
})

describe('a file still being read', () => {
  let reads
  beforeEach(() => {
    reads = []
    globalThis.FileReader = window.FileReader = class { readAsDataURL() { reads.push(this); this.result = 'data:audio/webm;base64,eA==' } }
  })
  it('Send waits for the voice note, then sends it', async () => {
    const sent = []
    await composer({ submit: async (x) => { sent.push(x); return true } })
    await type('Hello')
    await tap(REC)
    await mic.asks[0].give()
    await tap(REC)
    expect(at('.tt-cmp-send').disabled).toBe(true)
    reads[0].onload()
    await flushPromises()
    expect(at('.tt-cmp-send').disabled).toBe(false)
    await tap('.tt-cmp-send')
    expect(sent[0]).toMatchObject({ text: 'Hello', voice: 'data:audio/webm;base64,eA==' })
  })
  it('a read that fails says so and gives Send back', async () => {
    await composer()
    await type('Hello')
    await tap(REC)
    await mic.asks[0].give()
    await tap(REC)
    reads[0].onerror()
    await flushPromises()
    expect(at('.tt-cmp-err').textContent).toBe('Voice note failed')
    expect(at('.tt-cmp-send').disabled).toBe(false)
  })
  it('a read that ends after a reset lands nowhere', async () => {
    const w = await composer()
    await tap(REC)
    await mic.asks[0].give()
    await tap(REC)
    w.vm.draft.reset()
    reads[0].onload()
    await flushPromises()
    expect(w.vm.draft.voice.value).toBe(null)
  })
  it('Send waits for a photo still being cut', async () => {
    const O = { I: globalThis.Image, c: URL.createObjectURL, r: URL.revokeObjectURL }
    const imgs = []
    globalThis.Image = window.Image = class { constructor() { imgs.push(this) } }
    URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => {}
    try {
      const w = await composer()
      await type('Hello')
      w.vm.draft.pickPhoto({ target: { files: [new Blob(['x'])], value: '' } })
      await flushPromises()
      expect(at('.tt-cmp-send').disabled).toBe(true)
      imgs[0].onerror()
      await flushPromises()
      expect(at('.tt-cmp-send').disabled).toBe(false)
    } finally { globalThis.Image = window.Image = O.I; URL.createObjectURL = O.c; URL.revokeObjectURL = O.r }
  })
})

describe('whose draft it is', () => {
  const post = (id, name) => ({ id, mine: false, status: 'published', sample: false, name, text: 'Look up', createdAt: '2026-12-04T14:50:00Z',
    approvedAt: '2026-12-04T14:55:00Z', reactions: { count: 0, own: false }, replies: [] })
  const feed = (request = async () => ({ id: 9 })) => mount(TtFeed, {
    props: { title: 'Stop', viewer: { state: 'post' }, holders: 5, items: [post(1, 'Ana'), post(2, 'Bo')], request }, attachTo: document.body })
  const reply = async (w, i) => { await w.findAll('.tt-fd-q .tt-fd-link')[i].trigger('click'); await flushPromises() }
  const write = async (w) => { await w.find('.tt-fd-post').trigger('click'); await flushPromises() }
  const text = () => at('.tt-cmp-ta').value

  it('a reply to one post never shows under another or as a new post, and each comes back', async () => {
    const w = feed()
    await reply(w, 0); await type('To the first'); await tap('.tt-cmp-x')
    await reply(w, 1); expect(text()).toBe(''); await type('To the second')
    // straight across, with no Close between
    await reply(w, 0); expect(text()).toBe('To the first'); await tap('.tt-cmp-x')
    await write(w); expect(text()).toBe(''); await type('A post'); await tap('.tt-cmp-x')
    await reply(w, 1); expect(text()).toBe('To the second'); await tap('.tt-cmp-x')
    await write(w); expect(text()).toBe('A post')
  })
  it('a name typed once serves them all', async () => {
    const w = feed()
    await write(w)
    const n = at('.tt-cmp-name'); n.value = 'Cy'; n.dispatchEvent(new Event('input')); await flushPromises()
    await tap('.tt-cmp-x')
    await reply(w, 0)
    expect(at('.tt-cmp-name').value).toBe('Cy')
  })
  it('a voice note recorded for one reply lands in that reply', async () => {
    const w = feed()
    await reply(w, 0)
    await tap(REC)
    await mic.asks[0].give()
    await reply(w, 1)
    await wait(50)
    expect(mic.tracks[0].stop).toHaveBeenCalled()
    expect(at('.tt-cmp-att-voice')).toBeNull()
    await reply(w, 0)
    expect(at('.tt-cmp-att-voice')).not.toBeNull()
  })
  it('while a send is under way the fields hold still; it clears its own draft and leaves another sheet open', async () => {
    let land
    const w = feed(() => new Promise((r) => { land = r }))
    await write(w); await type('A post')
    await tap('.tt-cmp-send')
    expect(at('.tt-cmp-ta').readOnly).toBe(true)
    expect(at('.tt-cmp-file').disabled).toBe(true)
    expect(at(REC).disabled).toBe(true)
    await reply(w, 0)
    land({ id: 9 })
    await flushPromises()
    expect(at('.tt-cmp-title').textContent).toContain('Ana')
    expect(at('.tt-cmp-ta').readOnly).toBe(false)
    await type('Kept'); await tap('.tt-cmp-x')
    await write(w)
    expect(text()).toBe('')
  })
  it('a refused send says so on its own draft only', async () => {
    let fail
    const w = feed(() => new Promise((_, r) => { fail = r }))
    await write(w); await type('A post')
    await tap('.tt-cmp-send')
    await reply(w, 0)
    fail(new Error('x'))
    await flushPromises()
    expect(at('.tt-cmp-err')).toBeNull()
    await write(w)
    expect(text()).toBe('A post')
    expect(at('.tt-cmp-err').textContent).toBe(TT_FEED_LABELS.notSent)
  })
})

describe('Esc and the roles', () => {
  it('Esc closes the composer from anywhere, and the fold under it stays open', async () => {
    window.innerWidth = 1280; window.innerHeight = 800
    const f = mount(TtFeedFold, { props: { open: true, anchor: { left: 300, top: 60, width: 400, height: 600 } } })
    const w = await composer()
    await esc(document.body)
    expect(w.emitted('close')).toHaveLength(1)
    expect(f.emitted('update:open')).toBeFalsy()
    await w.setProps({ open: false })
    await esc(document.body)
    expect(w.emitted('close')).toHaveLength(1)
  })
  it('Esc inside it closes it once, and an Esc a dialog already took is left alone', async () => {
    const w = await composer()
    await esc(at('.tt-cmp-ta'))
    expect(w.emitted('close')).toHaveLength(1)
    const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    e.preventDefault()
    document.body.dispatchEvent(e)
    expect(w.emitted('close')).toHaveLength(1)
  })
  it('the sheet wears the host number font', async () => {
    const from = document.createElement('div')
    from.style.setProperty('--tt-font-num', 'Menlo')
    document.body.append(from)
    await composer({ from })
    expect(at('.tt-cmp').style.getPropertyValue('--tt-font-num')).toBe('Menlo')
  })
})

describe('TtVoice on a new src', () => {
  let made
  beforeEach(() => {
    made = []
    globalThis.Audio = window.Audio = class {
      constructor(s) { this.src = s; this.l = {}; this.plays = 0; this.currentTime = 0; made.push(this) }
      addEventListener(k, f) { this.l[k] = f }
      pause() { setTimeout(() => this.l.pause?.()) }
      play() { this.plays++; return Promise.resolve() }
    }
  })
  const press = async (w) => { await w.find('button').trigger('click'); await wait(5) }
  it('paused: the next play uses the new link', async () => {
    const w = mount(TtVoice, { props: { src: 'a.mp3' } })
    await press(w); await press(w)
    await w.setProps({ src: 'b.mp3' })
    await press(w)
    expect(made.map((m) => [m.src, m.plays])).toEqual([['a.mp3', 1], ['b.mp3', 1]])
    made[0].l.pause()
    await flushPromises()
    expect(w.find('button').attributes('aria-label')).toBe('Pause')
  })
  it('playing: a refreshed link never cuts it off; the play after it uses the new one', async () => {
    const w = mount(TtVoice, { props: { src: 'a.mp3' } })
    await press(w)
    await w.setProps({ src: 'b.mp3' })
    expect(w.find('button').attributes('aria-label')).toBe('Pause')
    made[0].l.ended()
    await flushPromises()
    await press(w)
    expect(made.map((m) => [m.src, m.plays])).toEqual([['a.mp3', 1], ['b.mp3', 1]])
  })
  it('starting: a link refreshed before play() answers leaves the note with its own button', async () => {
    let begin
    const w = mount(TtVoice, { props: { src: 'a.mp3' } })
    await press(w); await press(w)
    made[0].play = () => new Promise((r) => { begin = r })
    made[0].pause = vi.fn(() => made[0].l.pause())
    await press(w)
    await w.setProps({ src: 'b.mp3' })
    begin(); await flushPromises()
    expect(w.find('button').attributes('aria-label')).toBe('Pause')
    await press(w)
    expect(made[0].pause).toHaveBeenCalledTimes(1)
    expect(w.find('button').attributes('aria-label')).toBe('Play')
    await press(w)
    expect(made.map((m) => m.src)).toEqual(['a.mp3', 'b.mp3'])
  })
  it('starting: closing the note stops it, and a start that fails lets the new link in', async () => {
    let begin, fail
    const w = mount(TtVoice, { props: { src: 'a.mp3' } })
    await press(w); await press(w)
    made[0].play = () => new Promise((r, j) => { begin = r; fail = j })
    await press(w)
    await w.setProps({ src: 'b.mp3' })
    fail(new Error('expired')); await flushPromises()
    await press(w)
    expect(made.map((m) => [m.src, m.plays])).toEqual([['a.mp3', 1], ['b.mp3', 1]])
    await press(w)
    made[1].play = () => new Promise((r) => { begin = r })
    made[1].pause = vi.fn()
    await press(w)
    await w.setProps({ src: 'c.mp3' })
    w.unmount()
    expect(made[1].pause).toHaveBeenCalledTimes(1)
    begin(); await flushPromises()
  })
})

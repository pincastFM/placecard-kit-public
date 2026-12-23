// @vitest-environment jsdom
// TtComposer kinds enforcement, leftover draft part clearing, replies ignoring kinds, and TtFeed default reportKind.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TtComposer from '../../vue/TtComposer.vue'
import TtFeed from '../../vue/TtFeed.vue'

enableAutoUnmount(afterEach)

const origMediaDevices = navigator.mediaDevices
const origMediaRecorder = window.MediaRecorder

beforeEach(() => {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: vi.fn() }] })) },
  })
  window.MediaRecorder = class FakeRecorder {
    static isTypeSupported() { return true }
    constructor() { this.mimeType = 'audio/webm' }
    start() {}
    stop() { if (this.onstop) this.onstop() }
  }
})

afterEach(() => {
  document.body.innerHTML = ''
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: origMediaDevices })
  window.MediaRecorder = origMediaRecorder
})

const press = async (el, detail = 1) => {
  el.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  await flushPromises()
}

describe('TtComposer kinds', () => {
  const COMBOS = [
    { kinds: ['text'], text: true, photo: false, voice: false },
    { kinds: ['photo'], text: false, photo: true, voice: false },
    { kinds: ['voice'], text: false, photo: false, voice: true },
    { kinds: ['text', 'photo'], text: true, photo: true, voice: false },
    { kinds: ['text', 'voice'], text: true, photo: false, voice: true },
    { kinds: ['photo', 'voice'], text: false, photo: true, voice: true },
    { kinds: ['text', 'photo', 'voice'], text: true, photo: true, voice: true },
    { kinds: [], text: false, photo: false, voice: false },
  ]

  for (const c of COMBOS) {
    it(`draws only the allowed controls for kinds ${JSON.stringify(c.kinds)}`, () => {
      mount(TtComposer, { props: { open: true, title: 'Stop', kinds: c.kinds }, attachTo: document.body })
      const sheet = document.body.querySelector('.tt-cmp')
      expect(Boolean(sheet.querySelector('.tt-cmp-ta'))).toBe(c.text)
      expect(Boolean(sheet.querySelector('.tt-cmp-file'))).toBe(c.photo)
      const voiceBtns = [...sheet.querySelectorAll('button.tt-cmp-btn')].filter((b) => b.textContent.trim() === 'Voice note')
      expect(voiceBtns.length === 1).toBe(c.voice)
      expect(sheet.querySelector('.tt-cmp-send').disabled).toBe(true)
    })
  }

  it('all three kinds keeps the exact default composer markup structure', () => {
    const a = mount(TtComposer, { props: { open: true, title: 'Filson' }, attachTo: document.body })
    const htmlDefault = document.body.querySelector('.tt-cmp').innerHTML
    a.unmount()
    document.body.innerHTML = ''
    const b = mount(TtComposer, { props: { open: true, title: 'Filson', kinds: ['text', 'photo', 'voice'] }, attachTo: document.body })
    const htmlAll = document.body.querySelector('.tt-cmp').innerHTML
    b.unmount()
    expect(htmlAll).toBe(htmlDefault)
  })

  it('enables Send only when an allowed part is present and sends only allowed parts', async () => {
    const sent = []
    const wr = mount(TtComposer, {
      props: { open: true, title: 'Photo stop', kinds: ['photo'], submit: async (draft) => { sent.push(draft); return true } },
      attachTo: document.body,
    })
    const sheet = document.body.querySelector('.tt-cmp')
    expect(sheet.querySelector('.tt-cmp-ta')).toBeNull()
    expect(sheet.querySelector('.tt-cmp-send').disabled).toBe(true)

    wr.vm.draft.photo.value = 'data:image/jpeg;base64,abc'
    await nextTick()
    expect(sheet.querySelector('.tt-cmp-send').disabled).toBe(false)
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(sent).toEqual([{ text: null, photo: 'data:image/jpeg;base64,abc', voice: null, name: null }])
  })

  it('drops typed text and never sends disallowed text when kinds removes text', async () => {
    const sent = []
    const wr = mount(TtComposer, {
      props: { open: true, title: 'Stop', kinds: ['text', 'photo'], submit: async (draft) => { sent.push(draft); return true } },
      attachTo: document.body,
    })
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Leftover note'
    ta.dispatchEvent(new Event('input'))
    await nextTick()
    expect(wr.vm.draft.text.value).toBe('Leftover note')

    await wr.setProps({ kinds: ['photo'] })
    await nextTick()
    expect(sheet.querySelector('.tt-cmp-ta')).toBeNull()
    expect(wr.vm.draft.text.value).toBe('')
    expect(sheet.querySelector('.tt-cmp-send').disabled).toBe(true)

    // Even if draft.text is set directly while text is disallowed, it is never sent.
    wr.vm.draft.text.value = 'Injected text'
    wr.vm.draft.photo.value = 'data:image/jpeg;base64,img1'
    await nextTick()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(sent).toEqual([{ text: null, photo: 'data:image/jpeg;base64,img1', voice: null, name: null }])
  })

  it('drops a leftover photo or voice made before kinds changed and never sends it', async () => {
    const sent = []
    const wr = mount(TtComposer, {
      props: { open: true, title: 'Stop', kinds: ['text', 'photo', 'voice'], submit: async (draft) => { sent.push(draft); return true } },
      attachTo: document.body,
    })
    wr.vm.draft.photo.value = 'data:image/jpeg;base64,oldphoto'
    wr.vm.draft.voice.value = 'data:audio/webm;base64,oldvoice'
    await nextTick()
    expect(document.body.querySelectorAll('.tt-cmp-att')).toHaveLength(2)

    await wr.setProps({ kinds: ['text'] })
    await nextTick()
    expect(wr.vm.draft.photo.value).toBe(null)
    expect(wr.vm.draft.voice.value).toBe(null)
    expect(document.body.querySelectorAll('.tt-cmp-att')).toHaveLength(0)
    expect(document.body.querySelector('.tt-cmp-send').disabled).toBe(true)

    // A photo that finishes after the kinds changed is dropped too.
    wr.vm.draft.photo.value = 'data:image/jpeg;base64,latephoto'
    await nextTick()
    expect(wr.vm.draft.photo.value).toBe(null)

    const ta = document.body.querySelector('.tt-cmp-ta')
    ta.value = 'Only text'
    ta.dispatchEvent(new Event('input'))
    await nextTick()
    document.body.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(sent).toEqual([{ text: 'Only text', photo: null, voice: null, name: null }])
  })

  it('reply ignores kinds: under kinds ["photo"], reply keeps text and voice and hides photo', async () => {
    const sent = []
    const wr = mount(TtComposer, {
      props: { open: true, title: 'Reply to Ana', reply: true, kinds: ['photo'], submit: async (draft) => { sent.push(draft); return true } },
      attachTo: document.body,
    })
    const sheet = document.body.querySelector('.tt-cmp')
    expect(sheet.querySelector('.tt-cmp-ta')).not.toBeNull()
    expect(sheet.querySelector('.tt-cmp-file')).toBeNull()
    expect([...sheet.querySelectorAll('button.tt-cmp-btn')].some((b) => b.textContent.trim() === 'Voice note')).toBe(true)

    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Reply text'
    ta.dispatchEvent(new Event('input'))
    await nextTick()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(sent).toEqual([{ text: 'Reply text', photo: null, voice: null, name: null }])
    wr.unmount()
  })

  it('TtFeed: kinds limit a new post only, never a reply', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args]); return { id: 901, pending: true } }
    const post = {
      id: 1, mine: false, status: 'published', sample: false, name: 'Ana', text: 'Look up',
      transcript: null, photoUrl: null, audioSrc: null, createdAt: '2026-12-04T14:50:00Z',
      approvedAt: '2026-12-04T14:55:00Z', reactions: { count: 0, own: false }, replies: [],
    }
    const wr = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'post' }, holders: 5, items: [post], kinds: ['photo'], request },
      attachTo: document.body,
    })

    // New post gets kinds: ['photo'] -> no textarea, photo input shown
    await press(wr.find('.tt-fd-post'))
    let sheet = document.body.querySelector('.tt-cmp')
    expect(sheet.querySelector('.tt-cmp-ta')).toBeNull()
    expect(sheet.querySelector('.tt-cmp-file')).not.toBeNull()
    sheet.querySelector('.tt-cmp-x').click()
    await flushPromises()

    // Reply under the same kinds: ['photo'] -> textarea and voice shown, no photo
    await press(wr.find('.tt-fd-q .tt-fd-link'))
    sheet = document.body.querySelector('.tt-cmp')
    expect(sheet.querySelector('.tt-cmp-ta')).not.toBeNull()
    expect(sheet.querySelector('.tt-cmp-file')).toBeNull()
    expect([...sheet.querySelectorAll('button.tt-cmp-btn')].some((b) => b.textContent.trim() === 'Voice note')).toBe(true)
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Nice shot'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()
    expect(calls).toEqual([['reply', { parentId: 1, text: 'Nice shot', photo: null, voice: null, name: null }]])
  })
})

describe('one draft for a post and a reply', () => {
  const type = async (v) => {
    const ta = document.body.querySelector('.tt-cmp-ta')
    ta.value = v
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
  }
  const shut = async () => { document.body.querySelector('.tt-cmp-x').click(); await flushPromises() }
  const post = {
    id: 1, mine: false, status: 'published', sample: false, name: 'Ana', text: 'Look up',
    transcript: null, photoUrl: null, audioSrc: null, createdAt: '2026-12-04T14:50:00Z',
    approvedAt: '2026-12-04T14:55:00Z', reactions: { count: 0, own: false }, replies: [],
  }
  const feed = (kinds) => mount(TtFeed, {
    props: { title: 'Stop', viewer: { state: 'post' }, holders: 5, items: [post], ...(kinds ? { kinds } : {}), request: async () => ({ id: 9 }) },
    attachTo: document.body,
  })

  it('a half-typed reply on a photo-only card is there when Reply opens again, and never in the post', async () => {
    const wr = feed(['photo'])
    await press(wr.find('.tt-fd-q .tt-fd-link'))
    await type('Half a reply')
    await shut()
    await press(wr.find('.tt-fd-post'))
    expect(document.body.querySelector('.tt-cmp-ta')).toBeNull()
    expect(document.body.querySelector('.tt-cmp-send').disabled).toBe(true)
    await shut()
    await press(wr.find('.tt-fd-q .tt-fd-link'))
    expect(document.body.querySelector('.tt-cmp-ta').value).toBe('Half a reply')
  })

  for (const kinds of [null, ['photo']]) {
    it(`a photo picked for a post is still there after a reply was opened and closed (${kinds || 'all kinds'})`, async () => {
      const wr = feed(kinds)
      await press(wr.find('.tt-fd-post'))
      wr.findComponent(TtComposer).vm.draft.photo.value = 'data:image/jpeg;base64,kept'
      await shut()
      await press(wr.find('.tt-fd-q .tt-fd-link'))
      expect(document.body.querySelector('.tt-cmp-att')).toBeNull()
      await shut()
      await press(wr.find('.tt-fd-post'))
      expect(document.body.querySelector('.tt-cmp-att img').getAttribute('src')).toBe('data:image/jpeg;base64,kept')
    })
  }

  it('the same kinds in a new array drop nothing', async () => {
    const wr = mount(TtComposer, { props: { open: true, title: 'Stop', reply: true, kinds: ['photo'] }, attachTo: document.body })
    await type('Kept')
    await wr.setProps({ kinds: ['photo'] })
    expect(wr.vm.draft.text.value).toBe('Kept')
  })

  it('a recording still running when the kinds drop voice never becomes a voice note', async () => {
    window.MediaRecorder = class {
      static isTypeSupported() { return true }
      constructor() { this.mimeType = 'audio/webm' }
      start() {}
      stop() { this.ondataavailable({ data: new Blob(['x']) }); this.onstop() }
    }
    const voices = []
    const wr = mount(TtComposer, { props: { open: true, title: 'Stop' }, attachTo: document.body })
    const d = wr.vm.draft
    await d.toggleRecord()
    expect(d.recording.value).toBe(true)
    await wr.setProps({ kinds: ['text'] })
    await new Promise((r) => setTimeout(r, 50))
    voices.push(d.voice.value)
    // With voice allowed the same recording is kept
    await wr.setProps({ kinds: ['text', 'voice'] })
    await d.toggleRecord()
    await d.toggleRecord()
    await new Promise((r) => setTimeout(r, 50))
    voices.push(d.voice.value)
    expect(voices[0]).toBe(null)
    expect(voices[1]).toMatch(/^data:/)
  })

  it('opened from the keyboard with no text field, focus lands on the photo or voice control, never on Close', async () => {
    for (const [kinds, cls] of [[['photo'], 'tt-cmp-file'], [['voice'], 'tt-cmp-btn'], [['photo', 'voice'], 'tt-cmp-file'], [['text'], 'tt-cmp-ta']]) {
      const wr = mount(TtComposer, { props: { open: true, title: 'Stop', kinds, focusIn: true }, attachTo: document.body })
      await flushPromises()
      expect(document.activeElement.classList.contains(cls), kinds.join()).toBe(true)
      wr.unmount()
      document.body.innerHTML = ''
    }
  })
})

describe('TtFeed neutral reportKind default', () => {
  it('defaults reportKind to card_post rather than a host-specific value', async () => {
    const calls = []
    const request = async (op, args) => { calls.push([op, args]); return { ok: true } }
    const post = {
      id: 42, mine: false, status: 'published', sample: false, name: 'Ana', text: 'Note',
      transcript: null, photoUrl: null, audioSrc: null, createdAt: '2026-12-04T14:50:00Z',
      approvedAt: '2026-12-04T14:55:00Z', reactions: { count: 0, own: false }, replies: [],
    }
    const wr = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'away' }, holders: 5, items: [post], canReport: true, request },
      attachTo: document.body,
    })
    await wr.find('.tt-mod-link').trigger('click')
    await nextTick()
    const spam = wr.find('input[type="radio"][value="spam"]')
    await spam.setValue(true)
    await wr.find('.tt-mod-btn.is-primary').trigger('click')
    await flushPromises()
    expect(calls).toEqual([['report', { kind: 'card_post', ref: 42, reason: 'spam' }]])
  })
})

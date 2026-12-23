// @vitest-environment jsdom
// Card's own question on posts in TtFeed: item question shown when non-empty and differing from current question,
// hidden when equal or absent, and local item carries current question so the read back does not change it.
import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TtFeed from '../../vue/TtFeed.vue'

enableAutoUnmount(afterEach)
afterEach(() => { document.body.innerHTML = '' })

const press = async (el, detail = 1) => {
  el.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }))
  await flushPromises()
}

const post = (id, o = {}) => ({
  id, mine: false, status: 'published', sample: false, name: 'Ana', text: 'The arched doorway',
  transcript: null, photoUrl: null, audioSrc: null, createdAt: '2026-12-04T14:50:00Z',
  approvedAt: '2026-12-04T14:55:00Z', reactions: { count: 0, own: false }, replies: [], ...o,
})

describe('TtFeed item question', () => {
  it('shows item.question as .tt-fd-ask above photo, voice and text when it differs from current question', () => {
    const it1 = post(1, {
      question: 'What did you notice first?',
      play_id: 'play-old',
      photoUrl: 'https://example.org/p.jpg',
      audioSrc: 'https://example.org/v.webm',
      text: 'The stone carving',
    })
    const wr = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'away' }, holders: 8, question: 'What changed today?', items: [it1] },
      attachTo: document.body,
    })
    const item = wr.find('.tt-fd-item')
    const ask = item.find('.tt-fd-ask')
    expect(ask.exists()).toBe(true)
    expect(ask.text()).toBe('What did you notice first?')

    // Order: .tt-fd-ask comes before photo, voice and text
    const kids = [...item.element.children].map((el) => el.className)
    expect(kids.indexOf('tt-fd-ask')).toBeGreaterThan(kids.indexOf('tt-fd-ph'))
    expect(kids.indexOf('tt-fd-ask')).toBeLessThan(kids.indexOf('tt-fd-photo'))
    expect(kids.indexOf('tt-fd-photo')).toBeLessThan(kids.indexOf('tt-fd-voice'))
    expect(kids.indexOf('tt-fd-voice')).toBeLessThan(kids.indexOf('tt-fd-text'))
  })

  it('shows item.question when current question prop is empty', () => {
    const wr = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'away' }, holders: 8, items: [post(1, { question: 'Older ask?' })] },
      attachTo: document.body,
    })
    expect(wr.find('.tt-fd-ask').text()).toBe('Older ask?')
  })

  it('hides .tt-fd-ask when item.question equals current question (ignoring surrounding spaces)', () => {
    const wr = mount(TtFeed, {
      props: {
        title: 'Stop',
        viewer: { state: 'away' },
        holders: 8,
        question: 'What did you hear?',
        items: [post(1, { question: '  What did you hear?  ', play_id: 'play-1' })],
      },
      attachTo: document.body,
    })
    expect(wr.find('.tt-fd-ask').exists()).toBe(false)
  })

  it('draws exact existing markup with no .tt-fd-ask when item.question is absent or blank', () => {
    const a = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'away' }, holders: 8, items: [post(1)] },
      attachTo: document.body,
    })
    const htmlPlain = a.find('.tt-fd-item').html()
    a.unmount()

    const b = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'away' }, holders: 8, question: 'What did you hear?', items: [post(1, { question: '   ' })] },
      attachTo: document.body,
    })
    expect(b.find('.tt-fd-ask').exists()).toBe(false)
    expect(b.find('.tt-fd-item').html()).toBe(htmlPlain)
  })

  it('carries the current question on a newly sent local post so the server read brings back the same item', async () => {
    const request = async () => ({ id: 701, pending: true })
    const wr = mount(TtFeed, {
      props: { title: 'Stop', viewer: { state: 'post' }, holders: 3, question: 'Name one detail', items: [], request },
      attachTo: document.body,
    })
    await press(wr.find('.tt-fd-post'))
    const sheet = document.body.querySelector('.tt-cmp')
    const ta = sheet.querySelector('.tt-cmp-ta')
    ta.value = 'Iron railings'
    ta.dispatchEvent(new Event('input'))
    await flushPromises()
    sheet.querySelector('.tt-cmp-send').click()
    await flushPromises()

    // While current question matches, the local post hides .tt-fd-ask
    expect(wr.find('.tt-fd-item .tt-fd-text').text()).toBe('Iron railings')
    expect(wr.find('.tt-fd-ask').exists()).toBe(false)

    // When the card's current question changes, the local item already holds its original question
    await wr.setProps({ question: 'A newer question?' })
    await nextTick()
    expect(wr.find('.tt-fd-ask').text()).toBe('Name one detail')

    // When the read brings the post back with the same question, markup stays identical
    const beforeRead = wr.find('.tt-fd-item .tt-fd-ask').text()
    await wr.setProps({
      items: [post(701, { mine: true, status: 'pending', text: 'Iron railings', question: 'Name one detail', play_id: 'p1' })],
    })
    await nextTick()
    expect(wr.findAll('.tt-fd-item')).toHaveLength(1)
    expect(wr.find('.tt-fd-ask').text()).toBe(beforeRead)
  })
})

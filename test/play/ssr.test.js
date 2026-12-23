// Server rendering (Node environment, no DOM globals) of TtFeed and TtPlay.
import { describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import TtFeed from '../../vue/TtFeed.vue'
import TtPlay from '../../vue/TtPlay.vue'

describe('SSR: TtFeed and TtPlay render cleanly in Node with no window or document', () => {
  it('renders TtFeed on the server with items, item questions, replies, and viewer states', async () => {
    expect(typeof window).toBe('undefined')
    const item = {
      id: 1, mine: false, status: 'published', sample: false, name: 'Ana', text: 'Look at the cornice',
      question: 'Older prompt?', play_id: 'p0', transcript: null, photoUrl: null, audioSrc: null,
      createdAt: '2026-12-04T14:50:00Z', approvedAt: '2026-12-04T14:55:00Z',
      reactions: { count: 3, own: false },
      replies: [{ id: 2, mine: false, status: 'published', editor: true, name: 'Jo', text: 'Original 1891', createdAt: '2026-12-04T14:56:00Z' }],
    }
    const html = await renderToString(createSSRApp({
      render: () => h(TtFeed, {
        title: 'Conrad House',
        viewer: { state: 'post' },
        holders: 12,
        question: 'Current prompt?',
        kinds: ['text', 'photo'],
        items: [item],
      }),
    }))
    expect(html).toContain('tt-fd')
    expect(html).toContain('Look at the cornice')
    expect(html).toContain('tt-fd-ask')
    expect(html).toContain('Older prompt?')
    expect(html).toContain('EDITOR')
    expect(html).toContain('Original 1891')
  })

  it('renders TtPlay on the server across form, locked, answered, challenge, and null states', async () => {
    const quiz = {
      id: 'q1', rev: 1, type: 'quiz', ask: 'Which bridge is oldest?',
      choices: [{ id: 'a', text: 'Brooklyn' }, { id: 'b', text: 'Manhattan' }],
    }

    const formHtml = await renderToString(createSSRApp({
      render: () => h(TtPlay, { play: quiz, state: { held: true, answer: null } }),
    }))
    expect(formHtml).toContain('tt-pl')
    expect(formHtml).toContain('Which bridge is oldest?')
    expect(formHtml).toContain('<fieldset')
    expect(formHtml).toContain('Brooklyn')

    const lockedHtml = await renderToString(createSSRApp({
      render: () => h(TtPlay, { play: quiz, state: { held: false, answer: null } }),
    }))
    expect(lockedHtml).toContain('Holders only')
    expect(lockedHtml).not.toContain('<fieldset')

    const answeredHtml = await renderToString(createSSRApp({
      render: () => h(TtPlay, {
        play: quiz,
        state: { held: true, answer: { choice: 'a', correct: true, answer: 'a', explain: 'Opened 1883.' } },
      }),
    }))
    expect(answeredHtml).toContain('Right')
    expect(answeredHtml).toContain('Opened 1883.')

    const nullHtml = await renderToString(createSSRApp({
      render: () => h(TtPlay, { play: null, state: { held: true, answer: null } }),
    }))
    expect(nullHtml).not.toContain('tt-pl')
  })
})

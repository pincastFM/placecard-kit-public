// @vitest-environment jsdom
// TtPlay: closed plays (quiz, truefalse, photoq, challenge) on a card's back in every state, interaction and edge case.
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises, enableAutoUnmount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TtPlay from '../../vue/TtPlay.vue'

enableAutoUnmount(afterEach)
afterEach(() => { document.body.innerHTML = '' })

const QUIZ = {
  id: 'play-quiz-1',
  rev: 1,
  type: 'quiz',
  ask: 'Which bridge is oldest?',
  choices: [
    { id: 'a', text: 'Brooklyn Bridge' },
    { id: 'b', text: 'Manhattan Bridge' },
    { id: 'c', text: 'Williamsburg Bridge' },
  ],
}

const TRUEFALSE = {
  id: 'play-tf-1',
  rev: 1,
  type: 'truefalse',
  ask: 'The lobby tiles are original to 1892.',
  choices: [
    { id: 'true', text: 'True' },
    { id: 'false', text: 'False' },
  ],
}

const PHOTOQ = {
  id: 'play-pq-1',
  rev: 1,
  type: 'photoq',
  ask: 'What stands behind the arch?',
  photo: { url: 'https://example.org/arch.jpg', credit: 'Jane Doe', alt: 'Stone arch at dusk' },
  choices: [
    { id: 'c1', text: 'A clock tower' },
    { id: 'c2', text: 'A boathouse' },
  ],
}

const CHALLENGE = {
  id: 'play-ch-1',
  rev: 1,
  type: 'challenge',
  ask: 'Spot the bronze lion above the door.',
  done: 'Spotted it',
}

describe('TtPlay: unsupported and null plays draw nothing', () => {
  it('draws nothing for null, post plays (ask, photo, voice), or unknown play types', () => {
    for (const play of [
      null,
      undefined,
      { id: '1', type: 'ask', ask: 'What do you hear?', kinds: ['text'] },
      { id: '2', type: 'photo', ask: 'Snap the sign', kinds: ['photo'] },
      { id: '3', type: 'voice', ask: 'Record the bell', kinds: ['voice'] },
      { id: '4', type: 'poll', ask: 'Vote?' },
    ]) {
      const wr = mount(TtPlay, { props: { play, state: { held: true, answer: null } } })
      expect(wr.find('.tt-pl').exists()).toBe(false)
      expect(wr.text()).toBe('')
    }
  })
})

describe('TtPlay: loading, failed, and not held states', () => {
  it('shows skeleton while state is null or loading', () => {
    const a = mount(TtPlay, { props: { play: QUIZ, state: null } })
    expect(a.find('.tt-pl').attributes('data-state')).toBe('loading')
    expect(a.find('.tt-pl-ask').text()).toBe(QUIZ.ask)
    expect(a.find('.tt-pl-skel').exists()).toBe(true)
    expect(a.find('.tt-pl-radio').exists()).toBe(false)

    const b = mount(TtPlay, { props: { play: QUIZ, state: null, loading: true } })
    expect(b.find('.tt-pl-skel').exists()).toBe(true)
  })

  it('shows loadFailed and Retry when failed with no state, emitting retry', async () => {
    const wr = mount(TtPlay, { props: { play: QUIZ, state: null, failed: true } })
    expect(wr.find('.tt-pl').attributes('data-state')).toBe('failed')
    expect(wr.find('.tt-pl-note').text()).toContain("Didn't load")
    await wr.find('.tt-pl-retry').trigger('click')
    expect(wr.emitted('retry')).toHaveLength(1)
  })

  it('not held: draws the question and holdersOnly line with no choices', () => {
    for (const play of [QUIZ, TRUEFALSE, PHOTOQ, CHALLENGE]) {
      const wr = mount(TtPlay, { props: { play, state: { held: false, answer: null } } })
      expect(wr.find('.tt-pl').attributes('data-state')).toBe('locked')
      expect(wr.find('.tt-pl-ask').text()).toBe(play.ask)
      expect(wr.find('.tt-pl-note').text()).toBe('Holders only')
      expect(wr.find('fieldset').exists()).toBe(false)
      expect(wr.find('input[type="radio"]').exists()).toBe(false)
      expect(wr.find('.tt-pl-send').exists()).toBe(false)
    }
  })
})

describe('TtPlay: holder forms for each closed play type', () => {
  it('quiz: renders fieldset, legend, native radios, disabled Answer; tapping a choice never sends', async () => {
    const request = vi.fn(async () => ({ choice: 'a', correct: true, answer: 'a', explain: 'Opened in 1883.' }))
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request } })

    expect(wr.find('fieldset.tt-pl-set').exists()).toBe(true)
    expect(wr.find('legend.tt-pl-ask').text()).toBe(QUIZ.ask)
    const radios = wr.findAll('input.tt-pl-radio[type="radio"]')
    expect(radios).toHaveLength(3)
    expect(radios.every((r) => r.attributes('name') === 'play-play-quiz-1')).toBe(true)

    const btn = wr.find('button.tt-pl-send')
    expect(btn.text()).toBe('Answer')
    expect(btn.attributes('disabled')).toBeDefined()

    // Tapping a choice only selects it and must NEVER send.
    await radios[0].setValue(true)
    await flushPromises()
    expect(request).not.toHaveBeenCalled()
    expect(wr.emitted('answered')).toBeUndefined()
    expect(btn.attributes('disabled')).toBeUndefined()

    // Clicking Answer sends play.answer with { play, choice }
    await wr.find('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('play.answer', { play: QUIZ.id, choice: 'a' })
  })

  it('truefalse: renders True and False radios and sends the picked value on Answer', async () => {
    const request = vi.fn(async () => ({ choice: 'false', correct: false, answer: 'true', explain: 'Laid in 1892.' }))
    const wr = mount(TtPlay, { props: { play: TRUEFALSE, state: { held: true, answer: null }, request } })
    const radios = wr.findAll('input.tt-pl-radio[type="radio"]')
    expect(radios.map((r) => r.element.value)).toEqual(['true', 'false'])
    await radios[1].setValue(true)
    expect(request).not.toHaveBeenCalled()
    await wr.find('form').trigger('submit')
    await flushPromises()
    expect(request).toHaveBeenCalledWith('play.answer', { play: TRUEFALSE.id, choice: 'false' })
    expect(wr.find('.tt-pl-verdict').text()).toBe('Not quite')
    expect(wr.find('.tt-pl-explain').text()).toBe('Laid in 1892.')
  })

  it('photoq: uses play.photo when present, and falls back to card photo prop when play.photo is null', () => {
    const own = mount(TtPlay, {
      props: {
        play: PHOTOQ,
        photo: { url: 'https://example.org/card.jpg', alt: 'Card photo', credit: 'Card Credit' },
        state: { held: true, answer: null },
      },
    })
    expect(own.find('.tt-pl-photo').attributes('src')).toBe('https://example.org/arch.jpg')
    expect(own.find('.tt-pl-photo').attributes('alt')).toBe('Stone arch at dusk')
    expect(own.find('.tt-pl-credit').text()).toBe('Jane Doe')

    const fallback = mount(TtPlay, {
      props: {
        play: { ...PHOTOQ, photo: null },
        photo: { url: 'https://example.org/card.jpg', alt: 'Card facade', credit: 'Card Credit' },
        state: { held: true, answer: null },
      },
    })
    expect(fallback.find('.tt-pl-photo').attributes('src')).toBe('https://example.org/card.jpg')
    expect(fallback.find('.tt-pl-photo').attributes('alt')).toBe('Card facade')
    expect(fallback.find('.tt-pl-credit').text()).toBe('Card Credit')

    const none = mount(TtPlay, {
      props: { play: { ...PHOTOQ, photo: null }, photo: null, state: { held: true, answer: null } },
    })
    expect(none.find('.tt-pl-fig').exists()).toBe(false)
  })

  it('challenge: shows question and one button using play.done or labels.done, sends done, then shows done line only', async () => {
    const request = vi.fn(async () => ({ choice: 'done', correct: null, answer: null, explain: null }))
    const wr = mount(TtPlay, { props: { play: CHALLENGE, state: { held: true, answer: null }, request } })
    expect(wr.find('fieldset').exists()).toBe(false)
    expect(wr.find('button.tt-pl-send').text()).toBe('Spotted it')

    await wr.find('button.tt-pl-send').trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith('play.answer', { play: CHALLENGE.id, choice: 'done' })
    expect(wr.find('.tt-pl-done').text()).toBe('Spotted it')
    expect(wr.find('.tt-pl-list').exists()).toBe(false)
    expect(wr.find('.tt-pl-verdict').exists()).toBe(false)

    // Without play.done, falls back to labels.done
    const def = mount(TtPlay, {
      props: { play: { ...CHALLENGE, done: null }, state: { held: true, answer: null }, labels: { done: 'Found it' } },
    })
    expect(def.find('button.tt-pl-send').text()).toBe('Found it')
  })
})

describe('TtPlay: sending guards, failures, stored answers, and play changes', () => {
  it('double tap while sending calls request only once (quiz and challenge)', async () => {
    let resolveReq
    const request = vi.fn(() => new Promise((r) => { resolveReq = r }))
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request } })

    await wr.findAll('input.tt-pl-radio')[0].setValue(true)
    await wr.find('form').trigger('submit')
    await wr.find('form').trigger('submit')
    await wr.find('button.tt-pl-send').trigger('click')
    expect(request).toHaveBeenCalledTimes(1)
    expect(wr.find('button.tt-pl-send').text()).toBe('Sending')

    resolveReq({ choice: 'a', correct: true, answer: 'a', explain: 'Opened in 1883.' })
    await flushPromises()
    expect(wr.emitted('answered')).toHaveLength(1)

    // Challenge double tap
    let resolveCh
    const reqCh = vi.fn(() => new Promise((r) => { resolveCh = r }))
    const ch = mount(TtPlay, { props: { play: CHALLENGE, state: { held: true, answer: null }, request: reqCh } })
    await ch.find('button.tt-pl-send').trigger('click')
    await ch.find('button.tt-pl-send').trigger('click')
    expect(reqCh).toHaveBeenCalledTimes(1)
    resolveCh({ choice: 'done', correct: null, answer: null, explain: null })
    await flushPromises()
    expect(ch.find('.tt-pl-done').text()).toBe('Spotted it')
  })

  it('failure puts the form back with the pick kept and shows refusal(e) or labels.notSent in role=status', async () => {
    const request = vi.fn(async () => { throw new Error('offline') })
    const refusal = vi.fn(() => 'Could not save')
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request, refusal } })

    const radios = wr.findAll('input.tt-pl-radio')
    await radios[1].setValue(true)
    await wr.find('form').trigger('submit')
    await flushPromises()

    expect(wr.find('.tt-pl').attributes('data-state')).toBe('form')
    expect(wr.findAll('input.tt-pl-radio')[1].element.checked).toBe(true)
    const err = wr.find('.tt-pl-err')
    expect(err.attributes('role')).toBe('status')
    expect(err.text()).toBe('Could not save')
    expect(wr.emitted('answered')).toBeUndefined()

    // Fallback to labels.notSent when refusal is omitted
    const wr2 = mount(TtPlay, {
      props: { play: QUIZ, state: { held: true, answer: null }, request, labels: { notSent: 'Try again' } },
    })
    await wr2.findAll('input.tt-pl-radio')[0].setValue(true)
    await wr2.find('form').trigger('submit')
    await flushPromises()
    expect(wr2.find('.tt-pl-err').text()).toBe('Try again')
  })

  it('draws the stored server answer even when its choice differs from the choice just sent', async () => {
    // Viewer picks 'b', server returns previously stored choice 'c' (and right answer 'a')
    const stored = { choice: 'c', correct: false, answer: 'a', explain: 'Brooklyn Bridge opened first.' }
    const request = vi.fn(async () => stored)
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request } })

    await wr.findAll('input.tt-pl-radio')[1].setValue(true) // picked 'b'
    await wr.find('form').trigger('submit')
    await flushPromises()

    expect(request).toHaveBeenCalledWith('play.answer', { play: QUIZ.id, choice: 'b' })
    expect(wr.emitted('answered')).toEqual([[stored]])

    const rows = wr.findAll('.tt-pl-row')
    // Row 0 ('a'): right answer, NOT picked
    expect(rows[0].classes()).toContain('is-right')
    expect(rows[0].classes()).not.toContain('is-picked')
    expect(rows[0].text()).toContain('Right answer')
    expect(rows[0].text()).not.toContain('Your answer')
    // Row 1 ('b'): was picked locally, but server stored 'c', so 'b' must NOT be marked picked
    expect(rows[1].classes()).not.toContain('is-picked')
    expect(rows[1].text()).not.toContain('Your answer')
    // Row 2 ('c'): stored choice -> marked picked & wrong in words and class
    expect(rows[2].classes()).toContain('is-picked')
    expect(rows[2].classes()).toContain('is-wrong')
    expect(rows[2].text()).toContain('Your answer')

    expect(wr.find('.tt-pl-verdict').text()).toBe('Not quite')
    expect(wr.find('.tt-pl-explain').text()).toBe('Brooklyn Bridge opened first.')
  })

  it('answered state marks right answer and choice in words as well as classes, and omits verdict when answer is missing', () => {
    const right = mount(TtPlay, {
      props: {
        play: QUIZ,
        state: { held: true, answer: { choice: 'a', correct: true, answer: 'a', explain: '1883.' } },
      },
    })
    const r0 = right.findAll('.tt-pl-row')[0]
    expect(r0.classes()).toContain('is-picked')
    expect(r0.classes()).toContain('is-right')
    expect(r0.text()).toContain('Your answer')
    expect(r0.text()).toContain('Right answer')
    expect(right.find('.tt-pl-verdict').text()).toBe('Right')
    expect(right.find('.tt-pl-explain').text()).toBe('1883.')

    // Missing answer field: show choice and no verdict
    const noKey = mount(TtPlay, {
      props: {
        play: QUIZ,
        state: { held: true, answer: { choice: 'b', correct: true, answer: null, explain: null } },
      },
    })
    const rows = noKey.findAll('.tt-pl-row')
    expect(rows[1].classes()).toContain('is-picked')
    expect(rows[1].text()).toContain('Your answer')
    expect(noKey.text()).not.toContain('Right answer')
    expect(noKey.find('.tt-pl-verdict').exists()).toBe(false)
    expect(noKey.find('.tt-pl-explain').exists()).toBe(false)
  })

  it('a changed play.id starts over and ignores a late answer still on its way for the old id', async () => {
    let resolveOld
    const request = vi.fn(() => new Promise((r) => { resolveOld = r }))
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request } })

    await wr.findAll('input.tt-pl-radio')[0].setValue(true)
    await wr.find('form').trigger('submit')
    expect(request).toHaveBeenCalledTimes(1)

    // Switch to a new play while the old request is still in flight
    const NEXT_PLAY = {
      id: 'play-quiz-2',
      rev: 1,
      type: 'quiz',
      ask: 'Which river runs north?',
      choices: [
        { id: 'x', text: 'River X' },
        { id: 'y', text: 'River Y' },
      ],
    }
    await wr.setProps({ play: NEXT_PLAY, state: { held: true, answer: null } })
    await nextTick()

    expect(wr.find('.tt-pl').attributes('data-state')).toBe('form')
    expect(wr.find('legend.tt-pl-ask').text()).toBe(NEXT_PLAY.ask)
    expect(wr.findAll('input.tt-pl-radio').every((r) => !r.element.checked)).toBe(true)
    expect(wr.find('button.tt-pl-send').attributes('disabled')).toBeDefined()

    // Old request resolves late -> must change NOTHING and emit NOTHING
    resolveOld({ choice: 'a', correct: true, answer: 'a', explain: 'Old explanation' })
    await flushPromises()

    expect(wr.find('.tt-pl').attributes('data-state')).toBe('form')
    expect(wr.find('.tt-pl-verdict').exists()).toBe(false)
    expect(wr.find('.tt-pl-explain').exists()).toBe(false)
    expect(wr.emitted('answered')).toBeUndefined()
  })

  it('a changed play.id ignores a late failure of the old send: no line, and the new send stays under way', async () => {
    const calls = []
    const request = vi.fn(() => new Promise((res, rej) => { calls.push({ res, rej }) }))
    const wr = mount(TtPlay, { props: { play: QUIZ, state: { held: true, answer: null }, request } })
    await wr.findAll('input.tt-pl-radio')[0].setValue(true)
    await wr.find('form').trigger('submit')
    await wr.setProps({ play: { ...QUIZ, id: 'play-quiz-2' } })
    await wr.findAll('input.tt-pl-radio')[1].setValue(true)
    await wr.find('form').trigger('submit')
    calls[0].rej(new Error('offline'))
    await flushPromises()
    expect(wr.find('.tt-pl-err').exists()).toBe(false)
    expect(wr.find('button.tt-pl-send').attributes('aria-busy')).toBe('true')
  })

  it('moves focus from the form to the result, and takes none when the focus was elsewhere', async () => {
    const answer = { choice: 'a', correct: true, answer: 'a', explain: null }
    for (const [play, sel] of [[QUIZ, '.tt-pl-verdict'], [{ id: 'c1', rev: 1, type: 'challenge', ask: 'Find the bell.' }, '.tt-pl-done']]) {
      for (const inside of [true, false]) {
        const wr = mount(TtPlay, { attachTo: document.body, props: { play, state: { held: true, answer: null }, request: async () => answer } })
        if (play === QUIZ) await wr.findAll('input.tt-pl-radio')[0].setValue(true)
        document.activeElement.blur()
        if (inside) wr.find('button.tt-pl-send').element.focus()
        await wr.find(play === QUIZ ? 'form' : 'button.tt-pl-send').trigger(play === QUIZ ? 'submit' : 'click')
        await flushPromises()
        expect(document.activeElement === wr.find(sel).element, `${play.type} ${inside}`).toBe(inside)
        wr.unmount()
      }
    }
  })

  it('allows overriding every word through labels', () => {
    const wr = mount(TtPlay, {
      props: {
        play: QUIZ,
        state: { held: true, answer: { choice: 'b', correct: false, answer: 'a', explain: null } },
        labels: { yourChoice: 'Picked', rightAnswer: 'Correct', notQuite: 'Missed' },
      },
    })
    expect(wr.text()).toContain('Picked')
    expect(wr.text()).toContain('Correct')
    expect(wr.find('.tt-pl-verdict').text()).toBe('Missed')
  })
})

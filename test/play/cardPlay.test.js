import { describe, it, expect, vi } from 'vitest'
import {
  CARD_PLAY_TYPES,
  CARD_POST_PLAYS,
  CARD_CLOSED_PLAYS,
  CARD_PLAY_LIMITS,
  cardPlayClean,
  cardPlayStamp,
  cardPlayPublic,
  cardPlayKey,
  cardPlayGrade,
  cardPlayHasChoice,
  cardPlayIsPost,
  cardPlayIsClosed,
} from '../../play/index.js'

function hasKeyDeep(value, targetKeys) {
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some((item) => hasKeyDeep(item, targetKeys))
  for (const [k, v] of Object.entries(value)) {
    if (targetKeys.includes(k)) return true
    if (hasKeyDeep(v, targetKeys)) return true
  }
  return false
}

const VALID_QUIZ = {
  id: 'play-1',
  type: 'quiz',
  ask: 'Which bridge is oldest?',
  choices: [
    { id: 'a', text: 'Brooklyn Bridge' },
    { id: 'b', text: 'Manhattan Bridge' },
  ],
  answer: 'a',
  explain: 'Opened in 1883.\nDesigned by Roebling.',
}

const VALID_PHOTOQ = {
  id: 'play-2',
  type: 'photoq',
  ask: 'What stands behind the arch?',
  photo: {
    url: 'https://example.com/arch.jpg',
    credit: 'Jane Doe',
    alt: 'Stone arch at dusk',
  },
  choices: [
    { id: 'c1', text: 'A clock tower' },
    { id: 'c2', text: 'A boathouse' },
  ],
  answer: 'c1',
  explain: 'Built in 1899.',
}

describe('utils/cardPlay.js constants', () => {
  it('exports frozen type lists and limits', () => {
    expect(CARD_PLAY_TYPES).toEqual([
      'ask',
      'photo',
      'voice',
      'quiz',
      'truefalse',
      'photoq',
      'challenge',
    ])
    expect(CARD_POST_PLAYS).toEqual(['ask', 'photo', 'voice'])
    expect(CARD_CLOSED_PLAYS).toEqual(['quiz', 'truefalse', 'photoq', 'challenge'])
    expect(CARD_PLAY_LIMITS).toEqual({
      ask: 200,
      choice: 80,
      choicesMin: 2,
      choicesMax: 4,
      done: 24,
      explain: 300,
      photoCredit: 200,
      photoAlt: 300,
      url: 1000,
    })
    expect(Object.isFrozen(CARD_PLAY_TYPES)).toBe(true)
    expect(Object.isFrozen(CARD_POST_PLAYS)).toBe(true)
    expect(Object.isFrozen(CARD_CLOSED_PLAYS)).toBe(true)
    expect(Object.isFrozen(CARD_PLAY_LIMITS)).toBe(true)
  })
})

describe('cardPlayClean', () => {
  it('treats null, undefined and empty string as no play', () => {
    expect(cardPlayClean(null)).toEqual({ ok: true, value: null })
    expect(cardPlayClean(undefined)).toEqual({ ok: true, value: null })
    expect(cardPlayClean('')).toEqual({ ok: true, value: null })
  })

  it('refuses values that are not plain objects', () => {
    class CustomPlay {
      constructor() {
        this.type = 'ask'
        this.ask = 'Hello?'
      }
    }
    for (const bad of ['   ', 'ask', 0, false, true, [], new Date(), /a/, new Map(), new CustomPlay()]) {
      expect(cardPlayClean(bad)).toEqual({ ok: false, code: 'bad_play' })
    }
  })

  it('accepts a null-prototype plain object', () => {
    const raw = Object.assign(Object.create(null), { type: 'ask', ask: 'What do you hear?' })
    expect(cardPlayClean(raw)).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'ask', ask: 'What do you hear?', kinds: ['text', 'photo', 'voice'] },
    })
  })

  it('refuses missing, unknown, or inherited play types', () => {
    expect(cardPlayClean({})).toEqual({ ok: false, code: 'bad_type' })
    expect(cardPlayClean({ type: 'poll', ask: 'Hi?' })).toEqual({ ok: false, code: 'bad_type' })
    expect(cardPlayClean({ type: 123, ask: 'Hi?' })).toEqual({ ok: false, code: 'bad_type' })
    expect(cardPlayClean({ type: 'constructor', ask: 'Hi?' })).toEqual({ ok: false, code: 'bad_type' })
    expect(cardPlayClean({ type: 'toString', ask: 'Hi?' })).toEqual({ ok: false, code: 'bad_type' })
  })

  it('keeps only the keys each type uses, in a fixed order, without mutating input', () => {
    const askRaw = { extra: 1, ask: 'Look up?', type: 'ask', answer: 'x', explain: 'y', id: 'a1' }
    const askSnap = structuredClone(askRaw)
    const askRes = cardPlayClean(askRaw)
    expect(askRes.ok).toBe(true)
    expect(Object.keys(askRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'kinds'])
    expect(askRaw).toEqual(askSnap)

    const photoRes = cardPlayClean({ type: 'photo', ask: 'Snap the sign', kinds: ['text'], answer: 'x' })
    expect(photoRes.ok).toBe(true)
    expect(Object.keys(photoRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'kinds'])

    const voiceRes = cardPlayClean({ type: 'voice', ask: 'Describe the sound', kinds: ['photo'] })
    expect(voiceRes.ok).toBe(true)
    expect(Object.keys(voiceRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'kinds'])

    const quizRaw = {
      explain: 'Because.',
      answer: 'a',
      choices: [
        { text: 'One', id: 'a', secret: 1 },
        { text: 'Two', id: 'b', secret: 2 },
      ],
      ask: 'Pick one',
      type: 'quiz',
      kinds: ['text'],
      done: 'Done',
    }
    const quizSnap = structuredClone(quizRaw)
    const quizRes = cardPlayClean(quizRaw)
    expect(quizRes.ok).toBe(true)
    expect(Object.keys(quizRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'choices', 'answer', 'explain'])
    expect(Object.keys(quizRes.value.choices[0])).toEqual(['id', 'text'])
    expect(quizRaw).toEqual(quizSnap)

    const tfRes = cardPlayClean({ type: 'truefalse', ask: 'Real?', answer: true, done: 'x' })
    expect(tfRes.ok).toBe(true)
    expect(Object.keys(tfRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'choices', 'answer', 'explain'])

    const pqRes = cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { alt: 'Arch', credit: 'Jane', url: 'https://example.com/arch.jpg', extra: true },
      done: 'ignored',
    })
    expect(pqRes.ok).toBe(true)
    expect(Object.keys(pqRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'photo', 'choices', 'answer', 'explain'])
    expect(Object.keys(pqRes.value.photo)).toEqual(['url', 'credit', 'alt'])

    const chRes = cardPlayClean({
      type: 'challenge',
      ask: 'Spot the lion',
      done: 'Spotted it',
      answer: 'done',
      choices: [{ id: 'a', text: 'A' }],
      explain: 'No explain here',
    })
    expect(chRes.ok).toBe(true)
    expect(Object.keys(chRes.value)).toEqual(['id', 'rev', 'type', 'ask', 'done'])
  })

  it('normalizes text: CRLF to LF, strips controls, trims, flattens one-line fields, keeps explain newlines', () => {
    const pq = cardPlayClean({
      type: 'photoq',
      ask: '  Line 1\r\nLine 2\u0000\u0007  ',
      photo: {
        url: 'https://example.com/pic.jpg',
        credit: '  Credit\r\nLine\u0009  ',
        alt: '  Alt\nText\u001f  ',
      },
      choices: [
        { id: 'a', text: '  Choice\r\nOne\u0000  ' },
        { id: 'b', text: 'Choice\nTwo' },
      ],
      answer: 'a',
      explain: '  Para 1\r\nPara 2\rPara 3\u0000\u0008  ',
    })
    expect(pq).toEqual({
      ok: true,
      value: {
        id: null,
        rev: null,
        type: 'photoq',
        ask: 'Line 1 Line 2',
        photo: {
          url: 'https://example.com/pic.jpg',
          credit: 'Credit Line',
          alt: 'Alt Text',
        },
        choices: [
          { id: 'a', text: 'Choice One' },
          { id: 'b', text: 'Choice Two' },
        ],
        answer: 'a',
        explain: 'Para 1\nPara 2\nPara 3',
      },
    })

    const ch = cardPlayClean({ type: 'challenge', ask: 'Find it', done: '  Found\r\nit\u0000  ' })
    expect(ch).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'challenge', ask: 'Find it', done: 'Found it' },
    })
  })

  it('turns tabs in text into one space before stripping other control characters, while urls still refuse tabs', () => {
    const pq = cardPlayClean({
      type: 'photoq',
      ask: 'a\tb\u0000c',
      photo: {
        url: 'https://example.com/pic.jpg',
        credit: 'Jane\tDoe\u0007',
        alt: 'Stone\tarch\u001f',
      },
      choices: [
        { id: 'a', text: 'Left\tside' },
        { id: 'b', text: 'Right\tside' },
      ],
      answer: 'a',
      explain: 'First\tline\r\nSecond\tline\u0000',
    })
    expect(pq).toEqual({
      ok: true,
      value: {
        id: null,
        rev: null,
        type: 'photoq',
        ask: 'a bc',
        photo: {
          url: 'https://example.com/pic.jpg',
          credit: 'Jane Doe',
          alt: 'Stone arch',
        },
        choices: [
          { id: 'a', text: 'Left side' },
          { id: 'b', text: 'Right side' },
        ],
        answer: 'a',
        explain: 'First line\nSecond line',
      },
    })

    expect(cardPlayClean({ type: 'challenge', ask: 'a\tb', done: 'Done\tnow' })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'challenge', ask: 'a b', done: 'Done now' },
    })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 'New\tYork' }, { id: 'b', text: 'new york' }],
      answer: 'a',
    })).toEqual({ ok: false, code: 'duplicate_choice_text' })

    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'ht\ttps://example.com/pic.jpg' },
    })).toEqual({ ok: false, code: 'bad_photo_url' })

    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/a\tb.jpg' },
    })).toEqual({ ok: false, code: 'bad_photo_url' })
  })

  it('requires ask on every type and refuses non-string ask', () => {
    for (const type of CARD_PLAY_TYPES) {
      expect(cardPlayClean({ type })).toEqual({ ok: false, code: 'ask_required' })
      expect(cardPlayClean({ type, ask: '   \r\n\u0000  ' })).toEqual({ ok: false, code: 'ask_required' })
      expect(cardPlayClean({ type, ask: 42 })).toEqual({ ok: false, code: 'ask_not_text' })
    }
  })

  it('counts length in code points and refuses over-long text without cutting it', () => {
    const emoji = '🧭'
    expect(emoji.length).toBe(2)

    const askOk = emoji.repeat(CARD_PLAY_LIMITS.ask)
    expect(cardPlayClean({ type: 'ask', ask: askOk }).ok).toBe(true)
    expect(cardPlayClean({ type: 'ask', ask: askOk + emoji })).toEqual({ ok: false, code: 'ask_too_long' })

    const choiceOk = emoji.repeat(CARD_PLAY_LIMITS.choice)
    expect(cardPlayClean({
      ...VALID_QUIZ,
      choices: [{ id: 'a', text: choiceOk }, { id: 'b', text: 'Other' }],
    }).ok).toBe(true)
    expect(cardPlayClean({
      ...VALID_QUIZ,
      choices: [{ id: 'a', text: choiceOk + emoji }, { id: 'b', text: 'Other' }],
    })).toEqual({ ok: false, code: 'choice_too_long' })

    const doneOk = emoji.repeat(CARD_PLAY_LIMITS.done)
    expect(cardPlayClean({ type: 'challenge', ask: 'Go', done: doneOk }).ok).toBe(true)
    expect(cardPlayClean({ type: 'challenge', ask: 'Go', done: doneOk + emoji })).toEqual({
      ok: false,
      code: 'done_too_long',
    })

    const explainOk = emoji.repeat(CARD_PLAY_LIMITS.explain)
    expect(cardPlayClean({ ...VALID_QUIZ, explain: explainOk }).ok).toBe(true)
    expect(cardPlayClean({ ...VALID_QUIZ, explain: explainOk + emoji })).toEqual({
      ok: false,
      code: 'explain_too_long',
    })

    const creditOk = emoji.repeat(CARD_PLAY_LIMITS.photoCredit)
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/a.jpg', credit: creditOk, alt: null },
    }).ok).toBe(true)
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/a.jpg', credit: creditOk + emoji, alt: null },
    })).toEqual({ ok: false, code: 'photo_credit_too_long' })

    const altOk = emoji.repeat(CARD_PLAY_LIMITS.photoAlt)
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/a.jpg', credit: null, alt: altOk },
    }).ok).toBe(true)
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/a.jpg', credit: null, alt: altOk + emoji },
    })).toEqual({ ok: false, code: 'photo_alt_too_long' })
  })

  it('validates ask kinds: defaults to all three, deduplicates and orders, refuses empty or unknown', () => {
    expect(cardPlayClean({ type: 'ask', ask: 'Say?' })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'ask', ask: 'Say?', kinds: ['text', 'photo', 'voice'] },
    })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: null })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'ask', ask: 'Say?', kinds: ['text', 'photo', 'voice'] },
    })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: ['voice', 'text', 'voice'] })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'ask', ask: 'Say?', kinds: ['text', 'voice'] },
    })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: [] })).toEqual({ ok: false, code: 'empty_kinds' })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: 'text' })).toEqual({ ok: false, code: 'bad_kinds' })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: ['video'] })).toEqual({ ok: false, code: 'unknown_kind' })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: ['text', 123] })).toEqual({ ok: false, code: 'unknown_kind' })
    expect(cardPlayClean({ type: 'ask', ask: 'Say?', kinds: ['constructor'] })).toEqual({ ok: false, code: 'unknown_kind' })
  })

  it('forces fixed kinds on photo and voice plays and ignores any sent list', () => {
    expect(cardPlayClean({ type: 'photo', ask: 'Snap it', kinds: ['text', 'video'] })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'photo', ask: 'Snap it', kinds: ['photo'] },
    })
    expect(cardPlayClean({ type: 'voice', ask: 'Speak up', kinds: [] })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'voice', ask: 'Speak up', kinds: ['voice'] },
    })
  })

  it('validates quiz and photoq choices count, ids, texts, duplicates, and answer', () => {
    const fourChoices = [
      { id: 'a1', text: 'One' },
      { id: 'b2', text: 'Two' },
      { id: 'c3', text: 'Three' },
      { id: 'd4', text: 'Four' },
    ]
    expect(cardPlayClean({ type: 'quiz', ask: 'Pick?', choices: fourChoices, answer: 'd4' }).ok).toBe(true)

    expect(cardPlayClean({ type: 'quiz', ask: 'Pick?', choices: 'bad', answer: 'a' })).toEqual({
      ok: false,
      code: 'bad_choices',
    })
    expect(cardPlayClean({ type: 'quiz', ask: 'Pick?', choices: [{ id: 'a', text: 'One' }], answer: 'a' })).toEqual({
      ok: false,
      code: 'too_few_choices',
    })
    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [...fourChoices, { id: 'e5', text: 'Five' }],
      answer: 'a1',
    })).toEqual({ ok: false, code: 'too_many_choices' })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 'One' }, null],
      answer: 'a',
    })).toEqual({ ok: false, code: 'bad_choice' })

    for (const badId of ['', 'A', 'a-1', 'a_1', 'a 1', '1234567890123', 1]) {
      expect(cardPlayClean({
        type: 'quiz',
        ask: 'Pick?',
        choices: [{ id: badId, text: 'One' }, { id: 'b', text: 'Two' }],
        answer: 'b',
      })).toEqual({ ok: false, code: 'bad_choice_id' })
    }

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a12345678901', text: 'One' }, { id: 'b', text: 'Two' }],
      answer: 'a12345678901',
    }).ok).toBe(true)

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 'One' }, { id: 'a', text: 'Two' }],
      answer: 'a',
    })).toEqual({ ok: false, code: 'duplicate_choice_id' })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: '   ' }, { id: 'b', text: 'Two' }],
      answer: 'b',
    })).toEqual({ ok: false, code: 'choice_required' })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 99 }, { id: 'b', text: 'Two' }],
      answer: 'b',
    })).toEqual({ ok: false, code: 'choice_not_text' })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 'Central   Park' }, { id: 'b', text: 'central park' }],
      answer: 'a',
    })).toEqual({ ok: false, code: 'duplicate_choice_text' })

    expect(cardPlayClean({
      type: 'quiz',
      ask: 'Pick?',
      choices: [{ id: 'a', text: 'New\nYork' }, { id: 'b', text: 'NEW YORK' }],
      answer: 'a',
    })).toEqual({ ok: false, code: 'duplicate_choice_text' })

    expect(cardPlayClean({ ...VALID_QUIZ, answer: null })).toEqual({ ok: false, code: 'answer_required' })
    expect(cardPlayClean({ ...VALID_QUIZ, answer: '' })).toEqual({ ok: false, code: 'answer_required' })
    expect(cardPlayClean({ ...VALID_QUIZ, answer: 'z' })).toEqual({ ok: false, code: 'bad_answer' })
    expect(cardPlayClean({ ...VALID_QUIZ, answer: 'constructor' })).toEqual({ ok: false, code: 'bad_answer' })
    expect(cardPlayClean({ ...VALID_QUIZ, answer: 1 })).toEqual({ ok: false, code: 'bad_answer' })

    expect(cardPlayClean({ ...VALID_PHOTOQ, choices: [{ id: 'c1', text: 'Only one' }] })).toEqual({
      ok: false,
      code: 'too_few_choices',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, answer: 'missing' })).toEqual({ ok: false, code: 'bad_answer' })
  })

  it('normalizes truefalse choices and accepts boolean or string true/false answers', () => {
    const customChoices = [{ id: 'yes', text: 'Yes' }, { id: 'no', text: 'No' }]
    const expectedChoices = [
      { id: 'true', text: 'True' },
      { id: 'false', text: 'False' },
    ]
    expect(cardPlayClean({ type: 'truefalse', ask: 'True?', choices: customChoices, answer: true })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'truefalse', ask: 'True?', choices: expectedChoices, answer: 'true', explain: null },
    })
    expect(cardPlayClean({ type: 'truefalse', ask: 'False?', answer: false })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'truefalse', ask: 'False?', choices: expectedChoices, answer: 'false', explain: null },
    })
    expect(cardPlayClean({ type: 'truefalse', ask: 'Str?', answer: 'true' }).value.answer).toBe('true')
    expect(cardPlayClean({ type: 'truefalse', ask: 'Str?', answer: 'false' }).value.answer).toBe('false')

    expect(cardPlayClean({ type: 'truefalse', ask: 'No ans?' })).toEqual({ ok: false, code: 'answer_required' })
    expect(cardPlayClean({ type: 'truefalse', ask: 'Bad?', answer: 'True' })).toEqual({ ok: false, code: 'bad_answer' })
    expect(cardPlayClean({ type: 'truefalse', ask: 'Bad?', answer: 1 })).toEqual({ ok: false, code: 'bad_answer' })
    expect(cardPlayClean({ type: 'truefalse', ask: 'Bad?', answer: 'yes' })).toEqual({ ok: false, code: 'bad_answer' })
  })

  it('validates photoq photo: null or https photo object with optional credit and alt', () => {
    const nullPhoto = cardPlayClean({ ...VALID_PHOTOQ, photo: null })
    expect(nullPhoto.ok).toBe(true)
    expect(nullPhoto.value.photo).toBe(null)

    const omittedPhoto = cardPlayClean({ ...VALID_PHOTOQ, photo: undefined })
    expect(omittedPhoto.ok).toBe(true)
    expect(omittedPhoto.value.photo).toBe(null)

    const minimalPhoto = cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://Example.COM:443/pic.jpg', credit: '  ', alt: '' },
    })
    expect(minimalPhoto.ok).toBe(true)
    expect(minimalPhoto.value.photo).toEqual({
      url: 'https://example.com/pic.jpg',
      credit: null,
      alt: null,
    })

    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: '' })).toEqual({ ok: false, code: 'bad_photo' })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: 'https://example.com/pic.jpg' })).toEqual({
      ok: false,
      code: 'bad_photo',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: [] })).toEqual({ ok: false, code: 'bad_photo' })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: { url: 'http://example.com/pic.jpg' } })).toEqual({
      ok: false,
      code: 'bad_photo_url',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: { url: 'javascript:alert(1)' } })).toEqual({
      ok: false,
      code: 'bad_photo_url',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: { url: 'https://localhost/pic.jpg' } })).toEqual({
      ok: false,
      code: 'bad_photo_url',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: {} })).toEqual({ ok: false, code: 'bad_photo_url' })
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/pic.jpg', credit: 123 },
    })).toEqual({ ok: false, code: 'photo_credit_not_text' })
    expect(cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/pic.jpg', alt: {} },
    })).toEqual({ ok: false, code: 'photo_alt_not_text' })
  })

  it('validates challenge done and explain optional text fields', () => {
    expect(cardPlayClean({ type: 'challenge', ask: 'Touch the plaque' })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'challenge', ask: 'Touch the plaque', done: null },
    })
    expect(cardPlayClean({ type: 'challenge', ask: 'Touch the plaque', done: '   ' })).toEqual({
      ok: true,
      value: { id: null, rev: null, type: 'challenge', ask: 'Touch the plaque', done: null },
    })
    expect(cardPlayClean({ type: 'challenge', ask: 'Touch the plaque', done: 123 })).toEqual({
      ok: false,
      code: 'done_not_text',
    })

    expect(cardPlayClean({ ...VALID_QUIZ, explain: '   \n  ' }).value.explain).toBe(null)
    expect(cardPlayClean({ ...VALID_QUIZ, explain: 123 })).toEqual({ ok: false, code: 'explain_not_text' })
    expect(cardPlayClean({ type: 'truefalse', ask: 'Ok?', answer: true, explain: 123 })).toEqual({
      ok: false,
      code: 'explain_not_text',
    })
    expect(cardPlayClean({ ...VALID_PHOTOQ, explain: 123 })).toEqual({ ok: false, code: 'explain_not_text' })
  })

  it('keeps valid ids and clears invalid ids to null', () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440000'
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', id: uuid }).value.id).toBe(uuid)
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', id: 'ABC-123' }).value.id).toBe('ABC-123')
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', id: 'a'.repeat(64) }).value.id).toBe('a'.repeat(64))

    for (const badId of ['', 'a'.repeat(65), 'bad_id', 'bad id', 'bad!id', 123, {}]) {
      expect(cardPlayClean({ type: 'ask', ask: 'Hi?', id: badId }).value.id).toBe(null)
    }
  })

  it('keeps rev as second key when it is a safe whole number of 1 or more, otherwise null', () => {
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', rev: 1 }).value.rev).toBe(1)
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', rev: 12 }).value.rev).toBe(12)
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', rev: Number.MAX_SAFE_INTEGER }).value.rev).toBe(Number.MAX_SAFE_INTEGER)

    for (const badRev of [0, -1, 1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '1', true, null, undefined, {}, []]) {
      expect(cardPlayClean({ type: 'ask', ask: 'Hi?', rev: badRev }).value.rev).toBe(null)
    }
  })

  it('never turns a refused play into a valid one', () => {
    expect(cardPlayClean({ ...VALID_PHOTOQ, photo: { url: 'http://example.com/x.jpg' } }).ok).toBe(false)
    expect(cardPlayClean({ type: 'ask', ask: 'Hi?', kinds: ['text', 'unknown'] }).ok).toBe(false)
    expect(cardPlayClean({ ...VALID_QUIZ, answer: 'missing' }).ok).toBe(false)
  })
})

describe('cardPlayStamp', () => {
  it('returns null without calling newId when next is null', () => {
    const newId = vi.fn(() => 'gen-1')
    expect(cardPlayStamp(null, VALID_QUIZ, newId)).toBe(null)
    expect(cardPlayStamp(undefined, VALID_QUIZ, newId)).toBe(null)
    expect(newId).not.toHaveBeenCalled()
  })

  it('never trusts a client id on next and calls newId once when prev or prev.id is absent', () => {
    const next = cardPlayClean({ ...VALID_QUIZ, id: 'client-forged-id' }).value

    const gen1 = vi.fn(() => 'server-id-1')
    const s1 = cardPlayStamp(next, null, gen1)
    expect(s1.id).toBe('server-id-1')
    expect(gen1).toHaveBeenCalledTimes(1)

    const gen2 = vi.fn(() => 'server-id-2')
    const prevNoId = { ...next, id: null }
    const s2 = cardPlayStamp(next, prevNoId, gen2)
    expect(s2.id).toBe('server-id-2')
    expect(gen2).toHaveBeenCalledTimes(1)

    const gen3 = vi.fn(() => 'server-id-3')
    const prevReal = { ...next, id: 'prev-server-id' }
    const s3 = cardPlayStamp(next, prevReal, gen3)
    expect(s3.id).toBe('prev-server-id')
    expect(gen3).not.toHaveBeenCalled()
  })

  it('keeps prev.id when only choice order changes', () => {
    const prev = cardPlayClean(VALID_QUIZ).value
    const next = cardPlayClean({
      ...VALID_QUIZ,
      id: 'forged',
      choices: [
        { id: 'b', text: 'Manhattan Bridge' },
        { id: 'a', text: 'Brooklyn Bridge' },
      ],
    }).value
    const newId = vi.fn(() => 'new-id')
    const stamped = cardPlayStamp(next, prev, newId)
    expect(stamped.id).toBe('play-1')
    expect(stamped.choices.map((c) => c.id)).toEqual(['b', 'a'])
    expect(newId).not.toHaveBeenCalled()
  })

  it('keeps prev.id when explain, done, kinds, photo credit, or photo alt change', () => {
    const newId = vi.fn(() => 'should-not-call')

    const prevQuiz = cardPlayClean(VALID_QUIZ).value
    const nextQuiz = cardPlayClean({ ...VALID_QUIZ, id: null, explain: 'Updated explanation.' }).value
    expect(cardPlayStamp(nextQuiz, prevQuiz, newId).id).toBe('play-1')

    const prevChallenge = cardPlayClean({ id: 'ch-1', type: 'challenge', ask: 'Wave', done: 'Did it' }).value
    const nextChallenge = cardPlayClean({ id: null, type: 'challenge', ask: 'Wave', done: 'Waved' }).value
    expect(cardPlayStamp(nextChallenge, prevChallenge, newId).id).toBe('ch-1')

    const prevAsk = cardPlayClean({ id: 'ask-1', type: 'ask', ask: 'Thoughts?', kinds: ['text'] }).value
    const nextAsk = cardPlayClean({ id: null, type: 'ask', ask: 'Thoughts?', kinds: ['text', 'voice'] }).value
    expect(cardPlayStamp(nextAsk, prevAsk, newId).id).toBe('ask-1')

    const prevPq = cardPlayClean(VALID_PHOTOQ).value
    const nextPq = cardPlayClean({
      ...VALID_PHOTOQ,
      id: null,
      photo: { url: 'https://example.com/arch.jpg', credit: 'New Credit', alt: 'New Alt' },
      explain: 'New explain',
    }).value
    expect(cardPlayStamp(nextPq, prevPq, newId).id).toBe('play-2')

    const prevPqNull = cardPlayClean({ ...VALID_PHOTOQ, id: 'pq-null', photo: null }).value
    const nextPqNull = cardPlayClean({ ...VALID_PHOTOQ, id: null, photo: null, explain: 'Changed' }).value
    expect(cardPlayStamp(nextPqNull, prevPqNull, newId).id).toBe('pq-null')

    expect(newId).not.toHaveBeenCalled()
  })

  it('calls newId once when type, ask, choice text, choice id, choice count, answer, or photoq url changes', () => {
    const prevQuiz = cardPlayClean(VALID_QUIZ).value
    const changedCases = [
      cardPlayClean({ ...VALID_QUIZ, ask: 'Which bridge is tallest?' }).value,
      cardPlayClean({ ...VALID_QUIZ, answer: 'b' }).value,
      cardPlayClean({
        ...VALID_QUIZ,
        choices: [
          { id: 'a', text: 'Brooklyn Bridge!' },
          { id: 'b', text: 'Manhattan Bridge' },
        ],
      }).value,
      cardPlayClean({
        ...VALID_QUIZ,
        choices: [
          { id: 'x', text: 'Brooklyn Bridge' },
          { id: 'b', text: 'Manhattan Bridge' },
        ],
        answer: 'x',
      }).value,
      cardPlayClean({
        ...VALID_QUIZ,
        choices: [
          { id: 'a', text: 'Brooklyn Bridge' },
          { id: 'b', text: 'Manhattan Bridge' },
          { id: 'c', text: 'Williamsburg Bridge' },
        ],
      }).value,
      cardPlayClean({ type: 'ask', ask: VALID_QUIZ.ask }).value,
    ]
    for (const next of changedCases) {
      const newId = vi.fn(() => 'fresh-id')
      expect(cardPlayStamp(next, prevQuiz, newId).id).toBe('fresh-id')
      expect(newId).toHaveBeenCalledTimes(1)
    }

    const prevPq = cardPlayClean(VALID_PHOTOQ).value
    const newUrl = cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { url: 'https://example.com/other.jpg', credit: 'Jane Doe', alt: 'Stone arch at dusk' },
    }).value
    const genA = vi.fn(() => 'pq-fresh-a')
    expect(cardPlayStamp(newUrl, prevPq, genA).id).toBe('pq-fresh-a')
    expect(genA).toHaveBeenCalledTimes(1)

    const dropPhoto = cardPlayClean({ ...VALID_PHOTOQ, photo: null }).value
    const genB = vi.fn(() => 'pq-fresh-b')
    expect(cardPlayStamp(dropPhoto, prevPq, genB).id).toBe('pq-fresh-b')
    expect(genB).toHaveBeenCalledTimes(1)

    const genC = vi.fn(() => 'pq-fresh-c')
    expect(cardPlayStamp(prevPq, { ...dropPhoto, id: 'old-null-photo' }, genC).id).toBe('pq-fresh-c')
    expect(genC).toHaveBeenCalledTimes(1)
  })

  it('does not mutate next or prev', () => {
    const prev = cardPlayClean(VALID_QUIZ).value
    const next = cardPlayClean({ ...VALID_QUIZ, id: 'client-id' }).value
    const nextSnap = structuredClone(next)
    const prevSnap = structuredClone(prev)
    const stamped = cardPlayStamp(next, prev, () => 'gen')
    next.choices[0].text = 'Mutated'
    expect(stamped.choices[0].text).toBe('Brooklyn Bridge')
    expect(prev).toEqual(prevSnap)
    next.choices[0].text = 'Brooklyn Bridge'
    expect(next).toEqual(nextSnap)
  })

  it('sets rev from prev only and never trusts rev on next', () => {
    const next = cardPlayClean({ ...VALID_QUIZ, id: 'forged', rev: 99 }).value

    for (const missingPrev of [null, undefined, 'bad', 42, false, []]) {
      const stamped = cardPlayStamp(next, missingPrev, () => 'gen-id')
      expect(stamped.rev).toBe(1)
      expect(Object.keys(stamped).slice(0, 2)).toEqual(['id', 'rev'])
    }

    const prevSame = cardPlayClean({ ...VALID_QUIZ, id: 'p-1', rev: 4 }).value
    const stampedSame = cardPlayStamp(next, prevSame, () => 'unused')
    expect(stampedSame.id).toBe('p-1')
    expect(stampedSame.rev).toBe(4)

    const nextChanged = cardPlayClean({ ...VALID_QUIZ, rev: 99, explain: 'New explain' }).value
    const stampedChanged = cardPlayStamp(nextChanged, prevSame, () => 'unused')
    expect(stampedChanged.id).toBe('p-1')
    expect(stampedChanged.rev).toBe(5)
  })

  it('treats an invalid prev.rev as 0 and keeps unchanged rev at least 1', () => {
    const base = cardPlayClean(VALID_QUIZ).value
    const changed = cardPlayClean({ ...VALID_QUIZ, explain: 'Edited' }).value

    for (const badRev of [null, undefined, 0, -3, 1.5, '5', NaN, Number.MAX_SAFE_INTEGER + 1]) {
      const prev = { ...base, id: 'p-1', rev: badRev }
      const sameOut = cardPlayStamp(base, prev, () => 'unused')
      expect(sameOut.id).toBe('p-1')
      expect(sameOut.rev).toBe(1)

      const diffOut = cardPlayStamp(changed, prev, () => 'unused')
      expect(diffOut.id).toBe('p-1')
      expect(diffOut.rev).toBe(1)
    }
  })

  it('raises rev when anything changes including explain, done, kinds, credit, alt, or choice order, and on new id', () => {
    const prevQuiz = cardPlayClean({ ...VALID_QUIZ, id: 'q-1', rev: 3 }).value

    const explainOnly = cardPlayClean({ ...VALID_QUIZ, explain: 'Updated explanation.' }).value
    const outExplain = cardPlayStamp(explainOnly, prevQuiz, () => 'unused')
    expect(outExplain.id).toBe('q-1')
    expect(outExplain.rev).toBe(4)

    const orderOnly = cardPlayClean({
      ...VALID_QUIZ,
      choices: [
        { id: 'b', text: 'Manhattan Bridge' },
        { id: 'a', text: 'Brooklyn Bridge' },
      ],
    }).value
    const outOrder = cardPlayStamp(orderOnly, prevQuiz, () => 'unused')
    expect(outOrder.id).toBe('q-1')
    expect(outOrder.rev).toBe(4)

    const askChanged = cardPlayClean({ ...VALID_QUIZ, ask: 'Which bridge is widest?' }).value
    const outNewId = cardPlayStamp(askChanged, prevQuiz, () => 'q-2')
    expect(outNewId.id).toBe('q-2')
    expect(outNewId.rev).toBe(4)

    const prevChallenge = cardPlayClean({ id: 'ch-1', rev: 2, type: 'challenge', ask: 'Wave', done: 'Did it' }).value
    const sameChallenge = cardPlayClean({ type: 'challenge', ask: 'Wave', done: 'Did it' }).value
    const diffChallenge = cardPlayClean({ type: 'challenge', ask: 'Wave', done: 'Waved' }).value
    expect(cardPlayStamp(sameChallenge, prevChallenge, () => 'unused').rev).toBe(2)
    expect(cardPlayStamp(diffChallenge, prevChallenge, () => 'unused').rev).toBe(3)

    const prevAsk = cardPlayClean({ id: 'a-1', rev: 5, type: 'ask', ask: 'Hear?', kinds: ['text'] }).value
    const sameAsk = cardPlayClean({ type: 'ask', ask: 'Hear?', kinds: ['text'] }).value
    const diffAsk = cardPlayClean({ type: 'ask', ask: 'Hear?', kinds: ['text', 'voice'] }).value
    expect(cardPlayStamp(sameAsk, prevAsk, () => 'unused').rev).toBe(5)
    expect(cardPlayStamp(diffAsk, prevAsk, () => 'unused').rev).toBe(6)

    const prevPq = cardPlayClean({ ...VALID_PHOTOQ, id: 'pq-1', rev: 6 }).value
    const samePq = cardPlayClean(VALID_PHOTOQ).value
    const creditPq = cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { ...VALID_PHOTOQ.photo, credit: 'Other Credit' },
    }).value
    const altPq = cardPlayClean({
      ...VALID_PHOTOQ,
      photo: { ...VALID_PHOTOQ.photo, alt: 'Other Alt' },
    }).value
    expect(cardPlayStamp(samePq, prevPq, () => 'unused').rev).toBe(6)
    expect(cardPlayStamp(creditPq, prevPq, () => 'unused')).toMatchObject({ id: 'pq-1', rev: 7 })
    expect(cardPlayStamp(altPq, prevPq, () => 'unused')).toMatchObject({ id: 'pq-1', rev: 7 })

    const undone = cardPlayStamp(cardPlayClean(VALID_QUIZ).value, prevQuiz, () => 'unused')
    expect(cardPlayPublic(undone)).toEqual(cardPlayPublic(prevQuiz))
    expect(cardPlayPublic(outExplain)).not.toEqual(cardPlayPublic(prevQuiz))
  })

  it('gives a new id and keeps rev when prev matches content but has no valid id', () => {
    const next = cardPlayClean(VALID_QUIZ).value
    const prevNoId = { ...next, id: null, rev: 4 }
    const gen = vi.fn(() => 'fresh-id')
    const stamped = cardPlayStamp(next, prevNoId, gen)
    expect(stamped.id).toBe('fresh-id')
    expect(stamped.rev).toBe(4)
    expect(gen).toHaveBeenCalledTimes(1)

    const prevNoIdBadRev = { ...next, id: 'bad id!', rev: null }
    const stamped2 = cardPlayStamp(next, prevNoIdBadRev, () => 'fresh-id-2')
    expect(stamped2.id).toBe('fresh-id-2')
    expect(stamped2.rev).toBe(1)
  })
})

describe('cardPlayPublic', () => {
  it('returns null for null, non-objects, and unknown types', () => {
    expect(cardPlayPublic(null)).toBe(null)
    expect(cardPlayPublic(undefined)).toBe(null)
    expect(cardPlayPublic('quiz')).toBe(null)
    expect(cardPlayPublic([])).toBe(null)
    expect(cardPlayPublic({ type: 'unknown', ask: 'Hi?' })).toBe(null)
    expect(cardPlayPublic({ type: 'constructor', ask: 'Hi?' })).toBe(null)
  })

  it('returns only allowed public keys for all 7 types and never leaks answer, explain, or extra keys at any depth', () => {
    const dirtyPlays = [
      { id: '1', type: 'ask', ask: 'Q?', kinds: ['text', 'photo'], answer: 'leak', explain: 'leak', secret: 1 },
      { id: '2', type: 'photo', ask: 'Q?', kinds: ['photo'], answer: 'leak', explain: 'leak', secret: 1 },
      { id: '3', type: 'voice', ask: 'Q?', kinds: ['voice'], answer: 'leak', explain: 'leak', secret: 1 },
      {
        id: '4',
        type: 'quiz',
        ask: 'Q?',
        choices: [
          { id: 'a', text: 'A', answer: 'a', explain: 'leak', extra: true },
          { id: 'b', text: 'B', correct: false },
        ],
        answer: 'a',
        explain: 'Secret explanation',
        extraTop: 1,
      },
      {
        id: '5',
        type: 'truefalse',
        ask: 'Q?',
        choices: [{ id: 'true', text: 'True', extra: 1 }, { id: 'false', text: 'False', answer: 'true' }],
        answer: 'true',
        explain: 'Secret',
      },
      {
        id: '6',
        type: 'photoq',
        ask: 'Q?',
        photo: { url: 'https://example.com/a.jpg', credit: 'C', alt: 'A', answer: 'a', explain: 'e', secret: 1 },
        choices: [{ id: 'a', text: 'A', secret: 1 }, { id: 'b', text: 'B' }],
        answer: 'a',
        explain: 'Secret',
      },
      { id: '7', type: 'challenge', ask: 'Q?', done: 'Done', answer: 'done', explain: 'Secret', extra: 1 },
    ]

    for (const dirty of dirtyPlays) {
      const pub = cardPlayPublic(dirty)
      expect(pub).not.toBe(null)
      expect(hasKeyDeep(pub, ['answer', 'explain', 'secret', 'extra', 'extraTop', 'correct'])).toBe(false)
    }

    const quizPub = cardPlayPublic(dirtyPlays[3])
    expect(quizPub).toEqual({
      id: '4',
      rev: null,
      type: 'quiz',
      ask: 'Q?',
      choices: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
    })
    expect(Object.keys(quizPub)).toEqual(['id', 'rev', 'type', 'ask', 'choices'])
    expect(Object.keys(quizPub.choices[0])).toEqual(['id', 'text'])

    const pqPub = cardPlayPublic(dirtyPlays[5])
    expect(pqPub).toEqual({
      id: '6',
      rev: null,
      type: 'photoq',
      ask: 'Q?',
      photo: { url: 'https://example.com/a.jpg', credit: 'C', alt: 'A' },
      choices: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
    })
    expect(Object.keys(pqPub)).toEqual(['id', 'rev', 'type', 'ask', 'photo', 'choices'])
    expect(Object.keys(pqPub.photo)).toEqual(['url', 'credit', 'alt'])

    expect(cardPlayPublic({ ...VALID_PHOTOQ, photo: null }).photo).toBe(null)
  })

  it('carries rev second on every play type and normalizes invalid rev to null', () => {
    const samples = [
      { id: '1', rev: 3, type: 'ask', ask: 'Q?', kinds: ['text'] },
      { id: '2', rev: 4, type: 'photo', ask: 'Q?', kinds: ['photo'] },
      { id: '3', rev: 5, type: 'voice', ask: 'Q?', kinds: ['voice'] },
      { ...VALID_QUIZ, rev: 6 },
      { id: '5', rev: 7, type: 'truefalse', ask: 'Q?', answer: 'true' },
      { ...VALID_PHOTOQ, rev: 8 },
      { id: '7', rev: 9, type: 'challenge', ask: 'Q?', done: 'Done' },
    ]
    for (const s of samples) {
      const pub = cardPlayPublic(s)
      expect(Object.keys(pub).slice(0, 2)).toEqual(['id', 'rev'])
      expect(pub.rev).toBe(s.rev)
    }

    for (const badRev of [0, -2, 1.5, '2', NaN, Number.MAX_SAFE_INTEGER + 1, null, undefined]) {
      expect(cardPlayPublic({ ...VALID_QUIZ, rev: badRev }).rev).toBe(null)
    }
  })
})

describe('cardPlayKey', () => {
  it('returns { play_id, type, answer, explain } without rev for quiz, truefalse, and photoq', () => {
    const q = cardPlayClean({ ...VALID_QUIZ, rev: 5 }).value
    const kq = cardPlayKey(q)
    expect(kq).toEqual({
      play_id: 'play-1',
      type: 'quiz',
      answer: 'a',
      explain: 'Opened in 1883.\nDesigned by Roebling.',
    })
    expect(Object.keys(kq)).toEqual(['play_id', 'type', 'answer', 'explain'])
    expect('rev' in kq).toBe(false)

    const tf = cardPlayClean({ id: 'tf-1', type: 'truefalse', ask: 'True?', answer: false }).value
    expect(cardPlayKey(tf)).toEqual({
      play_id: 'tf-1',
      type: 'truefalse',
      answer: 'false',
      explain: null,
    })

    const pq = cardPlayClean(VALID_PHOTOQ).value
    expect(cardPlayKey(pq)).toEqual({
      play_id: 'play-2',
      type: 'photoq',
      answer: 'c1',
      explain: 'Built in 1899.',
    })
  })

  it('returns null for post plays, challenge, unknown types, and null', () => {
    expect(cardPlayKey(null)).toBe(null)
    expect(cardPlayKey(undefined)).toBe(null)
    expect(cardPlayKey(cardPlayClean({ type: 'ask', ask: 'Q?' }).value)).toBe(null)
    expect(cardPlayKey(cardPlayClean({ type: 'photo', ask: 'Q?' }).value)).toBe(null)
    expect(cardPlayKey(cardPlayClean({ type: 'voice', ask: 'Q?' }).value)).toBe(null)
    expect(cardPlayKey(cardPlayClean({ type: 'challenge', ask: 'Q?' }).value)).toBe(null)
    expect(cardPlayKey({ type: 'unknown', answer: 'a' })).toBe(null)
  })
})

describe('cardPlayGrade and cardPlayHasChoice', () => {
  it('grades valid choices against a key and refuses missing key or bad choice', () => {
    const key = cardPlayKey(cardPlayClean(VALID_QUIZ).value)
    expect(cardPlayGrade(key, 'a')).toEqual({
      ok: true,
      value: { correct: true, answer: 'a', explain: 'Opened in 1883.\nDesigned by Roebling.' },
    })
    expect(cardPlayGrade(key, 'b')).toEqual({
      ok: true,
      value: { correct: false, answer: 'a', explain: 'Opened in 1883.\nDesigned by Roebling.' },
    })
    expect(cardPlayGrade({ play_id: 'x', type: 'truefalse', answer: 'true', explain: null }, 'true')).toEqual({
      ok: true,
      value: { correct: true, answer: 'true', explain: null },
    })

    expect(cardPlayGrade(null, 'a')).toEqual({ ok: false, code: 'no_key' })
    expect(cardPlayGrade(undefined, 'a')).toEqual({ ok: false, code: 'no_key' })
    expect(cardPlayGrade({ type: 'challenge', answer: 'done' }, 'done')).toEqual({ ok: false, code: 'no_key' })

    for (const badChoice of [null, undefined, '', 123, true, false, {}, []]) {
      expect(cardPlayGrade(key, badChoice)).toEqual({ ok: false, code: 'bad_choice' })
    }
  })

  it('checks valid choices on public plays without being fooled by inherited Object names', () => {
    const pubQuiz = cardPlayPublic(cardPlayClean(VALID_QUIZ).value)
    expect(cardPlayHasChoice(pubQuiz, 'a')).toBe(true)
    expect(cardPlayHasChoice(pubQuiz, 'b')).toBe(true)
    expect(cardPlayHasChoice(pubQuiz, 'c')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, 'constructor')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, '__proto__')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, 'toString')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, 'valueOf')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, 'hasOwnProperty')).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, null)).toBe(false)
    expect(cardPlayHasChoice(pubQuiz, '')).toBe(false)

    const pubTf = cardPlayPublic(cardPlayClean({ type: 'truefalse', ask: 'True?', answer: true }).value)
    expect(cardPlayHasChoice(pubTf, 'true')).toBe(true)
    expect(cardPlayHasChoice(pubTf, 'false')).toBe(true)
    expect(cardPlayHasChoice(pubTf, true)).toBe(false)
    expect(cardPlayHasChoice(pubTf, 'constructor')).toBe(false)

    const pubPq = cardPlayPublic(cardPlayClean(VALID_PHOTOQ).value)
    expect(cardPlayHasChoice(pubPq, 'c1')).toBe(true)
    expect(cardPlayHasChoice(pubPq, '__proto__')).toBe(false)

    const pubChallenge = cardPlayPublic(cardPlayClean({ type: 'challenge', ask: 'Find it' }).value)
    expect(cardPlayHasChoice(pubChallenge, 'done')).toBe(true)
    expect(cardPlayHasChoice(pubChallenge, 'other')).toBe(false)
    expect(cardPlayHasChoice(pubChallenge, 'constructor')).toBe(false)
    expect(cardPlayHasChoice(pubChallenge, '__proto__')).toBe(false)
    expect(cardPlayHasChoice(pubChallenge, '')).toBe(false)

    const pubAsk = cardPlayPublic(cardPlayClean({ type: 'ask', ask: 'Q?' }).value)
    expect(cardPlayHasChoice(pubAsk, 'done')).toBe(false)
    expect(cardPlayHasChoice(null, 'a')).toBe(false)
  })
})

describe('cardPlayIsPost and cardPlayIsClosed', () => {
  it('classifies post plays, closed plays, and null', () => {
    for (const type of CARD_POST_PLAYS) {
      expect(cardPlayIsPost({ type })).toBe(true)
      expect(cardPlayIsClosed({ type })).toBe(false)
    }
    for (const type of CARD_CLOSED_PLAYS) {
      expect(cardPlayIsPost({ type })).toBe(false)
      expect(cardPlayIsClosed({ type })).toBe(true)
    }
    for (const other of [null, undefined, {}, { type: 'other' }, { type: 'constructor' }, 'ask', 'quiz']) {
      expect(cardPlayIsPost(other)).toBe(false)
      expect(cardPlayIsClosed(other)).toBe(false)
    }
  })
})

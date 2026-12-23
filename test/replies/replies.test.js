import { describe, expect, it } from 'vitest'
import {
  CARD_REPLY_LIMITS, cardRepliesForCard, cardReplyCleanCardId, cardReplyCleanNote, cardReplyCleanPayload, cardReplyEnabled,
} from '../../replies/index.js'

const ID = '11111111-2222-3333-4444-55555555abcd'

describe('replies', () => {
  it('a saved answer wins, else the app\'s default, else off', () => {
    expect(cardReplyEnabled(false, { appDefault: true })).toBe(false)
    expect(cardReplyEnabled(true)).toBe(true)
    for (const unset of [undefined, null, '', 'false', 0]) {
      expect(cardReplyEnabled(unset, { appDefault: true })).toBe(true)
      expect(cardReplyEnabled(unset)).toBe(false)
    }
  })

  it('cleans a note, keeps its line breaks and refuses what is too long or not text', () => {
    expect(CARD_REPLY_LIMITS).toEqual({ noteMax: 600, perExperience: 10, uploadsPerExperience: 6 })
    expect(Object.isFrozen(CARD_REPLY_LIMITS)).toBe(true)
    expect(cardReplyCleanNote('  Hi\r\nthere\u0000 ')).toEqual({ ok: true, value: 'Hi\nthere' })
    expect(cardReplyCleanNote(' \n ')).toEqual({ ok: true, value: null })
    expect(cardReplyCleanNote('x'.repeat(600)).ok).toBe(true)
    expect(cardReplyCleanNote('x'.repeat(601))).toEqual({ ok: false, code: 'note_too_long' })
    expect(cardReplyCleanNote(5)).toEqual({ ok: false, code: 'note_not_text' })
  })

  it('takes a card id in any case, or none', () => {
    expect(cardReplyCleanCardId(ID.toUpperCase())).toEqual({ ok: true, value: ID })
    for (const none of [null, undefined, '', '  ']) expect(cardReplyCleanCardId(none)).toEqual({ ok: true, value: null })
    for (const bad of ['nope', 5, {}]) expect(cardReplyCleanCardId(bad)).toEqual({ ok: false, code: 'bad_card_id' })
  })

  it('checks the whole reply and needs something in it', () => {
    for (const bad of [null, undefined, 'x', []]) expect(cardReplyCleanPayload(bad)).toEqual({ ok: false, code: 'bad_body' })
    expect(cardReplyCleanPayload({ card_id: ID, note: ' ' })).toEqual({ ok: false, code: 'empty' })
    expect(cardReplyCleanPayload({ card_id: ID, note: 'Nice bench', extra: 1 }))
      .toEqual({ ok: true, value: { card_id: ID, note: 'Nice bench', photo_url: null, voice_url: null } })
    expect(cardReplyCleanPayload({ voice_url: ' https://a.example/v.webm ' }).value.voice_url).toBe('https://a.example/v.webm')
    expect(cardReplyCleanPayload({ photo_url: 'http://a.example/p.jpg' })).toEqual({ ok: false, code: 'bad_photo_url' })
    expect(cardReplyCleanPayload({ voice_url: 'javascript:1' })).toEqual({ ok: false, code: 'bad_voice_url' })
  })

  it('a url the host refuses is an error, even beside a good note', () => {
    const none = () => null
    expect(cardReplyCleanPayload({ note: 'Hi', photo_url: 'https://x.example/p' }, { cleanPhoto: none })).toEqual({ ok: false, code: 'bad_photo_url' })
    expect(cardReplyCleanPayload({ note: 'Hi', voice_url: 'https://x.example/v' }, { cleanVoice: none })).toEqual({ ok: false, code: 'bad_voice_url' })
    expect(cardReplyCleanPayload({ photo_url: 'p1' }, { cleanPhoto: (u) => `https://cdn.example/${u}` }).value.photo_url).toBe('https://cdn.example/p1')
  })

  it('finds one card\'s replies in order', () => {
    const list = [{ id: 1, card_id: ID }, null, { id: 2, card_id: null }, { id: 3, card_id: ID.toUpperCase() }]
    expect(cardRepliesForCard(list, ID).map((r) => r.id)).toEqual([1, 3])
    expect(cardRepliesForCard(list, null)).toEqual([])
    expect(cardRepliesForCard(null, ID)).toEqual([])
  })
})

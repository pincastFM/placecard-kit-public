import { describe, it, expect } from 'vitest'
import {
  CARD_SOURCES_MAX,
  CARD_SOURCES_LIMITS,
  cardHttpsUrl,
  cardSourcesClean,
} from '../../play/index.js'

describe('utils/cardSources.js constants', () => {
  it('exports frozen source limits', () => {
    expect(CARD_SOURCES_MAX).toBe(4)
    expect(CARD_SOURCES_LIMITS).toEqual({ max: 4, title: 120, url: 1000 })
    expect(Object.isFrozen(CARD_SOURCES_LIMITS)).toBe(true)
  })
})

describe('cardHttpsUrl', () => {
  it('accepts valid https urls and returns the parsed href', () => {
    expect(cardHttpsUrl('https://Example.COM/Path?a=1#top')).toBe('https://example.com/Path?a=1#top')
    expect(cardHttpsUrl('https://en.wikipedia.org')).toBe('https://en.wikipedia.org/')
    expect(cardHttpsUrl('  https://example.com/page  ')).toBe('https://example.com/page')
    expect(cardHttpsUrl('https://example.com/@author/note')).toBe('https://example.com/@author/note')
  })

  it('allows explicit port 443 and refuses any other port', () => {
    expect(cardHttpsUrl('https://example.com:443/page')).toBe('https://example.com/page')
    expect(cardHttpsUrl('https://example.com:8443/page')).toBe(null)
    expect(cardHttpsUrl('https://example.com:80/page')).toBe(null)
    expect(cardHttpsUrl('https://example.com:0/page')).toBe(null)
  })

  it('refuses non-strings and empty values', () => {
    expect(cardHttpsUrl(null)).toBe(null)
    expect(cardHttpsUrl(undefined)).toBe(null)
    expect(cardHttpsUrl(123)).toBe(null)
    expect(cardHttpsUrl({})).toBe(null)
    expect(cardHttpsUrl('')).toBe(null)
    expect(cardHttpsUrl('   ')).toBe(null)
  })

  it('refuses javascript:, data:, http:, and protocol-relative //host urls', () => {
    expect(cardHttpsUrl('javascript:alert(1)')).toBe(null)
    expect(cardHttpsUrl('data:text/html,<h1>hi</h1>')).toBe(null)
    expect(cardHttpsUrl('http://example.com/page')).toBe(null)
    expect(cardHttpsUrl('//example.com/page')).toBe(null)
    expect(cardHttpsUrl('ftp://example.com/file')).toBe(null)
    expect(cardHttpsUrl('https:example.com/page')).toBe(null)
  })

  it('refuses user name or password in the authority', () => {
    expect(cardHttpsUrl('https://user@example.com/page')).toBe(null)
    expect(cardHttpsUrl('https://user:pass@example.com/page')).toBe(null)
    expect(cardHttpsUrl('https://:pass@example.com/page')).toBe(null)
    expect(cardHttpsUrl('https://@example.com/page')).toBe(null)
  })

  it('refuses hosts without a valid dotted name', () => {
    expect(cardHttpsUrl('https://localhost')).toBe(null)
    expect(cardHttpsUrl('https://localhost/page')).toBe(null)
    expect(cardHttpsUrl('https://intranet/page')).toBe(null)
    expect(cardHttpsUrl('https://.')).toBe(null)
    expect(cardHttpsUrl('https://..')).toBe(null)
    expect(cardHttpsUrl('https://.example.com')).toBe(null)
    expect(cardHttpsUrl('https://example.com.')).toBe(null)
    expect(cardHttpsUrl('https://a..b.com')).toBe(null)
  })

  it('refuses control characters including a tab inside the scheme or path', () => {
    expect(cardHttpsUrl('ht\ttps://example.com/page')).toBe(null)
    expect(cardHttpsUrl('\thttps://example.com/page')).toBe(null)
    expect(cardHttpsUrl('https://example.com/a\tb')).toBe(null)
    expect(cardHttpsUrl('https://example.com/page\n')).toBe(null)
    expect(cardHttpsUrl('https://example.com/a\rb')).toBe(null)
    expect(cardHttpsUrl('https://example.com/a\u0000b')).toBe(null)
    expect(cardHttpsUrl('https://example.com/a\u007fb')).toBe(null)
  })

  it('refuses spaces inside the url', () => {
    expect(cardHttpsUrl('https://example.com/a b')).toBe(null)
    expect(cardHttpsUrl('https://exa mple.com/a')).toBe(null)
    expect(cardHttpsUrl('https://example.com/a\u00a0b')).toBe(null)
  })

  it('refuses over-long urls at default and custom limits', () => {
    const base = 'https://example.com/'
    const exact = base + 'a'.repeat(CARD_SOURCES_LIMITS.url - base.length)
    const tooLong = exact + 'a'
    expect(cardHttpsUrl(exact)).toBe(exact)
    expect(cardHttpsUrl(tooLong)).toBe(null)
    expect(cardHttpsUrl('https://example.com/ab', 22)).toBe('https://example.com/ab')
    expect(cardHttpsUrl('https://example.com/abc', 22)).toBe(null)
    expect(cardHttpsUrl('https://example.com', 19)).toBe(null)
    expect(cardHttpsUrl('https://example.com/a', 0)).toBe(null)
  })
})

describe('cardSourcesClean', () => {
  it('returns an empty list for null, undefined or an empty list', () => {
    expect(cardSourcesClean(null)).toEqual({ ok: true, value: [] })
    expect(cardSourcesClean(undefined)).toEqual({ ok: true, value: [] })
    expect(cardSourcesClean([])).toEqual({ ok: true, value: [] })
  })

  it('refuses non-array input', () => {
    expect(cardSourcesClean('https://example.com')).toEqual({ ok: false, code: 'bad_sources', index: null })
    expect(cardSourcesClean({})).toEqual({ ok: false, code: 'bad_sources', index: null })
    expect(cardSourcesClean(42)).toEqual({ ok: false, code: 'bad_sources', index: null })
  })

  it('cleans up to 4 entries with fixed keys and does not mutate input', () => {
    const input = [
      { url: 'https://Example.COM/1', title: '  First\r\nLine\u0000  ', extra: 'drop' },
      { title: 'Second\nSource', url: 'https://example.com:443/2' },
      { title: 'Third', url: 'https://example.com/3' },
      { title: 'Fourth', url: 'https://example.com/4' },
    ]
    const snapshot = structuredClone(input)
    const res = cardSourcesClean(input)
    expect(res).toEqual({
      ok: true,
      value: [
        { title: 'First Line', url: 'https://example.com/1' },
        { title: 'Second Source', url: 'https://example.com/2' },
        { title: 'Third', url: 'https://example.com/3' },
        { title: 'Fourth', url: 'https://example.com/4' },
      ],
    })
    expect(Object.keys(res.value[0])).toEqual(['title', 'url'])
    expect(input).toEqual(snapshot)
  })

  it('turns a tab inside a source title into one space while stripping other control characters', () => {
    expect(cardSourcesClean([
      { title: 'a\tb', url: 'https://example.com/1' },
      { title: '\tPart\t1\u0000\t', url: 'https://example.com/2' },
    ])).toEqual({
      ok: true,
      value: [
        { title: 'a b', url: 'https://example.com/1' },
        { title: 'Part 1', url: 'https://example.com/2' },
      ],
    })
    expect(cardSourcesClean([
      { title: 'Tab url', url: 'https://example.com/a\tb' },
    ])).toEqual({ ok: false, code: 'bad_url', index: 0 })
  })

  it('refuses more than 4 entries instead of cutting them', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({
      title: `Source ${i + 1}`,
      url: `https://example.com/${i + 1}`,
    }))
    expect(cardSourcesClean(five)).toEqual({ ok: false, code: 'too_many_sources', index: null })
  })

  it('refuses non-plain-object entries with their index', () => {
    const list = [
      { title: 'Good', url: 'https://example.com/1' },
      null,
    ]
    expect(cardSourcesClean(list)).toEqual({ ok: false, code: 'bad_source', index: 1 })
    expect(cardSourcesClean([[]])).toEqual({ ok: false, code: 'bad_source', index: 0 })
    expect(cardSourcesClean([new Date()])).toEqual({ ok: false, code: 'bad_source', index: 0 })
  })

  it('refuses missing, blank, non-string, or over-long titles with their index', () => {
    expect(cardSourcesClean([
      { title: 'Ok', url: 'https://example.com/1' },
      { title: '   \n\u0007  ', url: 'https://example.com/2' },
    ])).toEqual({ ok: false, code: 'title_required', index: 1 })

    expect(cardSourcesClean([{ url: 'https://example.com/1' }])).toEqual({
      ok: false,
      code: 'title_required',
      index: 0,
    })

    expect(cardSourcesClean([{ title: 123, url: 'https://example.com/1' }])).toEqual({
      ok: false,
      code: 'title_not_text',
      index: 0,
    })

    const maxEmoji = '😀'.repeat(CARD_SOURCES_LIMITS.title)
    expect(cardSourcesClean([{ title: maxEmoji, url: 'https://example.com/1' }])).toEqual({
      ok: true,
      value: [{ title: maxEmoji, url: 'https://example.com/1' }],
    })

    expect(cardSourcesClean([
      { title: 'Ok', url: 'https://example.com/1' },
      { title: 'Ok 2', url: 'https://example.com/2' },
      { title: maxEmoji + '😀', url: 'https://example.com/3' },
    ])).toEqual({ ok: false, code: 'title_too_long', index: 2 })
  })

  it('refuses invalid urls with their index', () => {
    expect(cardSourcesClean([
      { title: 'Ok', url: 'https://example.com/1' },
      { title: 'Bad', url: 'http://example.com/2' },
    ])).toEqual({ ok: false, code: 'bad_url', index: 1 })

    expect(cardSourcesClean([{ title: 'Missing', url: '' }])).toEqual({
      ok: false,
      code: 'bad_url',
      index: 0,
    })
  })

  it('refuses duplicate urls after URL parsing with the later entry index', () => {
    expect(cardSourcesClean([
      { title: 'First', url: 'https://Example.com/page' },
      { title: 'Other', url: 'https://example.com/other' },
      { title: 'Dup', url: 'https://example.com:443/page' },
    ])).toEqual({ ok: false, code: 'duplicate_url', index: 2 })

    expect(cardSourcesClean([
      { title: 'Root A', url: 'https://example.com' },
      { title: 'Root B', url: 'https://example.com/' },
    ])).toEqual({ ok: false, code: 'duplicate_url', index: 1 })
  })
})

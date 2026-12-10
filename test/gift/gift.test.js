// The gift subpath: a walk given as a gift, its From, To, contact and note fields cleaned and checked, and the text
// message and email links that send it. The isEmail and isPhone cases are GTFO's own (composables/useGtfo.js), where
// these checks ran first.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CONTRACT_VERSION, GIFT_LIMITS, cleanName, cleanNote, giftFields, isApple, isEmail, isPhone, mailHref, smsHref,
} from '../../gift/index.js'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.0 Mobile/15E148 Safari/604.1',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:127.0) Gecko/20100101 Firefox/127.0',
  macEdge: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
}
const apple = { userAgent: UA.iphone }
const android = { userAgent: UA.android }

describe('GIFT_LIMITS', () => {
  it('is 80 for a name, 255 for the contact and 600 for the note', () => {
    expect(GIFT_LIMITS).toEqual({ name: 80, contact: 255, note: 600 })
  })
  it('is frozen', () => {
    expect(Object.isFrozen(GIFT_LIMITS)).toBe(true)
    expect(() => { GIFT_LIMITS.name = 200 }).toThrow(TypeError)
    expect(GIFT_LIMITS.name).toBe(80)
  })
})

describe('cleanName', () => {
  it('takes control characters out', () => {
    expect(cleanName('An\u0000n\u0007\u001F\u007F')).toBe('Ann')
    expect(cleanName('Bo\u000B\u000C')).toBe('Bo')
  })
  it('makes each run of spaces, tabs and line breaks one space', () => {
    expect(cleanName('Ann   \t Lee')).toBe('Ann Lee')
    expect(cleanName('Ann\r\n\nLee')).toBe('Ann Lee')
  })
  it('trims', () => {
    expect(cleanName('  \n Ann Lee \t ')).toBe('Ann Lee')
  })
  it("is '' for null, undefined or nothing", () => {
    expect(cleanName(null)).toBe('')
    expect(cleanName(undefined)).toBe('')
    expect(cleanName()).toBe('')
    expect(cleanName('   ')).toBe('')
  })
})

describe('cleanNote', () => {
  it('reads CRLF and a lone CR as one line break', () => {
    expect(cleanNote('one\r\ntwo\rthree')).toBe('one\ntwo\nthree')
  })
  it('keeps single and double line breaks', () => {
    expect(cleanNote('Dear Bo,\nA walk for you.\n\nLove, Ann')).toBe('Dear Bo,\nA walk for you.\n\nLove, Ann')
  })
  it('collapses three or more line breaks to two', () => {
    expect(cleanNote('a\n\n\nb\n\n\n\n\nc')).toBe('a\n\nb\n\nc')
    expect(cleanNote('a\r\n\r\n\r\nb')).toBe('a\n\nb')
    expect(cleanNote('a\n  \n\t \nb')).toBe('a\n\nb')
  })
  it("drops each line's trailing spaces and tabs, and keeps its leading ones", () => {
    expect(cleanNote('a   \nb\t\t\n  c ')).toBe('a\nb\n  c')
  })
  it('takes control characters out, and keeps tabs inside a line', () => {
    expect(cleanNote('hi\u0000\u0008 there\u000B\u000C\u001F\u007F')).toBe('hi there')
    expect(cleanNote('a\tb')).toBe('a\tb')
  })
  it("trims, and is '' for null or undefined", () => {
    expect(cleanNote('\n\n  note  \n\n')).toBe('note')
    expect(cleanNote(null)).toBe('')
    expect(cleanNote(undefined)).toBe('')
  })
})

describe('isEmail and isPhone', () => {
  it('reads an email address', () => {
    expect(isEmail('a@b.co')).toBe(true)
    expect(isEmail('  ann.lee+walks@example.org ')).toBe(true)
    expect(isEmail('a@b')).toBe(false)
    expect(isEmail('a b@c.co')).toBe(false)
    expect(isEmail('a@@b.co')).toBe(false)
    expect(isEmail('')).toBe(false)
    expect(isEmail(null)).toBe(false)
    expect(isEmail(undefined)).toBe(false)
  })
  it('reads a phone number: seven digits or more, with spaces, dots, dashes, brackets and +', () => {
    expect(isPhone('+1 (212) 555-0100')).toBe(true)
    expect(isPhone('212.555.0100')).toBe(true)
    expect(isPhone(' 2125550100 ')).toBe(true)
    expect(isPhone('1234567')).toBe(true)
    expect(isPhone('12345')).toBe(false)
    expect(isPhone('123-456')).toBe(false)
    expect(isPhone('(((-))) ...')).toBe(false)
    expect(isPhone('212 555 01OO')).toBe(false)
    expect(isPhone('')).toBe(false)
    expect(isPhone(null)).toBe(false)
  })
  it('an email address is never a phone number', () => {
    expect(isPhone('a@b.co')).toBe(false)
    expect(isEmail('2125550100@txt.example.com')).toBe(true)
    expect(isPhone('2125550100@txt.example.com')).toBe(false)
  })
})

describe('giftFields', () => {
  it('takes null for the input and the options as it takes nothing (a server can pass a JSON null)', () => {
    expect(giftFields(null).errors).toEqual({ from: 'required', to: 'required' })
    expect(giftFields(null, null).ok).toBe(false)
    expect(giftFields({ from: 'A', to: 'B' }, null).ok).toBe(true)
  })
  const empty = { from: '', to: '', contact: '', email: '', phone: '', note: '' }

  it('needs From and To, by default', () => {
    expect(giftFields({})).toEqual({ ...empty, errors: { from: 'required', to: 'required' }, ok: false })
    expect(giftFields()).toEqual({ ...empty, errors: { from: 'required', to: 'required' }, ok: false })
    expect(giftFields({ from: '   ', to: '\n' }).errors).toEqual({ from: 'required', to: 'required' })
    expect(giftFields({ from: 'Ann' }).errors).toEqual({ to: 'required' })
  })
  it('returns the clean values and ok, with no errors', () => {
    const got = giftFields({ from: '  Ann \n Lee ', to: 'Bo\u0000', contact: '', note: 'For you.\r\n\r\n\r\nAnn  ' })
    expect(got).toEqual({ ...empty, from: 'Ann Lee', to: 'Bo', note: 'For you.\n\nAnn', errors: {}, ok: true })
  })
  it('lets From or To go empty with requireFrom: false or requireTo: false', () => {
    expect(giftFields({ to: 'Bo' }, { requireFrom: false })).toMatchObject({ errors: {}, ok: true })
    expect(giftFields({ from: 'Ann' }, { requireTo: false })).toMatchObject({ errors: {}, ok: true })
    expect(giftFields({}, { requireFrom: false, requireTo: false })).toMatchObject({ errors: {}, ok: true })
    expect(giftFields({}, { requireFrom: false }).errors).toEqual({ to: 'required' })
  })
  it('a name over 80 characters is too_long; exactly 80 is fine, counted once clean', () => {
    const long = 'x'.repeat(81)
    expect(giftFields({ from: long, to: long }).errors).toEqual({ from: 'too_long', to: 'too_long' })
    expect(giftFields({ from: 'x'.repeat(80), to: 'y'.repeat(80) })).toMatchObject({ errors: {}, ok: true })
    expect(giftFields({ from: `  ${'x'.repeat(80)}  `, to: 'Bo' }).ok).toBe(true)
    expect(giftFields({ to: long }, { requireFrom: false }).errors).toEqual({ to: 'too_long' })
  })
  it('a contact over 255 characters is too_long; exactly 255 is fine', () => {
    const at255 = `${'a'.repeat(249)}@b.com`
    const at256 = `${'a'.repeat(250)}@b.com`
    expect(at255).toHaveLength(255)
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: at255 })).toMatchObject({ email: at255, errors: {}, ok: true })
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: at256 })).toMatchObject({ errors: { contact: 'too_long' }, ok: false })
  })
  it('a note over 600 characters is too_long; exactly 600 is fine, counted once clean', () => {
    expect(giftFields({ from: 'Ann', to: 'Bo', note: 'n'.repeat(601) })).toMatchObject({ errors: { note: 'too_long' }, ok: false })
    expect(giftFields({ from: 'Ann', to: 'Bo', note: 'n'.repeat(600) })).toMatchObject({ errors: {}, ok: true })
    expect(giftFields({ from: 'Ann', to: 'Bo', note: `${'n'.repeat(600)}  \n\n\n` }).ok).toBe(true)
  })
  it('a contact that is neither an email address nor a phone number is not_contact', () => {
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: 'hello' })).toEqual({
      ...empty, from: 'Ann', to: 'Bo', contact: 'hello', errors: { contact: 'not_contact' }, ok: false,
    })
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: '12345' }).errors).toEqual({ contact: 'not_contact' })
  })
  it('gives the contact again as email or as phone, never both', () => {
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: ' bo@example.com\u0000 ' })).toMatchObject({
      contact: 'bo@example.com', email: 'bo@example.com', phone: '', errors: {}, ok: true,
    })
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: '+1 (212) 555-0100' })).toMatchObject({
      contact: '+1 (212) 555-0100', email: '', phone: '+1 (212) 555-0100', errors: {}, ok: true,
    })
    expect(giftFields({ from: 'Ann', to: 'Bo', contact: '2125550100@txt.example.com' })).toMatchObject({
      email: '2125550100@txt.example.com', phone: '',
    })
  })
  it('lists every failing field at once, and ok is false while any fails', () => {
    const got = giftFields({ from: '', to: 'y'.repeat(81), contact: 'hello', note: 'n'.repeat(601) })
    expect(got.errors).toEqual({ from: 'required', to: 'too_long', contact: 'not_contact', note: 'too_long' })
    expect(got.ok).toBe(false)
  })
})

describe('isApple', () => {
  it('is true on an iPhone or iPad, and in Safari on a Mac', () => {
    expect(isApple({ userAgent: UA.iphone })).toBe(true)
    expect(isApple({ userAgent: UA.ipad })).toBe(true)
    expect(isApple({ userAgent: UA.macSafari })).toBe(true)
  })
  it('is false in Chrome, Firefox or Edge on a Mac, and on Android', () => {
    expect(isApple({ userAgent: UA.macChrome })).toBe(false)
    expect(isApple({ userAgent: UA.macFirefox })).toBe(false)
    expect(isApple({ userAgent: UA.macEdge })).toBe(false)
    expect(isApple({ userAgent: UA.android })).toBe(false)
  })
  it('is false with no navigator, no user agent, or in Node', () => {
    expect(isApple(undefined)).toBe(false)
    expect(isApple(null)).toBe(false)
    expect(isApple({})).toBe(false)
    expect(isApple()).toBe(false)
  })
})

describe('smsHref', () => {
  it("puts the body after & on Apple and after ? elsewhere", () => {
    expect(smsHref('2125550100', 'Ann gave you a walk', apple)).toBe('sms:2125550100&body=Ann%20gave%20you%20a%20walk')
    expect(smsHref('2125550100', 'Ann gave you a walk', android)).toBe('sms:2125550100?body=Ann%20gave%20you%20a%20walk')
    expect(smsHref('2125550100', 'x', { userAgent: UA.macSafari })).toBe('sms:2125550100&body=x')
    expect(smsHref('2125550100', 'x', { userAgent: UA.macChrome })).toBe('sms:2125550100?body=x')
  })
  it('keeps only the number\'s digits and +', () => {
    expect(smsHref('+1 (212) 555-0100', 'x', apple)).toBe('sms:+12125550100&body=x')
    expect(smsHref(' 212.555.0100 ', 'x', android)).toBe('sms:2125550100?body=x')
  })
  it('leaves the number out when it is not a phone number, so the person picks one', () => {
    expect(smsHref('hello', 'x', android)).toBe('sms:?body=x')
    expect(smsHref('12345', 'x', apple)).toBe('sms:&body=x')
    expect(smsHref('a@b.co', 'x', android)).toBe('sms:?body=x')
    expect(smsHref('', 'x', android)).toBe('sms:?body=x')
    expect(smsHref(null, 'x', android)).toBe('sms:?body=x')
  })
  it('encodes the body: spaces, &, line breaks and emoji', () => {
    expect(smsHref('2125550100', 'A walk for you & me\nfrom Ann 🎁', android))
      .toBe('sms:2125550100?body=A%20walk%20for%20you%20%26%20me%0Afrom%20Ann%20%F0%9F%8E%81')
    expect(smsHref('2125550100', null, android)).toBe('sms:2125550100?body=')
    expect(smsHref('2125550100', undefined, apple)).toBe('sms:2125550100&body=')
  })
  it('reads the browser itself when no navigator is passed (Node is not Apple)', () => {
    expect(smsHref('2125550100', 'x')).toBe('sms:2125550100?body=x')
  })
})

describe('mailHref', () => {
  it('addresses a valid email address, trimmed', () => {
    expect(mailHref(' bo@example.com ', 'A walk for you', 'Hi')).toBe('mailto:bo@example.com?subject=A%20walk%20for%20you&body=Hi')
  })
  it('leaves the address out when it is not an email address', () => {
    expect(mailHref('hello', 's', 'b')).toBe('mailto:?subject=s&body=b')
    expect(mailHref('2125550100', 's', 'b')).toBe('mailto:?subject=s&body=b')
    expect(mailHref(null, 's', 'b')).toBe('mailto:?subject=s&body=b')
  })
  it('encodes the subject and the body', () => {
    expect(mailHref('bo@example.com', 'A walk for you 🎁', 'Hi & bye\nsee you'))
      .toBe('mailto:bo@example.com?subject=A%20walk%20for%20you%20%F0%9F%8E%81&body=Hi%20%26%20bye%0Asee%20you')
    expect(mailHref('bo@example.com')).toBe('mailto:bo@example.com?subject=&body=')
  })
})

describe('the subpath', () => {
  it('exports the kit\'s own version', () => {
    expect(CONTRACT_VERSION).toBe(pkg.version)
  })
  it('imports nothing but the kit\'s core: no Vue, no app', () => {
    const src = readFileSync(new URL('../../gift/index.js', import.meta.url), 'utf8')
    expect([...src.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1])).toEqual(['../core/index.js'])
  })
})

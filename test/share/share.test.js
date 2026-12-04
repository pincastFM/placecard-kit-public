// The share subpath: one tap opens the device's share sheet with the card's image as a file and a caption with its
// link. The fileFrom and shareInTap cases are Treehopper's own, where these functions run its collection's Share.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { CONTRACT_VERSION, canShareFiles, captionWithLink, copyInTap, fileFrom, nameForType, shareInTap } from '../../share/index.js'

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

const navWith = (share, canShare = () => true) => ({ share: vi.fn(share), canShare: vi.fn(canShare) })

describe('fileFrom', () => {
  it('makes a named file of the image', async () => {
    const fetcher = vi.fn(async () => new Response(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })))
    const file = await fileFrom('/share/card/1.png', 'bird-walk-robin.png', fetcher)
    expect(fetcher).toHaveBeenCalledWith('/share/card/1.png')
    expect(file?.name).toBe('bird-walk-robin.png')
    expect(file?.type).toBe('image/png')
    expect(file?.size).toBe(3)
  })
  it('takes image/png when the answer names no type', async () => {
    const file = await fileFrom('/x', 'x.png', async () => new Response(new Blob([new Uint8Array([1])])))
    expect(file?.type).toBe('image/png')
  })
  it("names the file by the image's type, whatever the address ends in", async () => {
    const jpeg = await fileFrom('/c/field.png', 'walk-field.png', async () => new Response(new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' })))
    expect(jpeg?.name).toBe('walk-field.jpg')
    expect(jpeg?.type).toBe('image/jpeg')
    const png = await fileFrom('/c/set.jpg', 'set.jpg', async () => new Response(new Blob([new Uint8Array([1])], { type: 'image/png' })))
    expect(png?.name).toBe('set.png')
    const untyped = await fileFrom('/x', 'x', async () => new Response(new Blob([new Uint8Array([1])])))
    expect(untyped?.name).toBe('x.png')
  })
  it('answers null for a refused, empty or failed fetch', async () => {
    expect(await fileFrom('/x', 'x.png', async () => new Response('no', { status: 404 }))).toBeNull()
    expect(await fileFrom('/x', 'x.png', async () => new Response(new Blob([])))).toBeNull()
    expect(await fileFrom('/x', 'x.png', async () => { throw new Error('offline') })).toBeNull()
  })
})

describe('shareInTap', () => {
  const file = new File([new Uint8Array([1])], 'bird-walk-robin.png', { type: 'image/png' })
  const text = 'Robin in Prospect Park. Found on Bird walk.\nhttps://birds.example/cards/robin?ref=native'

  it('shares the file and the text in one call, made at once (not after an await)', async () => {
    const nav = navWith(async () => {})
    const made = shareInTap({ file, text }, nav)
    expect(nav.share).toHaveBeenCalledTimes(1)
    expect(nav.share.mock.calls[0][0]).toEqual({ files: [file], text })
    expect(await made).toBe(true)
  })
  it('shares the text alone with no file, or where the browser refuses the file', () => {
    const none = navWith(async () => {})
    shareInTap({ file: null, text: 't' }, none)
    expect(none.share.mock.calls[0][0]).toEqual({ text: 't' })
    const refuses = navWith(async () => {}, () => false)
    shareInTap({ file, text: 't' }, refuses)
    expect(refuses.share.mock.calls[0][0]).toEqual({ text: 't' })
    const throws = navWith(async () => {}, () => { throw new TypeError('no') })
    shareInTap({ file, text: 't' }, throws)
    expect(throws.share.mock.calls[0][0]).toEqual({ text: 't' })
    const noCanShare = { share: vi.fn(async () => {}) }
    shareInTap({ file, text: 't' }, noCanShare)
    expect(noCanShare.share.mock.calls[0][0]).toEqual({ text: 't' })
  })
  it('a sheet closed unsent is no error; a refusal or a throw is false', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await shareInTap({ text: 't' }, navWith(async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) }))).toBe(false)
    expect(err).not.toHaveBeenCalled()
    expect(await shareInTap({ text: 't' }, navWith(async () => { throw new Error('NotAllowed') }))).toBe(false)
    expect(await shareInTap({ text: 't' }, navWith(() => { throw new TypeError('no share') }))).toBe(false)
    expect(err).toHaveBeenCalledTimes(2)
    err.mockRestore()
  })
  it('with no share sheet at all it answers false and throws nothing', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await shareInTap({ file, text: 't' }, {})).toBe(false)
    expect(err).toHaveBeenCalledTimes(1)
    err.mockRestore()
  })
})

describe('the caption to the clipboard', () => {
  // Some apps keep the shared image and drop the text sent with it, so with onCopy the caption goes to the clipboard in
  // the same tap, asked for before the share (the share uses up the tap). Treehopper's cases, where this runs.
  const file = new File([new Uint8Array([1])], 'bird-walk-robin.png', { type: 'image/png' })
  const text = 'Robin in Prospect Park. Found on Bird walk.\nhttps://birds.example/cards/robin?ref=native'
  const clipNav = (write = async () => {}, canShare = () => true) => ({ ...navWith(async () => {}, canShare), clipboard: { writeText: vi.fn(write) } })
  const oldDoc = (copies) => {
    const el = { value: '', style: {}, setAttribute: vi.fn(), select: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn() }
    const doc = { body: { appendChild: vi.fn() }, createElement: vi.fn(() => el), execCommand: vi.fn(() => copies) }
    return { doc, el, exec: doc.execCommand }
  }

  it('copyInTap writes the text to the clipboard', async () => {
    const nav = clipNav()
    expect(await copyInTap(text, nav, null)).toBe(true)
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(text)
  })
  it('copyInTap falls back to the old select and copy where the clipboard refuses or is missing', async () => {
    const refused = oldDoc(true)
    expect(await copyInTap(text, clipNav(async () => { throw new Error('NotAllowed') }), refused.doc)).toBe(true)
    expect(refused.exec).toHaveBeenCalledWith('copy')
    expect(refused.el.value).toBe(text)
    expect(refused.el.remove).toHaveBeenCalled()
    const missing = oldDoc(false)
    expect(await copyInTap(text, navWith(async () => {}), missing.doc)).toBe(false)
    expect(missing.exec).toHaveBeenCalledWith('copy')
    expect(await copyInTap(text, navWith(async () => {}), null)).toBe(false)
  })
  it('copyInTap answers false in Node, with no arguments but the text', async () => {
    expect(await copyInTap(text)).toBe(false)
  })
  it('with the file and onCopy: the clipboard first, then the share, in the same tap; onCopy once the text is there', async () => {
    const nav = clipNav()
    const onCopy = vi.fn()
    const made = shareInTap({ file, text, onCopy }, nav)
    expect(nav.clipboard.writeText).toHaveBeenCalledWith(text)
    expect(nav.share).toHaveBeenCalledTimes(1)
    expect(nav.clipboard.writeText.mock.invocationCallOrder[0]).toBeLessThan(nav.share.mock.invocationCallOrder[0])
    expect(nav.share.mock.calls[0][0]).toEqual({ files: [file], text })
    expect(await made).toBe(true)
    expect(onCopy).toHaveBeenCalledTimes(1)
  })
  it('no copy for the text alone, without onCopy, or when the clipboard refuses', async () => {
    const textOnly = clipNav()
    const onCopy = vi.fn()
    await shareInTap({ file: null, text, onCopy }, textOnly)
    const refusesFile = clipNav(async () => {}, () => false)
    await shareInTap({ file, text, onCopy }, refusesFile)
    expect(textOnly.clipboard.writeText).not.toHaveBeenCalled()
    expect(refusesFile.clipboard.writeText).not.toHaveBeenCalled()
    const quiet = clipNav()
    await shareInTap({ file, text }, quiet)
    expect(quiet.clipboard.writeText).not.toHaveBeenCalled()
    const refused = clipNav(async () => { throw new Error('NotAllowed') })
    await shareInTap({ file, text, onCopy }, refused)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(onCopy).not.toHaveBeenCalled()
  })
})

describe('canShareFiles', () => {
  it('asks canShare about one small jpeg', () => {
    const nav = navWith(async () => {}, () => true)
    expect(canShareFiles(nav)).toBe(true)
    const asked = nav.canShare.mock.calls[0][0]
    expect(asked.files).toHaveLength(1)
    expect([asked.files[0].name, asked.files[0].type, asked.files[0].size]).toEqual(['card.jpg', 'image/jpeg', 1])
  })
  it('is false where canShare says no, throws, or is missing, and where share is missing', () => {
    expect(canShareFiles(navWith(async () => {}, () => false))).toBe(false)
    expect(canShareFiles(navWith(async () => {}, () => { throw new Error('x') }))).toBe(false)
    expect(canShareFiles({ share: async () => {} })).toBe(false)
    expect(canShareFiles({ canShare: () => true })).toBe(false)
  })
  it('is false in Node, with no argument', () => {
    expect(canShareFiles()).toBe(false)
  })
})

describe('nameForType', () => {
  it('sets the ending for jpeg, png and webp, adds one where the name has none, and leaves other types alone', () => {
    expect(nameForType('a.png', 'image/jpeg')).toBe('a.jpg')
    expect(nameForType('a.JPEG', 'image/png')).toBe('a.png')
    expect(nameForType('a', 'image/webp')).toBe('a.webp')
    expect(nameForType('a.gif', 'image/gif')).toBe('a.gif')
    expect(nameForType('robin.v2.jpg', 'image/jpeg')).toBe('robin.v2.jpg')
  })
})

describe('captionWithLink', () => {
  it('puts the link on its own line after the caption', () => {
    expect(captionWithLink('Robin in Prospect Park.', 'https://birds.example/cards/robin')).toBe('Robin in Prospect Park.\nhttps://birds.example/cards/robin')
  })
})

describe('the subpath', () => {
  it('exports the kit\'s own version', () => {
    expect(CONTRACT_VERSION).toBe(pkg.version)
  })
  it('imports nothing but the kit\'s core: no Vue, no app', () => {
    const src = readFileSync(new URL('../../share/index.js', import.meta.url), 'utf8')
    expect([...src.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1])).toEqual(['../core/index.js'])
  })
})

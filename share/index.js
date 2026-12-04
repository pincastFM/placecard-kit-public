// The share subpath (kit CONTRACT.md section 3, "share"): one tap opens the device's own share sheet with a card's
// image as a file and a caption that ends with the card's link. Lifted from Treehopper, where they run
// the collection's Share (lib/share/one-tap.ts, with canShareFiles from lib/cards/share.ts and captionWithLink from
// lib/share/post-link.ts).
//
// How an app uses it: fetch the image with fileFrom when the card opens, ahead of the tap, since Safari opens the sheet
// only inside the tap and drops it after anything awaited. Then call shareInTap first in the tap's handler, with
// nothing awaited before it, and don't wait on what it returns. Pass onCopy to have the caption copied as well, and
// show a label when it's called. Where canShareFiles() is false (most desktop browsers), keep your own share sheet.
//
// Plain functions, no Vue, no storage. The kit draws no Share button and calls nothing on its own: fileFrom fetches
// only the address your app passes, shareInTap opens the sheet only when your app calls it, and the clipboard is
// written only when your app passes onCopy or calls copyInTap.
import { CONTRACT_VERSION } from '../core/index.js'

export { CONTRACT_VERSION }

const here = () => (typeof navigator === 'undefined' ? undefined : navigator)

// True where the share sheet takes an image file: navigator.share and navigator.canShare are both there, and canShare
// says yes to a small jpeg. False in Node, and in most desktop browsers
export function canShareFiles(nav = here()) {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false
  try {
    return nav.canShare({ files: [new File([new Uint8Array(1)], 'card.jpg', { type: 'image/jpeg' })] })
  } catch {
    return false
  }
}

// The file name's ending follows the image's own type: an address can end in .png for the JPEG it serves (an image
// service converting a .png), and a phone can save the file by its name. Other types keep the name as it is
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export function nameForType(name, type) {
  const ext = EXT[type]
  if (!ext) return name
  return /\.[a-z0-9]{2,5}$/i.test(name) ? name.replace(/\.[a-z0-9]{2,5}$/i, `.${ext}`) : `${name}.${ext}`
}

// The image as a file for the share sheet, fetched ahead of the tap, named by its type (nameForType); null when it
// doesn't come (the share then goes with the caption and the link alone, whose preview carries the same image)
export async function fileFrom(url, name, fetcher = globalThis.fetch) {
  try {
    const res = await fetcher(url)
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob.size) return null
    const type = blob.type || 'image/png'
    return new File([blob], nameForType(name, type), { type })
  } catch {
    return null
  }
}

// The caption to the clipboard, in the tap. Some apps keep the image and drop the text sent with it (Bluesky's share
// extension reads only its first item's kind, and Instagram takes no caption from another app), so the caption waits on
// the clipboard, to paste there. Ask for it before the share: WebKit's writeText needs the tap's activation, and share()
// uses it up. Where the clipboard is missing or refuses, the old select and copy. Resolves true once the text is on the
// clipboard
export function copyInTap(text, nav = here(), doc = typeof document === 'undefined' ? null : document) {
  try {
    if (typeof nav?.clipboard?.writeText === 'function') {
      return nav.clipboard.writeText(text).then(() => true, () => oldCopy(text, doc))
    }
  } catch { /* the old way below */ }
  return Promise.resolve(oldCopy(text, doc))
}

function oldCopy(text, doc) {
  if (!doc?.body) return false
  const el = doc.createElement('textarea')
  el.value = text
  el.setAttribute('readonly', '')
  el.style.position = 'fixed'
  el.style.top = '0'
  el.style.opacity = '0'
  doc.body.appendChild(el)
  try {
    el.select()
    el.setSelectionRange(0, text.length)
    return doc.execCommand('copy')
  } catch {
    return false
  } finally {
    el.remove()
  }
}

// The share itself, called first in the tap with nothing awaited before it, and not awaited by the tap: the file and
// the text where the browser takes both, else the text alone. With onCopy, a share that carries the file first puts the
// text on the clipboard (copyInTap, for the apps that drop it) and calls onCopy once it's there, so the page can say
// so. Without onCopy the clipboard is left alone: nobody's clipboard is replaced without a label that says so.
// Resolves true once the sheet reports a share, false when it's closed unsent (AbortError, no error logged) or
// refused. On a real phone the report can fail to come back after a hand-off to another app, so nothing should wait
// on it
export function shareInTap(data, nav = here()) {
  const withFile = data.file ? { files: [data.file], text: data.text } : null
  let payload = { text: data.text }
  try {
    if (withFile && typeof nav.canShare === 'function' && nav.canShare(withFile)) payload = withFile
  } catch { /* the text alone */ }
  const onCopy = data.onCopy
  if (payload === withFile && typeof onCopy === 'function') {
    copyInTap(data.text, nav).then((copied) => { if (copied) onCopy() }, () => {})
  }
  let made
  try {
    made = nav.share(payload)
  } catch (error) {
    made = Promise.reject(error)
  }
  return Promise.resolve(made).then(
    () => true,
    (error) => {
      if (error?.name !== 'AbortError') console.error('share: not shared', error)
      return false
    },
  )
}

// The caption with the link on its own line after it, the way the share sheet's text ends
export const captionWithLink = (caption, link) => `${caption}\n${link}`

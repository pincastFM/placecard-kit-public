// Types for the kit's share subpath (share/index.js): one tap opens the device's share sheet with a card's image as a
// file and a caption that ends with its link.

export declare const CONTRACT_VERSION: string

/** What shareInTap shares: the image file when there is one, and the caption with its link. With onCopy, a share that carries the file also copies the text (copyInTap) and calls onCopy once it's on the clipboard, for the app to say so; without it the clipboard is left alone */
export interface TtShareData {
  file?: File | null
  text: string
  onCopy?: () => void
}

/** True where the share sheet takes an image file (navigator.share and navigator.canShare, and canShare says yes to a small jpeg). False in Node and in most desktop browsers */
export declare function canShareFiles(nav?: Navigator): boolean
/** `name` with its ending set by the image type: .jpg for image/jpeg, .png for image/png, .webp for image/webp (added when the name has none); any other type keeps the name as it is */
export declare function nameForType(name: string, type: string): string
/** The image at `url` as a File named `name`, its ending set by the image's type (nameForType), fetched ahead of the tap; null when the fetch fails, is refused or comes back empty */
export declare function fileFrom(url: string, name: string, fetcher?: typeof fetch): Promise<File | null>
/** Puts the text on the clipboard (navigator.clipboard.writeText, else the old select and copy where the clipboard is missing or refuses). Call it inside the tap, before the share: the share uses up the tap. True once the text is on the clipboard */
export declare function copyInTap(text: string, nav?: Navigator, doc?: Document | null): Promise<boolean>
/** Opens the share sheet at once (call it first in the tap, nothing awaited before it): the file and the text where the browser takes both, else the text alone. With data.onCopy and the file going, the text is copied first and onCopy called once it's there. True once the sheet reports a share; false when it's closed unsent or refused. Don't wait on it */
export declare function shareInTap(data: TtShareData, nav?: Navigator): Promise<boolean>
/** The caption, a line break, then the link */
export declare function captionWithLink(caption: string, link: string): string

// Compiled by `npm run typecheck`, never run: the share subpath's types the way an app calls them, through the
// package's own exports. Each `@ts-expect-error` marks a call the types must refuse.
import { CONTRACT_VERSION, canShareFiles, captionWithLink, copyInTap, fileFrom, nameForType, shareInTap, type TtShareData } from '@pincast/placecard-kit/share'

const is = <T>(v: T): T => v
is<string>(CONTRACT_VERSION)
is<boolean>(canShareFiles())
is<boolean>(canShareFiles(navigator))
is<string>(nameForType('bird-walk-robin.png', 'image/jpeg'))
// @ts-expect-error a name, then a type
nameForType('bird-walk-robin.png')

async function onOpen(): Promise<File | null> {
  return fileFrom('/share/card/1.png', 'bird-walk-robin.png')
}

async function onTap(file: File | null): Promise<void> {
  const data: TtShareData = { file, text: captionWithLink('Robin in Prospect Park.', 'https://birds.example/cards/robin') }
  const shared: Promise<boolean> = shareInTap(data)
  void shared
  shareInTap({ text: 'the link alone' }, navigator)
  shareInTap({ file, text: 'with a label', onCopy: () => {} })
  const copied: Promise<boolean> = copyInTap('the caption')
  void copied
  copyInTap('the caption', navigator, document)
  copyInTap('the caption', navigator, null)
  // @ts-expect-error onCopy takes no argument and is a function
  shareInTap({ file, text: 't', onCopy: 'yes' })
  // @ts-expect-error the text to copy is required
  copyInTap()
  // @ts-expect-error the text is required
  shareInTap({ file })
  // @ts-expect-error a url, then a file name
  fileFrom('/share/card/1.png')
}

void onOpen
void onTap

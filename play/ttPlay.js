// Shared words for TtPlay (closed card plays: quiz, truefalse, photoq, challenge).
// Framework-free ESM. Short labels only, replaceable by a host's `labels` prop.

/** Every word TtPlay writes, by key. */
export const TT_PLAY_LABELS = Object.freeze({
  answer: 'Answer',
  sending: 'Sending',
  done: 'Done',
  right: 'Right',
  notQuite: 'Not quite',
  yourChoice: 'Your answer',
  rightAnswer: 'Right answer',
  holdersOnly: 'Holders only',
  loadFailed: "Didn't load",
  retry: 'Retry',
  notSent: 'Not sent',
})

/** The words in force: the defaults with the host's over them. */
export function ttPlayWords(labels) {
  return Object.assign({}, TT_PLAY_LABELS, labels || {})
}

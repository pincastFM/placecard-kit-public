// Kit 1.24.0, the card feel: the one markup difference from 1.23.0 is data-feel on a face root that prints (core
// ttFeelOn, whose default in 1.24.0 is ttPrintOn). The goldens written before it compare with that attribute dropped.
// asOf123 checks the rule on every tag first (data-feel on a face root exactly when it prints, and on nothing else),
// so nothing else can hide behind the drop. k124gold.test.js holds every kit face to it from 1.23.0's own goldens.
const FEEL = /\sdata-feel(?:=""|(?=[\s>/]))/g
const has = (tag, a) => new RegExp(`\\s${a}(?:=""|(?=[\\s>/]))`).test(tag)
const faceRoot = tag => /^<div\b/.test(tag) && /\sclass="ttf[\s"]/.test(tag)
export function asOf123(html) {
  for (const t of html.match(/<[a-z][^>]*>/g) || []) {
    if (has(t, 'data-feel') !== (faceRoot(t) && has(t, 'data-print'))) {
      throw new Error(`data-feel off the 1.24.0 rule: ${t.slice(0, 200)}`)
    }
  }
  return html.replace(FEEL, '')
}

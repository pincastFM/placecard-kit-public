// Kit 1.24.0, the card feel: the one markup difference from 1.23.0 was data-feel on a face root that prints. Kit 1.25.0
// (the feel on every card: core ttFeelOn's default is true, and TtCard and TtTable run core ttPrint with feel unset)
// makes it two: data-feel on every face root, and the mounted TtCard's or TtTable's root carries ttPrint's
// data-tt-light and data-tt-tilt. The goldens written before them compare with those attributes dropped. asOf123
// checks the rule on every tag first, so nothing else can hide behind the drop: data-feel on a face root exactly (no
// scene here sets feel), and data-tt-light and data-tt-tilt at most once each, on a TtCard (tt-cd) or TtTable (tt)
// root only (none from the server, where nothing mounts). k124gold.test.js holds every kit face to it from 1.23.0's own
// goldens; k125.test.js holds the light and the press themselves.
const FEEL = /\sdata-feel(?:=""|(?=[\s>/]))/g
const MOTION = /\sdata-tt-(?:light="(?:on|still|phone)"|tilt="on")/g
const has = (tag, a) => new RegExp(`\\s${a}(?:=""|(?=[\\s>/]))`).test(tag)
const faceRoot = tag => /^<div\b/.test(tag) && /\sclass="ttf[\s"]/.test(tag)
const cls = tag => ((tag.match(/\sclass="([^"]*)"/) || [])[1] || '').split(/\s+/)
const shell = tag => cls(tag).some(c => c === 'tt' || c === 'tt-cd')
export function asOf123(html) {
  const seen = { light: 0, tilt: 0 }
  for (const t of html.match(/<[a-z][^>]*>/g) || []) {
    if (has(t, 'data-feel') !== faceRoot(t)) {
      throw new Error(`data-feel off the 1.25.0 rule: ${t.slice(0, 200)}`)
    }
    for (const a of ['light', 'tilt']) {
      if (!new RegExp(`\\sdata-tt-${a}=`).test(t)) continue
      seen[a]++
      if (!shell(t) || seen[a] > 1) throw new Error(`data-tt-${a} off the 1.25.0 rule: ${t.slice(0, 200)}`)
    }
  }
  return html.replace(FEEL, '').replace(MOTION, '')
}

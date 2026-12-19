// 1.18.0, the card's dynamics: the scenes whose markup must stay 1.17.0's with no new prop or card field set. Each face
// with a photo and without, held and missing, front and back, alone (TtFace, as a table draws it, and with appLink, as
// TtStage does) and in a TtCard. test/vue/goldens/dyn/*.html were written from these scenes by 1.6.5's TtFace and
// TtCard (the kit at a04faeb), and 1.17.0's draw them byte for byte; the tests in test/vue/dyn*.test.js read them.
import { asOf123 } from './asOf123.js'
export const IMG = 'https://example.org/filson.jpg'
export const DATA = () => ({
  apps: [
    { id: 'treehopper', name: 'Treehopper', color: '#5048E5' },
    { id: 'studio', name: 'Studio', color: '#006638', site: 'https://placecard.io' },
    { id: 'verythere', name: 'VeryThere', color: '#1f3be0' },
  ],
  sets: [
    { id: 'species', app: 'treehopper', name: 'Species', short: 'SPECIES', total: 612, kind: 'species' },
    { id: 'walk', app: 'verythere', name: 'Old Louisville', short: 'OLD LOUISVILLE', total: 12, trek: 7 },
    { id: 'dest', app: 'verythere', name: 'Provo', short: 'PROVO', total: 30 },
    { id: 'pc', app: 'studio', name: 'New York', short: 'NEW YORK', total: 40, trek: 3 },
  ],
  rarities: { species: ['Widespread', 'Common', 'Numerous', 'Uncommon', 'Rare', 'Very Rare', 'Unique'] },
})
const BASE = {
  title: 'The Filson Historical Society', subtitle: 'Quercus alba', type: 'Museum', fact: 'Founded 1884',
  back: 'A story about the place, long enough to wrap.', stats: [{ k: 'Built', v: '1884' }, { k: 'Floors', v: '3' }],
  number: 4, rarity: 'Common', held: true, collected: '2026-10-12', credit: 'Akash Puthraya, CC BY-SA 4.0',
  find: 7, place: 'Manhattan', collector: { n: 3, of: 40 }, inset: { img: 'https://example.org/map.png', caption: 'W 4th St' },
}
export const STOP = (o = {}) => ({ ...BASE, id: 'vt:filson', app: 'verythere', set: 'walk', face: 'stop', img: IMG, ...o })
export const DEST = (o = {}) => ({ ...BASE, id: 'vt:provo', app: 'verythere', set: 'dest', face: 'destination', img: null, ...o })
export const TH = (o = {}) => ({ ...BASE, id: 'th:oak', app: 'treehopper', set: 'species', face: 'treehopper', img: IMG, creditMark: 'Genus', ...o })
export const PC = (o = {}) => ({ ...BASE, id: 'pc:filson', app: 'studio', set: 'pc', face: 'studio', img: IMG, ...o })
export const MISSING = c => ({ ...c, held: false, collected: null, spot: '0.3 mi' })

// name: [component ('face' or 'card'), card, props]
export const SCENES = {
  'stop-front': ['face', STOP(), {}],
  'stop-back': ['face', STOP(), { side: 'back' }],
  'stop-front-print': ['face', STOP({ print: true }), {}],
  'dest-typo-front': ['face', DEST(), {}],
  'dest-photo-back': ['face', DEST({ img: IMG }), { side: 'back' }],
  'th-front': ['face', TH(), {}],
  'th-front-missing': ['face', MISSING(TH()), {}],
  'th-back': ['face', TH(), { side: 'back' }],
  'pc-front': ['face', PC(), {}],
  'pc-front-applink': ['face', PC(), { appLink: true }],
  'pc-front-missing': ['face', MISSING(PC()), {}],
  'pc-front-nophoto': ['face', PC({ img: null }), {}],
  'pc-back': ['face', PC(), { side: 'back' }],
  'pc-back-applink': ['face', PC(), { side: 'back', appLink: true }],
  'pc-back-missing': ['face', MISSING(PC()), { side: 'back' }],
  'card-stop': ['card', STOP(), {}],
  'card-th-back': ['card', TH(), { side: 'back' }],
  'card-pc': ['card', PC(), {}],
  'card-pc-back': ['card', PC(), { side: 'back' }],
}

// The scene's markup, from the given TtFace and TtCard (vue test-utils' mount; html() as the other goldens)
export function draw(name, { mount, TtFace, TtCard }, extra = {}) {
  const [kind, card, props] = SCENES[name]
  const c = { ...card, ...(extra.card || {}) }
  const w = kind === 'face'
    ? mount(TtFace, { props: { card: c, data: DATA(), fonts: false, ...props, ...(extra.face || {}) } })
    : mount(TtCard, { props: { card: c, data: DATA(), fonts: false, ...props, ...(extra.cardProps || {}) } })
  // 1.24.0: data-feel on a face root that prints, dropped after its rule is checked (asOf123.js)
  const s = asOf123(w.html())
  w.unmount()
  return s
}

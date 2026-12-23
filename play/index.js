// The play subpath (kit CONTRACT.md section 3, "The `play` subpath"): pure, framework-free helpers for card plays,
// card sources, card feeds and fold motion. Runs in Node with no build and no Vue.
import { CONTRACT_VERSION } from '../core/index.js'

export { CONTRACT_VERSION }
export * from '../core/cardSources.js'
export * from './cardPlay.js'
export * from './ttFeed.js'
export * from './ttFold.js'
export * from './ttPlay.js'

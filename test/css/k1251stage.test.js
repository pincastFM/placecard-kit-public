/**
 * Kit 1.25.1, the stage's shadow (GTFO's table check on NYID slice B, 2026-12-19): 1.25.0 gave every face data-feel,
 * so a card that feels and does not print took the wrap's dark print shadow in place of the app's --shadow-stage, and
 * the wrap (positioned, filtered) painted that shadow over the unpositioned action row under the card. 1.25.1:
 * - a face on top that feels and does not print takes --pc-rest, else the app's --shadow-stage, else the dark default
 *   (held or lifted: --pc-lift, else --shadow-stage, else the dark lift); a card that prints keeps 1.25.0's rules;
 * - the action row is a stacking context (isolation) painted after the wrap, with no position of its own, so the
 *   laptop's prev and next (absolute) keep .tt-st-col as their containing block.
 * The cascade itself (computed filter, paint order, the arrows' places) is proven in a browser outside the suite
 * (pincast-platform-build stage4/card-feel/gates/k1251-visual).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import postcss from 'postcss'

const read = p => readFileSync(resolve(__dirname, '../..', p), 'utf8')
const DARK = 'drop-shadow(0 18px 36px rgba(0,0,0,.55)) drop-shadow(0 2px 2px rgba(0,0,0,.5))'
const DARK_LIFT = 'drop-shadow(0 30px 52px rgba(0,0,0,.55)) drop-shadow(0 4px 6px rgba(0,0,0,.45))'
const PRINT_REST = '.tt-st-wrap:has(> .tt-st-card > .ttf:is([data-print],[data-feel]))'
const PRINT_LIFT = '.tt-st-wrap:has(> .tt-st-card:is(.is-lifted,[data-tt-held]) > .ttf:is([data-print],[data-feel]))'
const FEEL_REST = '.tt-st-wrap:has(> .tt-st-card > .ttf[data-feel]:not([data-print],.is-under))'
const FEEL_LIFT = '.tt-st-wrap:has(> .tt-st-card:is(.is-lifted,[data-tt-held]) > .ttf[data-feel]:not([data-print],.is-under))'

// every rule with this exact selector, with its at-rule parent (null at the top level) and its order in the file
function rules (css, selector) {
  const out = []
  let i = 0
  postcss.parse(css).walkRules(r => {
    i++
    if (r.selector === selector) out.push({ r, at: r.parent.type === 'atrule' ? r.parent.params : null, i })
  })
  return out
}
const decl = (r, prop) => (r.nodes.find(n => n.type === 'decl' && n.prop === prop) || {}).value

describe.each(['css/table.css', 'css/cardroom.css'])('kit 1.25.1 stage shadow, %s', (file) => {
  const css = read(file)

  it('a card that prints keeps 1.25.0\'s rules, word for word', () => {
    const [rest] = rules(css, PRINT_REST), [lift] = rules(css, PRINT_LIFT)
    expect(decl(rest.r, 'filter')).toBe(`var(--pc-rest, ${DARK})`)
    expect(decl(rest.r, 'transition')).toBe('filter 180ms ease-out')
    expect(decl(lift.r, 'filter')).toBe(`var(--pc-lift, ${DARK_LIFT})`)
  })

  it('a card that feels and does not print takes --pc-rest, else the app\'s --shadow-stage, else the dark default', () => {
    const feel = rules(css, FEEL_REST)
    expect(feel).toHaveLength(1)
    expect(feel[0].at).toBe(null)
    expect(decl(feel[0].r, 'filter')).toBe(`var(--pc-rest, var(--shadow-stage, ${DARK}))`)
    // the card's own filter: --shadow-stage as before 1.24.0; the feel rule's last fallback is the same dark default
    const [card] = rules(css, '.tt-st-card')
    expect(decl(card.r, 'filter')).toBe(`var(--shadow-stage, ${DARK})`)
  })

  it('held or lifted: --pc-lift, else --shadow-stage, else the dark lift; after the rest rule and the print rules', () => {
    const [lift] = rules(css, FEEL_LIFT), [rest] = rules(css, FEEL_REST)
    expect(decl(lift.r, 'filter')).toBe(`var(--pc-lift, var(--shadow-stage, ${DARK_LIFT}))`)
    // equal specificity with the print lift rule (rest) and one class more (lift): source order decides the rest one
    const [pRest] = rules(css, PRINT_REST), [pLift] = rules(css, PRINT_LIFT)
    expect(pRest.i).toBeLessThan(pLift.i)
    expect(pLift.i).toBeLessThan(rest.i)
    expect(rest.i).toBeLessThan(lift.i)
  })

  it('the action row is a stacking context with no position of its own; the laptop\'s prev and next stay absolute', () => {
    const act = rules(css, '.tt-st-act')
    const top = act.filter(a => a.at === null)
    expect(top.some(a => decl(a.r, 'isolation') === 'isolate')).toBe(true)
    for (const a of act) expect(decl(a.r, 'position')).toBeUndefined()
    const nav = rules(css, '.tt-st-nav').find(a => a.at && /min-width/.test(a.at))
    expect(decl(nav.r, 'position')).toBe('absolute')
    expect(decl(nav.r, 'top')).toBe('50%')
  })
})

/**
 * Kit 1.27.0, the shared light layer (css/feel.css):
 * - One copy of the light's radial gradient across css/ and vue/ (only in css/feel.css).
 * - TtFace.vue loads css/feel.css via <style src> after its inline <style> block (keeping dynamics.test.js's
 *   first '</style>' slice intact) and has no copy of the light rule.
 * - Any app's own face wears it via .tt-lit (and .tt-lit-back on a back for isolation + z-index: -1).
 * - Kit faces wear the same rule at width >= 240px and clear every property it sets inside @container ttf (width < 240px).
 * - Cascade proof: css/feel.css and TtFace.vue's inline <style> touch strictly disjoint properties on .ttf-face and
 *   .ttf-face::before, so computed styles are identical for every kit face at every size and side.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'
import postcss from 'postcss'
import { parse } from 'vue/compiler-sfc'
import { ttCssRules } from '../../conformance/css.js'
import { TT_CLASSES } from '../../core/index.js'

const ROOT = resolve(__dirname, '../..')
const read = p => readFileSync(resolve(ROOT, p), 'utf8')
const ws = s => s.replace(/\s+/g, ' ').trim()

const GRADIENT = 'radial-gradient(farthest-corner at var(--pc-lx, 30%) var(--pc-ly, 20%), rgba(255, 255, 255, .4), rgba(255, 255, 255, .14) 30%, rgba(255, 255, 255, 0) 58%, rgba(0, 0, 0, .035) 80%, rgba(0, 0, 0, .07))'

function walkFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out.sort()
}

function parseRules(css) {
  const out = []
  let i = 0
  postcss.parse(css).walkRules((r) => {
    const at = []
    for (let p = r.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule') at.unshift(ws(`@${p.name} ${p.params}`))
    }
    const decls = {}
    for (const n of r.nodes) if (n.type === 'decl') decls[n.prop] = ws(n.value)
    out.push({ selectors: r.selectors.map(ws), at, decls, order: i++ })
  })
  return out
}

const FEEL = read('css/feel.css')
const TTFACE_SRC = read('vue/TtFace.vue')
const TTFACE_SFC = parse(TTFACE_SRC, { filename: 'TtFace.vue' }).descriptor

describe('css/feel.css: one copy of the light gradient across css/ and vue/', () => {
  it('the light gradient appears exactly once across css/ and vue/, in css/feel.css', () => {
    const files = [...walkFiles(resolve(ROOT, 'css')), ...walkFiles(resolve(ROOT, 'vue'))]
    const hits = []
    for (const f of files) {
      const text = readFileSync(f, 'utf8')
      const matches = text.match(/radial-gradient\([^)]*--pc-lx/g) || []
      for (const _ of matches) hits.push(relative(ROOT, f))
    }
    expect(hits).toEqual(['css/feel.css'])
  })

  it('TtFace.vue loads css/feel.css via <style src> after its inline <style> block and has no copy of its own', () => {
    expect(TTFACE_SFC.styles).toHaveLength(2)
    expect(TTFACE_SFC.styles[0].src).toBeUndefined()
    expect(TTFACE_SFC.styles[1].src).toBe('../css/feel.css')
    const inlineRules = parseRules(TTFACE_SFC.styles[0].content)
    for (const r of inlineRules) {
      for (const sel of r.selectors) {
        expect(sel).not.toContain('data-tt-light')
        expect(sel).not.toContain('.ttf-face::before')
      }
      for (const v of Object.values(r.decls)) {
        expect(v).not.toContain('--pc-lx')
        expect(v).not.toContain('--pc-ly')
      }
    }
  })

  it('package.json exports ./css/* and TT_CLASSES lists tt-lit and tt-lit-back', () => {
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.exports['./css/*']).toBe('./css/*')
    expect(TT_CLASSES).toContain('tt-lit')
    expect(TT_CLASSES).toContain('tt-lit-back')
  })
})

describe('css/feel.css: selectors, back rules, container reset, docs and conformance reader', () => {
  const rules = parseRules(FEEL)

  it('the shared rule styles both .tt-lit::before and .ttf[data-feel] .ttf-face::before with the exact light layer', () => {
    const base = rules.find(r => r.at.length === 0 && r.decls.background === GRADIENT)
    expect(base).toBeDefined()
    expect(base.selectors).toEqual([
      '[data-tt-light] .tt-lit::before',
      '[data-tt-light] .ttf[data-feel] .ttf-face::before',
    ])
    expect(base.decls).toEqual({
      content: "''",
      position: 'absolute',
      inset: '0',
      'z-index': '6',
      'pointer-events': 'none',
      'border-radius': 'inherit',
      background: GRADIENT,
      'mix-blend-mode': 'soft-light',
    })
  })

  it('back rules put the light under the text (isolation: isolate and z-index: -1) on both .tt-lit-back and .ttf-back', () => {
    const base = rules.find(r => r.at.length === 0 && r.decls.background === GRADIENT)
    const iso = rules.find(r => r.at.length === 0 && r.decls.isolation === 'isolate')
    const under = rules.find(r => r.at.length === 0 && r.decls['z-index'] === '-1')
    expect(iso).toBeDefined()
    expect(iso.selectors).toEqual([
      '[data-tt-light] .tt-lit.tt-lit-back',
      '[data-tt-light] .ttf-back[data-feel] .ttf-face',
    ])
    expect(under).toBeDefined()
    expect(under.selectors).toEqual([
      '[data-tt-light] .tt-lit.tt-lit-back::before',
      '[data-tt-light] .ttf-back[data-feel] .ttf-face::before',
    ])
    expect(under.order).toBeGreaterThan(base.order)
  })

  it('@container ttf (width < 240px) comes after the base and back rules and resets every property for kit faces only', () => {
    const base = rules.find(r => r.at.length === 0 && r.decls.background === GRADIENT)
    const iso = rules.find(r => r.at.length === 0 && r.decls.isolation === 'isolate')
    const under = rules.find(r => r.at.length === 0 && r.decls['z-index'] === '-1')
    const offBefore = rules.find(r => r.at.includes('@container ttf (width < 240px)') && r.selectors.includes('[data-tt-light] .ttf[data-feel] .ttf-face::before'))
    const offIso = rules.find(r => r.at.includes('@container ttf (width < 240px)') && r.selectors.includes('[data-tt-light] .ttf-back[data-feel] .ttf-face'))

    expect(offBefore).toBeDefined()
    expect(offIso).toBeDefined()
    expect(offBefore.order).toBeGreaterThan(under.order)
    expect(offIso.order).toBeGreaterThan(iso.order)

    // Never turns off .tt-lit
    expect(offBefore.selectors.some(s => s.includes('tt-lit'))).toBe(false)
    expect(offIso.selectors.some(s => s.includes('tt-lit'))).toBe(false)

    // Resets every property set by base/under back to unset
    for (const prop of Object.keys(base.decls)) {
      expect(offBefore.decls[prop], prop).toBe('unset')
    }
    expect(offIso.decls.isolation).toBe('unset')
  })

  it('states what the wearer must be (positioned, radius, --pc-lx/--pc-ly from ttPrint on [data-tt-light])', () => {
    expect(FEEL).toMatch(/positioned/)
    expect(FEEL).toMatch(/border-radius/)
    expect(FEEL).toMatch(/--pc-lx/)
    expect(FEEL).toMatch(/--pc-ly/)
    expect(FEEL).toMatch(/\[data-tt-light\]/)
    expect(FEEL).toMatch(/ttPrint/)
  })

  it('conformance ttCssRules reads css/feel.css identically to postcss', () => {
    const viaPostcss = []
    postcss.parse(FEEL).walkDecls((d) => {
      const at = []
      let sel = null
      for (let p = d.parent; p && p.type !== 'root'; p = p.parent) {
        if (p.type === 'rule' && sel === null) sel = p.selectors.map(ws)
        if (p.type === 'atrule') at.unshift(ws(`@${p.name} ${p.params}`))
      }
      viaPostcss.push([sel.join(' , '), at.join(' | '), d.prop, ws(d.value), !!d.important])
    })
    const viaReader = ttCssRules(FEEL).flatMap(r =>
      r.decls.map(d => [r.selectors.map(ws).join(' , '), r.at.map(ws).join(' | '), d.prop, ws(d.value), d.important])
    )
    expect(viaReader).toEqual(viaPostcss)
  })
})

describe('cascade proof: css/feel.css and TtFace.vue have disjoint properties on .ttf-face and .ttf-face::before', () => {
  const faceInline = parseRules(TTFACE_SFC.styles[0].content)
  const feelRules = parseRules(FEEL)
  const feelBeforeProps = new Set(Object.keys(feelRules[0].decls))

  it('no rule outside css/feel.css sets ::before on .ttf-face except box-sizing on .ttf *::before', () => {
    const sheets = [
      ['vue/TtFace.vue', TTFACE_SFC.styles[0].content],
      ['css/table.css', read('css/table.css')],
      ['css/themes/cardroom.css', read('css/themes/cardroom.css')],
      ['css/moderation.css', read('css/moderation.css')],
    ]
    for (const [name, text] of sheets) {
      for (const r of parseRules(text)) {
        for (const sel of r.selectors) {
          if (sel.includes('.ttf-face::before')) {
            throw new Error(`${name} sets .ttf-face::before: ${sel}`)
          }
          if (sel.endsWith('*::before')) {
            for (const prop of Object.keys(r.decls)) {
              expect(feelBeforeProps.has(prop), `${name} ${sel} ${prop}`).toBe(false)
            }
          }
        }
      }
    }
  })

  it('no rule in TtFace.vue inline <style> sets isolation on .ttf-face', () => {
    for (const r of faceInline) {
      if (r.selectors.some(s => s.includes('.ttf-face') && !s.includes('::'))) {
        expect(r.decls.isolation, r.selectors.join(', ')).toBeUndefined()
      }
    }
  })

  it('resolved declarations for kit faces match v1.26.0 at >= 240px and < 240px, front and back, lit and unlit', () => {
    // Evaluate css/feel.css rules for a given kit-face state (in source order; all kit-face selectors have equal specificity per target)
    function resolveFeel({ lit, feel, back, width }) {
      const faceProps = {}
      const beforeProps = {}
      const matchesAt = (at) => at.every((q) => {
        if (q === '@container ttf (width < 240px)') return width < 240
        if (q === '@container ttf (width >= 240px)') return width >= 240
        return false
      })
      for (const r of feelRules) {
        if (!matchesAt(r.at)) continue
        for (const sel of r.selectors) {
          if (sel === '[data-tt-light] .ttf[data-feel] .ttf-face::before' && lit && feel) {
            Object.assign(beforeProps, r.decls)
          } else if (sel === '[data-tt-light] .ttf-back[data-feel] .ttf-face::before' && lit && feel && back) {
            Object.assign(beforeProps, r.decls)
          } else if (sel === '[data-tt-light] .ttf-back[data-feel] .ttf-face' && lit && feel && back) {
            Object.assign(faceProps, r.decls)
          }
        }
      }
      return { faceProps, beforeProps }
    }

    function resolveApp({ lit, back, width }) {
      const faceProps = {}
      const beforeProps = {}
      const matchesAt = (at) => at.every((q) => {
        if (q === '@container ttf (width < 240px)') return width < 240
        if (q === '@container ttf (width >= 240px)') return width >= 240
        return false
      })
      for (const r of feelRules) {
        if (!matchesAt(r.at)) continue
        for (const sel of r.selectors) {
          if (sel === '[data-tt-light] .tt-lit::before' && lit) {
            Object.assign(beforeProps, r.decls)
          } else if (sel === '[data-tt-light] .tt-lit.tt-lit-back::before' && lit && back) {
            Object.assign(beforeProps, r.decls)
          } else if (sel === '[data-tt-light] .tt-lit.tt-lit-back' && lit && back) {
            Object.assign(faceProps, r.decls)
          }
        }
      }
      return { faceProps, beforeProps }
    }

    for (const width of [374, 300, 241, 240, 239, 160, 108, 80]) {
      for (const back of [false, true]) {
        for (const lit of [true, false]) {
          // App's own face (.tt-lit / .tt-lit.tt-lit-back) wears the light at every size when lit
          const app = resolveApp({ lit, back, width })
          if (lit) {
            expect(app.beforeProps.content).toBe("''")
            expect(app.beforeProps.background).toBe(GRADIENT)
            expect(app.beforeProps['mix-blend-mode']).toBe('soft-light')
            expect(app.beforeProps['z-index']).toBe(back ? '-1' : '6')
            expect(app.faceProps.isolation).toBe(back ? 'isolate' : undefined)
          } else {
            expect(app.beforeProps).toEqual({})
            expect(app.faceProps).toEqual({})
          }

          for (const feel of [true, false]) {
            const { faceProps, beforeProps } = resolveFeel({ lit, feel, back, width })
            if (lit && feel && width >= 240) {
              expect(beforeProps.content).toBe("''")
              expect(beforeProps.background).toBe(GRADIENT)
              expect(beforeProps['mix-blend-mode']).toBe('soft-light')
              expect(beforeProps['z-index']).toBe(back ? '-1' : '6')
              expect(faceProps.isolation).toBe(back ? 'isolate' : undefined)
            } else if (lit && feel && width < 240) {
              for (const prop of feelBeforeProps) expect(beforeProps[prop]).toBe('unset')
              expect(faceProps.isolation).toBe(back ? 'unset' : undefined)
            } else {
              expect(beforeProps).toEqual({})
              expect(faceProps).toEqual({})
            }
          }
        }
      }
    }
  })
})

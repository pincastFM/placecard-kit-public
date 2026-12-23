// The play subpath ships plain ESM and TypeScript types, runs in Node with no Vue, contains no network calls or
// host paths in any moved or new file, and css/feed.css parses under the kit's conformance CSS reader.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { ttCssRules } from '../../conformance/css.js'
import * as play from '../../play/index.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(resolve(root, p), 'utf8')
const ws = (v) => v.replace(/\s+/g, ' ').trim()

function viaPostcss(text) {
  const rows = []
  postcss.parse(text).walkDecls((d) => {
    const at = []
    let sel = null
    for (let p = d.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'rule' && sel === null) sel = p.selectors.map(ws)
      if (p.type === 'atrule') at.unshift(ws(`@${p.name} ${p.params}`))
    }
    if (at.some((a) => /^@(keyframes|font-face)/.test(a))) return
    rows.push([sel.join(' , '), at.join(' | '), d.prop, ws(d.value), !!d.important])
  })
  return rows
}
const viaReader = (text) => ttCssRules(text).flatMap((r) => r.decls.map((d) => [r.selectors.map(ws).join(' , '), r.at.map(ws).join(' | '), d.prop, ws(d.value), d.important]))

describe('play subpath types and package export', () => {
  it('declares every value the subpath exports, and nothing else', () => {
    const file = resolve(root, 'play/index.d.ts')
    const program = ts.createProgram([file], {
      module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], types: [], noEmit: true, strict: true,
    })
    const checker = program.getTypeChecker()
    const values = checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file)))
      .filter((s) => (s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s).flags & ts.SymbolFlags.Value)
      .map((s) => s.getName()).sort()
    expect(ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([])
    expect(values).toEqual(Object.keys(play).sort())
    expect(values).toHaveLength(82)
  })

  it('package.json exports ./play with a types condition and ships the folder', () => {
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.exports['./play']).toEqual({ types: './play/index.d.ts', import: './play/index.js' })
    expect(pkg.files).toContain('play')
    expect(play.CONTRACT_VERSION).toBe(pkg.version)
  })

  it('Node imports ./play directly with no build and with no Vue', () => {
    const code = `
      const m = await import('./play/index.js');
      const cleaned = m.cardPlayClean({ type: 'quiz', ask: 'Which bridge?', choices: [{ id: 'a', text: 'One' }, { id: 'b', text: 'Two' }], answer: 'a' });
      const pub = m.cardPlayPublic(cleaned.value);
      const src = m.cardSourcesClean([{ title: 'Archive', url: 'https://example.org/doc' }]);
      const fold = m.mapPose(1);
      const feed = m.feedViewer('post');
      const words = m.ttPlayWords();
      console.log(JSON.stringify({
        keys: Object.keys(m).length,
        hasAnswer: 'answer' in pub,
        srcCount: src.value.length,
        card: fold.card,
        feed,
        answerWord: words.answer,
      }));
    `
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' })
    expect(JSON.parse(out.trim())).toEqual({
      keys: 82,
      hasAnswer: false,
      srcCount: 1,
      card: 1,
      feed: 'post',
      answerWord: 'Answer',
    })
    for (const file of ['core/cardSources.js', 'play/index.js', 'play/cardPlay.js', 'play/ttFeed.js', 'play/ttFold.js', 'play/ttPlay.js']) {
      expect(read(file), file).not.toMatch(/from\s+['"]vue['"]/)
    }
    expect(read('core/index.js')).not.toContain('play/')
    expect(read('core/index.js')).not.toContain('cardSources')
  })
})

describe('kit boundary: no network calls or host API paths in new files', () => {
  const NEW_FILES = [
    'core/cardSources.js',
    'play/index.js',
    'play/index.d.ts',
    'play/cardPlay.js',
    'play/ttFeed.js',
    'play/ttFold.js',
    'play/ttPlay.js',
    'css/feed.css',
    'vue/TtFeed.vue',
    'vue/TtFeedFold.vue',
    'vue/TtFeedHead.vue',
    'vue/TtComposer.vue',
    'vue/TtReaction.vue',
    'vue/TtVoice.vue',
    'vue/TtPlay.vue',
    'vue/useTtDraft.js',
  ]

  it('no file in the new parts contains fetch(, XMLHttpRequest, or /api/', () => {
    for (const file of NEW_FILES) {
      const text = read(file)
      expect(text, `${file} contains fetch(`).not.toContain('fetch(')
      expect(text, `${file} contains XMLHttpRequest`).not.toContain('XMLHttpRequest')
      expect(text, `${file} contains '/api/'`).not.toContain("'/api/'")
      expect(text, `${file} contains "/api/"`).not.toContain('"/api/"')
    }
  })

  it("css/feed.css never styles the kit's own color dot (span.tt-mk in the table and the stage)", () => {
    const bare = ttCssRules(read('css/feed.css')).flatMap((r) => r.selectors).filter((q) => /(^|[^\w-])(?<!button)\.tt-mk(?![\w-])/.test(q))
    expect(bare).toEqual([])
  })

  it('css/feed.css reads identically under ttCssRules and postcss', () => {
    const css = read('css/feed.css')
    const want = viaPostcss(css)
    expect(want.length).toBeGreaterThan(50)
    expect(viaReader(css)).toEqual(want)
  })
})

describe('TT_PLAY_LABELS and ttPlayWords', () => {
  it('exports frozen short labels and merges host overrides', () => {
    expect(Object.isFrozen(play.TT_PLAY_LABELS)).toBe(true)
    expect(play.ttPlayWords()).toEqual(play.TT_PLAY_LABELS)
    expect(play.ttPlayWords({ answer: 'Submit', done: 'Checked' })).toMatchObject({
      answer: 'Submit',
      done: 'Checked',
      right: 'Right',
      notQuite: 'Not quite',
    })
  })
})

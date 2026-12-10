// The gift subpath ships types: the values gift/index.d.ts declares (read by TypeScript's checker) must equal what
// gift/index.js exports at run time, and package.json exports ./gift with its types.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import * as gift from '../../gift/index.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

describe('gift types', () => {
  it('declares every value the subpath exports, and nothing else', () => {
    const file = resolve(root, 'gift/index.d.ts')
    const program = ts.createProgram([file], {
      module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], types: [], noEmit: true, strict: true,
    })
    const checker = program.getTypeChecker()
    const values = checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file)))
      .filter(s => (s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s).flags & ts.SymbolFlags.Value)
      .map(s => s.getName()).sort()
    expect(ts.getPreEmitDiagnostics(program).map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([])
    expect(values).toEqual(Object.keys(gift).sort())
    expect(values).toHaveLength(10)
  })

  it('package.json exports ./gift with a types condition and ships the folder', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
    expect(pkg.exports['./gift']).toEqual({ types: './gift/index.d.ts', import: './gift/index.js' })
    expect(pkg.files).toContain('gift')
  })
})

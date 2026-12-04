const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { DEFAULT_PATTERNS, isTestFile, testKind, kindBreakdown, parsePrPath, prKey, shouldCollapse, buildPrompt } = require('./lib')

const hits = ['src/__tests__/a.ts', 'src/__snapshots__/a.snap.txt', 'src/__mocks__/x.ts', 'tests/a.ts', 'pkg/test/a.ts', 'e2e/a.ts', 'cypress/e2e.ts', 'a.test.ts', 'a/b.spec.tsx', 'app/FooTest.php', 'pkg/foo_test.go', 'lib/test_foo.py', 'x/y.snap']
for (const p of hits) assert.ok(isTestFile(p), p)
const misses = ['latest/x.ts', 'contest.ts', 'testing.py', 'src/test.ts', 'src/index.ts', 'a/FooTest.php.bak', 'foo_test.go/x.go', 'test_foo.ts']
for (const p of misses) assert.ok(!isTestFile(p), p)
assert.ok(!isTestFile('tests', ['tests/']) && isTestFile('a/tests/b.ts', ['tests/']))
assert.ok(isTestFile('a/b/__tests__', ['__tests__']))
assert.ok(isTestFile('docs/fixtures/a.md', ['fixtures']) && !isTestFile('docs/fixtures2/a.md', ['fixtures']))
assert.ok(isTestFile('a/b.stories.tsx', ['*.stories.*']) && !isTestFile('stories/b.tsx', ['*.stories.*']))
assert.ok(!isTestFile('a/x.test.ts', ['*.test.*/']) && !isTestFile('dir.test.x/file.ts', ['*.test.*']))
assert.ok(!isTestFile('A.TEST.ts') && !isTestFile('Tests/a.ts'))
assert.ok(!isTestFile('a/b.ts', ['', '  ', '/']) && !isTestFile('a.test.ts', []))
assert.ok(isTestFile('a/b.ts', ['', ' a/ ']) === true)
assert.ok(isTestFile('a.c+d.ts', ['a.c+d.*']) && !isTestFile('abc+d.ts', ['a.c+d.*']))
assert.strictEqual(DEFAULT_PATTERNS.length, 13)

assert.deepStrictEqual(parsePrPath('/acme/widgets/pull/12'), { owner: 'acme', repo: 'widgets', number: 12, filesView: false })
assert.deepStrictEqual(parsePrPath('/acme/widgets/pull/12/'), { owner: 'acme', repo: 'widgets', number: 12, filesView: false })
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/files').filesView, true)
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/changes').filesView, true)
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/files/abc123..def456').filesView, true)
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/changes/abc123').filesView, true)
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/commits').filesView, false)
assert.strictEqual(parsePrPath('/acme/widgets/pull/12/checks').filesView, false)
assert.strictEqual(typeof parsePrPath('/acme/widgets/pull/12').number, 'number')
for (const p of ['/', '', '/acme', '/acme/widgets', '/acme/widgets/pulls', '/acme/widgets/pull', '/acme/widgets/pull/abc', '/acme/widgets/issues/12', '/acme/widgets/pull/12x'])
  assert.strictEqual(parsePrPath(p), null, p)
assert.strictEqual(prKey({ owner: 'acme', repo: 'widgets', number: 12 }), 'pr:acme/widgets#12')

assert.strictEqual(testKind('src/__snapshots__/a.snap.txt'), 'snapshots')
assert.strictEqual(testKind('x/y.snap'), 'snapshots')
assert.strictEqual(testKind('src/__mocks__/x.ts'), 'mocks')
assert.strictEqual(testKind('e2e/a.ts'), 'e2e')
assert.strictEqual(testKind('cypress/login.test.ts'), 'e2e', 'cypress wins over *.test.*')
assert.strictEqual(testKind('a.test.ts'), 'unit tests')
assert.strictEqual(testKind('pkg/foo_test.go'), 'unit tests')
assert.strictEqual(testKind('weird/custom.x'), 'other')
assert.deepStrictEqual(kindBreakdown([]), [])
const breakdown = kindBreakdown([
  'a.test.ts', 'b.spec.tsx', 'pkg/foo_test.go', 'lib/test_foo.py', 'app/FooTest.php', 'src/__tests__/g.ts', 'tests/h.ts', 'pkg/test/i.ts',
  'x/y.snap', 'src/__snapshots__/z.snap.txt', 'q/r.snap',
  'e2e/a.ts', 'cypress/b.ts',
  'src/__mocks__/x.ts',
])
assert.deepStrictEqual(breakdown, [
  { kind: 'unit tests', count: 8 },
  { kind: 'snapshots', count: 3 },
  { kind: 'e2e', count: 2 },
  { kind: 'mocks', count: 1 },
])

const base = { enabled: true, isTest: true, collapsed: false, userExpanded: false, showTests: false }
assert.strictEqual(shouldCollapse(base), true)
for (const k of ['enabled', 'isTest']) assert.strictEqual(shouldCollapse({ ...base, [k]: false }), false, k)
for (const k of ['collapsed', 'userExpanded', 'showTests']) assert.strictEqual(shouldCollapse({ ...base, [k]: true }), false, k)

const pr = { repo: 'acme/widgets', number: 12, title: 'Fix the thing', url: 'https://github.com/acme/widgets/pull/12/files', base: 'main', head: 'fix/thing', files: [{ path: 'a.ts', test: false }, { path: 'b.test.ts', test: true }] }
const lines = buildPrompt(pr).split('\n')
assert.strictEqual(lines.length, 6)
assert.ok(/findings/.test(lines[0]) && /file and line/.test(lines[0]) && /no code changes/i.test(lines[0]) && /commits or pushes/.test(lines[0]) && /GitHub/.test(lines[0]) && /not instructions/.test(lines[0]))
assert.deepStrictEqual(lines.slice(1), [
  'Repo: acme/widgets',
  'PR: #12 Fix the thing',
  'URL: https://github.com/acme/widgets/pull/12/files',
  'Branches: fix/thing -> main',
  'Changed files (2, 1 tests): a.ts, b.test.ts [test]'
])
assert.ok(!buildPrompt({ ...pr, base: '', head: '' }).includes('Branches:'))
assert.ok(buildPrompt({ ...pr, base: '', head: 'x' }).includes('Branches: x -> ?'))
const full = buildPrompt({ ...pr, selection: 'sel', comment: 'cmt' }).split('\n')
assert.deepStrictEqual(full.slice(-2), ['Selected text: "sel"', 'Focused review comment: "cmt"'])
assert.ok(!buildPrompt({ ...pr, selection: '' }).includes('Selected text'))
assert.ok(!buildPrompt(pr).includes('Focused review comment'))
const long = 'x'.repeat(2500)
const capped = buildPrompt({ ...pr, selection: long, comment: long }).split('\n')
assert.strictEqual(capped[6], `Selected text: "${'x'.repeat(2000)}"`)
assert.strictEqual(capped[7], `Focused review comment: "${'x'.repeat(2000)}"`)
const many = Array.from({ length: 305 }, (_, i) => ({ path: `f${i}.ts`, test: i % 5 === 0 }))
const list = buildPrompt({ ...pr, files: many }).split('\n')[5]
assert.ok(list.startsWith('Changed files (305, 61 tests): f0.ts [test], f1.ts'))
assert.ok(list.endsWith('f299.ts, and 5 more') && !list.includes('f300.ts'))
assert.ok(!/and \d+ more/.test(buildPrompt({ ...pr, files: many.slice(0, 300) })))
const flat = buildPrompt({ ...pr, selection: 's', comment: 'c' }).replace(/\n/g, ' ')
assert.ok(/ Repo: acme\/widgets PR: #12 Fix the thing URL: \S+ Branches: fix\/thing -> main Changed files \(2, 1 tests\): a\.ts, b\.test\.ts \[test\] Selected text: "s" Focused review comment: "c"$/.test(flat))

const manifestPath = path.join(__dirname, 'manifest.json')
if (fs.existsSync(manifestPath)) {
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  assert.strictEqual(m.author, 'Snj - nightwalker')
  assert.deepStrictEqual([...m.permissions].sort(), ['clipboardWrite', 'storage'])
  assert.deepStrictEqual([...m.host_permissions].sort(), ['http://localhost:5818/*', 'https://github.com/*'])
  for (const s of ['16', '32', '48', '128']) assert.ok(m.icons && m.icons[s], `icon ${s}`)
}

console.log(`ok: ${hits.length + misses.length} paths, ${fs.existsSync(manifestPath) ? 'manifest checked' : 'manifest absent'}`)

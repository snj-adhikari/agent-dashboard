import { expect, test } from 'claude-code/testing'
import { injectTypos, learnTypos, mergeTally, misspellWord, tallyTypos, toProfile, type TypoProfile } from './typo'

const seeded = () => {
  let a = 12345
  return () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
}

const variant = (p: TypoProfile, correct: string) => p.misspellings[correct]?.[0]

test('learner classifies the common kinds from real samples', () => {
  const corpus = [
    'i tirggered the build then it apporve itself',
    'crate pr for the extenison change and keep the foucs',
    'can you epand that section',
    'watchotu for the cache',
    'triggered approve create extension focus expand watch out again and again',
    'triggered approve create extension focus expand watch out once more here',
  ]
  const p = learnTypos(corpus)
  expect(variant(p, 'triggered')?.kind).toBe('swap')
  expect(variant(p, 'approve')?.kind).toBe('swap')
  expect(variant(p, 'extension')?.kind).toBe('swap')
  expect(variant(p, 'focus')?.kind).toBe('swap')
  expect(variant(p, 'create')?.kind).toBe('drop')
  expect(variant(p, 'expand')?.kind).toBe('drop')
  expect(variant(p, 'watch out')?.kind).toBe('merge')
  expect(variant(p, 'watch out')?.typo).toBe('watchotu')
  expect(p.rate).toBeGreaterThan(0)
  expect(p.rate).toBeLessThan(1)
})

test('learner records a per-word rate and the typo text', () => {
  const p = learnTypos(['tirggered tirggered triggered triggered triggered'])
  expect(variant(p, 'triggered')?.typo).toBe('tirggered')
  expect(variant(p, 'triggered')?.count).toBe(2)
  expect(p.perWord.triggered > 0.39 && p.perWord.triggered < 0.41).toBe(true)
})

test('clean text with no known correction yields no typos and zero rate', () => {
  const p = learnTypos(['the build is ready and the deploy finished today'])
  expect(Object.keys(p.misspellings).length).toBe(0)
  expect(p.rate).toBe(0)
})

test('tallies merge additively across runs', () => {
  const a = tallyTypos(['tirggered the thing'])
  const b = tallyTypos(['tirggered again'])
  const p = toProfile(mergeTally(a, b))
  expect(variant(p, 'triggered')?.count).toBe(2)
})

const profile = (over: Partial<TypoProfile> = {}): TypoProfile => ({
  rate: 1,
  kinds: { swap: 1, drop: 0, double: 0, adjacent: 0, merge: 0 },
  perWord: {},
  misspellings: {},
  ...over,
})

test('injector is deterministic for the same text', () => {
  const p = profile()
  const text = 'please redeploy the broken checkout service tonight'
  expect(injectTypos(text, p)).toBe(injectTypos(text, p))
})

test('injector replays a learnt misspelling at full rate', () => {
  const p = profile({ misspellings: { triggered: [{ typo: 'tirggered', kind: 'swap', count: 5 }] } })
  expect(injectTypos('always triggered the same build', p)).toContain('tirggered')
})

test('rate zero and disabled-equivalent leave text untouched', () => {
  expect(injectTypos('redeploy the service now', profile({ rate: 0 }))).toBe('redeploy the service now')
})

test('skip-list: URLs, code, mentions, channels, emoji, numbers, names stay intact', () => {
  const p = profile({ rate: 1 })
  expect(injectTypos('shipped https://example.com/broken-path today', p)).toContain('https://example.com/broken-path')
  expect(injectTypos('shipped `redeploy --service checkout` today', p)).toContain('`redeploy --service checkout`')
  const mentions = injectTypos('thanks <@U123456> and <#C45678> please', p)
  expect(mentions).toContain('<@U123456>')
  expect(mentions).toContain('<#C45678>')
  const handles = injectTypos('ping @daniel in #release please', p)
  expect(handles).toContain('@daniel')
  expect(handles).toContain('#release')
  const sym = injectTypos('shipped :tada: version 12345 please', p)
  expect(sym).toContain(':tada:')
  expect(sym).toContain('12345')
  expect(injectTypos('shipped Checkout Service via Daniel please', p)).toContain('Daniel')
})

test('first word of the message is never altered', () => {
  const p = profile({ rate: 1, misspellings: { triggered: [{ typo: 'tirggered', kind: 'swap', count: 3 }] } })
  expect(injectTypos('triggered the triggered run', p).startsWith('triggered ')).toBe(true)
})

test('misspellWord preserves leading capital', () => {
  expect(misspellWord('Triggered', 'swap', seeded())[0]).toBe('T')
})

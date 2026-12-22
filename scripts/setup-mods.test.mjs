import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { marketplaceSource, parseSelection } from './setup-mods.mjs'

const names = ['a-mod', 'b-mod', 'c-mod', 'd-mod']

test('picks by number, range and name, in list order without repeats', () => {
  assert.deepEqual(parseSelection('4, 1-2 b-mod', names), ['a-mod', 'b-mod', 'd-mod'])
  assert.deepEqual(parseSelection('  ', names), [])
})

test('rejects unknown names and numbers out of range', () => {
  for (const bad of ['nope', '0', '5', '3-2', '2-9']) assert.throws(() => parseSelection(bad, names))
})

test('turns GitHub remotes into owner/repo', () => {
  for (const url of ['https://github.com/me/app.git', 'git@github.com:me/app.git\n', 'https://github.com/me/app']) {
    assert.equal(marketplaceSource(url), 'me/app')
  }
  assert.equal(marketplaceSource('https://git.example.com/me/app.git'), 'https://git.example.com/me/app.git')
})

test('every mod folder is in the marketplace, so the installer offers it', () => {
  const { plugins } = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'))
  const folders = readdirSync('mods').filter((name) => existsSync(`mods/${name}/.claude-plugin/plugin.json`))
  assert.deepEqual(plugins.map(({ name }) => name).sort(), folders.sort())
})

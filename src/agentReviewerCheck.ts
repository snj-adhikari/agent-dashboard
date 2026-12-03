import assert from 'assert'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { IncomingMessage } from 'http'
import { isTrustedRequest } from './http'

const tmpToken = path.join(os.tmpdir(), `ar-token-${process.pid}`)
process.env.CUCKOO_TOKEN_PATH = tmpToken

import { performUpdate, writeInstalledToken, type UpdateIO } from './routes/agentReviewer'

const tmp = (name: string): string => {
  const d = path.join(os.tmpdir(), `ar-${name}-${process.pid}`)
  fs.rmSync(d, { recursive: true, force: true })
  fs.mkdirSync(d, { recursive: true })
  return d
}
const writeManifest = (dir: string, version: string): void => fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version }))
const readToken = (dir: string): { token?: string } => JSON.parse(fs.readFileSync(path.join(dir, 'token.json'), 'utf8'))

// token.json: written with mode 600 and holding the bearer token.
const td = tmp('install')
writeInstalledToken(td)
assert.ok(readToken(td).token, 'token.json holds the bearer token')
assert.strictEqual(fs.statSync(path.join(td, 'token.json')).mode & 0o777, 0o600, 'token.json is mode 600')

const base: UpdateIO = {
  toplevel: () => null,
  branch: () => 'main',
  pull: () => {},
  fetch: () => {},
  extract: (_r, d) => writeManifest(d, '0.2.0')
}

// Inside a checkout on main: a fast-forward pull, versions reported, token kept and refreshed.
const onMain = tmp('onmain')
writeManifest(onMain, '0.1.0')
let pulled = false
const mainRes = performUpdate(onMain, { ...base, toplevel: (d) => d, pull: (d) => { pulled = true; writeManifest(d, '0.2.0') } }, '/repo')
assert.deepStrictEqual([mainRes.ok, mainRes.from, mainRes.to], [true, '0.1.0', '0.2.0'], 'reports the version jump')
assert.ok(pulled, 'a checkout on main is updated with git pull')
assert.ok(readToken(onMain).token, 'token.json is kept and refreshed after an update')

// Inside a checkout on another branch: refused, no pull.
const offMain = tmp('offmain')
writeManifest(offMain, '0.1.0')
let pulledOff = false
const offRes = performUpdate(offMain, { ...base, toplevel: (d) => d, branch: () => 'feat/x', pull: () => { pulledOff = true } }, '/repo')
assert.deepStrictEqual([offRes.ok, offRes.code], [false, 'blocked'], 'a checkout off main is refused')
assert.ok(/not main/.test(offRes.error || ''), 'the refusal names the branch problem')
assert.ok(!pulledOff, 'no pull is attempted off main')

// Pull cannot fast-forward: refused with a clear message.
const noFf = tmp('noff')
writeManifest(noFf, '0.1.0')
const ffRes = performUpdate(noFf, { ...base, toplevel: (d) => d, pull: () => { throw new Error('Not possible to fast-forward') } }, '/repo')
assert.deepStrictEqual([ffRes.ok, ffRes.code], [false, 'blocked'], 'a non-fast-forward is refused')
assert.ok(/fast-forward/.test(ffRes.error || ''), 'the refusal explains the fast-forward failure')

// Not inside a checkout: falls back to the git archive copy.
const loose = tmp('loose')
writeManifest(loose, '0.1.0')
let extracted = false
const looseRes = performUpdate(loose, { ...base, toplevel: () => null, extract: (_r, d) => { extracted = true; writeManifest(d, '0.3.0') } }, '/repo')
assert.deepStrictEqual([looseRes.ok, looseRes.to], [true, '0.3.0'], 'the archive copy runs when the install dir is not a checkout')
assert.ok(extracted, 'extract is used only outside a checkout')

const EXT = `chrome-extension://${'a'.repeat(32)}`
const req = (url: string): IncomingMessage => ({ method: 'POST', url, headers: { host: 'localhost:5818', origin: EXT, authorization: 'Bearer t', 'content-type': 'application/json' } }) as unknown as IncomingMessage
assert.ok(isTrustedRequest(req('/api/v1/pr-review/update'), 5818), 'the extension may POST the update endpoint')
assert.ok(!isTrustedRequest(req('/api/v1/pr-review/updateX'), 5818), 'only the exact update path is allowed')

fs.rmSync(tmpToken, { force: true })
console.log('ok agent reviewer update endpoint')

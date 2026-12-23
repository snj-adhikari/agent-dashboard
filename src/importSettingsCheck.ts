import assert from 'assert'
import { spawnSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

// Runs the real script in a child process with an in-memory collection, a temp HOME and a dead MONGO_URL, so it never reaches the real database or user file.
const TOKEN = 'made-up-atlassian-token'
const HOOK_SECRET = 'made-up-hook-secret'
const PLIST_SECRET = 'made-up-plist-secret'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'import-settings-'))
const file = (name: string, text: string): string => {
  fs.writeFileSync(path.join(dir, name), text)
  return path.join(dir, name)
}

const RUNNER = `
const fs = require('fs')
const [dist, storeFile, ...args] = process.argv.slice(1)
let doc = JSON.parse(fs.readFileSync(storeFile, 'utf8'))
const collection = {
  findOne: async () => ({ _id: 'default', ...doc }),
  updateOne: async (_filter, { $set }) => { doc = { ...doc, ...$set }; fs.writeFileSync(storeFile, JSON.stringify(doc)) }
}
require(dist + '/services/db').getDb = async () => ({ collection: () => collection })
process.argv = [process.argv[0], 'importSettings', ...args]
require(dist + '/scripts/importSettings')
`

const stored = {
  repoDirs: ['/old'],
  profile: { displayName: 'Old Name', nickname: 'Old', githubHandle: 'old-handle', createPrSkill: 'old-pr', prReviewSkill: 'old-review' },
  atlassian: { siteUrl: 'https://example.atlassian.net', apiEmail: 'demo@example.com', apiToken: TOKEN, repositoryFieldId: 'customfield_1', workIssueTypes: ['Bug'], subtaskIssueType: 'Dev subtask', extraInstructions: 'old text' },
  blocker: { name: 'Old blocker', sites: ['old.example.com'] }
}

function run(...args: string[]): { status: number | null; output: string; saved: any } {
  const store = file('store.json', JSON.stringify(stored))
  const r = spawnSync(process.execPath, ['-e', RUNNER, '--', __dirname, store, ...args], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: dir, MONGO_URL: 'mongodb://127.0.0.1:1' }
  })
  return { status: r.status, output: r.stdout + r.stderr, saved: JSON.parse(fs.readFileSync(store, 'utf8')) }
}

try {
  const hooks = { maxConcurrent: 2, webhookToken: HOOK_SECRET, extra: { secrets: { ONE: HOOK_SECRET } } }
  const flags = ['--vault', '/notes', '--hooks-config', file('hooks.json', JSON.stringify(hooks))]
  if (process.platform === 'darwin') {
    const plist = `<?xml version="1.0"?><plist version="1.0"><dict><key>Label</key><string>demo</string><key>EnvironmentVariables</key><dict><key>DEMO_KEY</key><string>${PLIST_SECRET}</string></dict></dict></plist>`
    flags.push('--plist', file('demo.plist', plist))
  }

  for (const mode of [[], ['--dry-run'], ['--force'], ['--force', '--dry-run'], ['--force', '--atlassian-site', 'https://other.atlassian.net']]) {
    const name = mode.join(' ') || 'normal run'
    const { status, output, saved } = run(...flags, ...mode)
    assert.strictEqual(status, 0, `${name}: ${output}`)
    for (const secret of [TOKEN, HOOK_SECRET, PLIST_SECRET]) assert.ok(!output.includes(secret), `${name}: a secret value was printed`)
    assert.match(output, /~ vaultPath: \(unset\) -> "\/notes"/, `${name}: changes are still listed`)
    assert.match(output, /"webhookToken": "\(hidden\)"/, `${name}: hidden values are marked`)
    if (mode.includes('--dry-run')) assert.deepStrictEqual(saved, stored, `${name}: nothing saved`)
    else assert.deepStrictEqual(saved.hooks, hooks, `${name}: hooks are saved unmasked`)
    if (!mode.includes('--atlassian-site')) assert.deepStrictEqual(saved.atlassian, stored.atlassian, `${name}: the stored token survives`)
  }

  // --force: a filled value replaces the saved one; the empty values the script fills in never erase one.
  const forced = run('--force', '--hooks-config', path.join(dir, 'none.json'), '--atlassian-site', 'https://other.atlassian.net', '--github', 'new-handle', '--blocker-name', 'New blocker')
  assert.strictEqual(forced.status, 0, forced.output)
  assert.deepStrictEqual(forced.saved.atlassian, { ...stored.atlassian, siteUrl: 'https://other.atlassian.net' }, 'token, email, lists and text survive --force')
  assert.deepStrictEqual(forced.saved.profile, { ...stored.profile, githubHandle: 'new-handle' })
  assert.deepStrictEqual(forced.saved.blocker, { name: 'New blocker', sites: ['old.example.com'] })
  const lists = run('--force', '--hooks-config', path.join(dir, 'none.json'), '--work-types', 'Task,Story', '--blocker-sites', 'new.example.com')
  assert.deepStrictEqual(lists.saved.atlassian, { ...stored.atlassian, workIssueTypes: ['Task', 'Story'] }, 'a filled list replaces the saved one')
  assert.deepStrictEqual(lists.saved.blocker, { name: 'Old blocker', sites: ['new.example.com'] })
  const unforced = run('--hooks-config', path.join(dir, 'none.json'), '--atlassian-site', 'https://other.atlassian.net')
  assert.deepStrictEqual(unforced.saved.atlassian, stored.atlassian, 'without --force every saved value stays')

  const broken = run('--hooks-config', file('broken.json', HOOK_SECRET))
  assert.strictEqual(broken.status, 1)
  assert.ok(!broken.output.includes(HOOK_SECRET.slice(0, 8)), 'a broken hooks config is not quoted in the error')
} finally {
  fs.rmSync(dir, { recursive: true, force: true })
}

console.log('import settings checks passed')

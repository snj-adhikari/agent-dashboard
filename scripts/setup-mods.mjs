#!/usr/bin/env node
/**
 * Install the Claude Code mods in this repo: all, a selection, or none.
 *
 *   npm run setup:mods                          ask
 *   npm run setup:mods -- --all                 install every mod
 *   npm run setup:mods -- --only factory,agent-score
 *   npm run setup:mods -- --list                show what is installed
 *
 * Mods that are already installed are updated. The marketplace is this clone's own GitHub remote.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

/** "1,3-5 factory" -> mod names, in list order. Throws on anything unknown. */
export function parseSelection(text, names) {
  const picked = new Set()
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const range = token.match(/^(\d+)(?:-(\d+))?$/)
    if (!range) {
      if (!names.includes(token)) throw new Error(`Unknown mod: ${token}`)
      picked.add(token)
      continue
    }
    const from = Number(range[1])
    const to = Number(range[2] ?? range[1])
    if (from < 1 || to > names.length || from > to) throw new Error(`Out of range: ${token}`)
    for (let i = from; i <= to; i++) picked.add(names[i - 1])
  }
  return names.filter((name) => picked.has(name))
}

/** Any GitHub remote URL -> owner/repo; other remotes are returned unchanged. */
export function marketplaceSource(remote) {
  const match = remote.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/)
  return match ? match[1] : remote.trim()
}

function claude(...args) {
  return spawnSync('claude', args, { encoding: 'utf8' })
}

function loadMods(marketplace) {
  return marketplace.plugins.map(({ name, source }) => ({
    name,
    description: readJson(join(ROOT, source, '.claude-plugin', 'plugin.json')).description ?? '',
  }))
}

function installedMods(marketplaceName) {
  const result = claude('plugin', 'list', '--json')
  if (result.status !== 0) throw new Error(`claude plugin list failed: ${result.stderr.trim()}`)
  return new Set(
    JSON.parse(result.stdout)
      .filter((plugin) => plugin.id.endsWith(`@${marketplaceName}`) && plugin.scope === 'user')
      .map((plugin) => plugin.id.split('@')[0]),
  )
}

function copiedMods(mods) {
  const config = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  const folders = ['mods', 'skills'].map((folder) => join(config, folder))
  return new Set(mods.map(({ name }) => name).filter((name) => folders.some((folder) => existsSync(join(folder, name)))))
}

function ensureMarketplace(name) {
  const list = claude('plugin', 'marketplace', 'list', '--json')
  const known = list.status === 0 && JSON.parse(list.stdout).some((entry) => entry.name === name)
  if (known) {
    const refresh = claude('plugin', 'marketplace', 'update', name)
    if (refresh.status !== 0) console.warn(`Could not refresh the marketplace, using the last copy: ${refresh.stderr.trim()}`)
    return
  }
  const remote = spawnSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' })
  const source = remote.status === 0 ? marketplaceSource(remote.stdout) : ROOT
  const add = claude('plugin', 'marketplace', 'add', source)
  if (add.status !== 0) throw new Error(`Could not add the marketplace ${source}: ${add.stderr.trim() || add.stdout.trim()}`)
}

function printMods(mods, installed, copied) {
  const width = Math.max(...mods.map(({ name }) => name.length))
  mods.forEach(({ name, description }, index) => {
    const state = installed.has(name) ? 'installed' : copied.has(name) ? 'copied' : ''
    console.log(`${String(index + 1).padStart(3)}  ${name.padEnd(width)}  ${state.padEnd(9)}  ${description.slice(0, 90)}`)
  })
}

async function ask(mods) {
  const names = mods.map(({ name }) => name)
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    for (;;) {
      const answer = (await prompt.question('\nInstall Claude Code mods? [a]ll, [s]elect, [n]one (default n): ')).trim().toLowerCase()
      if (['', 'n', 'no', 'none'].includes(answer)) return []
      if (['a', 'all'].includes(answer)) return names
      if (['s', 'select'].includes(answer)) break
    }
    for (;;) {
      const answer = await prompt.question('Which ones? Numbers, ranges or names, e.g. 1,3-5 factory (empty for none): ')
      try {
        return parseSelection(answer, names)
      } catch (error) {
        console.log(error.message)
      }
    }
  } finally {
    prompt.close()
  }
}

async function main(args) {
  const marketplace = readJson(join(ROOT, '.claude-plugin', 'marketplace.json'))
  const mods = loadMods(marketplace)
  const names = mods.map(({ name }) => name)
  const only = args.indexOf('--only')
  const known = ['--all', '--only', '--list']
  const unknown = args.find((arg, index) => !known.includes(arg) && (only < 0 || index !== only + 1))
  if (unknown) throw new Error(`Unknown option: ${unknown}`)
  if (only >= 0 && !args[only + 1]) throw new Error('--only needs mod names, e.g. --only factory,agent-score')

  if (claude('--version').status !== 0) {
    console.log('Claude CLI not found, so mods were skipped. Install it, then run: npm run setup:mods')
    return
  }
  const installed = installedMods(marketplace.name)
  const copied = copiedMods(mods)
  if (args.includes('--list')) return printMods(mods, installed, copied)

  let chosen
  if (args.includes('--all')) chosen = names
  else if (only >= 0) chosen = parseSelection(args[only + 1], names)
  else if (!process.stdin.isTTY) {
    console.log('No terminal to ask in, so mods were skipped. Use: npm run setup:mods -- --all, or --only <names>')
    return
  } else {
    printMods(mods, installed, copied)
    chosen = await ask(mods)
  }
  if (!chosen.length) return console.log('No mods installed. Run npm run setup:mods any time.')

  ensureMarketplace(marketplace.name)
  const failed = []
  for (const name of chosen) {
    if (!installed.has(name) && copied.has(name)) {
      console.log(`skipped    ${name}: already copied into your Claude config folder, remove that copy first to use the marketplace version`)
      continue
    }
    const action = installed.has(name) ? 'update' : 'install'
    const result = claude('plugin', action, `${name}@${marketplace.name}`, '--scope', 'user')
    if (result.status === 0) console.log(`${action === 'update' ? 'up to date' : 'installed '} ${name}`)
    else {
      failed.push(name)
      console.error(`failed     ${name}: ${result.stderr.trim() || result.stdout.trim()}`)
    }
  }
  console.log('\nRestart open Claude Code sessions to load the mods.')
  if (failed.length) process.exitCode = 1
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

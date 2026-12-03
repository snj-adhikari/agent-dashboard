import type { IncomingMessage, ServerResponse } from 'http'
import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { sendJson } from '../http'
import { ensureToken, requireToken } from '../services/cuckoo/token'

const EXT_SUBPATH = 'extensions/agent-reviewer'

/** The repo the server runs from (may be a worktree). */
const repoRoot = (): string => path.resolve(__dirname, '..', '..')

/** The main checkout that shares this repo's .git; git-common-dir points at the shared .git, whose parent is that checkout. */
function mainCheckout(): string {
  try {
    const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: repoRoot() }).toString().trim()
    return path.dirname(path.resolve(repoRoot(), common))
  } catch {
    return repoRoot()
  }
}

/** The extension folder the user loads unpacked: the main checkout's own copy, so a git pull updates it in place. Overridable. */
export const installDir = (): string => process.env.AGENT_REVIEWER_INSTALL_DIR || path.join(mainCheckout(), 'extensions', 'agent-reviewer')

const quote = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`

function manifestVersion(dir: string): string | null {
  try {
    return (JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version as string) ?? null
  } catch {
    return null
  }
}

/** The bearer token dropped into the install folder (mode 600) so the extension reads it without the user pasting anything. Never listed in web_accessible_resources, so web pages cannot read it. */
export function writeInstalledToken(dir = installDir(), token = ensureToken()): void {
  try {
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, 'token.json')
    fs.writeFileSync(file, `${JSON.stringify({ token })}\n`, { mode: 0o600 })
    fs.chmodSync(file, 0o600)
  } catch {}
}

export interface UpdateIO {
  toplevel: (dir: string) => string | null
  branch: (root: string) => string
  pull: (root: string) => void
  fetch: (root: string) => void
  extract: (root: string, dest: string) => void
}

export const updateIO: UpdateIO = {
  toplevel: (dir) => {
    try {
      return execFileSync('git', ['-C', dir, 'rev-parse', '--show-toplevel'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null
    } catch {
      return null
    }
  },
  branch: (root) => execFileSync('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(),
  pull: (root) => execFileSync('git', ['-C', root, 'pull', '--ff-only'], { stdio: 'ignore' }),
  fetch: (root) => execFileSync('git', ['fetch', 'origin'], { cwd: root, stdio: 'ignore' }),
  extract: (root, dest) => {
    fs.mkdirSync(dest, { recursive: true })
    execFileSync('sh', ['-c', `git archive origin/main -- ${EXT_SUBPATH} | tar -x -C ${quote(dest)} --strip-components=2`], { cwd: root, stdio: 'ignore' })
  }
}

export interface UpdateResult {
  ok: boolean
  from?: string | null
  to?: string | null
  code?: string
  error?: string
}

/**
 * Updates the install folder in place: a git pull --ff-only when it lives inside a checkout (refusing if that checkout is off main or
 * cannot fast-forward), otherwise a git archive copy from origin/main of the server's repo. token.json is always kept and refreshed.
 */
export function performUpdate(dest = installDir(), io: UpdateIO = updateIO, root = repoRoot()): UpdateResult {
  try {
    const from = manifestVersion(dest)
    const checkout = io.toplevel(dest)
    if (checkout) {
      const branch = io.branch(checkout)
      if (branch !== 'main') return { ok: false, code: 'blocked', error: `The install checkout is on '${branch}', not main; switch it to main to update.` }
      try {
        io.pull(checkout)
      } catch (e) {
        return { ok: false, code: 'blocked', error: `git pull --ff-only failed (not a fast-forward): ${String(e instanceof Error ? e.message : e).split('\n')[0]}` }
      }
    } else {
      io.fetch(root)
      io.extract(root, dest)
    }
    writeInstalledToken(dest)
    const to = manifestVersion(dest)
    if (!to) return { ok: false, code: 'failed', error: 'manifest.json missing after update' }
    return { ok: true, from, to }
  } catch (e) {
    return { ok: false, code: 'failed', error: String(e instanceof Error ? e.message : e).split('\n')[0] }
  }
}

export function handleAgentReviewerUpdate(req: IncomingMessage, res: ServerResponse): void {
  if (!requireToken(req, res)) return
  sendJson(res, performUpdate())
}

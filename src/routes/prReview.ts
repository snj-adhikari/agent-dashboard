import type { IncomingMessage, ServerResponse } from 'http'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readJsonBody, sendJson } from '../http'
import { watchDirs } from '../utils'
import { requireToken } from '../services/cuckoo/token'
import { HerdrError, promptHerdrAgent, refreshHerdr } from '../services/herdr'
import { claudeCommand, listWorkspaces, openInTitledWorkspace } from '../services/cmuxControl'
import { openClaudeTab, sendToWorkspace, terminalBackend } from '../services/terminal'
import { PR_REVIEW_WORKSPACE } from '../services/hooks/execute'
import type { HerdrAgent } from '../types'

const MAX_PROMPT = 20_000
const REPO_RE = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/
const RELAY_TAG = '[relay agent-monitor] '

export type MainSession = { kind: 'herdr'; session: string; paneId: string } | { kind: 'tab'; ref: string }

export interface PrReviewResult {
  ok: boolean
  target?: 'main' | 'new'
  ref?: string
  code?: 'invalid' | 'no-session' | 'blocked' | 'failed'
  error?: string
}

/** The local checkout of the PR's repo when one sits in a watched folder, so a new session starts where the code is. */
function repoDir(repo: string): string {
  const name = repo.split('/')[1] || ''
  const found = name && watchDirs().map((d) => path.join(d, name)).find((p) => fs.existsSync(path.join(p, '.git')))
  return found || os.homedir()
}

export const prReviewDeps = {
  agents: async (): Promise<HerdrAgent[]> => (await refreshHerdr()).agents,
  workspaces: (): { ref: string; title: string }[] => (terminalBackend() === 'cmux' ? listWorkspaces() : []),
  prompt: promptHerdrAgent,
  send: sendToWorkspace,
  open: (prompt: string, repo: string): string =>
    terminalBackend() === 'cmux'
      ? openInTitledWorkspace(PR_REVIEW_WORKSPACE, repoDir(repo), claudeCommand(prompt))
      : openClaudeTab('pr-review', repoDir(repo), prompt)
}

/** The scope's controller agent; a bare workspace of that title only counts when herdr is not running inside it. */
export function findMain(agents: HerdrAgent[], workspaces: { ref: string; title: string }[]): MainSession | null {
  const scoped = agents.filter((a) => a.display === PR_REVIEW_WORKSPACE)
  const main = scoped.find((a) => a.agent === 'claude' && a.name === `main-${a.session}`)
  if (main) return { kind: 'herdr', session: main.session, paneId: main.paneId }
  const ws = scoped.length ? undefined : workspaces.find((w) => w.title === PR_REVIEW_WORKSPACE)
  return ws ? { kind: 'tab', ref: ws.ref } : null
}

/** The text is typed into a terminal, so control characters (newlines and escapes included) become spaces. */
export const terminalSafe = (text: string): string => text.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim()

async function openMain(): Promise<MainSession | null> {
  const workspaces = (() => {
    try {
      return prReviewDeps.workspaces()
    } catch {
      return []
    }
  })()
  return findMain(await prReviewDeps.agents(), workspaces)
}

export async function deliverPrReview(body: unknown): Promise<PrReviewResult> {
  const { target, prompt, repo } = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as Record<string, unknown>
  if (target !== 'main' && target !== 'new') return { ok: false, code: 'invalid', error: 'target must be main or new' }
  if (typeof prompt !== 'string' || !terminalSafe(prompt)) return { ok: false, code: 'invalid', error: 'prompt is required' }
  if (prompt.length > MAX_PROMPT) return { ok: false, code: 'invalid', error: `prompt is over ${MAX_PROMPT} characters` }
  const text = RELAY_TAG + terminalSafe(prompt)

  try {
    if (target === 'new') return { ok: true, target, ref: prReviewDeps.open(text, typeof repo === 'string' && REPO_RE.test(repo) ? repo : '') }
    const main = await openMain()
    if (!main) return { ok: false, code: 'no-session', error: 'No PR review main agent is open' }
    if (main.kind === 'herdr') await prReviewDeps.prompt(main.session, main.paneId, text)
    else prReviewDeps.send(main.ref, text)
    return { ok: true, target, ref: main.kind === 'herdr' ? `${main.session}:${main.paneId}` : main.ref }
  } catch (e) {
    if (e instanceof HerdrError && e.code === 'agent_blocked') return { ok: false, code: 'blocked', error: 'The PR review main agent is waiting on a question' }
    return { ok: false, code: 'failed', error: String(e instanceof Error ? e.message : e).split('\n')[0] }
  }
}

export async function handlePrReview(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requireToken(req, res)) return
  if (req.method === 'POST') return sendJson(res, await deliverPrReview(await readJsonBody(req)))
  sendJson(res, { ok: true, main: !!(await openMain().catch(() => null)) })
}

import assert from 'assert'
import type { IncomingMessage } from 'http'
import { isTrustedRequest } from './http'
import { HerdrError } from './services/herdr'
import { PR_REVIEW_WORKSPACE } from './services/hooks/execute'
import { deliverPrReview, findMain, prReviewDeps, terminalSafe } from './routes/prReview'
import type { HerdrAgent } from './types'

const agent = (over: Partial<HerdrAgent>): HerdrAgent => ({ session: 'review', display: PR_REVIEW_WORKSPACE, paneId: 'w1:p1', workspaceId: 'w1', tabId: 't1', agent: 'claude', status: 'idle', title: '', cwd: '/', name: 'main-review', ...over })
const workspace = { ref: 'workspace:3', title: PR_REVIEW_WORKSPACE }

assert.deepStrictEqual(findMain([agent({ name: 'mc-1', paneId: 'w1:p2' }), agent({})], []), { kind: 'herdr', session: 'review', paneId: 'w1:p1' }, 'the controller, not a sub-agent')
assert.strictEqual(findMain([agent({ display: 'Other' })], []), null, 'another scope is not the PR review agent')
assert.deepStrictEqual(findMain([], [workspace]), { kind: 'tab', ref: 'workspace:3' }, 'a bare workspace of that title')
assert.strictEqual(findMain([agent({ name: 'mc-1' })], [workspace]), null, 'never type into a herdr workspace that has no controller')
assert.strictEqual(terminalSafe('a\nb\u001b[31m\r\nc '), 'a b [31m c')

const req = (headers: Record<string, string>, url = '/api/v1/pr-review'): IncomingMessage => ({ method: 'POST', url, headers: { host: 'localhost:5818', 'content-type': 'application/json', ...headers } }) as unknown as IncomingMessage
const EXT = `chrome-extension://${'a'.repeat(32)}`
assert.ok(isTrustedRequest(req({ origin: EXT, authorization: 'Bearer t' }), 5818), 'extension with a bearer token')
assert.ok(!isTrustedRequest(req({ origin: EXT }), 5818), 'extension without a token')
assert.ok(!isTrustedRequest(req({ origin: 'https://github.com', authorization: 'Bearer t' }), 5818), 'a web page origin')
assert.ok(!isTrustedRequest(req({ origin: EXT, authorization: 'Bearer t' }, '/api/send'), 5818), 'only the pr-review path')

void (async () => {
  const sent: string[] = []
  let opened: string[] = []
  Object.assign(prReviewDeps, {
    agents: async () => [agent({})],
    workspaces: () => [],
    prompt: async (session: string, pane: string, text: string) => void sent.push(`${session} ${pane} ${text}`),
    send: (ref: string, text: string) => void sent.push(`${ref} ${text}`),
    open: (prompt: string, repo: string) => {
      opened = [prompt, repo]
      return 'workspace:9'
    }
  })

  assert.deepStrictEqual(await deliverPrReview({ target: 'main', prompt: 'Review\nPR #1' }), { ok: true, target: 'main', ref: 'review:w1:p1' })
  assert.deepStrictEqual(sent, ['review w1:p1 [relay agent-monitor] Review PR #1'], 'delivered to the open session as one tagged line')
  assert.deepStrictEqual(opened, [], 'an open session is reused, nothing is started')

  prReviewDeps.agents = async () => []
  const none = await deliverPrReview({ target: 'main', prompt: 'Review' })
  assert.deepStrictEqual([none.ok, none.code], [false, 'no-session'], 'reports when no session is open')
  assert.deepStrictEqual(opened, [], 'no session is started without the New session choice')

  prReviewDeps.workspaces = () => [workspace]
  assert.strictEqual((await deliverPrReview({ target: 'main', prompt: 'Review' })).ref, 'workspace:3')
  assert.strictEqual(sent[1], 'workspace:3 [relay agent-monitor] Review')

  prReviewDeps.agents = async () => [agent({})]
  prReviewDeps.prompt = async () => {
    throw new HerdrError('blocked', 'agent_blocked')
  }
  assert.strictEqual((await deliverPrReview({ target: 'main', prompt: 'Review' })).code, 'blocked')

  assert.deepStrictEqual(await deliverPrReview({ target: 'new', prompt: 'Review', repo: 'acme/widgets' }), { ok: true, target: 'new', ref: 'workspace:9' })
  assert.deepStrictEqual(opened, ['[relay agent-monitor] Review', 'acme/widgets'])
  await deliverPrReview({ target: 'new', prompt: 'Review', repo: '../../etc' })
  assert.strictEqual((opened as string[])[1], '', 'a repo that is not owner/name is dropped')
  await deliverPrReview({ target: 'main', prompt: ' /clear' })
  prReviewDeps.prompt = async (session: string, pane: string, text: string) => void sent.push(`${session} ${pane} ${text}`)
  await deliverPrReview({ target: 'main', prompt: ' /clear' })
  assert.ok(sent[sent.length - 1].startsWith('review w1:p1 [relay agent-monitor] /clear'), 'a slash prompt is never typed bare')
  await deliverPrReview({ target: 'new', prompt: ' /clear' })
  assert.ok((opened as string[])[0].startsWith('[relay agent-monitor] /clear'), 'a new session prompt is tagged too')
  assert.strictEqual(terminalSafe('a\u009bb'), 'a b')
  for (const repo of ['a/..', '../a', 'a/.']) {
    await deliverPrReview({ target: 'new', prompt: 'Review', repo })
    assert.strictEqual((opened as string[])[1], '', `${repo} is dropped`)
  }
  for (const repo of ['acme/widgets', 'acme/.github']) {
    await deliverPrReview({ target: 'new', prompt: 'Review', repo })
    assert.strictEqual((opened as string[])[1], repo, `${repo} is kept`)
  }
  assert.strictEqual((await deliverPrReview(null)).code, 'invalid')
  assert.strictEqual((await deliverPrReview('x')).code, 'invalid')

  const before = [sent.length, opened.length]
  prReviewDeps.agents = async () => [agent({ name: 'mc-1' })]
  prReviewDeps.workspaces = () => []
  assert.strictEqual((await deliverPrReview({ target: 'main', prompt: 'Review' })).code, 'no-session')
  assert.deepStrictEqual([sent.length, opened.length], before, 'nothing is sent or opened without a controller')

  for (const bad of [{ target: 'other', prompt: 'x' }, { target: 'main' }, { target: 'main', prompt: ' \n ' }, { target: 'new', prompt: 'x'.repeat(20_001) }])
    assert.strictEqual((await deliverPrReview(bad)).code, 'invalid')
  console.log('ok pr review endpoint')
})()

const MONITOR_URL = 'http://localhost:5818'
const ENDPOINT = `${MONITOR_URL}/api/v1/pr-review`

const TOKEN_ERROR = { ok: false, code: 'token', error: 'Token missing or wrong: set it in the extension popup' }

async function tokenFile() {
  try {
    const res = await fetch(chrome.runtime.getURL('token.json'))
    if (!res.ok) return ''
    const j = await res.json()
    return j && typeof j.token === 'string' ? j.token.trim() : ''
  } catch {
    return ''
  }
}

async function readToken() {
  const fromFile = await tokenFile()
  if (fromFile) return fromFile
  const stored = await chrome.storage.local.get('token')
  return typeof stored.token === 'string' ? stored.token.trim() : ''
}

async function call(method, body, suffix = '') {
  const token = await readToken()
  if (!token) return TOKEN_ERROR
  const headers = { Authorization: `Bearer ${token}` }
  if (body) headers['Content-Type'] = 'application/json'
  let res
  try {
    res = await fetch(ENDPOINT + suffix, { method, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    return { ok: false, code: 'offline', error: 'agent-monitor is not running on localhost:5818' }
  }
  if (res.status === 401) return TOKEN_ERROR
  if (res.status !== 200) return { ok: false, code: 'http', error: `agent-monitor returned ${res.status}` }
  try {
    return await res.json()
  } catch {
    return { ok: false, code: 'http', error: 'agent-monitor returned 200' }
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg) return false
  if (msg.type === 'review') {
    call('POST', { target: msg.target, prompt: msg.prompt, repo: msg.repo }).then(sendResponse)
    return true
  }
  if (msg.type === 'status') {
    call('GET').then(sendResponse)
    return true
  }
  if (msg.type === 'update') {
    call('POST', {}, '/update').then(sendResponse)
    return true
  }
  if (msg.type === 'tokenFile') {
    tokenFile().then((t) => sendResponse({ present: !!t }))
    return true
  }
  return false
})

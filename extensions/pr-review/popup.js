const $ = (id) => document.getElementById(id)

let patternTimer
let statusTimer

function readPatterns() {
  return $('patterns').value.split('\n').map((p) => p.trim()).filter(Boolean)
}

function setStatus(text, cls) {
  const el = $('status')
  el.textContent = text
  el.className = cls || 'muted'
}

function refreshStatus() {
  setStatus('Checking agent-monitor...')
  chrome.runtime.sendMessage({ type: 'status' }, (res) => {
    if (chrome.runtime.lastError || !res) return setStatus('agent-monitor is not running on localhost:5818', 'bad')
    if (!res.ok) return setStatus(res.error || 'Unknown error', 'bad')
    setStatus(res.main ? 'Connected, PR review main agent open' : 'Connected, no PR review main agent open', 'good')
  })
}

async function refreshPr() {
  let pr
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab) pr = (await chrome.tabs.sendMessage(tab.id, { type: 'which' }))?.pr
  } catch {}
  $('pr').textContent = pr || 'Not on a pull request'
  $('forget').disabled = !pr
}

async function init() {
  const sync = await chrome.storage.sync.get({ enabled: true, patterns: DEFAULT_PATTERNS, tickViewed: false })
  const { token } = await chrome.storage.local.get('token')
  $('enabled').checked = sync.enabled
  $('tickViewed').checked = sync.tickViewed
  $('patterns').value = sync.patterns.join('\n')
  $('token').value = token || ''
  refreshStatus()
  refreshPr()
}

$('enabled').addEventListener('change', (e) => chrome.storage.sync.set({ enabled: e.target.checked }))
$('tickViewed').addEventListener('change', (e) => chrome.storage.sync.set({ tickViewed: e.target.checked }))
$('patterns').addEventListener('input', () => {
  clearTimeout(patternTimer)
  patternTimer = setTimeout(() => chrome.storage.sync.set({ patterns: readPatterns() }), 400)
})
$('reset').addEventListener('click', () => {
  $('patterns').value = DEFAULT_PATTERNS.join('\n')
  chrome.storage.sync.set({ patterns: DEFAULT_PATTERNS.slice() })
})
$('token').addEventListener('input', (e) => {
  clearTimeout(statusTimer)
  chrome.storage.local.set({ token: e.target.value.trim() }, () => {
    statusTimer = setTimeout(refreshStatus, 500)
  })
})
$('forget').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    await chrome.tabs.sendMessage(tab.id, { type: 'forget' })
  } catch {}
})

init()

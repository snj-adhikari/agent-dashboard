const $ = (id) => document.getElementById(id)

let statusTimer

function refreshStatus() {
  $('status').textContent = 'Checking agent-monitor…'
  $('status').className = 'muted'
  chrome.runtime.sendMessage({ type: 'status' }, (res) => {
    const bad = (text) => { $('status').textContent = text; $('status').className = 'bad'; $('hint').hidden = false }
    if (chrome.runtime.lastError || !res || res.code === 'offline') return bad('agent-monitor not running')
    if (!res.ok) return bad(res.error || 'Unknown error')
    $('hint').hidden = true
    $('status').textContent = res.main ? 'Connected to agent-monitor (PR review agent open)' : 'Connected to agent-monitor'
    $('status').className = 'good'
  })
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

async function refreshPr() {
  let pr
  try {
    const tab = await activeTab()
    if (tab) pr = (await chrome.tabs.sendMessage(tab.id, { type: 'which' }))?.pr
  } catch {}
  $('pr').textContent = pr || 'Not on a pull request'
  $('forget').disabled = !pr
  $('reviewRow').hidden = !pr
}

async function refreshSummary() {
  let res
  try {
    const tab = await activeTab()
    if (tab) res = await chrome.tabs.sendMessage(tab.id, { type: 'summary' })
  } catch {}
  if (!res || !res.ok) { $('summary').hidden = true; return }
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  $('summary').hidden = false
  $('summaryLine').textContent = `${res.collapsed} collapsed, ${res.viewed} Viewed of ${plural(res.total, 'file')}`
  $('breakdown').textContent = res.breakdown.map((b) => `${b.kind} ${b.count}`).join(', ')
  $('breakdown').hidden = !res.breakdown.length
  const list = $('fileList')
  list.replaceChildren(...res.files.map((p) => { const li = document.createElement('li'); li.textContent = p; return li }))
  $('filesDetails').hidden = !res.files.length
}

function showReviewChoice(show) {
  $('review').hidden = show
  $('reviewMain').hidden = !show
  $('reviewNew').hidden = !show
}

async function review(target) {
  showReviewChoice(false)
  $('reviewStatus').textContent = 'Sending…'
  $('reviewStatus').className = 'muted'
  let res
  try {
    const tab = await activeTab()
    res = await chrome.tabs.sendMessage(tab.id, { type: 'reviewPR', target })
  } catch {
    res = { ok: false, error: 'Reload the PR page and try again' }
  }
  const ok = res && res.ok
  $('reviewStatus').textContent = ok ? (res.target === 'new' ? 'Sent to a new session' : 'Sent to the main agent') : (res && res.error) || 'Could not send'
  $('reviewStatus').className = ok ? 'good' : 'bad'
}

function runUpdate() {
  $('update').disabled = true
  $('updateStatus').textContent = 'Updating…'
  $('updateStatus').className = 'muted'
  chrome.runtime.sendMessage({ type: 'update' }, (res) => {
    if (chrome.runtime.lastError || !res || res.code === 'offline') {
      $('updateStatus').textContent = 'agent-monitor not running'
      $('updateStatus').className = 'bad'
      $('update').disabled = false
      return
    }
    if (!res.ok) {
      $('updateStatus').textContent = res.code === 'token' ? 'Token wrong' : res.error || 'Update failed'
      $('updateStatus').className = 'bad'
      $('update').disabled = false
      return
    }
    $('updateStatus').textContent = res.from === res.to ? `Up to date (${res.to})` : `Updated ${res.from} → ${res.to}`
    $('updateStatus').className = 'good'
    chrome.runtime.reload()
  })
}

async function init() {
  $('version').textContent = chrome.runtime.getManifest().version

  chrome.runtime.sendMessage({ type: 'tokenFile' }, async (res) => {
    if (res && res.present) return
    const { token } = await chrome.storage.local.get('token')
    $('tokenFallback').hidden = false
    $('token').value = token || ''
    $('token').addEventListener('input', (e) => {
      clearTimeout(statusTimer)
      chrome.storage.local.set({ token: e.target.value.trim() }, () => { statusTimer = setTimeout(refreshStatus, 500) })
    })
  })

  refreshStatus()
  refreshPr()
  refreshSummary()
}

$('settings').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage() })
$('forget').addEventListener('click', async () => {
  try {
    const tab = await activeTab()
    await chrome.tabs.sendMessage(tab.id, { type: 'forget' })
  } catch {}
  refreshSummary()
})
$('review').addEventListener('click', () => showReviewChoice(true))
$('reviewMain').addEventListener('click', () => review('main'))
$('reviewNew').addEventListener('click', () => review('new'))
$('update').addEventListener('click', runUpdate)

init()

const $ = (id) => document.getElementById(id)

let patternTimer

function readPatterns() {
  return $('patterns').value.split('\n').map((p) => p.trim()).filter(Boolean)
}

async function init() {
  const sync = await chrome.storage.sync.get({ enabled: true, patterns: DEFAULT_PATTERNS, tickViewed: false })
  $('enabled').checked = sync.enabled
  $('tickViewed').checked = sync.tickViewed
  $('patterns').value = sync.patterns.join('\n')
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

init()

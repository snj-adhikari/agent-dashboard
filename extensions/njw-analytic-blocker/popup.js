const list = document.getElementById('log')
const summary = document.getElementById('summary')
const scope = document.getElementById('scope')
const siteList = document.getElementById('site-list')
const addCurrent = document.getElementById('current')
const origins = (site) => ({ origins: [`*://*.${site}/*`] })
let tabId = -1
let current = ''
let sites = []

function el(tag, className, text) {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text) e.textContent = text
  return e
}

function button(text, onClick) {
  const b = el('button', '', text)
  b.onclick = onClick
  return b
}

/** Saves before asking for host access: Chrome can close the popup while its permission prompt is open. */
function addSite(site) {
  if (!site) return
  if (!sites.includes(site)) chrome.storage.sync.set({ sites: [...sites, site] })
  chrome.permissions.request(origins(site)).then(renderSites, () => {})
}

async function renderSites() {
  sites = (await chrome.storage.sync.get('sites')).sites || []
  const items = await Promise.all(
    sites.map(async (site) => {
      const li = el('li')
      li.append(el('span', 'host', site))
      if (await chrome.permissions.contains(origins(site))) li.append(el('span', 'ok', 'access granted'))
      else li.append(button('Grant access', () => chrome.permissions.request(origins(site)).then(renderSites, () => {})))
      li.append(
        button('Remove', () => {
          chrome.permissions.remove(origins(site))
          chrome.storage.sync.set({ sites: sites.filter((s) => s !== site) })
        })
      )
      return li
    })
  )
  siteList.replaceChildren(...items)
  addCurrent.hidden = !current || onSite(current, sites)
  addCurrent.textContent = `+ Add ${current}`
}

async function render() {
  const { log = [] } = await chrome.storage.session.get('log')
  const rows = scope.value === 'tab' ? log.filter((e) => e.tabId === tabId) : log
  const counts = rows.reduce((acc, e) => ({ ...acc, [e.kind]: (acc[e.kind] || 0) + 1 }), {})
  summary.replaceChildren(
    ...Object.entries(counts).map(([kind, n]) => {
      const chip = el('span', 'chip', `${kind} `)
      chip.append(el('b', '', String(n)))
      return chip
    })
  )
  if (!rows.length) {
    list.replaceChildren(el('li', 'empty', 'Nothing blocked yet. Blocking runs only in Claude tab groups on your sites.'))
    return
  }
  list.replaceChildren(
    ...rows.map((e) => {
      const li = el('li')
      const row = el('div', 'row')
      row.append(el('span', 'kind', e.kind))
      if (e.detail) row.append(el('span', 'detail', e.detail))
      row.append(el('span', 'time', new Date(e.time).toLocaleTimeString()))
      li.append(row, el('div', 'url', `${e.type ? `${e.type} ` : ''}${e.host}${e.path}`))
      li.title = e.url
      return li
    })
  )
}

document.getElementById('title').textContent = chrome.runtime.getManifest().name
addCurrent.onclick = () => addSite(current)
document.getElementById('add').onsubmit = (e) => {
  e.preventDefault()
  const input = document.getElementById('site')
  addSite(toSite(input.value))
  input.value = ''
}
document.getElementById('clear').onclick = async () => {
  await chrome.storage.session.set({ log: [] })
  for (const t of await chrome.tabs.query({})) chrome.action.setBadgeText({ tabId: t.id, text: '' })
}
scope.onchange = render
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && changes.log) render()
  if (area === 'sync' && changes.sites) renderSites()
})
chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  tabId = tab?.id ?? -1
  current = toSite(tab?.url)
  render()
  renderSites()
})

(() => {
  const FILE_SEL = '.js-file, [class*="diffTargetable"]'
  const TOGGLE_SEL = '.file-info button.js-details-target, button[aria-label^="Collapse file"], button[aria-label^="Expand file"]'
  const VIEWED_SEL = 'input.js-reviewed-checkbox'
  const COMMENT_SEL = '.js-comment, .review-comment, .timeline-comment'
  const DEFAULTS = { enabled: true, patterns: DEFAULT_PATTERNS, tickViewed: false }
  const GRACE_MS = 3000

  let cfg = { ...DEFAULTS }
  let st = { expanded: [], showTests: false }
  let curKey = null
  let loading = false
  let navAt = Date.now()
  let files = []
  let tried = new WeakSet()
  let lastComment = null
  let openPanel = null
  let timer = 0
  let root = null
  const ui = {}

  async function store(area, op, arg) {
    try {
      return await chrome.storage[area][op](arg)
    } catch (e) {
      return undefined
    }
  }

  async function send(msg) {
    try {
      const res = await chrome.runtime.sendMessage(msg)
      if (res) return res
    } catch (e) {}
    return { ok: false, code: 'offline', error: 'Extension unavailable. Reload this page.' }
  }

  function h(tag, cls, text, attrs) {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    if (attrs) Object.keys(attrs).forEach((k) => el.setAttribute(k, attrs[k]))
    return el
  }

  function btn(label, onClick, attrs) {
    const b = h('button', 'prx-btn', label, { type: 'button', ...attrs })
    b.addEventListener('click', onClick)
    return b
  }

  function icon() {
    const img = document.createElement('img')
    img.src = chrome.runtime.getURL('icon.svg')
    img.alt = ''
    img.className = 'prx-icon'
    return img
  }

  function toggleOf(el) {
    return el.querySelector(TOGGLE_SEL)
  }

  function isCollapsed(el) {
    const t = toggleOf(el)
    return !!t && t.getAttribute('aria-expanded') === 'false'
  }

  function pathOf(el) {
    const head = el.querySelector('.file-header[data-path]')
    if (head) return head.dataset.path
    const marked = el.querySelector('[data-file-path]')
    if (marked) return marked.getAttribute('data-file-path')
    const link = el.querySelector('h3 a')
    return link ? link.textContent.replace(/[\u200e\u200f]/g, '').trim() : ''
  }

  function collect() {
    const seen = new Set()
    return [...document.querySelectorAll(FILE_SEL)]
      .map((el) => ({ el, path: pathOf(el) }))
      .filter((f) => f.path && !seen.has(f.path) && seen.add(f.path))
      .map((f) => ({ ...f, test: isTestFile(f.path, cfg.patterns) }))
  }

  function collapse(f) {
    const viewed = f.el.querySelector(VIEWED_SEL)
    if (cfg.tickViewed && viewed && !viewed.checked) return viewed.click()
    const t = toggleOf(f.el)
    if (t) t.click()
  }

  function applyCollapse() {
    files.forEach((f) => {
      if (tried.has(f.el) || !toggleOf(f.el)) return
      const go = shouldCollapse({
        enabled: cfg.enabled,
        isTest: f.test,
        collapsed: isCollapsed(f.el),
        userExpanded: st.expanded.includes(f.path),
        showTests: st.showTests,
      })
      if (!go) return
      tried.add(f.el)
      collapse(f)
    })
  }

  function persist() {
    return store('local', 'set', { [curKey]: st })
  }

  function toggleTests() {
    st = st.showTests ? { expanded: [], showTests: false } : { expanded: st.expanded, showTests: true }
    tried = new WeakSet()
    if (st.showTests) files.filter((f) => f.test && isCollapsed(f.el)).forEach((f) => toggleOf(f.el).click())
    else applyCollapse()
    persist()
    render()
  }

  function commentText() {
    const hit = /^#(discussion_r|r)/.test(location.hash) ? document.getElementById(location.hash.slice(1)) : null
    const el = hit || (lastComment && lastComment.isConnected ? lastComment : null)
    if (!el) return ''
    return (el.querySelector('.comment-body') || el).textContent.replace(/\s+/g, ' ').trim()
  }

  function context() {
    const pr = parsePrPath(location.pathname)
    const text = (sel) => {
      const e = document.querySelector(sel)
      return e ? e.textContent.trim() : ''
    }
    const base = [...document.querySelectorAll('.commit-ref')].find((e) => !e.classList.contains('head-ref'))
    return {
      repo: `${pr.owner}/${pr.repo}`,
      number: pr.number,
      title: text('.js-issue-title') || document.title,
      url: `${location.origin}/${pr.owner}/${pr.repo}/pull/${pr.number}`,
      base: base ? base.textContent.trim() : '',
      head: text('.head-ref'),
      files: files.map((f) => ({ path: f.path, test: f.test })),
      selection: String(window.getSelection()).trim(),
      comment: commentText(),
    }
  }

  function setStatus(text, offerNew) {
    ui.status.textContent = text
    ui.retry.hidden = !offerNew
  }

  async function review(target) {
    setPanel(null)
    setStatus('Sending…')
    const c = context()
    const res = await send({ type: 'review', target, prompt: buildPrompt(c), repo: c.repo })
    if (res.ok) setStatus(res.target === 'new' ? 'Sent to a new session' : 'Sent to the main agent')
    else if (res.code === 'no-session') setStatus(res.error || 'No PR review main agent is open.', true)
    else setStatus(res.error || `Could not send (${res.code})`)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(buildPrompt(context()))
      setStatus('Copied')
    } catch (e) {
      setStatus('Copy failed')
    }
  }

  function setPanel(name) {
    openPanel = name
    ui.list.hidden = name !== 'list'
    ui.menu.hidden = name !== 'menu'
    ui.summary.setAttribute('aria-expanded', String(name === 'list'))
    ui.review.setAttribute('aria-expanded', String(name === 'menu'))
  }

  function togglePanel(name) {
    setPanel(openPanel === name ? null : name)
  }

  function build() {
    root = h('div', 'prx-root')
    ui.list = h('div', 'prx-panel prx-list', '', { id: 'prx-list', hidden: '' })
    ui.menu = h('div', 'prx-panel prx-menu', '', { id: 'prx-menu', hidden: '' })
    ui.menu.append(btn('PR review main agent', () => review('main')), btn('New session', () => review('new')))
    const pill = h('div', 'prx-pill')
    ui.summary = btn('', () => togglePanel('list'), { 'aria-expanded': 'false', 'aria-controls': 'prx-list' })
    ui.toggle = btn('', toggleTests)
    ui.review = btn('Review with Claude', () => togglePanel('menu'), { 'aria-expanded': 'false', 'aria-controls': 'prx-menu' })
    ui.copy = btn('Copy context', copy)
    ui.status = h('span', 'prx-status', '', { role: 'status' })
    ui.retry = btn('New session', () => review('new'), { hidden: '' })
    pill.append(icon(), ui.summary, ui.toggle, ui.review, ui.copy, ui.status, ui.retry)
    root.append(ui.list, ui.menu, pill)
    document.body.append(root)
  }

  function renderList(tests) {
    const items = tests.map((f) => {
      const a = h('a', 'prx-item', f.path)
      if (f.el.id) a.href = `#${f.el.id}`
      return a
    })
    ui.list.replaceChildren(...(items.length ? items : [h('span', 'prx-empty', 'No test files')]))
  }

  function render() {
    if (!root) return
    const tests = files.filter((f) => f.test)
    const counter = document.getElementById('files_tab_counter')
    const total = (counter && parseInt(counter.textContent.replace(/\D/g, ''), 10)) || files.length
    const none = !files.length
    const n = tests.filter((f) => isCollapsed(f.el)).length
    const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`
    let label = `${plural(n, 'test file')} collapsed of ${plural(total, 'file')}`
    if (none) label = Date.now() - navAt < GRACE_MS ? 'Looking for files…' : 'Not supported on this view'
    ui.summary.textContent = label
    ui.toggle.textContent = st.showTests ? 'Hide tests' : 'Show tests'
    const controls = [ui.summary, ui.toggle, ui.copy, ui.review]
    controls.forEach((b) => { b.disabled = none })
    renderList(tests)
  }

  function teardown() {
    curKey = null
    openPanel = null
    if (root) root.remove()
    root = null
  }

  function schedule(ms = 200) {
    clearTimeout(timer)
    timer = setTimeout(evaluate, ms)
  }

  async function loadState(key) {
    const r = await store('local', 'get', key)
    const s = r && r[key]
    return { expanded: s && Array.isArray(s.expanded) ? s.expanded : [], showTests: !!(s && s.showTests) }
  }

  async function evaluate() {
    const pr = parsePrPath(location.pathname)
    if (!cfg.enabled || !pr || !pr.filesView) return teardown()
    if (loading) return
    const key = prKey(pr)
    if (key !== curKey) {
      loading = true
      curKey = key
      navAt = Date.now()
      tried = new WeakSet()
      st = await loadState(key)
      loading = false
      return evaluate()
    }
    files = collect()
    applyCollapse()
    if (!root || !root.isConnected) build()
    render()
    const wait = GRACE_MS - (Date.now() - navAt)
    if (!files.length && wait > 0) schedule(wait + 50)
  }

  function onClick(e) {
    if (!e.isTrusted) return
    if (root && openPanel && !root.contains(e.target)) setPanel(null)
    const t = e.target.closest && e.target.closest(TOGGLE_SEL)
    if (!t || !curKey || t.getAttribute('aria-expanded') !== 'false') return
    const f = files.find((x) => x.el.contains(t))
    if (!f || !f.test || st.expanded.includes(f.path)) return
    st = { ...st, expanded: [...st.expanded, f.path] }
    persist()
  }

  function onKey(e) {
    if (e.key !== 'Escape' || !openPanel) return
    const opener = openPanel === 'list' ? ui.summary : ui.review
    setPanel(null)
    opener.focus()
  }

  function onFocus(e) {
    if (root && root.contains(e.target)) return
    lastComment = e.target.closest ? e.target.closest(COMMENT_SEL) : null
  }

  function onMutation(muts) {
    const own = (m) => {
      if (!root) return false
      const nodes = [...m.addedNodes, ...m.removedNodes]
      return root.contains(m.target) || (m.type === 'childList' && nodes.length > 0 && nodes.every((n) => n === root))
    }
    if (!muts.every(own)) schedule()
  }

  function onNavigate() {
    navAt = Date.now()
    tried = new WeakSet()
    schedule()
  }

  function onMessage(msg, sender, reply) {
    if (msg && msg.type === 'which') {
      const pr = parsePrPath(location.pathname)
      if (pr) reply({ pr: `${pr.owner}/${pr.repo}#${pr.number}` })
      return false
    }
    if (msg && msg.type === 'reviewPR') {
      const pr = parsePrPath(location.pathname)
      if (!pr) {
        reply({ ok: false, code: 'no-pr', error: 'Not on a pull request' })
        return false
      }
      files = collect()
      const c = context()
      send({ type: 'review', target: msg.target, prompt: buildPrompt(c), repo: c.repo }).then(reply)
      return true
    }
    if (msg && msg.type === 'summary') {
      const pr = parsePrPath(location.pathname)
      if (!pr || !pr.filesView) {
        reply({ ok: false })
        return false
      }
      files = collect()
      const counter = document.getElementById('files_tab_counter')
      const total = (counter && parseInt(counter.textContent.replace(/\D/g, ''), 10)) || files.length
      const tests = files.filter((f) => f.test)
      const collapsed = tests.filter((f) => isCollapsed(f.el))
      const viewed = tests.filter((f) => { const v = f.el.querySelector(VIEWED_SEL); return v && v.checked }).length
      const paths = collapsed.map((f) => f.path)
      reply({ ok: true, total, collapsed: collapsed.length, viewed, files: paths, breakdown: kindBreakdown(paths) })
      return false
    }
    if (msg && msg.type === 'forget') {
      if (curKey) store('local', 'remove', curKey)
      st = { expanded: [], showTests: false }
      tried = new WeakSet()
      evaluate().then(() => reply({ ok: true }))
      return true
    }
    return false
  }

  function onStorage(changes, area) {
    if (area !== 'sync') return
    Object.keys(DEFAULTS).forEach((k) => {
      if (changes[k]) cfg[k] = changes[k].newValue === undefined ? DEFAULTS[k] : changes[k].newValue
    })
    schedule(0)
  }

  async function init() {
    const saved = await store('sync', 'get', DEFAULTS)
    if (saved) cfg = { ...DEFAULTS, ...saved }
    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus, true)
    document.addEventListener('turbo:load', onNavigate)
    window.addEventListener('popstate', onNavigate)
    new MutationObserver(onMutation).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-expanded'],
    })
    try {
      chrome.runtime.onMessage.addListener(onMessage)
      chrome.storage.onChanged.addListener(onStorage)
    } catch (e) {}
    evaluate()
  }

  init()
})()

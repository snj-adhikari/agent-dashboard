const TRACKING = /^(_ga|_gid|_gat|_gac_|_gcl_|_gads|__gads|__gpi|_gl$|gclid|gclsrc|_fbp|_fbc|IDE$|ins-|insdr|spUID|_insider)/

const onSite = (host, sites) => sites.some((s) => host === s || host.endsWith(`.${s}`))

/** Normalises typed input or a tab URL to a bare host; drops a leading `www.` or `*.`. */
function toSite(input) {
  const raw = String(input || '').trim().toLowerCase()
  try {
    const { protocol, hostname } = new URL(raw.includes('://') ? raw : `https://${raw}`)
    return /^https?:$/.test(protocol) && hostname.includes('.') ? hostname.replace(/^(\*\.|www\.)/, '') : ''
  } catch {
    return ''
  }
}

function isTracking(cookie, sites) {
  return onSite(cookie.domain.replace(/^\./, ''), sites) && TRACKING.test(cookie.name)
}

if (typeof module !== 'undefined') module.exports = { isTracking, onSite, toSite }

// Anonymous order stats for Nedel's private dashboard (Nedel Insights, 2026-12-29).
// Sends only product ids, amounts and choices: never names, phone numbers or addresses.
// A random id per browser tab (sessionStorage, no cookie) lets the dashboard count steps per visit.
// Same site since 2026-12-29 (was jonasnatividad.xyz/nedel/collect): saved in the project's Neon database
const ENDPOINT = '/api/collect'
const LIVE_HOST = 'nedel-confeitaria-pedidos.vercel.app'

function sessionId(): string {
  try {
    let s = sessionStorage.getItem('nedel-sid')
    if (!s) {
      s = Math.random().toString(36).slice(2, 12) + Date.now().toString(36)
      sessionStorage.setItem('nedel-sid', s)
    }
    return s
  } catch {
    return 'nostorage00'
  }
}

export function track(t: string, data: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || window.location.hostname !== LIVE_HOST) return
  const body = JSON.stringify({ ...data, t, s: sessionId() })
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return
  } catch {}
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {})
}

// Once per browser tab: where the visitor came from and the kind of device
export function trackVisit() {
  try {
    if (sessionStorage.getItem('nedel-visit')) return
    sessionStorage.setItem('nedel-visit', '1')
  } catch {}
  const params = new URLSearchParams(window.location.search)
  const hint = `${params.get('utm_source') ?? ''} ${document.referrer}`.toLowerCase()
  const src = /instagram/.test(hint) ? 'instagram'
    : /facebook|fb\./.test(hint) ? 'facebook'
    : /whatsapp|wa\.me/.test(hint) ? 'whatsapp'
    : /google/.test(hint) ? 'google'
    : hint.trim() === '' ? 'direto'
    : 'outro'
  const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
  track('visit', { src, dev: mobile ? 'mobile' : 'desktop' })
}

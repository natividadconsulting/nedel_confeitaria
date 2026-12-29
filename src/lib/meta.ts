// Meta connection for the Painel (2026-12-29). Reads Nedel's own Instagram, Facebook Page and ad account through one
// system-user token from her business portfolio (the app must be created in that same portfolio). Nothing here posts
// or changes anything at Meta: read-only calls only. Docs checked 2026-12-29: Graph API v27.0; IG metrics reach,
// profile_views, website_clicks, accounts_engaged, total_interactions (impressions retired in v22); Page metrics
// page_views_total, page_follows, page_media_view (page_impressions/page_fans retired Nov 2025).
export const GRAPH = 'https://graph.facebook.com/v27.0'

export const cfg = () => ({
  token: process.env.META_TOKEN,
  ig: process.env.META_IG_ID,
  page: process.env.META_PAGE_ID,
  ads: process.env.META_AD_ACCOUNT, // "act_123..."
  appSecret: process.env.META_APP_SECRET,
})

async function proof(token: string, secret?: string) {
  if (!secret) return ''
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(token)))
  return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('')
}

export async function graph(path: string, params: Record<string, string | number> = {}, token = cfg().token) {
  if (!token) throw new Error('META_TOKEN not set')
  const u = new URL(GRAPH + path)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v))
  u.searchParams.set('access_token', token)
  const p = await proof(token, cfg().appSecret)
  if (p) u.searchParams.set('appsecret_proof', p)
  const r = await fetch(u, { cache: 'no-store' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new Error(j?.error?.message || `HTTP ${r.status}`)
  return j
}

// Local (Porto Alegre) day, as YYYY-MM-DD
export const brDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)

// Family login for /painel (2026-12-29): one shared password (PAINEL_PASSWORD) and a signed cookie, no accounts.
// The cookie is "<expiry>.<HMAC>" keyed by PAINEL_SECRET + the password, so changing the password signs everyone out.
// Web Crypto only, so the same code runs in proxy.ts and in route handlers.
export const COOKIE = 'nedel_painel'
export const DAYS = 30
const enc = new TextEncoder()

function b64url(buf: ArrayBuffer) {
  let s = ''
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function keyMaterial() {
  const secret = process.env.PAINEL_SECRET
  const password = process.env.PAINEL_PASSWORD
  if (!secret || secret.length < 32 || !password) return null
  return `${secret}|${password}`
}

async function sign(msg: string, material: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(material), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)))
}

export function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function makeToken() {
  const m = keyMaterial()
  if (!m) throw new Error('PAINEL_SECRET / PAINEL_PASSWORD not set')
  const exp = Date.now() + DAYS * 86400000
  return `${exp}.${await sign(`painel:${exp}`, m)}`
}

export async function checkToken(token: string | undefined) {
  const m = keyMaterial()
  if (!m || !token) return false
  const [exp, sig] = token.split('.')
  if (!exp || !sig || !(Number(exp) > Date.now())) return false
  return sameText(await sign(`painel:${exp}`, m), sig)
}

export function passwordOk(given: string) {
  const want = process.env.PAINEL_PASSWORD
  return !!want && typeof given === 'string' && sameText(given, want)
}

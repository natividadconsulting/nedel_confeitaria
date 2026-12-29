// WhatsApp messages for the Painel (built 2026-12-29, not connected yet: needs Meta's coexistence onboarding of
// Nedel's number). Meta posts each message here. We keep ONLY: message id, time, direction (in = customer, out = Nedel
// replying from the phone app, field smb_message_echoes) and the site's order code (N-XXXX) if the text has one.
// The phone number, name and message text are never stored or logged.
import { sql } from '@/lib/db'
import { ensureMetaTables } from '@/lib/metaDb'
import { sameText } from '@/lib/painelAuth'

const CODE = /\bN-[A-Z0-9]{4}\b/

export async function GET(request: Request) {
  // Meta's one-time check when the webhook URL is saved in the app
  const p = new URL(request.url).searchParams
  const want = process.env.WA_VERIFY_TOKEN
  if (want && p.get('hub.mode') === 'subscribe' && sameText(p.get('hub.verify_token') ?? '', want))
    return new Response(p.get('hub.challenge') ?? '', { status: 200 })
  return new Response(null, { status: 403 })
}

async function validSignature(body: string, header: string | null) {
  const secret = process.env.META_APP_SECRET
  if (!secret || !header?.startsWith('sha256=')) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))
  return sameText(Array.from(mac, b => b.toString(16).padStart(2, '0')).join(''), header.slice(7))
}

type Msg = { id?: string; timestamp?: string; type?: string; text?: { body?: string } }

export async function POST(request: Request) {
  const body = await request.text()
  if (!(await validSignature(body, request.headers.get('x-hub-signature-256')))) return new Response(null, { status: 401 })
  let j: { entry?: { changes?: { field?: string; value?: { messages?: Msg[]; message_echoes?: Msg[] } }[] }[] }
  try { j = JSON.parse(body) } catch { return new Response(null, { status: 400 }) }
  const rows: { id: string; at: string; dir: string; code: string | null }[] = []
  for (const e of j.entry ?? []) for (const ch of e.changes ?? []) {
    const v = ch.value ?? {}
    const add = (list: Msg[] | undefined, dir: string) => {
      for (const m of list ?? []) {
        if (!m.id || !m.timestamp) continue
        const code = m.type === 'text' ? (m.text?.body ?? '').match(CODE)?.[0] ?? null : null
        rows.push({ id: m.id.slice(0, 200), at: new Date(Number(m.timestamp) * 1000).toISOString(), dir, code })
      }
    }
    if (ch.field === 'messages') add(v.messages, 'in')
    if (ch.field === 'smb_message_echoes') add(v.message_echoes, 'out')
  }
  if (rows.length) {
    await ensureMetaTables()
    for (const r of rows) await sql()`insert into wa_events (id, at, dir, code) values (${r.id}, ${r.at}, ${r.dir}, ${r.code}) on conflict (id) do nothing`
  }
  return new Response(null, { status: 200 })
}

import { cookies } from 'next/headers'
import { summarize } from '@/lib/insightsLib'
import { sql, ensureTable } from '@/lib/db'
import { COOKIE, checkToken } from '@/lib/painelAuth'

// Local demo only (PAINEL_DEMO_FILE=<events.jsonl> npx next start): sample data, no login. Never on Vercel (VERCEL is always set there).
const DEMO = process.env.VERCEL ? undefined : process.env.PAINEL_DEMO_FILE

export async function GET(request: Request) {
  if (DEMO) {
    const { readFileSync } = await import('node:fs')
    const events = readFileSync(DEMO, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    const days = Math.min(365, Math.max(1, parseInt(new URL(request.url).searchParams.get('days') ?? '30', 10) || 30))
    return Response.json({ ...summarize(events, { days }), firstEvent: events.map(e => e.at).sort()[0] ?? null })
  }
  // proxy.ts already checks the login; check again here in case the matcher ever changes
  if (!(await checkToken((await cookies()).get(COOKIE)?.value))) return Response.json({ error: 'login' }, { status: 401 })
  const days = Math.min(365, Math.max(1, parseInt(new URL(request.url).searchParams.get('days') ?? '30', 10) || 30))
  await ensureTable()
  const q = sql()
  const rows = await q`select e from insight_events where at > now() - make_interval(days => ${days + 1}) order by at`
  const first = await q`select min(at) as first from insight_events`
  const events = rows.map(r => r.e)
  const s = summarize(events, { days })
  s.firstEvent = first[0]?.first ? new Date(first[0].first).toISOString() : null
  return Response.json(s, { headers: { 'Cache-Control': 'no-store' } })
}

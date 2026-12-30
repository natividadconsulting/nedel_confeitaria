import { cookies } from 'next/headers'
import { summarize } from '@/lib/insightsLib'
import { sql, ensureTable } from '@/lib/db'
import { COOKIE, checkToken } from '@/lib/painelAuth'
import { metaSummary, type MetaSummary } from '@/lib/metaSummary'

// Made-up Instagram / ads / WhatsApp numbers for the local demo only
function demoMeta(days: number, orderCodes: string[]): MetaSummary {
  const today = Date.now()
  const day = (i: number) => new Date(today - (days - i) * 86400000).toISOString().slice(0, 10)
  const wave = (i: number, base: number) => Math.round(base * (0.7 + 0.6 * Math.abs(Math.sin(i * 1.7))))
  const reach = Array.from({ length: days }, (_, i) => ({ day: day(i), reach: wave(i, 420) }))
  const spend = Array.from({ length: days }, (_, i) => ({ day: day(i), spend: i % 7 < 5 ? 12 : 0 }))
  const arrived = orderCodes.filter((_, i) => i % 4 !== 3)
  return {
    status: ['instagram', 'facebook', 'anuncios', 'whatsapp'].map(part => ({ part, ok: true, msg: 'demo', at: new Date().toISOString() })),
    ig: { reach: reach.reduce((n, r) => n + r.reach, 0), profileViews: Math.round(days * 23), websiteClicks: Math.round(days * 4.2),
      engaged: Math.round(days * 31), interactions: Math.round(days * 48), followers: 2184, followerGain: Math.round(days * 1.6), perDay: reach },
    page: { views: Math.round(days * 6), follows: Math.round(days * 0.4), mediaViews: Math.round(days * 140) },
    ads: { spend: spend.reduce((n, r) => n + r.spend, 0), clicks: Math.round(days * 9), linkClicks: Math.round(days * 6), impressions: Math.round(days * 1900), perDay: spend },
    media: [
      ['Kit Festa para 10 pessoas 🎉 Encomende pelo link na bio!', 182, 24], ['Torta Marta Rocha saindo do forno', 140, 17],
      ['Coxinha de frango crocante 😋', 121, 9], ['Brigadeiro gourmet, cento por R$ 160', 98, 12],
      ['Bom dia! Pão de queijo quentinho', 76, 5], ['Encomendas para o fim de semana abertas', 64, 8],
    ].map(([caption, likes, comments], i) => ({ permalink: 'https://www.instagram.com/', caption: caption as string, thumb: null,
      likes: likes as number, comments: comments as number, at: new Date(today - i * 2.5 * 86400000).toISOString() })),
    wa: { received: Math.round(days * 11), replies: Math.round(days * 14), codesArrived: arrived },
  }
}

// Local demo only (PAINEL_DEMO_FILE=<events.jsonl> npx next start): sample data, no login. Never on Vercel (VERCEL is always set there).
const DEMO = process.env.VERCEL ? undefined : process.env.PAINEL_DEMO_FILE

export async function GET(request: Request) {
  if (DEMO) {
    const { readFileSync } = await import('node:fs')
    const events = readFileSync(DEMO, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
    const days = Math.min(365, Math.max(1, parseInt(new URL(request.url).searchParams.get('days') ?? '30', 10) || 30))
    const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
    events.filter(e => e.t === 'order' && !e.code).forEach((e, i) => { e.code = 'N-' + [7, 3, 11, 5].map(k => A[(i * k + k) % A.length]).join('') })
    const s = summarize(events, { days })
    const codes = events.filter(e => e.t === 'order' && new Date(e.at).getTime() > Date.now() - days * 86400000).map(e => e.code)
    return Response.json({ ...s, firstEvent: events.map(e => e.at).sort()[0] ?? null, meta: demoMeta(days, codes) })
  }
  // proxy.ts already checks the login; check again here in case the matcher ever changes
  if (!(await checkToken((await cookies()).get(COOKIE)?.value))) return Response.json({ error: 'login' }, { status: 401 })
  const days = Math.min(365, Math.max(1, parseInt(new URL(request.url).searchParams.get('days') ?? '30', 10) || 30))
  await ensureTable()
  const q = sql()
  // Test steps Claude sent to the live collector while checking it (2026-12-29/30); kept out of the numbers.
  // (Deleting them needs Neon's console, which wants an email code on Jonas's account.)
  const rows = await q`select e from insight_events where at > now() - make_interval(days => ${days + 1})
    and e->>'s' not in ('zztestbbbb22', 'zzauditx01') order by at`
  const first = await q`select min(at) as first from insight_events where e->>'s' not in ('zztestbbbb22', 'zzauditx01')`
  const events = rows.map(r => r.e)
  const s = summarize(events, { days })
  s.firstEvent = first[0]?.first ? new Date(first[0].first).toISOString() : null
  let meta: MetaSummary | null = null
  try { meta = await metaSummary(days) } catch (err) { console.error('meta summary failed', err) }
  return Response.json({ ...s, meta }, { headers: { 'Cache-Control': 'no-store' } })
}

// Anonymous shopper steps from the ordering site (same origin). insightsLib.clean keeps only expected fields,
// so a name, phone or address is never stored.
import { clean } from '@/lib/insightsLib'
import { sql, ensureTable } from '@/lib/db'

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) return new Response(null, { status: 403 })
  const text = await request.text()
  if (text.length > 16384) return new Response(null, { status: 413 })
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return new Response(null, { status: 400 }) }
  const events = (Array.isArray(raw) ? raw : [raw]).slice(0, 20).map(r => clean(r)).filter((e): e is NonNullable<typeof e> => !!e)
  if (!events.length) return new Response(null, { status: 400 })
  try {
    await ensureTable()
    const q = sql()
    // The collector is public (shoppers' phones post to it) and a script can fake the Origin header. Normal traffic is a
    // few dozen steps an hour; past 600 in 10 minutes, stop storing so a flood can't fill the free database or skew numbers.
    const [{ n }] = await q`select count(*)::int as n from insight_events where at > now() - interval '10 minutes'`
    if (n > 600) return new Response(null, { status: 429 })
    for (const e of events) await q`insert into insight_events (at, e) values (${e.at}, ${JSON.stringify(e)}::jsonb)`
  } catch (err) {
    console.error('collect failed', err)
    return new Response(null, { status: 500 })
  }
  return new Response(null, { status: 204 })
}

// Daily pull of Nedel's Instagram, Facebook Page and ad numbers into the database (Vercel cron, once a day on Hobby).
// Each part runs on its own: one that is not connected yet (no ID set) or fails is recorded in meta_status and the
// others still run. First run fills the last 28 days; later runs redo the last 3 (Meta fills numbers in late).
import { sql } from '@/lib/db'
import { cfg, graph, brDay } from '@/lib/meta'
import { ensureMetaTables, setStatus, putDaily } from '@/lib/metaDb'

export const maxDuration = 60

const unix = (day: string, end = false) => Math.floor(new Date(`${day}T${end ? '23:59:59' : '00:00:00'}-03:00`).getTime() / 1000)
const daysBack = (n: number) => Array.from({ length: n }, (_, i) => brDay(new Date(Date.now() - (i + 1) * 86400000)))

async function hasRows(source: string) {
  const r = await sql()`select 1 from meta_daily where source = ${source} limit 1`
  return r.length > 0
}

async function syncInstagram(ig: string) {
  const days = daysBack((await hasRows('ig')) ? 3 : 28)
  for (const day of days) {
    const j = await graph(`/${ig}/insights`, {
      metric: 'reach,profile_views,website_clicks,accounts_engaged,total_interactions',
      metric_type: 'total_value', period: 'day', since: unix(day), until: unix(day, true),
    })
    for (const m of j.data ?? []) await putDaily(day, 'ig', m.name, Number(m.total_value?.value ?? 0))
  }
  const acct = await graph(`/${ig}`, { fields: 'followers_count,media_count' })
  await putDaily(brDay(new Date()), 'ig', 'followers', Number(acct.followers_count ?? 0))
  const media = await graph(`/${ig}/media`, {
    fields: 'id,caption,media_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url', limit: 12,
  })
  for (const m of media.data ?? []) {
    const thumb = m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url
    await sql()`insert into meta_media (id, at, kind, permalink, caption, thumb, likes, comments)
      values (${m.id}, ${m.timestamp}, ${m.media_type}, ${m.permalink}, ${String(m.caption ?? '').slice(0, 140)}, ${thumb ?? null}, ${m.like_count ?? 0}, ${m.comments_count ?? 0})
      on conflict (id) do update set likes = excluded.likes, comments = excluded.comments, thumb = excluded.thumb`
  }
  return `${days.length} dias, ${media.data?.length ?? 0} posts`
}

async function syncPage(page: string) {
  const { access_token: pageToken } = await graph(`/${page}`, { fields: 'access_token' })
  const days = daysBack((await hasRows('page')) ? 3 : 28)
  const j = await graph(`/${page}/insights`, {
    metric: 'page_views_total,page_follows,page_media_view', period: 'day',
    since: unix(days[days.length - 1]), until: unix(days[0], true),
  }, pageToken)
  let n = 0
  for (const m of j.data ?? []) for (const v of m.values ?? []) {
    // end_time marks the end of the day the value belongs to
    await putDaily(brDay(new Date(new Date(v.end_time).getTime() - 12 * 3600000)), 'page', m.name, Number(v.value ?? 0)); n++
  }
  return `${n} valores`
}

async function syncAds(act: string) {
  const days = daysBack((await hasRows('ads')) ? 3 : 28)
  const j = await graph(`/${act}/insights`, {
    fields: 'spend,impressions,reach,clicks,inline_link_clicks', time_increment: 1, level: 'account',
    time_range: JSON.stringify({ since: days[days.length - 1], until: days[0] }),
  })
  for (const r of j.data ?? []) for (const k of ['spend', 'impressions', 'reach', 'clicks', 'inline_link_clicks'])
    await putDaily(r.date_start, 'ads', k, Number(r[k] ?? 0))
  return `${j.data?.length ?? 0} dias com anúncio`
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return new Response(null, { status: 401 })
  await ensureMetaTables()
  const c = cfg()
  const parts: [string, string | undefined, (id: string) => Promise<string>][] = [
    ['instagram', c.ig, syncInstagram], ['facebook', c.page, syncPage], ['anuncios', c.ads, syncAds],
  ]
  const out: Record<string, string> = {}
  for (const [name, id, run] of parts) {
    if (!c.token || !id) { out[name] = 'não conectado'; await setStatus(name, false, 'não conectado'); continue }
    try { out[name] = await run(id); await setStatus(name, true, out[name]) }
    catch (err) { out[name] = 'erro: ' + (err as Error).message; await setStatus(name, false, out[name]) }
  }
  return Response.json(out)
}

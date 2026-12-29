// Meta + WhatsApp numbers for the Painel, for the chosen period. Everything degrades to "not connected".
import { sql } from '@/lib/db'
import { ensureMetaTables } from '@/lib/metaDb'

export type MetaSummary = {
  status: { part: string; ok: boolean; msg: string; at: string }[]
  ig: { reach: number; profileViews: number; websiteClicks: number; engaged: number; interactions: number; followers: number | null; followerGain: number | null; perDay: { day: string; reach: number }[] } | null
  page: { views: number; follows: number; mediaViews: number } | null
  ads: { spend: number; clicks: number; linkClicks: number; impressions: number; perDay: { day: string; spend: number }[] } | null
  media: { permalink: string; caption: string; thumb: string | null; likes: number; comments: number; at: string }[]
  wa: { received: number; replies: number; codesArrived: string[] } | null
}

export async function metaSummary(days: number): Promise<MetaSummary> {
  await ensureMetaTables()
  const q = sql()
  const [status, daily, media, wa] = await Promise.all([
    q`select part, ok, msg, at from meta_status`,
    q`select to_char(day, 'YYYY-MM-DD') as day, source, metric, value::float as value from meta_daily where day > current_date - ${days}::int order by day`,
    q`select permalink, caption, thumb, likes, comments, at from meta_media order by at desc limit 6`,
    q`select dir, code from wa_events where at > now() - make_interval(days => ${days})`,
  ])
  const rows = daily as { day: string; source: string; metric: string; value: number }[]
  const sum = (source: string, metric: string) => rows.filter(r => r.source === source && r.metric === metric).reduce((n, r) => n + r.value, 0)
  const has = (source: string) => rows.some(r => r.source === source)
  const series = (source: string, metric: string) => rows.filter(r => r.source === source && r.metric === metric).map(r => ({ day: r.day, v: r.value }))
  const fol = series('ig', 'followers')
  return {
    status: status.map(s => ({ part: s.part, ok: s.ok, msg: s.msg, at: new Date(s.at).toISOString() })),
    ig: has('ig') ? {
      reach: sum('ig', 'reach'), profileViews: sum('ig', 'profile_views'), websiteClicks: sum('ig', 'website_clicks'),
      engaged: sum('ig', 'accounts_engaged'), interactions: sum('ig', 'total_interactions'),
      followers: fol.length ? fol[fol.length - 1].v : null,
      followerGain: fol.length > 1 ? fol[fol.length - 1].v - fol[0].v : null,
      perDay: series('ig', 'reach').map(r => ({ day: r.day, reach: r.v })),
    } : null,
    page: has('page') ? { views: sum('page', 'page_views_total'), follows: sum('page', 'page_follows'), mediaViews: sum('page', 'page_media_view') } : null,
    ads: has('ads') ? {
      spend: Math.round(sum('ads', 'spend') * 100) / 100, clicks: sum('ads', 'clicks'), linkClicks: sum('ads', 'inline_link_clicks'),
      impressions: sum('ads', 'impressions'), perDay: series('ads', 'spend').map(r => ({ day: r.day, spend: r.v })),
    } : null,
    media: media.map(m => ({ permalink: m.permalink, caption: m.caption, thumb: m.thumb, likes: m.likes, comments: m.comments, at: new Date(m.at).toISOString() })),
    wa: wa.length ? {
      received: wa.filter(w => w.dir === 'in').length, replies: wa.filter(w => w.dir === 'out').length,
      codesArrived: [...new Set(wa.filter(w => w.code).map(w => w.code as string))],
    } : null,
  }
}

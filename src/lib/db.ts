// Nedel Insights storage: a free Neon Postgres connected from Vercel's Storage tab (2026-12-29).
// One table: each row is one cleaned event (see insightsLib.clean) as JSON.
import { neon } from '@neondatabase/serverless'

export function sql() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  return neon(url)
}

let ready: Promise<unknown> | null = null
export function ensureTable() {
  if (!ready) {
    const q = sql()
    ready = q`create table if not exists insight_events (id bigserial primary key, at timestamptz not null, e jsonb not null)`
      .then(() => q`create index if not exists insight_events_at on insight_events (at)`)
      .catch(err => { ready = null; throw err })
  }
  return ready
}

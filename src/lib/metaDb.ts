import { sql } from '@/lib/db'

let ready: Promise<unknown> | null = null
export function ensureMetaTables() {
  if (!ready) {
    const q = sql()
    ready = Promise.all([
      // one number per day per source/metric (ig, page, ads)
      q`create table if not exists meta_daily (day date not null, source text not null, metric text not null, value numeric not null, primary key (day, source, metric))`,
      // her latest Instagram posts (her own public content)
      q`create table if not exists meta_media (id text primary key, at timestamptz not null, kind text, permalink text, caption text, thumb text, likes int, comments int)`,
      // last result per connection part, so the painel can say what is connected
      q`create table if not exists meta_status (part text primary key, ok boolean not null, msg text, at timestamptz not null default now())`,
      // WhatsApp: message id, time, direction and the site's order code only. Never the phone number, name or text.
      q`create table if not exists wa_events (id text primary key, at timestamptz not null, dir text not null, code text)`,
    ]).catch(err => { ready = null; throw err })
  }
  return ready
}

export async function setStatus(part: string, ok: boolean, msg = '') {
  await sql()`insert into meta_status (part, ok, msg, at) values (${part}, ${ok}, ${msg.slice(0, 300)}, now())
    on conflict (part) do update set ok = excluded.ok, msg = excluded.msg, at = excluded.at`
}

export async function putDaily(day: string, source: string, metric: string, value: number) {
  if (!Number.isFinite(value)) return
  await sql()`insert into meta_daily (day, source, metric, value) values (${day}, ${source}, ${metric}, ${value})
    on conflict (day, source, metric) do update set value = excluded.value`
}

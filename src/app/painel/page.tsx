'use client'

// Painel de Pedidos (Nedel Insights, 2026-12-29): private stats for Roseli and the family, same look as the
// ordering site. Data from /api/painel/summary (insightsLib.summarize over the insight_events table).
import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Summary = any

const brl = (n: number) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0) + '%'
const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const SRC: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', google: 'Google', direto: 'Link direto', outro: 'Outro' }
const PAY: Record<string, string> = { pix: 'PIX', 'cartao-retirada': 'Cartão na retirada', 'cartao-entrega': 'Cartão na entrega' }
const catLabel = (c: string) => String(c).replace(/-/g, ' ').replace(/^./, x => x.toUpperCase())

function Card({ title, children, full }: { title: string; children: React.ReactNode; full?: boolean }) {
  return (
    <section className={`bg-white rounded-2xl border border-stone-100 p-4 min-w-0 ${full ? 'md:col-span-2' : ''}`}>
      <h2 className="font-bold text-stone-800 mb-3">{title}</h2>
      {children}
    </section>
  )
}

function Bars({ rows, tone = 'strong' }: { rows: [string, number, string?][]; tone?: 'strong' | 'soft' }) {
  const max = Math.max(1, ...rows.map(r => r[1]))
  return (
    <div className="space-y-2">
      {rows.map(([label, n, extra]) => (
        <div key={label} className="grid grid-cols-[minmax(96px,38%)_1fr_auto] items-center gap-2.5 text-sm">
          <span className="text-stone-600 leading-tight">{label}</span>
          <div className="h-2.5 bg-stone-100 rounded-full overflow-hidden">
            <div className={`h-full rounded-full ${tone === 'soft' ? 'bg-amber-200' : 'bg-amber-600'}`} style={{ width: `${(n / max) * 100}%` }} />
          </div>
          <span className="text-right font-semibold text-stone-800 min-w-8">{extra ?? n}</span>
        </div>
      ))}
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-stone-500 mt-3 leading-relaxed">{children}</p>
}

function tips(s: Summary): ['good' | 'fix' | 'info', string][] {
  const out: ['good' | 'fix' | 'info', string][] = []
  const k = s.kpi
  const src = Object.entries(s.bySrc as Record<string, { visits: number }>).sort((a, b) => b[1].visits - a[1].visits)
  if (src[0]) out.push(['good', `${SRC[src[0][0]] || src[0][0]} traz a maior parte das visitas (${src[0][1].visits} de ${k.visits}). Continue divulgando o link lá.`])
  const top = s.products.filter((p: any) => p.orders > 0).slice(0, 3)
  if (top.length) out.push(['good', `Mais vendidos: ${top.map((p: any) => p.n).join(', ')}.`])
  let worst: any = null
  for (let i = 1; i < s.funnel.length; i++) {
    const a = s.funnel[i - 1].n, b = s.funnel[i].n
    if (a >= 5) { const lost = (a - b) / a; if (!worst || lost > worst.lost) worst = { lost, from: s.funnel[i - 1].label, to: s.funnel[i].label, a, b } }
  }
  if (worst && worst.lost > 0.4) out.push(['fix', `Maior perda: de "${worst.from}" (${worst.a}) para "${worst.to}" (${worst.b}). ${Math.round(worst.lost * 100)}% param nessa etapa.`])
  if (k.abandoned > 0) out.push(['fix', `${k.abandoned} pessoa(s) colocaram algo no carrinho e não enviaram o pedido.`])
  for (const p of s.lookedNotBought.slice(0, 3)) out.push(['fix', `${p.n}: aberto ${p.views} vezes, colocado no carrinho só ${p.adds}. Vale rever a descrição ou o preço.`])
  if (s.box.looseQty > 0 || s.box.boxQty > 0) out.push(['info', `Montar Sua Caixa: ${s.box.boxQty} caixa(s) pedida(s); ${s.box.looseQty} salgados/doces pedidos avulsos.`])
  if (s.lead.n) out.push(['info', `Antecedência: metade dos pedidos é para até ${s.lead.median} dia(s) depois do pedido.`])
  const m = s.meta
  if (m?.ads && m.ads.spend > 0) out.push([k.orders ? 'info' : 'fix', k.orders
    ? `Anúncios: ${brl(m.ads.spend)} gastos no período, cerca de ${brl(m.ads.spend / k.orders)} por pedido do site.`
    : `Anúncios: ${brl(m.ads.spend)} gastos e nenhum pedido pelo site no período.`])
  if (m?.wa && codes(s).length) {
    const got = codes(s).filter((c: string) => m.wa.codesArrived.includes(c)).length
    out.push([got / codes(s).length >= 0.7 ? 'good' : 'fix', `${got} de ${codes(s).length} pedidos feitos no site chegaram de fato no WhatsApp.`])
  }
  if (k.orders >= 3) out.push(['info', `Dia em que mais chegam pedidos: ${DOW[s.orderDow.indexOf(Math.max(...s.orderDow))]}.`])
  return out
}

const codes = (s: Summary): string[] => (s.recent || []).map((o: any) => o.code).filter(Boolean)
const PART: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', anuncios: 'Anúncios', whatsapp: 'WhatsApp' }

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-stone-50 rounded-xl p-3 min-w-0">
      <p className="text-xs text-stone-500">{label}</p>
      <p className="text-lg font-bold text-amber-900 mt-0.5">{value}</p>
      {sub && <p className="text-[11px] text-stone-500">{sub}</p>}
    </div>
  )
}

const TIP_STYLE = { good: 'bg-green-50', fix: 'bg-amber-50 border border-amber-100', info: 'bg-stone-50' }
const TIP_ICON = { good: '✅', fix: '⚠️', info: '💡' }

export default function Painel() {
  const [days, setDays] = useState(30)
  const [s, setS] = useState<Summary | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async (d: number) => {
    setError('')
    const r = await fetch(`/api/painel/summary?days=${d}`, { cache: 'no-store' }).catch(() => null)
    if (r?.status === 401) { window.location.href = '/painel/login'; return }
    if (!r?.ok) { setError('Não foi possível carregar os dados. Tente de novo em instantes.'); return }
    setS(await r.json())
  }, [])

  useEffect(() => { load(days) }, [days, load])

  async function logout() {
    await fetch('/api/painel/logout', { method: 'POST' }).catch(() => null)
    window.location.href = '/painel/login'
  }

  const k = s?.kpi
  const empty = s && !k.visits && !k.orders
  const maxDay = s ? Math.max(1, ...s.perDay.map((d: any) => d.visits)) : 1
  const devTotal = s ? s.dev.mobile + s.dev.desktop : 0
  const list = s ? tips(s) : []

  return (
    <div className="min-h-screen bg-[#FDF8F0]">
      <header className="sticky top-0 z-30 bg-[#FDF8F0] border-b border-amber-100 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <Image src="/logo.png" alt="" width={40} height={40} className="rounded-xl" />
            <div>
              <h1 className="text-xl font-bold text-amber-900 leading-tight">Confeitaria Nedel</h1>
              <p className="text-xs text-stone-500">Painel de Pedidos</p>
            </div>
          </div>
          <div className="flex gap-1.5 w-full sm:w-auto">
            {[7, 30, 90].map(d => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`flex-1 sm:flex-none px-4 py-2.5 rounded-full text-sm font-medium border transition-colors ${
                  days === d ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-stone-200 text-stone-600 hover:border-amber-400'
                }`}
              >{d} dias</button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-5 pb-16">
        {error && <div className="bg-white rounded-2xl border border-stone-100 p-8 text-center text-stone-500">{error}</div>}
        {!s && !error && <div className="text-center text-stone-400 py-16">Carregando…</div>}

        {empty && (
          <div className="bg-white rounded-2xl border border-stone-100 p-10 text-center text-stone-500">
            <p className="text-3xl">📊</p>
            <p className="font-semibold text-stone-700 mt-2">Nenhum dado neste período ainda.</p>
            <p className="text-sm mt-1">Os números aparecem assim que clientes usarem o site.</p>
          </div>
        )}

        {s && !empty && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-3.5">
              <div className="col-span-2 md:col-span-1 bg-amber-600 rounded-2xl p-4">
                <p className="text-xs text-amber-100">Valor dos pedidos</p>
                <p className="text-2xl font-bold text-white mt-1">{brl(k.revenue)}</p>
              </div>
              {[
                ['Pedidos', String(k.orders)],
                ['Ticket médio', brl(k.avgOrder)],
                ['Visitas', String(k.visits)],
                ['Viraram pedido', `${String(k.conversion).replace('.', ',')}%`],
              ].map(([label, value]) => (
                <div key={label} className="bg-white rounded-2xl border border-stone-100 p-4">
                  <p className="text-xs text-stone-500">{label}</p>
                  <p className="text-2xl font-bold text-amber-900 mt-1">{value}</p>
                </div>
              ))}
            </div>

            <section className="bg-white rounded-2xl border border-stone-100 p-4 mb-3.5">
              <h2 className="font-bold text-stone-800 mb-3">✨ O que está funcionando e o que melhorar</h2>
              {list.length ? (
                <ul className="space-y-2">
                  {list.map(([kind, text], i) => (
                    <li key={i} className={`flex gap-2.5 items-start rounded-xl px-3 py-2.5 text-sm text-stone-800 leading-relaxed ${TIP_STYLE[kind]}`}>
                      <span className="shrink-0">{TIP_ICON[kind]}</span><span>{text}</span>
                    </li>
                  ))}
                </ul>
              ) : <Note>Ainda poucos dados. Os destaques aparecem conforme os pedidos chegam.</Note>}
            </section>

            {s.meta && (s.meta.ig || s.meta.ads || s.meta.wa || s.meta.page) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-3.5">
                {s.meta.ig && (
                  <Card title="📸 Instagram">
                    <div className="grid grid-cols-2 gap-2">
                      <Stat label="Pessoas alcançadas" value={s.meta.ig.reach.toLocaleString('pt-BR')} />
                      <Stat label="Visitas ao perfil" value={s.meta.ig.profileViews.toLocaleString('pt-BR')} />
                      <Stat label="Toques no link do site" value={s.meta.ig.websiteClicks.toLocaleString('pt-BR')} sub={`site recebeu ${s.bySrc.instagram?.visits ?? 0} visitas do Instagram`} />
                      <Stat label="Seguidores" value={s.meta.ig.followers?.toLocaleString('pt-BR') ?? '—'} sub={s.meta.ig.followerGain != null ? `${s.meta.ig.followerGain >= 0 ? '+' : ''}${s.meta.ig.followerGain} no período` : undefined} />
                    </div>
                    {s.meta.ig.perDay.length > 1 && (() => { const mx = Math.max(1, ...s.meta.ig.perDay.map((d: any) => d.reach)); return (
                      <div className="flex items-end gap-[3px] h-16 border-b border-stone-200 mt-3" title="Alcance por dia">
                        {s.meta.ig.perDay.map((d: any) => <div key={d.day} title={`${d.day}: ${d.reach}`} className="flex-1 rounded-t bg-amber-200" style={{ height: `${Math.max(3, (d.reach / mx) * 100)}%` }} />)}
                      </div>) })()}
                    <Note>Alcance por dia no período. Fonte: Instagram (Meta).</Note>
                  </Card>
                )}
                {(s.meta.ads || s.meta.page) && (
                  <Card title="📣 Anúncios e Facebook">
                    {s.meta.ads ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Stat label="Gasto em anúncios" value={brl(s.meta.ads.spend)} />
                        <Stat label="Custo por pedido do site" value={k.orders && s.meta.ads.spend ? brl(s.meta.ads.spend / k.orders) : '—'} />
                        <Stat label="Cliques no link" value={s.meta.ads.linkClicks.toLocaleString('pt-BR')} />
                        <Stat label="Vezes que o anúncio apareceu" value={s.meta.ads.impressions.toLocaleString('pt-BR')} />
                      </div>
                    ) : <Note>Sem anúncios no período.</Note>}
                    {s.meta.page && <Note>Facebook: {s.meta.page.views.toLocaleString('pt-BR')} visitas à página, {s.meta.page.follows.toLocaleString('pt-BR')} novos seguidores.</Note>}
                  </Card>
                )}
                {s.meta.wa && (
                  <Card title="💬 WhatsApp">
                    <div className="grid grid-cols-3 gap-2">
                      <Stat label="Pedidos do site que chegaram" value={`${codes(s).filter((c: string) => s.meta.wa.codesArrived.includes(c)).length} de ${codes(s).length}`} />
                      <Stat label="Mensagens recebidas" value={s.meta.wa.received.toLocaleString('pt-BR')} />
                      <Stat label="Respostas enviadas" value={s.meta.wa.replies.toLocaleString('pt-BR')} />
                    </div>
                    <Note>Cada pedido do site leva um código (ex.: N-4K2P) na mensagem. Assim sabemos quais chegaram de verdade. Só contamos códigos e horários: nenhuma conversa é guardada.</Note>
                  </Card>
                )}
                {s.meta.media.length > 0 && (
                  <Card title="🖼️ Últimos posts">
                    {s.meta.media.map((p: any, i: number) => (
                      <a key={i} href={p.permalink} target="_blank" rel="noopener noreferrer" className="flex gap-3 py-2 border-t border-stone-100 first:border-t-0 text-sm hover:bg-amber-50/50 rounded-lg">
                        {p.thumb && p.thumb.startsWith('https:') ? <img src={p.thumb} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" /> : <span className="w-11 h-11 rounded-lg bg-amber-100 shrink-0 flex items-center justify-center">📷</span>}
                        <span className="min-w-0 flex-1"><span className="block text-stone-800 truncate">{p.caption || 'Post'}</span>
                          <span className="text-xs text-stone-500">❤️ {p.likes} · 💬 {p.comments} · {new Date(p.at).toLocaleDateString('pt-BR')}</span></span>
                      </a>
                    ))}
                  </Card>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <Card title="🛒 Do site ao WhatsApp">
                <Bars rows={s.funnel.map((f: any) => [f.label, f.n])} />
                <Note>&quot;Enviaram pelo WhatsApp&quot; = tocaram no botão. A mensagem em si é enviada pelo cliente.</Note>
              </Card>
              <Card title="📱 De onde vêm">
                <Bars rows={Object.entries(s.bySrc as Record<string, { visits: number; orders: number }>)
                  .sort((a, b) => b[1].visits - a[1].visits)
                  .map(([key, v]) => [SRC[key] || key, v.visits, `${v.visits} · ${v.orders} ped.`])} />
                <Note>Celular {pct(s.dev.mobile, devTotal)} · Computador {pct(s.dev.desktop, devTotal)}</Note>
              </Card>

              <Card title="🥐 Produtos" full>
                <div className="overflow-x-auto -mx-1">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-stone-500">
                        <th className="text-left font-medium py-2 px-1.5">Produto</th>
                        {['Abriram', 'Carrinho', 'Pedidos', 'Qtd', 'Valor'].map(h => <th key={h} className="text-right font-medium py-2 px-1.5 whitespace-nowrap">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {s.products.slice(0, 40).map((p: any) => (
                        <tr key={p.p} className="border-t border-stone-100">
                          <td className="py-2.5 px-1.5 min-w-40"><span className="text-stone-800">{p.n}</span><span className="block text-xs text-stone-500">{catLabel(p.c)}</span></td>
                          <td className="text-right px-1.5">{p.views}</td>
                          <td className="text-right px-1.5">{p.adds}</td>
                          <td className="text-right px-1.5">{p.orders}</td>
                          <td className="text-right px-1.5">{p.qty}</td>
                          <td className="text-right px-1.5 font-semibold text-amber-800 whitespace-nowrap">{brl(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card title="📅 Visitas por dia" full>
                <div className="flex items-end gap-[3px] h-28 border-b border-stone-200">
                  {s.perDay.map((d: any) => (
                    <div
                      key={d.day}
                      title={`${d.day}: ${d.visits} visitas, ${d.orders} pedidos`}
                      className={`flex-1 rounded-t ${d.orders ? 'bg-amber-600' : 'bg-amber-200'}`}
                      style={{ height: `${Math.max(2, (d.visits / maxDay) * 100)}%` }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[11px] text-stone-400 mt-1.5">
                  <span>{s.perDay[0].day.slice(8)}/{s.perDay[0].day.slice(5, 7)}</span><span>hoje</span>
                </div>
                <div className="flex gap-4 text-xs text-stone-500 mt-2">
                  <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-600 mr-1.5 align-[-1px]" />Dia com pedido</span>
                  <span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-200 mr-1.5 align-[-1px]" />Só visitas</span>
                </div>
              </Card>

              <Card title="🎂 Categorias (valor pedido)">
                {s.categories.length
                  ? <Bars rows={s.categories.map((c: any) => [catLabel(c.c), c.revenue, brl(c.revenue)])} />
                  : <Note>Sem pedidos ainda</Note>}
              </Card>
              <Card title="🕐 Quando pedem">
                <Bars rows={DOW.map((d, i) => [d, s.orderDow[i]])} />
                <Note>Horário com mais visitas: {s.visitHour.indexOf(Math.max(...s.visitHour))}h</Note>
              </Card>
              <Card title="🚚 Retirada ou entrega">
                <Bars tone="soft" rows={[['Retirada', s.delivery.retirada], ['Entrega', s.delivery.entrega]]} />
                <h2 className="font-bold text-stone-800 mt-4 mb-3">💳 Pagamento</h2>
                <Bars rows={Object.entries(s.pay as Record<string, number>).map(([p, n]) => [PAY[p] || p, n])} />
              </Card>
              <Card title="🗓️ Para quando">
                <Bars tone="soft" rows={DOW.map((d, i) => [d, s.wantDow[i]])} />
                {s.lead.n > 0 && <Note>{s.lead.sameOrNext} de {s.lead.n} pedidos para o dia seguinte.</Note>}
              </Card>

              <Card title="🧾 Últimos pedidos" full>
                {s.recent.length ? s.recent.map((o: any, i: number) => (
                  <div key={i} className="py-2.5 border-t border-stone-100 first:border-t-0 text-sm">
                    <span className="font-bold text-amber-800">{brl(o.v)}</span>{' '}
                    <span className="text-xs text-stone-500">{new Date(o.at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{o.del === 'entrega' ? 'Entrega' : 'Retirada'}</span>
                    {o.code && <span className="ml-1.5 text-[11px] text-stone-500">{o.code}</span>}
                    {o.code && s.meta?.wa && (s.meta.wa.codesArrived.includes(o.code)
                      ? <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-green-50 text-green-700">chegou no WhatsApp</span>
                      : <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-500">não chegou</span>)}
                    <p className="text-xs text-stone-500 mt-1">{o.items.join(' · ')}</p>
                  </div>
                )) : <Note>Nenhum ainda</Note>}
              </Card>
            </div>
          </>
        )}

        <footer className="text-center text-xs text-stone-400 mt-6 space-y-2">
          {s?.meta && (
            <p className="flex flex-wrap justify-center gap-1.5">
              {['instagram', 'facebook', 'anuncios', 'whatsapp'].map(part => {
                const st = s.meta.status.find((x: any) => x.part === part) || (part === 'whatsapp' && s.meta.wa ? { ok: true } : null)
                const err = !st?.ok && String(st?.msg || '').startsWith('erro')
                return <span key={part} title={st?.msg || ''} className={`px-2 py-0.5 rounded-full ${st?.ok ? 'bg-green-50 text-green-700' : err ? 'bg-amber-50 text-amber-800' : 'bg-stone-100 text-stone-500'}`}>{PART[part]} {st?.ok ? '✓' : err ? '⚠️ erro (avise o Jonas)' : '· não conectado'}</span>
              })}
            </p>
          )}
          {s?.firstEvent && <p>Dados desde {new Date(s.firstEvent).toLocaleDateString('pt-BR')}. Sem nomes, telefones ou endereços: só produtos, valores e escolhas.</p>}
          <button onClick={logout} className="underline underline-offset-2 hover:text-stone-600 py-2">Sair</button>
        </footer>
      </main>
    </div>
  )
}

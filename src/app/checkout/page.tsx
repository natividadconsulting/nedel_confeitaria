'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { pageview } from '@vercel/analytics'
import { track } from '@/lib/track'
import { useCart } from '@/context/CartContext'
import { CheckoutData } from '@/types'

const WHATSAPP_NUMBER = '5551997508060'
const PIX_KEY = '51997508060'

function formatPrice(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function itemLabel(item: ReturnType<typeof useCart>['items'][0]) {
  const parts: string[] = []
  if (item.size) parts.push(item.size)
  if (item.filling) parts.push(item.filling.split('—')[0].trim())
  if (item.flavor) parts.push(item.flavor.split('—')[0].trim())
  if (item.bulkLabel) parts.push(item.bulkLabel)
  return parts.filter(Boolean).join(' · ')
}

// Short order code in the WhatsApp message (2026-12-29): lets the Painel match the message that arrives at Nedel's
// WhatsApp to the order made on the site. No look-alike letters (0/O, 1/I/L).
function orderCode(): string {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  return 'N-' + Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('')
}

function buildWhatsAppMessage(items: ReturnType<typeof useCart>['items'], total: number, data: CheckoutData, code: string): string {
  const lines: string[] = [
    `🎂 *Pedido ${code} - Confeitaria Nedel*`,
    '',
    `👤 *Nome:* ${data.name}`,
    `📞 *Telefone:* ${data.phone}`,
  ]

  if (data.deliveryType === 'entrega') {
    lines.push(`🚚 *Entrega:* ${data.address}`)
  } else {
    lines.push(`🏪 *Retirada no local*`)
  }

  const paymentLabels = {
    'pix': '💸 PIX (antecipado)',
    'cartao-retirada': '💳 Cartão na Retirada',
    'cartao-entrega': '💳 Cartão na Entrega',
  }
  lines.push(`💳 *Pagamento:* ${paymentLabels[data.paymentMethod]}`)

  if (data.preferredDate || data.preferredTime) {
    const datePart = data.preferredDate
      ? new Date(data.preferredDate + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
      : ''
    const timePart = data.preferredTime ? `às ${data.preferredTime}` : ''
    lines.push(`⏰ *Data/Horário preferido:* ${[datePart, timePart].filter(Boolean).join(' ')}`)
  }

  lines.push('', '*── ITENS DO PEDIDO ──*', '')

  items.forEach(item => {
    const detail = itemLabel(item)
    const lineTotal = formatPrice(item.unitPrice * item.quantity)
    if (detail) {
      lines.push(`• ${item.name}`)
      lines.push(`  ↳ ${detail}`)
      if (item.breakdown && item.breakdown.length > 0) {
        item.breakdown.forEach(b => lines.push(`  ↳ ${b.quantity}× ${b.name}`))
      }
      lines.push(`  ↳ ${item.quantity}x ${formatPrice(item.unitPrice)} = ${lineTotal}`)
    } else {
      lines.push(`• ${item.name} — ${item.quantity}x ${formatPrice(item.unitPrice)} = ${lineTotal}`)
    }
    if (item.notes) lines.push(`  📝 ${item.notes}`)
    lines.push('')
  })

  lines.push(`*TOTAL: ${formatPrice(total)}*`)

  if (data.deliveryType === 'entrega') {
    lines.push('🚚 *Taxa de entrega:* a combinar')
  }

  if (data.paymentMethod === 'pix') {
    lines.push('', `_Chave PIX: ${PIX_KEY}_`)
    lines.push('_Favor enviar comprovante após o pagamento._')
  }

  if (data.notes) {
    lines.push('', `📝 *Observações:* ${data.notes}`)
  }

  return lines.join('\n')
}

export default function CheckoutPage() {
  const { items, total, clearCart, setIsOpen, loaded } = useCart()
  const router = useRouter()

  useEffect(() => { setIsOpen(false) }, [setIsOpen])
  useEffect(() => { track('checkout') }, [])

  const [form, setForm] = useState<CheckoutData>({
    name: '',
    phone: '',
    deliveryType: 'retirada',
    address: '',
    paymentMethod: 'pix',
    notes: '',
    preferredDate: '',
    preferredTime: '',
  })
  const [order, setOrder] = useState<{ waUrl: string; total: number; code: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function copyPix() {
    try {
      await navigator.clipboard.writeText(PIX_KEY)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {}
  }

  // Wait for the saved cart before deciding the cart is empty
  if (!loaded) return <div className="min-h-screen bg-[#FDF8F0]" />

  if (items.length === 0 && !order) {
    return (
      <div className="min-h-screen bg-[#FDF8F0] flex flex-col items-center justify-center p-8 text-center">
        <span className="text-6xl mb-4">🛒</span>
        <h2 className="text-xl font-bold text-stone-800 mb-2">Nenhum item no pedido</h2>
        <p className="text-stone-500 mb-6">Adicione itens antes de finalizar.</p>
        <button onClick={() => router.push('/')} className="bg-amber-600 text-white px-6 py-3 rounded-xl font-medium">
          Voltar ao Cardápio
        </button>
      </div>
    )
  }

  if (order) {
    const isPixPayment = form.paymentMethod === 'pix'

    return (
      <div className="min-h-screen bg-[#FDF8F0] flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-sm w-full">
          <div className="text-6xl mb-4">📋</div>
          <h2 className="text-2xl font-bold text-stone-800 mb-2">Quase lá!</h2>
          <p className="text-stone-600 mb-6">
            {isPixPayment
              ? 'Pague o PIX e depois envie seu pedido pelo WhatsApp para finalizar.'
              : 'Envie seu pedido pelo WhatsApp para que a Confeitaria Nedel possa prepará-lo.'}
          </p>

          {isPixPayment && (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 text-left">
              <p className="text-xs font-bold text-green-700 uppercase tracking-wide mb-2">Passo 1 — Pague o PIX</p>
              <p className="text-sm text-green-800 mb-1">Chave PIX (Telefone)</p>
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-xl font-bold tracking-wide text-green-900 select-all">{PIX_KEY}</p>
                <button
                  onClick={copyPix}
                  className="shrink-0 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-3 py-2 rounded-lg transition-colors"
                >
                  {copied ? '✓ Copiada' : 'Copiar chave'}
                </button>
              </div>
              <p className="text-sm text-green-800 mt-2">Valor: <strong>{formatPrice(order.total)}</strong></p>
              <p className="text-xs text-green-600 mt-2">Envie o comprovante junto com seu pedido no WhatsApp.</p>
            </div>
          )}

          <div className="bg-red-50 border-2 border-red-300 rounded-xl p-3 mb-4 text-left">
            <p className="text-sm font-bold text-red-700">⚠️ Não feche este app ainda!</p>
            <p className="text-xs text-red-600 mt-0.5">
              {isPixPayment
                ? 'Após pagar, volte aqui e clique no botão abaixo. Sem isso, o pedido não chega à loja.'
                : 'Clique no botão abaixo para enviar seu pedido pelo WhatsApp. Sem isso, o pedido não chega à loja.'}
            </p>
          </div>

          <a
            href={order.waUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              // Funnel step 3: tapped the WhatsApp button (not proof the message was sent)
              pageview({ route: '/checkout/whatsapp', path: '/checkout/whatsapp' })
              // What was ordered, for Nedel's dashboard: products, amounts and choices only (no name, phone or address)
              const want = form.preferredDate ? new Date(form.preferredDate + 'T12:00:00') : null
              const today = new Date(); today.setHours(12, 0, 0, 0)
              track('order', {
                v: order.total, code: order.code, del: form.deliveryType, pay: form.paymentMethod,
                lead: want ? Math.round((want.getTime() - today.getTime()) / 86400000) : undefined,
                dow: want ? want.getDay() : undefined,
                hr: form.preferredTime ? Number(form.preferredTime.slice(0, 2)) : undefined,
                items: items.map(i => ({
                  p: i.productId, c: i.categoryId, n: i.name, q: i.quantity, v: i.unitPrice * i.quantity,
                  loose: !!i.bulkLabel?.startsWith('Por unidade'),
                })),
              })
              clearCart(); setTimeout(() => router.push('/'), 1000)
            }}
            className="w-full flex items-center justify-center gap-3 bg-green-500 hover:bg-green-600 text-white font-bold py-5 rounded-2xl text-lg transition-colors shadow-lg"
          >
            <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            {isPixPayment ? 'Passo 2 — Enviar pelo WhatsApp' : 'Enviar Pedido pelo WhatsApp'}
          </a>

          <p className="text-xs text-stone-400 mt-4">
            Total: <strong className="text-stone-600">{formatPrice(order.total)}</strong>
          </p>
          <button
            onClick={() => setOrder(null)}
            className="mt-4 text-sm text-stone-500 underline underline-offset-2 hover:text-stone-700"
          >
            ← Voltar e alterar o pedido
          </button>
        </div>
      </div>
    )
  }

  const phoneDigits = form.phone.replace(/\D/g, '')
  const phoneOk = phoneDigits.length >= 10 && phoneDigits.length <= 13
  const now = new Date()
  // No same-day orders (Roseli, 2026-12-29): the earliest date is tomorrow
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const tomorrow = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`
  const dateOk = !!form.preferredDate && form.preferredDate >= tomorrow
  // Tell the customer exactly what is still missing
  const missing = [
    !form.name.trim() && 'nome',
    !phoneOk && (form.phone.trim() ? 'WhatsApp com DDD' : 'WhatsApp'),
    !form.preferredDate ? 'data' : !dateOk && 'uma data a partir de amanhã',
    !form.preferredTime && 'horário',
    form.deliveryType === 'entrega' && !form.address?.trim() && 'endereço',
  ].filter(Boolean) as string[]
  const isValid = missing.length === 0
  const missingText = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} e ${missing[missing.length - 1]}` : missing[0]
  const paymentOptions = [
    { value: 'pix', label: '💸 PIX (pagar agora)', desc: 'Pague via transferência PIX' },
    form.deliveryType === 'retirada'
      ? { value: 'cartao-retirada', label: '💳 Cartão na Retirada', desc: 'Pague ao buscar o pedido' }
      : { value: 'cartao-entrega', label: '💳 Cartão na Entrega', desc: 'Pague ao receber em casa' },
  ]
  // Switching pickup/delivery keeps "card" as card, on the matching moment
  const setDelivery = (type: CheckoutData['deliveryType']) => setForm(f => ({
    ...f,
    deliveryType: type,
    paymentMethod: f.paymentMethod === 'pix' ? 'pix' : type === 'retirada' ? 'cartao-retirada' : 'cartao-entrega',
  }))

  return (
    <div className="min-h-screen bg-[#FDF8F0]">
      <header className="sticky top-0 z-10 bg-[#FDF8F0] border-b border-amber-100 shadow-sm">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => router.back()} className="text-stone-500 hover:text-stone-700 text-2xl leading-none">←</button>
          <Image src="/logo.png" alt="Confeitaria Nedel" width={32} height={32} className="rounded-lg" />
          <h1 className="text-lg font-bold text-stone-800">Finalizar Pedido</h1>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 py-5 space-y-5 pb-32">
        {/* Order summary */}
        <div className="bg-white rounded-2xl border border-stone-100 overflow-hidden">
          <div className="px-4 py-3 bg-amber-50 border-b border-amber-100">
            <h2 className="font-semibold text-stone-800">Resumo do Pedido</h2>
          </div>
          <div className="divide-y divide-stone-50">
            {items.map(item => (
              <div key={item.cartId} className="px-4 py-3 flex justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-stone-800">{item.name}</p>
                  {itemLabel(item) && (
                    <p className="text-xs text-stone-500 mt-0.5">{itemLabel(item)}</p>
                  )}
                  {item.breakdown && item.breakdown.length > 0 && (
                    <div className="mt-1 space-y-0.5">
                      {item.breakdown.map((b, i) => (
                        <p key={i} className="text-xs text-stone-400">{b.quantity}× {b.name}</p>
                      ))}
                    </div>
                  )}
                  {item.notes && <p className="text-xs text-amber-600 mt-0.5 italic">{item.notes}</p>}
                  <p className="text-xs text-stone-400 mt-0.5">{item.quantity}x {formatPrice(item.unitPrice)}</p>
                </div>
                <p className="text-sm font-semibold text-amber-800 shrink-0">{formatPrice(item.unitPrice * item.quantity)}</p>
              </div>
            ))}
          </div>
          <div className="px-4 py-3 border-t border-stone-100 flex justify-between items-center bg-stone-50">
            <span className="font-semibold text-stone-700">Total</span>
            <span className="text-xl font-bold text-amber-800">{formatPrice(total)}</span>
          </div>
          {form.deliveryType === 'entrega' && (
            <div className="px-4 py-2 border-t border-stone-100 flex justify-between items-center">
              <span className="text-xs text-stone-500">🚚 Taxa de entrega</span>
              <span className="text-xs font-medium text-stone-500">a combinar via WhatsApp</span>
            </div>
          )}
        </div>

        {/* Customer info */}
        <div className="bg-white rounded-2xl border border-stone-100 p-4 space-y-4">
          <h2 className="font-semibold text-stone-800">Seus Dados</h2>

          <div>
            <label className="text-sm font-medium text-stone-600 block mb-1">Nome completo *</label>
            <input
              type="text"
              value={form.name}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Seu nome"
              className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-stone-600 block mb-1">WhatsApp *</label>
            <input
              type="tel"
              value={form.phone}
              onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              placeholder="(51) 99999-9999"
              className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-sm font-medium text-stone-600 block mb-1">Data e horário preferidos *</label>
            <div className="flex flex-col gap-2">
              <input
                type="date"
                min={tomorrow}
                value={form.preferredDate}
                onChange={e => setForm(f => ({ ...f, preferredDate: e.target.value }))}
                className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400"
              />
              <input
                type="time"
                value={form.preferredTime}
                onChange={e => setForm(f => ({ ...f, preferredTime: e.target.value }))}
                className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
            <p className="text-xs text-stone-500 mt-1">Encomendas a partir do dia seguinte.</p>
          </div>
        </div>

        {/* Delivery type */}
        <div className="bg-white rounded-2xl border border-stone-100 p-4 space-y-3">
          <h2 className="font-semibold text-stone-800">Retirada ou Entrega?</h2>
          <div className="grid grid-cols-2 gap-2">
            {(['retirada', 'entrega'] as const).map(type => (
              <button
                key={type}
                onClick={() => setDelivery(type)}
                className={`p-3 rounded-xl border-2 text-sm font-medium transition-all ${
                  form.deliveryType === type
                    ? 'border-amber-500 bg-amber-50 text-amber-800'
                    : 'border-stone-200 text-stone-600 hover:border-stone-300'
                }`}
              >
                {type === 'retirada' ? '🏪 Retirar no local' : '🚚 Entrega em casa'}
              </button>
            ))}
          </div>

          {form.deliveryType === 'entrega' && (
            <div>
              <label className="text-sm font-medium text-stone-600 block mb-1">Endereço de entrega *</label>
              <textarea
                value={form.address}
                onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                placeholder="Rua, número, bairro, complemento..."
                rows={2}
                className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400 resize-none"
              />
              <p className="text-xs text-amber-700 mt-1">A taxa de entrega será informada pela loja pelo WhatsApp após o recebimento do pedido.</p>
            </div>
          )}
        </div>

        {/* Payment method */}
        <div className="bg-white rounded-2xl border border-stone-100 p-4 space-y-3">
          <h2 className="font-semibold text-stone-800">Forma de Pagamento</h2>
          <div className="space-y-2">
            {paymentOptions.map(opt => (
              <button
                key={opt.value}
                onClick={() => setForm(f => ({ ...f, paymentMethod: opt.value as CheckoutData['paymentMethod'] }))}
                className={`w-full p-3 rounded-xl border-2 text-left transition-all ${
                  form.paymentMethod === opt.value
                    ? 'border-amber-500 bg-amber-50'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <p className="text-sm font-semibold text-stone-800">{opt.label}</p>
                <p className="text-xs text-stone-500 mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
            <p className="text-xs">Na próxima tela, envie seu pedido pelo WhatsApp — não feche o app antes disso ou o pedido não chega à loja.</p>
          </div>
        </div>

        {/* Notes */}
        <div className="bg-white rounded-2xl border border-stone-100 p-4">
          <label className="text-sm font-semibold text-stone-800 block mb-2">Observações gerais (opcional)</label>
          <textarea
            value={form.notes}
            onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
            placeholder="Alguma observação para o pedido?"
            rows={2}
            className="w-full border-2 border-stone-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-amber-400 resize-none"
          />
        </div>
      </div>

      {/* Sticky bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-[#FDF8F0] border-t border-amber-100">
        <div className="max-w-xl mx-auto">
          <button
            onClick={() => {
                const code = orderCode()
                const msg = buildWhatsAppMessage(items, total, form, code)
                setOrder({ waUrl: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, total, code })
                // Funnel step 2 (free on Hobby: counted as a page in Vercel Analytics)
                pageview({ route: '/checkout/confirmado', path: '/checkout/confirmado' })
                track('confirm', { v: total })
              }}
            disabled={!isValid}
            className="w-full bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-bold py-4 rounded-2xl text-base transition-colors flex items-center justify-between px-5"
          >
            <span>Confirmar Pedido</span>
            <span>{formatPrice(total)}</span>
          </button>
          {!isValid && (
            <p className="text-xs text-center text-stone-400 mt-2">Falta preencher: {missingText}</p>
          )}
        </div>
      </div>
    </div>
  )
}

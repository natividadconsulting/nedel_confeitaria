'use client'

import { useState, useEffect } from 'react'
import { Product } from '@/types'
import { useCart } from '@/context/CartContext'
import { track } from '@/lib/track'

interface Props {
  product: Product
  categoryId: string
  categoryName: string
  onClose: () => void
  onOpenCaixa?: () => void
}

function formatPrice(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function roundUp25(n: number) {
  return Math.ceil(n * 4) / 4
}

export default function ProductModal({ product, categoryId, categoryName, onClose, onOpenCaixa }: Props) {
  const { addItem } = useCart()
  const [selectedSize, setSelectedSize] = useState(product.sizes?.[0] ?? null)
  const [selectedFilling, setSelectedFilling] = useState(product.fillings?.[0] ?? null)
  const [selectedFlavor, setSelectedFlavor] = useState(product.flavors?.[0] ?? null)
  const [selectedBulk, setSelectedBulk] = useState(product.bulkOptions?.[0] ?? null)
  const [quantity, setQuantityRaw] = useState(1)
  const [qtyText, setQtyText] = useState('1')
  // Quantity can be typed (e.g. 50 brigadeiros) or stepped with − / +
  const setQuantity = (next: number | ((q: number) => number)) => {
    const v = Math.max(1, typeof next === 'function' ? next(quantity) : next)
    setQuantityRaw(v)
    setQtyText(String(v))
  }
  const [notes, setNotes] = useState('')
  const [withPelotine, setWithPelotine] = useState(false)

  const isSalgadoBulk = product.type === 'bulk' && categoryId.startsWith('salgados-') && categoryId !== 'salgados-lanche'
  const showPelotine = (isSalgadoBulk && selectedBulk?.quantity === 100 && product.pelotine !== 'com-only') || product.pelotine === 'sem-com'
  const comOnlyPelotine = product.pelotine === 'com-only'

  useEffect(() => {
    track('view', { p: product.id, c: categoryId, n: product.name })
  }, [product.id, product.name, categoryId])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  function getUnitPrice(pel: boolean = withPelotine) {
    if (product.type === 'cake') return selectedSize?.price ?? 0
    if (product.type === 'bulk') {
      const opt = selectedBulk
      if (!opt) return 0
      if (showPelotine && pel) return opt.priceWithPelotine ?? roundUp25(opt.price * 1.04)
      return opt.price
    }
    if (product.type === 'per-unit') return product.unitPrice ?? 0
    const base = product.price ?? 0
    if (showPelotine && pel) return product.priceWithPelotine ?? roundUp25(base * 1.04)
    return base
  }

  function getItemTotal() {
    return getUnitPrice() * quantity
  }

  function handleAdd() {
    const filling = selectedFilling ?? undefined
    const flavor = selectedFlavor ?? undefined
    const size = selectedSize
      ? (selectedSize.group ? `${selectedSize.group} · ${selectedSize.label}` : selectedSize.label)
      : undefined
    const rawBulkLabel = selectedBulk?.label ?? undefined
    const bulkLabel = rawBulkLabel && showPelotine
      ? `${rawBulkLabel} • ${withPelotine ? 'com' : 'sem'} pelotine`
      : rawBulkLabel

    let name = product.name
    if (product.type === 'kit-with-cake') {
      const pelotineLabel = product.pelotine === 'sem-com' ? ` • ${withPelotine ? 'com' : 'sem'} pelotine` : ''
      name = `${product.name} (recheio: ${filling}${pelotineLabel})`
    } else if (product.pelotine === 'sem-com') {
      name = `${product.name} (${withPelotine ? 'com' : 'sem'} pelotine)`
    }

    addItem({
      productId: product.id,
      categoryId,
      name,
      size,
      filling: product.type !== 'kit-with-cake' ? filling ?? undefined : undefined,
      flavor: flavor ?? undefined,
      bulkLabel,
      quantity,
      unitPrice: getUnitPrice(),
      notes: notes || undefined,
    })
    onClose()
  }

  const canAdd = () => {
    if (product.type === 'cake') {
      if (!selectedSize) return false
      if (product.fillings && !selectedFilling) return false
      if (product.flavors && !selectedFlavor) return false
    }
    if (product.type === 'per-unit' && (product.fillings || product.flavors)) {
      if (product.flavors && !selectedFlavor) return false
    }
    return true
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-stone-100 px-5 py-4 flex items-start justify-between">
          <div>
            <p className="text-xs text-amber-700 font-medium uppercase tracking-wide">{categoryName}</p>
            <h2 className="text-lg font-semibold text-stone-800">{product.name}</h2>
          </div>
          <button onClick={onClose} className="text-stone-400 hover:text-stone-600 text-2xl leading-none ml-4">×</button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* Description */}
          {product.description && (
            <div className="bg-amber-50 rounded-xl p-4">
              <p className="text-sm text-stone-600 whitespace-pre-line">{product.description}</p>
            </div>
          )}

          {/* Simple / Kit price */}
          {(product.type === 'simple' || product.type === 'kit' || product.type === 'kit-with-cake') && product.price && (
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-800">{formatPrice(product.pelotine === 'sem-com' ? getUnitPrice() : product.price)}</span>
              {product.priceNote && <span className="text-sm text-stone-500">{product.priceNote}</span>}
            </div>
          )}

          {/* Cake: size picker */}
          {product.type === 'cake' && product.sizes && (() => {
            const hasGroups = product.sizes.some(s => s.group)
            if (!hasGroups) return (
              <div>
                <p className="text-sm font-semibold text-stone-700 mb-2">Tamanho</p>
                <div className="grid grid-cols-2 gap-2">
                  {product.sizes.map(s => (
                    <button
                      key={s.label}
                      onClick={() => setSelectedSize(s)}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        selectedSize?.label === s.label
                          ? 'border-amber-500 bg-amber-50'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <p className="text-sm font-medium text-stone-800">{s.label}</p>
                      <p className="text-xs text-stone-500">{s.slices} fatias</p>
                      <p className="text-sm font-bold text-amber-700 mt-1">{formatPrice(s.price)}</p>
                    </button>
                  ))}
                </div>
              </div>
            )
            const groups = product.sizes.reduce<Record<string, typeof product.sizes>>((acc, s) => {
              const g = s.group ?? ''
              acc[g] = [...(acc[g] ?? []), s]
              return acc
            }, {})
            return (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-stone-700">Tipo e Tamanho</p>
                {Object.entries(groups).map(([group, sizes]) => (
                  <div key={group}>
                    <p className="text-xs font-semibold text-stone-500 uppercase tracking-wide mb-1.5">{group}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {sizes.map(s => (
                        <button
                          key={`${group}-${s.label}`}
                          onClick={() => setSelectedSize(s)}
                          className={`p-3 rounded-xl border-2 text-left transition-all ${
                            selectedSize?.label === s.label && selectedSize?.group === s.group
                              ? 'border-amber-500 bg-amber-50'
                              : 'border-stone-200 hover:border-stone-300'
                          }`}
                        >
                          <p className="text-sm font-medium text-stone-800">{s.label}</p>
                          <p className="text-xs text-stone-500">{s.slices} fatias</p>
                          <p className="text-sm font-bold text-amber-700 mt-1">{formatPrice(s.price)}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}

          {/* Cake: filling picker */}
          {(product.type === 'cake' || product.type === 'kit-with-cake') && product.fillings && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Recheio</p>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {product.fillings.map(f => (
                  <button
                    key={f}
                    onClick={() => setSelectedFilling(f)}
                    className={`w-full p-3 rounded-xl border-2 text-left text-sm transition-all ${
                      selectedFilling === f
                        ? 'border-amber-500 bg-amber-50 text-stone-800'
                        : 'border-stone-200 text-stone-600 hover:border-stone-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Cake: flavor picker */}
          {product.type === 'cake' && product.flavors && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Sabor</p>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {product.flavors.map(f => (
                  <button
                    key={f}
                    onClick={() => setSelectedFlavor(f)}
                    className={`w-full p-3 rounded-xl border-2 text-left text-sm transition-all ${
                      selectedFlavor === f
                        ? 'border-amber-500 bg-amber-50 text-stone-800'
                        : 'border-stone-200 text-stone-600 hover:border-stone-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Doces Especiais: flavor picker (per-unit with flavors) */}
          {product.type === 'per-unit' && product.flavors && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Sabor</p>
              <div className="grid grid-cols-2 gap-2">
                {product.flavors.map(f => (
                  <button
                    key={f}
                    onClick={() => setSelectedFlavor(f)}
                    className={`p-3 rounded-xl border-2 text-left text-sm transition-all ${
                      selectedFlavor === f
                        ? 'border-amber-500 bg-amber-50 text-stone-800'
                        : 'border-stone-200 text-stone-600 hover:border-stone-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bulk: tier picker */}
          {product.type === 'bulk' && product.bulkOptions && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Quantidade</p>
              <div className="space-y-2">
                {product.bulkOptions.map(o => (
                  <button
                    key={o.label}
                    onClick={() => { setSelectedBulk(o); setQuantity(1) }}
                    className={`w-full p-3 rounded-xl border-2 flex items-center justify-between transition-all ${
                      selectedBulk?.label === o.label
                        ? 'border-amber-500 bg-amber-50'
                        : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <span className="text-sm font-medium text-stone-800">{o.label}</span>
                    <div className="text-right">
                      {(comOnlyPelotine || (isSalgadoBulk && o.quantity !== 100)) && (
                        <p className="text-xs text-stone-400">com pelotine</p>
                      )}
                      <span className="text-sm font-bold text-amber-700">
                        {formatPrice(isSalgadoBulk && o.quantity === 100 && withPelotine ? (o.priceWithPelotine ?? roundUp25(o.price * 1.04)) : o.price)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}


          {/* Pelotine toggle */}
          {showPelotine && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Pelotine</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setWithPelotine(false)}
                  className={`p-3 rounded-xl border-2 text-sm font-medium transition-all ${
                    !withPelotine
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 text-stone-600 hover:border-stone-300'
                  }`}
                >
                  Sem Pelotine
                </button>
                <button
                  onClick={() => setWithPelotine(true)}
                  className={`p-3 rounded-xl border-2 text-sm font-medium transition-all ${
                    withPelotine
                      ? 'border-amber-500 bg-amber-50 text-amber-800'
                      : 'border-stone-200 text-stone-600 hover:border-stone-300'
                  }`}
                >
                  Com Pelotine
                  <span className="block text-xs font-normal mt-0.5">+{formatPrice(getUnitPrice(true) - getUnitPrice(false))}</span>
                </button>
              </div>
            </div>
          )}

          {/* Per-unit price */}
          {product.type === 'per-unit' && !product.flavors && (
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-800">{formatPrice(product.unitPrice ?? 0)}</span>
              <span className="text-sm text-stone-500">por unidade</span>
            </div>
          )}
          {product.type === 'per-unit' && product.flavors && (
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-amber-800">{formatPrice(product.unitPrice ?? 0)}</span>
              <span className="text-sm text-stone-500">por unidade</span>
            </div>
          )}

          {/* Quantity stepper (for non-bulk simple/kit/per-unit/cake) */}
          {product.type !== 'bulk' && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">
                {product.type === 'per-unit' ? 'Quantas unidades?' : 'Quantidade'}
              </p>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-full border-2 border-stone-200 flex items-center justify-center text-stone-600 hover:border-amber-400 hover:bg-amber-50 text-xl"
                >−</button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label="Quantidade"
                  value={qtyText}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, '')
                    setQtyText(v)
                    if (v !== '' && Number(v) >= 1) setQuantity(Number(v))
                  }}
                  onBlur={() => setQtyText(String(quantity))}
                  className="w-16 text-xl font-semibold text-stone-800 text-center border-2 border-stone-200 rounded-xl py-1 focus:outline-none focus:border-amber-400"
                />
                <button
                  onClick={() => setQuantity(q => q + 1)}
                  className="w-10 h-10 rounded-full border-2 border-stone-200 flex items-center justify-center text-stone-600 hover:border-amber-400 hover:bg-amber-50 text-xl"
                >+</button>
              </div>
            </div>
          )}


          {/* Nudge to the box when buying loose (Roseli/Thai 2026-12-29: customers pay R$1,40 each instead of using the box) */}
          {product.type === 'bulk' && selectedBulk && selectedBulk.quantity === 1 && onOpenCaixa && (() => {
            const box = product.bulkOptions?.find(o => o.quantity === 100)
            return box ? (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-3">
                <p className="text-sm text-stone-700">
                  <strong>Vai levar vários sabores?</strong> Na Montar Sua Caixa você mistura os sabores e paga menos: 100 por {box.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.
                </p>
                <button
                  onClick={() => { onClose(); onOpenCaixa() }}
                  className="mt-2 w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 rounded-xl"
                >🥟 Montar Sua Caixa</button>
              </div>
            ) : null
          })()}

          {/* Bulk: units */}
          {product.type === 'bulk' && selectedBulk && selectedBulk.quantity === 1 && (
            <div>
              <p className="text-sm font-semibold text-stone-700 mb-2">Quantas unidades?</p>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setQuantity(q => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-full border-2 border-stone-200 flex items-center justify-center text-stone-600 hover:border-amber-400 hover:bg-amber-50 text-xl"
                >−</button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label="Quantidade"
                  value={qtyText}
                  onChange={e => {
                    const v = e.target.value.replace(/\D/g, '')
                    setQtyText(v)
                    if (v !== '' && Number(v) >= 1) setQuantity(Number(v))
                  }}
                  onBlur={() => setQtyText(String(quantity))}
                  className="w-16 text-xl font-semibold text-stone-800 text-center border-2 border-stone-200 rounded-xl py-1 focus:outline-none focus:border-amber-400"
                />
                <button
                  onClick={() => setQuantity(q => q + 1)}
                  className="w-10 h-10 rounded-full border-2 border-stone-200 flex items-center justify-center text-stone-600 hover:border-amber-400 hover:bg-amber-50 text-xl"
                >+</button>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <p className="text-sm font-semibold text-stone-700 mb-2">
              Observações (opcional)
            </p>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ex: sem glúten, alergia a nozes..."
              rows={2}
              className="w-full rounded-xl border-2 border-stone-200 p-3 text-sm text-stone-700 focus:outline-none focus:border-amber-400 resize-none"
            />
            {product.type === 'bulk' && selectedBulk && selectedBulk.quantity > 1 && (
              <p className="text-xs text-stone-500 mt-1">
                {selectedBulk.quantity} unidades de {product.name}. Quer misturar sabores? Feche e use <strong>Montar Sua Caixa</strong> no topo da lista.
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-white border-t border-stone-100 px-5 py-4">
          <button
            onClick={handleAdd}
            disabled={!canAdd()}
            className="w-full bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-semibold py-4 rounded-xl flex items-center justify-between px-5 transition-colors"
          >
            <span>Adicionar ao pedido</span>
            <span>{formatPrice(getItemTotal())}</span>
          </button>
        </div>
      </div>
    </div>
  )
}

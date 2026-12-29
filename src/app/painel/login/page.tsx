'use client'

import { useState } from 'react'
import Image from 'next/image'

export default function PainelLogin() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    const r = await fetch('/api/painel/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
    }).catch(() => null)
    setBusy(false)
    if (r?.ok) window.location.href = '/painel'
    else setError(r ? 'Senha incorreta.' : 'Sem conexão. Tente de novo.')
  }

  return (
    <div className="min-h-screen bg-[#FDF8F0] flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-2xl border border-stone-100 shadow-sm p-6 text-center">
        <Image src="/logo.png" alt="Confeitaria Nedel" width={72} height={72} className="mx-auto rounded-2xl" />
        <h1 className="text-xl font-bold text-amber-900 mt-3">Painel de Pedidos</h1>
        <p className="text-sm text-stone-500 mt-1">Confeitaria Nedel</p>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder="Senha"
          aria-label="Senha"
          className="mt-5 w-full border-2 border-stone-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-amber-400"
        />
        {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        <button
          type="submit"
          disabled={busy || !password}
          className="mt-4 w-full bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white font-bold py-3.5 rounded-xl transition-colors"
        >
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}

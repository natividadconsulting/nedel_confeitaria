import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { COOKIE, checkToken } from '@/lib/painelAuth'

// Only the family dashboard is private; the ordering site stays public.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === '/painel/login') return NextResponse.next()
  if (!process.env.VERCEL && process.env.PAINEL_DEMO_FILE) return NextResponse.next() // local demo only
  if (await checkToken(request.cookies.get(COOKIE)?.value)) return NextResponse.next()
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'login' }, { status: 401 })
  return NextResponse.redirect(new URL('/painel/login', request.url))
}

export const config = {
  matcher: ['/painel', '/painel/:path*', '/api/painel/summary'],
}

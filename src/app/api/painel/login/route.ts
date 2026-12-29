import { cookies } from 'next/headers'
import { COOKIE, DAYS, makeToken, passwordOk } from '@/lib/painelAuth'

export async function POST(request: Request) {
  let password = ''
  try { password = String((await request.json()).password ?? '') } catch {}
  if (!passwordOk(password)) {
    await new Promise(r => setTimeout(r, 800)) // slows down guessing
    return Response.json({ ok: false }, { status: 401 })
  }
  ;(await cookies()).set(COOKIE, await makeToken(), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: DAYS * 86400,
  })
  return Response.json({ ok: true })
}

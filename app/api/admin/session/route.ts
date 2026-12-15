import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyAdminAccessToken } from '@/lib/adminAuth';

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 jours (le JWT reste vérifié à chaque requête)

/**
 * Synchronise la session admin Supabase dans un cookie HttpOnly
 * pour permettre la protection SSR dans `proxy.ts`.
 */
export async function POST(request: NextRequest) {
  let body: { access_token?: unknown };
  try {
    body = (await request.json()) as { access_token?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: 'Payload invalide.' }, { status: 400 });
  }

  const token = typeof body.access_token === 'string' ? body.access_token.trim() : '';
  const isAdmin = await verifyAdminAccessToken(token);
  if (!isAdmin) {
    return NextResponse.json({ ok: false, error: 'Accès non autorisé.' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/admin',
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });

  return response;
}

/**
 * Supprime le cookie HttpOnly de session admin lors de la déconnexion.
 */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ADMIN_SESSION_COOKIE,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/admin',
    maxAge: 0,
  });

  return response;
}

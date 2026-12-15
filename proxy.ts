import { NextRequest, NextResponse } from 'next/server';
import { hasActiveTicketing } from '@/lib/ticketing';
import { ADMIN_SESSION_COOKIE, verifyAdminAccessToken } from '@/lib/adminAuth';

export const config = {
  matcher: ['/billetterie', '/billetterie/:path*', '/admin', '/admin/:path*'],
};

/**
 * Intercepte :
 * 1. `/billetterie` : renvoie HTTP 410 Gone lorsqu'aucun événement actif n'existe.
 * 2. `/admin/*` (hors `/admin/login`) : vérifie côté serveur le cookie HttpOnly de session
 *    avant même de servir le HTML/JS d'administration (protection SSR).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/billetterie')) {
    const active = await hasActiveTicketing();
    if (!active) {
      return new NextResponse(
        '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8" /><meta name="robots" content="noindex, nofollow" /><title>Billetterie fermée | Zenith Production</title></head><body style="background:#0A0A12;color:#F8FAFC;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center;padding:24px;"><div><h1 style="font-size:28px;margin-bottom:8px;">410 — Billetterie indisponible</h1><p style="color:#94A3B8;font-size:14px;">Aucun événement n’est actuellement ouvert à la réservation.</p><a href="/" style="display:inline-block;margin-top:20px;color:#007BFF;text-decoration:none;font-weight:bold;">Retour à l’accueil</a></div></body></html>',
        {
          status: 410,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        }
      );
    }

    return NextResponse.next();
  }

  if (pathname.startsWith('/admin')) {
    if (pathname === '/admin/login') {
      const res = NextResponse.next();
      res.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return res;
    }

    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    const isAdmin = await verifyAdminAccessToken(token);

    if (!isAdmin) {
      const loginUrl = new URL('/admin/login', request.url);
      const redirectRes = NextResponse.redirect(loginUrl);
      redirectRes.headers.set('X-Robots-Tag', 'noindex, nofollow');
      return redirectRes;
    }

    const res = NextResponse.next();
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return res;
  }

  return NextResponse.next();
}

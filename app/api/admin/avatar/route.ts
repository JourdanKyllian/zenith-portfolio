import { NextRequest, NextResponse } from 'next/server';

const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,100}$/;

/**
 * Proxy léger pour les avatars d'équipe Google Drive avec mise en cache navigateur
 * longue durée (7 jours), évitant le rechargement à chaque ouverture du sélecteur de profil.
 */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')?.trim() ?? '';
  if (!DRIVE_ID_REGEX.test(id)) {
    return NextResponse.json({ error: 'Identifiant invalide.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(
      `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w800`,
      { next: { revalidate: 604800 } }
    );

    if (!upstream.ok) {
      return new NextResponse(null, { status: upstream.status });
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const body = await upstream.arrayBuffer();

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=604800, stale-while-revalidate=2592000',
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}

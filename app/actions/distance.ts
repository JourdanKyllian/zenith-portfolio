'use server';

import { verifyAdminAccessToken } from '@/lib/adminAuth';

export interface DistanceResult {
  success: boolean;
  distanceKm?: number;
  durationMinutes?: number;
  originLabel?: string;
  destinationLabel?: string;
  originCoords?: { lat: number; lon: number };
  destinationCoords?: { lat: number; lon: number };
  error?: string;
}

interface NominatimItem {
  lat: string;
  lon: string;
  display_name: string;
}

interface OsrmResponse {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
  }>;
}

async function geocodeAddress(query: string): Promise<NominatimItem | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=fr,be,ch,lu&q=${encodeURIComponent(
    query.trim()
  )}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'ZenithPortfolioAdmin/1.0',
      Accept: 'application/json',
    },
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const data = (await res.json()) as NominatimItem[];
  return Array.isArray(data) && data.length > 0 ? data[0] : null;
}

/**
 * Calcule la distance routière réelle (aller simple) entre deux adresses
 * via géocodage Nominatim + routage OSRM.
 */
export async function calculateDrivingDistance(
  origin: string,
  destination: string,
  accessToken?: string | null
): Promise<DistanceResult> {
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return { success: false, error: 'Accès non autorisé.' };
  }

  if (!origin.trim() || !destination.trim()) {
    return {
      success: false,
      error: 'Renseignez une adresse de départ et une adresse de destination.',
    };
  }

  try {
    const [originGeo, destGeo] = await Promise.all([
      geocodeAddress(origin),
      geocodeAddress(destination),
    ]);

    if (!originGeo) {
      return {
        success: false,
        error: 'Adresse de départ introuvable. Précisez la ville ou le code postal.',
      };
    }
    if (!destGeo) {
      return {
        success: false,
        error: 'Adresse de destination introuvable. Précisez la ville ou le code postal.',
      };
    }

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originGeo.lon},${originGeo.lat};${destGeo.lon},${destGeo.lat}?overview=false`;
    const routeRes = await fetch(osrmUrl, { cache: 'no-store' });

    if (!routeRes.ok) {
      return {
        success: false,
        error: 'Service de calcul d’itinéraire indisponible. Saisissez les km manuellement.',
      };
    }

    const routeData = (await routeRes.json()) as OsrmResponse;
    const firstRoute = routeData.routes?.[0];
    if (routeData.code !== 'Ok' || !firstRoute) {
      return {
        success: false,
        error: 'Aucun itinéraire routier trouvé entre ces deux adresses.',
      };
    }

    const distanceKm = Math.round((firstRoute.distance / 1000) * 10) / 10;
    const durationMinutes = Math.round(firstRoute.duration / 60);

    return {
      success: true,
      distanceKm,
      durationMinutes,
      originLabel: originGeo.display_name,
      destinationLabel: destGeo.display_name,
      originCoords: {
        lat: Number.parseFloat(originGeo.lat),
        lon: Number.parseFloat(originGeo.lon),
      },
      destinationCoords: {
        lat: Number.parseFloat(destGeo.lat),
        lon: Number.parseFloat(destGeo.lon),
      },
    };
  } catch {
    return {
      success: false,
      error: 'Erreur réseau lors du calcul de distance. Saisissez les km manuellement.',
    };
  }
}

'use server';

import { verifyAdminAccessToken } from '@/lib/adminAuth';

export interface DailyFuelPrices {
  essencePerLiter: number;
  dieselPerLiter: number;
  electricPerKwh: number;
  source: 'gouv' | 'fallback';
  updatedDate: string;
}

interface EconomieGouvResponse {
  results?: Array<{
    sp95?: number | null;
    e10?: number | null;
    gazole?: number | null;
  }>;
}

const FALLBACK_PRICES: Omit<DailyFuelPrices, 'updatedDate'> = {
  essencePerLiter: 1.78,
  dieselPerLiter: 1.69,
  electricPerKwh: 0.25,
  source: 'fallback',
};

/**
 * Récupère les prix moyens journaliers des carburants en France
 * depuis l'API officielle data.economie.gouv.fr (mise en cache 12 h).
 */
export async function getDailyFranceFuelPrices(
  accessToken?: string | null
): Promise<DailyFuelPrices> {
  const today = new Date().toISOString().slice(0, 10);
  const isAdmin = await verifyAdminAccessToken(accessToken);
  if (!isAdmin) {
    return { ...FALLBACK_PRICES, updatedDate: today };
  }

  try {
    const url =
      'https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?select=avg(sp95_prix)%20as%20sp95,avg(e10_prix)%20as%20e10,avg(gazole_prix)%20as%20gazole';

    const res = await fetch(url, {
      next: { revalidate: 43200 },
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return { ...FALLBACK_PRICES, updatedDate: today };
    }

    const json = (await res.json()) as EconomieGouvResponse;
    const row = json.results?.[0];
    const rawEssence = row?.e10 ?? row?.sp95 ?? null;
    const rawDiesel = row?.gazole ?? null;

    if (
      typeof rawEssence === 'number' &&
      rawEssence > 0.5 &&
      typeof rawDiesel === 'number' &&
      rawDiesel > 0.5
    ) {
      return {
        essencePerLiter: Math.round(rawEssence * 100) / 100,
        dieselPerLiter: Math.round(rawDiesel * 100) / 100,
        electricPerKwh: FALLBACK_PRICES.electricPerKwh,
        source: 'gouv',
        updatedDate: today,
      };
    }

    return { ...FALLBACK_PRICES, updatedDate: today };
  } catch {
    return { ...FALLBACK_PRICES, updatedDate: today };
  }
}

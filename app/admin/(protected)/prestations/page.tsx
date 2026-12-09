'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  Video,
  Film,
  Camera,
  Sparkles,
  RotateCcw,
  Copy,
  Check,
  Minus,
  Plus,
  Receipt,
  Clock,
  Car,
  MapPin,
  Navigation,
  ExternalLink,
  Loader2,
  ArrowRight,
  ArrowLeftRight,
  Fuel,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { calculateDrivingDistance } from '@/app/actions/distance';
import {
  getDailyFranceFuelPrices,
  type DailyFuelPrices,
} from '@/app/actions/fuelPrices';
import Toast from '@/components/ui/Toast';

interface ServiceRate {
  id: 'video_tournage' | 'montage_video' | 'photographie' | 'retouches_photo';
  title: string;
  shortDesc: string;
  icon: LucideIcon;
  accentClass: string;
  hourlyRate: number;
  halfDayRate: number;
  fullDayRate: number;
}

interface ServiceQuantities {
  fullDays: number;
  halfDays: number;
  extraHours: number;
}

type ServiceId = ServiceRate['id'];
type QuantityField = keyof ServiceQuantities;
type TripType = 'one_way' | 'round_trip';
type FuelType = 'essence' | 'diesel' | 'electrique';

const ORIGIN_STORAGE_KEY = 'zenith_origin_address';
const FUEL_TYPE_STORAGE_KEY = 'zenith_vehicle_fuel_type';

const DEFAULT_FUEL_PRICES: DailyFuelPrices = {
  essencePerLiter: 1.78,
  dieselPerLiter: 1.69,
  electricPerKwh: 0.25,
  source: 'fallback',
  updatedDate: '',
};

function computePerKmRate(fuel: FuelType, prices: DailyFuelPrices): number {
  if (fuel === 'essence') {
    // Conso moyenne 7,0 L/100 km + 0,15 €/km entretien/usure
    return Math.round((0.07 * prices.essencePerLiter + 0.15) * 100) / 100;
  }
  if (fuel === 'diesel') {
    // Conso moyenne 5,8 L/100 km + 0,15 €/km entretien/usure
    return Math.round((0.058 * prices.dieselPerLiter + 0.15) * 100) / 100;
  }
  // Électrique : ~17 kWh/100 km + 0,12 €/km entretien/usure
  return Math.round((0.17 * prices.electricPerKwh + 0.12) * 100) / 100;
}

const SERVICE_RATES: ServiceRate[] = [
  {
    id: 'video_tournage',
    title: 'Vidéo – Tournage / Prise de vue',
    shortDesc: 'Captation sur site, cadrage & son',
    icon: Video,
    accentClass: 'text-z-blue bg-z-blue/15 border-z-blue/30',
    hourlyRate: 60,
    halfDayRate: 190,
    fullDayRate: 320,
  },
  {
    id: 'montage_video',
    title: 'Montage vidéo',
    shortDesc: 'Dérushage, montage & étalonnage',
    icon: Film,
    accentClass: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
    hourlyRate: 50,
    halfDayRate: 170,
    fullDayRate: 300,
  },
  {
    id: 'photographie',
    title: 'Photographie',
    shortDesc: 'Shooting événementiel ou portrait',
    icon: Camera,
    accentClass: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    hourlyRate: 40,
    halfDayRate: 120,
    fullDayRate: 210,
  },
  {
    id: 'retouches_photo',
    title: 'Retouches photographiques',
    shortDesc: 'Tri, colorimétrie & retouches',
    icon: Sparkles,
    accentClass: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    hourlyRate: 30,
    halfDayRate: 80,
    fullDayRate: 140,
  },
];

const INITIAL_QUANTITIES: Record<ServiceId, ServiceQuantities> = {
  video_tournage: { fullDays: 0, halfDays: 0, extraHours: 0 },
  montage_video: { fullDays: 0, halfDays: 0, extraHours: 0 },
  photographie: { fullDays: 0, halfDays: 0, extraHours: 0 },
  retouches_photo: { fullDays: 0, halfDays: 0, extraHours: 0 },
};

function formatEuro(amount: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function clampNonNegativeInt(raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 999);
}

function clampNonNegativeFloat(raw: string, max = 9999): number {
  const normalized = raw.replace(',', '.');
  const parsed = Number.parseFloat(normalized);
  if (Number.isNaN(parsed) || parsed < 0) return 0;
  return Math.min(Math.round(parsed * 100) / 100, max);
}

interface QuantityStepperProps {
  label: string;
  rateLabel: string;
  value: number;
  onChange: (nextValue: number) => void;
}

function QuantityStepper({
  label,
  rateLabel,
  value,
  onChange,
}: QuantityStepperProps) {
  const isActive = value > 0;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px] px-0.5 lg:hidden">
        <span className="uppercase font-bold tracking-wider text-z-muted">{label}</span>
        <span className="font-mono text-z-muted/80">{rateLabel}</span>
      </div>
      <div
        className={`flex items-center justify-between rounded-lg border px-1 py-0.5 transition-colors ${
          isActive
            ? 'bg-z-blue/10 border-z-blue/50'
            : 'bg-z-bg border-z-border hover:border-white/20'
        }`}
      >
        <button
          type="button"
          onClick={() => onChange(Math.max(0, value - 1))}
          disabled={value <= 0}
          aria-label={`Diminuer ${label}`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-z-muted hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Minus size={12} />
        </button>

        <input
          type="number"
          min={0}
          max={999}
          step={1}
          inputMode="numeric"
          value={value}
          aria-label={label}
          onChange={(e) => onChange(clampNonNegativeInt(e.target.value))}
          onFocus={(e) => e.currentTarget.select()}
          className="w-10 bg-transparent text-center font-mono text-xs sm:text-sm font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />

        <button
          type="button"
          onClick={() => onChange(Math.min(999, value + 1))}
          aria-label={`Augmenter ${label}`}
          className="w-7 h-7 rounded-md flex items-center justify-center text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <Plus size={12} />
        </button>
      </div>
      <p className="hidden lg:block text-center text-[10px] font-mono text-z-muted/70">
        {rateLabel}
      </p>
    </div>
  );
}

/**
 * Calculatrice interne de tarification des prestations audiovisuelles & frais de déplacement.
 * Strictement privée (protégée par le layout administrateur).
 */
export default function AdminPrestationsCalculatorPage() {
  const [quantities, setQuantities] =
    useState<Record<ServiceId, ServiceQuantities>>(INITIAL_QUANTITIES);

  // Frais de déplacement
  const [originAddress, setOriginAddress] = useState('Châlons-en-Champagne');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [distanceKm, setDistanceKm] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [tripType, setTripType] = useState<TripType>('round_trip');
  const [fuelType, setFuelType] = useState<FuelType>('essence');
  const [fuelPrices, setFuelPrices] = useState<DailyFuelPrices>(DEFAULT_FUEL_PRICES);
  const [ratePerKm, setRatePerKm] = useState<number>(() =>
    computePerKmRate('essence', DEFAULT_FUEL_PRICES)
  );
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);

  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      const savedOrigin = window.localStorage.getItem(ORIGIN_STORAGE_KEY);
      if (savedOrigin) setOriginAddress(savedOrigin);

      const savedFuel = window.localStorage.getItem(FUEL_TYPE_STORAGE_KEY) as FuelType | null;
      const initialFuel: FuelType =
        savedFuel === 'essence' || savedFuel === 'diesel' || savedFuel === 'electrique'
          ? savedFuel
          : 'essence';
      if (savedFuel) setFuelType(initialFuel);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      const prices = await getDailyFranceFuelPrices(session?.access_token);
      if (!active) return;

      setFuelPrices(prices);
      setRatePerKm(computePerKmRate(initialFuel, prices));
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleOriginChange = (val: string) => {
    setOriginAddress(val);
    window.localStorage.setItem(ORIGIN_STORAGE_KEY, val);
  };

  const handleFuelTypeChange = (nextFuel: FuelType) => {
    setFuelType(nextFuel);
    window.localStorage.setItem(FUEL_TYPE_STORAGE_KEY, nextFuel);
    setRatePerKm(computePerKmRate(nextFuel, fuelPrices));
  };

  const handleRatePerKmChange = (val: number) => {
    setRatePerKm(val);
  };

  const updateQuantity = (serviceId: ServiceId, field: QuantityField, value: number) => {
    setQuantities((prev) => ({
      ...prev,
      [serviceId]: {
        ...prev[serviceId],
        [field]: value,
      },
    }));
  };

  const handleCalculateDistance = async () => {
    if (!originAddress.trim() || !destinationAddress.trim()) {
      setToast({
        text: 'Renseignez l’adresse de départ et l’adresse de destination.',
        type: 'error',
      });
      return;
    }

    setIsCalculatingDistance(true);
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const res = await calculateDrivingDistance(
      originAddress,
      destinationAddress,
      session?.access_token
    );

    setIsCalculatingDistance(false);

    if (res.success && typeof res.distanceKm === 'number') {
      setDistanceKm(res.distanceKm);
      setDurationMinutes(res.durationMinutes ?? null);
      setToast({
        text: `Itinéraire calculé : ${res.distanceKm} km (aller simple).`,
        type: 'success',
      });
    } else {
      setToast({
        text: res.error || 'Impossible de calculer la distance automatiquement.',
        type: 'error',
      });
    }
  };

  const resetAll = () => {
    setQuantities(INITIAL_QUANTITIES);
    setDestinationAddress('');
    setDistanceKm(0);
    setDurationMinutes(null);
    setCopied(false);
    setToast({ text: 'Tous les compteurs ont été remis à zéro.', type: 'success' });
  };

  const breakdown = useMemo(() => {
    return SERVICE_RATES.map((service) => {
      const q = quantities[service.id];
      const fullDayTotal = q.fullDays * service.fullDayRate;
      const halfDayTotal = q.halfDays * service.halfDayRate;
      const hourlyTotal = q.extraHours * service.hourlyRate;
      const subtotal = fullDayTotal + halfDayTotal + hourlyTotal;
      const estimatedHours = q.fullDays * 8 + q.halfDays * 4 + q.extraHours;

      return {
        service,
        quantities: q,
        fullDayTotal,
        halfDayTotal,
        hourlyTotal,
        subtotal,
        estimatedHours,
      };
    });
  }, [quantities]);

  const selectedItems = useMemo(
    () => breakdown.filter((item) => item.subtotal > 0),
    [breakdown]
  );

  const servicesTotal = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.subtotal, 0),
    [breakdown]
  );

  const totalEstimatedHours = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.estimatedHours, 0),
    [breakdown]
  );

  const effectiveTravelKm = useMemo(() => {
    const raw = tripType === 'round_trip' ? distanceKm * 2 : distanceKm;
    return Math.round(raw * 10) / 10;
  }, [distanceKm, tripType]);

  const travelCost = useMemo(() => {
    return Math.round(effectiveTravelKm * ratePerKm * 100) / 100;
  }, [effectiveTravelKm, ratePerKm]);

  const grandTotal = useMemo(
    () => Math.round((servicesTotal + travelCost) * 100) / 100,
    [servicesTotal, travelCost]
  );

  const wazeUrl = destinationAddress.trim()
    ? `https://waze.com/ul?q=${encodeURIComponent(destinationAddress.trim())}&navigate=yes`
    : 'https://www.waze.com/live-map';

  const handleCopySummary = async () => {
    if (selectedItems.length === 0 && travelCost <= 0) {
      setToast({
        text: 'Renseignez au moins une prestation ou un déplacement avant de copier.',
        type: 'error',
      });
      return;
    }

    const lines: string[] = ['RÉCAPITULATIF PRESTATIONS — ZENITH PRODUCTION', ''];

    for (const item of selectedItems) {
      const parts: string[] = [];
      if (item.quantities.fullDays > 0) {
        parts.push(
          `${item.quantities.fullDays} journée${item.quantities.fullDays > 1 ? 's' : ''} complète${item.quantities.fullDays > 1 ? 's' : ''} (${formatEuro(item.fullDayTotal)})`
        );
      }
      if (item.quantities.halfDays > 0) {
        parts.push(
          `${item.quantities.halfDays} demi-journée${item.quantities.halfDays > 1 ? 's' : ''} (${formatEuro(item.halfDayTotal)})`
        );
      }
      if (item.quantities.extraHours > 0) {
        parts.push(
          `${item.quantities.extraHours} h supp. (${formatEuro(item.hourlyTotal)})`
        );
      }

      lines.push(`• ${item.service.title} : ${formatEuro(item.subtotal)}`);
      lines.push(`  Détail : ${parts.join(' + ')}`);
    }

    if (travelCost > 0) {
      const tripLabel = tripType === 'round_trip' ? 'Aller-retour' : 'Aller simple';
      const routeInfo = destinationAddress.trim()
        ? ` (${originAddress.trim()} → ${destinationAddress.trim()})`
        : '';
      lines.push(`• Frais de déplacement${routeInfo} : ${formatEuro(travelCost)}`);
      lines.push(
        `  Détail : ${tripLabel} · ${effectiveTravelKm} km × ${formatEuro(ratePerKm)}/km`
      );
    }

    lines.push('');
    lines.push(`TOTAL GÉNÉRAL : ${formatEuro(grandTotal)}`);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setToast({ text: 'Récapitulatif copié dans le presse-papiers.', type: 'success' });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setToast({ text: 'Impossible d’accéder au presse-papiers.', type: 'error' });
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-4">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-z-border pb-3">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Outil Interne · Grille Tarifaire
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-2.5">
            <Calculator className="text-z-blue" size={24} />
            Prestations
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={resetAll}
            disabled={grandTotal === 0 && !destinationAddress}
            className="px-3 py-2 rounded-lg border border-z-border bg-z-card text-xs font-bold uppercase tracking-wider text-z-muted hover:text-white hover:border-white/25 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw size={13} />
            Réinitialiser
          </button>

          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="btn-blue px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copié !' : 'Copier le récapitulatif'}
          </button>
        </div>
      </header>

      {toast && (
        <Toast type={toast.type} message={toast.text} onClose={() => setToast(null)} />
      )}

      {/* DISPOSITION COMPACTE SANS SCROLL SUR DESKTOP */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* COLONNE GAUCHE : GRILLE TARIFAIRE + DÉPLACEMENT */}
        <div className="xl:col-span-8 space-y-3.5">
          {/* TABLEAU DES 4 PRESTATIONS */}
          <section className="bg-z-card border border-z-border rounded-2xl overflow-hidden shadow-xl">
            <div className="hidden lg:grid lg:grid-cols-12 gap-3 px-4 py-2.5 bg-white/[0.04] border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted font-bold">
              <div className="col-span-4">Prestation &amp; Tarifs</div>
              <div className="col-span-2 text-center">Journées (8 h)</div>
              <div className="col-span-2 text-center">Demi-j. (4 h)</div>
              <div className="col-span-2 text-center">Heures supp.</div>
              <div className="col-span-2 text-right">Sous-total</div>
            </div>

            <div className="divide-y divide-z-border">
              {breakdown.map(({ service, quantities: q, subtotal }) => {
                const Icon = service.icon;
                const hasAmount = subtotal > 0;

                return (
                  <div
                    key={service.id}
                    className={`p-3 sm:px-4 sm:py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:items-center transition-colors ${
                      hasAmount ? 'bg-z-blue/[0.04]' : 'hover:bg-white/[0.015]'
                    }`}
                  >
                    <div className="lg:col-span-4 flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${service.accentClass}`}
                      >
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-bold text-sm text-white leading-tight truncate" title={service.title}>
                          {service.title}
                        </h2>
                        <p className="text-[11px] text-z-muted truncate">{service.shortDesc}</p>
                      </div>
                    </div>

                    <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <QuantityStepper
                        label="Journées (8 h)"
                        rateLabel={`${formatEuro(service.fullDayRate)} / j.`}
                        value={q.fullDays}
                        onChange={(val) => updateQuantity(service.id, 'fullDays', val)}
                      />

                      <QuantityStepper
                        label="Demi-journées (4 h)"
                        rateLabel={`${formatEuro(service.halfDayRate)} / ½ j.`}
                        value={q.halfDays}
                        onChange={(val) => updateQuantity(service.id, 'halfDays', val)}
                      />

                      <QuantityStepper
                        label="Heures supp."
                        rateLabel={`${formatEuro(service.hourlyRate)} / h`}
                        value={q.extraHours}
                        onChange={(val) => updateQuantity(service.id, 'extraHours', val)}
                      />
                    </div>

                    <div className="lg:col-span-2 flex items-center justify-between lg:justify-end pt-1.5 lg:pt-0 border-t lg:border-t-0 border-z-border/60">
                      <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted lg:hidden">
                        Sous-total
                      </span>
                      <span
                        className={`font-display font-bold text-base sm:text-lg tabular-nums ${
                          hasAmount ? 'text-white' : 'text-z-muted/45'
                        }`}
                      >
                        {formatEuro(subtotal)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* CALCULATEUR DE FRAIS DE DÉPLACEMENT */}
          <section className="bg-z-card border border-z-border rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-z-blue/15 border border-z-blue/30 flex items-center justify-center text-z-blue shrink-0">
                  <Car size={16} />
                </div>
                <div>
                  <h2 className="font-sub text-xs font-bold uppercase tracking-[0.18em] text-white">
                    Frais de déplacement
                  </h2>
                  <p className="text-[11px] text-z-muted">
                    Calcul routier automatique ou saisie manuelle depuis Waze.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Sélecteur motorisation avec prix moyen FR du jour */}
                <div
                  className="inline-flex items-center bg-z-bg border border-z-border rounded-lg p-0.5"
                  role="group"
                  aria-label="Motorisation du véhicule"
                >
                  {(
                    [
                      { id: 'essence', label: 'Essence', icon: Fuel },
                      { id: 'diesel', label: 'Diesel', icon: Fuel },
                      { id: 'electrique', label: 'Électrique', icon: Zap },
                    ] as const
                  ).map((opt) => {
                    const active = fuelType === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleFuelTypeChange(opt.id)}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? opt.id === 'electrique'
                              ? 'bg-emerald-500 text-[#090D16] shadow'
                              : 'bg-z-blue text-white shadow'
                            : 'text-z-muted hover:text-white'
                        }`}
                      >
                        <Icon size={11} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <span
                  className="text-[10px] font-mono text-z-muted px-2 py-1 rounded-md bg-z-bg border border-z-border"
                  title={
                    fuelPrices.source === 'gouv'
                      ? 'Prix moyen France actualisé chaque jour (data.economie.gouv.fr)'
                      : 'Tarif moyen de référence'
                  }
                >
                  {fuelType === 'essence'
                    ? `${fuelPrices.essencePerLiter.toFixed(2).replace('.', ',')} €/L`
                    : fuelType === 'diesel'
                      ? `${fuelPrices.dieselPerLiter.toFixed(2).replace('.', ',')} €/L`
                      : `${fuelPrices.electricPerKwh.toFixed(2).replace('.', ',')} €/kWh`}
                  {fuelPrices.source === 'gouv' ? ' · Moy. FR' : ''}
                </span>

                <a
                  href={wazeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-cyan-400/50 text-[11px] font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
                  title="Vérifier l'itinéraire sur Waze"
                >
                  <ExternalLink size={12} />
                  Waze
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4 space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                  <MapPin size={10} className="text-z-blue" />
                  Adresse locale (départ)
                </label>
                <input
                  type="text"
                  value={originAddress}
                  onChange={(e) => handleOriginChange(e.target.value)}
                  placeholder="Ex : Châlons-en-Champagne"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="md:col-span-5 space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                  <Navigation size={10} className="text-z-blue" />
                  Lieu de la prestation (destination)
                </label>
                <input
                  type="text"
                  value={destinationAddress}
                  onChange={(e) => setDestinationAddress(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCalculateDistance();
                    }
                  }}
                  placeholder="Ex : Reims, 15 rue Vesle"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={() => void handleCalculateDistance()}
                  disabled={isCalculatingDistance}
                  className="w-full py-2 px-3 rounded-lg border border-z-blue/40 bg-z-blue/15 hover:bg-z-blue/25 text-xs font-bold uppercase tracking-wider text-z-blue hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {isCalculatingDistance ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Navigation size={13} />
                  )}
                  Calculer km
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 items-end">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center justify-between">
                  <span>Distance aller (km)</span>
                  {durationMinutes !== null && (
                    <span className="font-mono text-z-blue normal-case">~{durationMinutes} min</span>
                  )}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(clampNonNegativeFloat(e.target.value))}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                  Trajet facturé
                </label>
                <div className="grid grid-cols-2 bg-z-bg border border-z-border rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setTripType('one_way')}
                    className={`py-1.5 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      tripType === 'one_way'
                        ? 'bg-z-blue text-white shadow'
                        : 'text-z-muted hover:text-white'
                    }`}
                    title="Facturer uniquement l'aller (retour offert)"
                  >
                    <ArrowRight size={11} />
                    Aller
                  </button>
                  <button
                    type="button"
                    onClick={() => setTripType('round_trip')}
                    className={`py-1.5 px-2 rounded-md text-[10px] font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                      tripType === 'round_trip'
                        ? 'bg-z-blue text-white shadow'
                        : 'text-z-muted hover:text-white'
                    }`}
                    title="Facturer l'aller et le retour (×2)"
                  >
                    <ArrowLeftRight size={11} />
                    A/R
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                  Tarif / km (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.05"
                  value={ratePerKm}
                  onChange={(e) => handleRatePerKmChange(clampNonNegativeFloat(e.target.value, 50))}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="flex flex-col justify-end items-end pb-1">
                <span className="text-[10px] font-mono text-z-muted">
                  {effectiveTravelKm} km × {formatEuro(ratePerKm)}
                </span>
                <span
                  className={`font-display font-bold text-lg tabular-nums ${
                    travelCost > 0 ? 'text-white' : 'text-z-muted/45'
                  }`}
                >
                  {formatEuro(travelCost)}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* COLONNE DROITE : TOTAL GÉNÉRAL + RÉCAPITULATIF */}
        <aside className="xl:col-span-4 xl:sticky xl:top-4 rounded-2xl p-[1.5px] bg-gradient-to-br from-z-blue/70 via-cyan-400/35 to-z-blue/20 shadow-2xl">
          <div className="rounded-[14px] bg-[#0B101B] p-4 sm:p-5 flex flex-col gap-4">
            {/* Total Général en tête */}
            <div className="pb-3.5 border-b border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue">
                  Total Général
                </span>
                {totalEstimatedHours > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-z-muted">
                    <Clock size={11} className="text-z-blue" />
                    {totalEstimatedHours} h
                  </span>
                )}
              </div>
              <p className="font-display font-bold text-4xl text-white tabular-nums tracking-tight mt-1">
                {formatEuro(grandTotal)}
              </p>
            </div>

            {/* Détail des lignes */}
            <div className="space-y-2.5">
              <h2 className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-muted flex items-center gap-1.5">
                <Receipt size={13} className="text-z-blue" />
                Récapitulatif détaillé
              </h2>

              {selectedItems.length === 0 && travelCost <= 0 ? (
                <p className="text-xs text-z-muted/75 py-4 text-center border border-dashed border-z-border/70 rounded-xl px-3">
                  Renseignez une durée ou un déplacement pour afficher le détail du devis.
                </p>
              ) : (
                <div className="divide-y divide-z-border/60 max-h-[250px] overflow-y-auto custom-scrollbar pr-1">
                  {selectedItems.map((item) => (
                    <div key={item.service.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-white truncate">
                          {item.service.title}
                        </span>
                        <span className="font-mono font-bold text-xs text-white tabular-nums shrink-0">
                          {formatEuro(item.subtotal)}
                        </span>
                      </div>
                      <p className="text-[11px] text-z-muted">
                        {[
                          item.quantities.fullDays > 0
                            ? `${item.quantities.fullDays} j. (${formatEuro(item.fullDayTotal)})`
                            : null,
                          item.quantities.halfDays > 0
                            ? `${item.quantities.halfDays} ½ j. (${formatEuro(item.halfDayTotal)})`
                            : null,
                          item.quantities.extraHours > 0
                            ? `${item.quantities.extraHours} h (${formatEuro(item.hourlyTotal)})`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  ))}

                  {travelCost > 0 && (
                    <div className="py-2 last:pb-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-white truncate">
                          Déplacement ({tripType === 'round_trip' ? 'Aller-retour' : 'Aller simple'})
                        </span>
                        <span className="font-mono font-bold text-xs text-white tabular-nums shrink-0">
                          {formatEuro(travelCost)}
                        </span>
                      </div>
                      <p className="text-[11px] text-z-muted truncate">
                        {effectiveTravelKm} km × {formatEuro(ratePerKm)}/km
                        {destinationAddress.trim() ? ` · ${destinationAddress.trim()}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="w-full btn-blue py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Récapitulatif copié' : 'Copier le récapitulatif'}
              </button>
              <button
                type="button"
                onClick={resetAll}
                disabled={grandTotal === 0 && !destinationAddress}
                className="w-full py-2 px-4 rounded-xl border border-z-border bg-white/[0.03] hover:bg-white/[0.07] text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <RotateCcw size={13} />
                Réinitialiser
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

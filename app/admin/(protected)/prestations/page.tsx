'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  Settings,
  X,
  Send,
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
  halfHourRate: number;
  halfDayRate: number;
  fullDayRate: number;
}

interface ServiceQuantities {
  fullDays: number;
  halfDays: number;
  extraHours: number;
  halfHours: number;
}

type ServiceId = ServiceRate['id'];
type QuantityField = keyof ServiceQuantities;
type TripType = 'one_way' | 'round_trip';
type FuelType = 'essence' | 'diesel' | 'electrique';

const ORIGIN_STORAGE_KEY = 'zenith_origin_address';
const VEHICLE_SETTINGS_STORAGE_KEY = 'zenith_vehicle_settings_v1';
const PRESTATIONS_TO_COMPTA_DRAFT_KEY = 'zenith_prestations_to_comptabilite_draft';

const SERVICE_TO_COMPTA_CATEGORY: Record<ServiceId, string> = {
  video_tournage: 'Cadrage / Captation',
  montage_video: 'Montage Vidéo',
  photographie: 'Photographie',
  retouches_photo: 'Photographie',
};

interface VehicleSettings {
  vehicleName: string;
  fuelType: FuelType;
  consumptionPer100: number;
  wearPerKm: number;
  manualFuelPrice: number | null;
}

const DEFAULT_VEHICLE_SETTINGS: VehicleSettings = {
  vehicleName: '',
  fuelType: 'essence',
  consumptionPer100: 6.0,
  wearPerKm: 0.1,
  manualFuelPrice: null,
};

const DEFAULT_FUEL_PRICES: DailyFuelPrices = {
  essencePerLiter: 1.78,
  dieselPerLiter: 1.69,
  electricPerKwh: 0.25,
  source: 'fallback',
  updatedDate: '',
};

function getEffectiveFuelUnitPrice(
  settings: VehicleSettings,
  prices: DailyFuelPrices
): number {
  if (settings.manualFuelPrice !== null && settings.manualFuelPrice >= 0) {
    return settings.manualFuelPrice;
  }
  if (settings.fuelType === 'essence') return prices.essencePerLiter;
  if (settings.fuelType === 'diesel') return prices.dieselPerLiter;
  return prices.electricPerKwh;
}

function computePerKmRate(
  settings: VehicleSettings,
  prices: DailyFuelPrices
): number {
  const unitPrice = getEffectiveFuelUnitPrice(settings, prices);
  const fuelPerKm = (settings.consumptionPer100 / 100) * unitPrice;
  return Math.round((fuelPerKm + settings.wearPerKm) * 1000) / 1000;
}

const SERVICE_RATES: ServiceRate[] = [
  {
    id: 'video_tournage',
    title: 'Vidéo – Tournage / Prise de vue',
    shortDesc: 'Captation sur site, cadrage & son',
    icon: Video,
    accentClass: 'text-z-blue bg-z-blue/15 border-z-blue/30',
    hourlyRate: 60,
    halfHourRate: 35,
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
    halfHourRate: 30,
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
    halfHourRate: 25,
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
    halfHourRate: 20,
    halfDayRate: 80,
    fullDayRate: 140,
  },
];

const INITIAL_QUANTITIES: Record<ServiceId, ServiceQuantities> = {
  video_tournage: { fullDays: 0, halfDays: 0, extraHours: 0, halfHours: 0 },
  montage_video: { fullDays: 0, halfDays: 0, extraHours: 0, halfHours: 0 },
  photographie: { fullDays: 0, halfDays: 0, extraHours: 0, halfHours: 0 },
  retouches_photo: { fullDays: 0, halfDays: 0, extraHours: 0, halfHours: 0 },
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
  return Math.min(Math.round(parsed * 1000) / 1000, max);
}

interface DecimalInputProps {
  value: number;
  max?: number;
  integerOnly?: boolean;
  onChangeValue: (next: number) => void;
  className?: string;
  ariaLabel?: string;
}

function DecimalInput({
  value,
  max = 9999,
  integerOnly = false,
  onChangeValue,
  className = '',
  ariaLabel,
}: DecimalInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const displayValue = focused ? draft : String(value).replace('.', ',');

  return (
    <input
      type="text"
      inputMode={integerOnly ? 'numeric' : 'decimal'}
      aria-label={ariaLabel}
      value={displayValue}
      onFocus={(e) => {
        setFocused(true);
        setDraft(value === 0 ? '' : String(value).replace('.', ','));
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => {
        const cleaned = integerOnly
          ? e.target.value.replace(/\D/g, '')
          : e.target.value.replace(/[^0-9.,]/g, '');
        setDraft(cleaned);
        if (cleaned === '') {
          onChangeValue(0);
          return;
        }
        const parsed = integerOnly
          ? Number.parseInt(cleaned, 10)
          : Number.parseFloat(cleaned.replace(',', '.'));
        if (!Number.isNaN(parsed) && parsed >= 0) {
          onChangeValue(Math.min(parsed, max));
        }
      }}
      onBlur={() => {
        setFocused(false);
        if (draft.trim() === '') {
          onChangeValue(0);
        } else {
          onChangeValue(
            integerOnly
              ? Math.min(clampNonNegativeInt(draft), max)
              : clampNonNegativeFloat(draft, max)
          );
        }
      }}
      className={className}
    />
  );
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

        <DecimalInput
          value={value}
          max={999}
          integerOnly
          ariaLabel={label}
          onChangeValue={onChange}
          className="w-10 bg-transparent text-center font-mono text-xs sm:text-sm font-bold text-white focus:outline-none"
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
  const router = useRouter();
  const [quantities, setQuantities] =
    useState<Record<ServiceId, ServiceQuantities>>(INITIAL_QUANTITIES);

  // Frais de déplacement
  const [originAddress, setOriginAddress] = useState('Châlons-en-Champagne');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [distanceKm, setDistanceKm] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [routeCoords, setRouteCoords] = useState<{
    origin: { lat: number; lon: number };
    dest: { lat: number; lon: number };
  } | null>(null);
  const [tripType, setTripType] = useState<TripType>('round_trip');
  const [tollsEuros, setTollsEuros] = useState(0);
  const [vehicleSettings, setVehicleSettings] = useState<VehicleSettings>(DEFAULT_VEHICLE_SETTINGS);
  const [fuelPrices, setFuelPrices] = useState<DailyFuelPrices>(DEFAULT_FUEL_PRICES);
  const [ratePerKm, setRatePerKm] = useState<number>(() =>
    computePerKmRate(DEFAULT_VEHICLE_SETTINGS, DEFAULT_FUEL_PRICES)
  );
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState(0);
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [isCalculatingDistance, setIsCalculatingDistance] = useState(false);

  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      const savedOrigin = window.localStorage.getItem(ORIGIN_STORAGE_KEY);
      if (savedOrigin) setOriginAddress(savedOrigin);

      let initialSettings = DEFAULT_VEHICLE_SETTINGS;
      try {
        const raw = window.localStorage.getItem(VEHICLE_SETTINGS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<VehicleSettings>;
          initialSettings = {
            vehicleName: typeof parsed.vehicleName === 'string' ? parsed.vehicleName : '',
            fuelType:
              parsed.fuelType === 'essence' ||
              parsed.fuelType === 'diesel' ||
              parsed.fuelType === 'electrique'
                ? parsed.fuelType
                : 'essence',
            consumptionPer100:
              typeof parsed.consumptionPer100 === 'number' && parsed.consumptionPer100 >= 0
                ? parsed.consumptionPer100
                : 6.0,
            wearPerKm:
              typeof parsed.wearPerKm === 'number' && parsed.wearPerKm >= 0
                ? parsed.wearPerKm
                : 0.1,
            manualFuelPrice:
              typeof parsed.manualFuelPrice === 'number' && parsed.manualFuelPrice >= 0
                ? parsed.manualFuelPrice
                : null,
          };
          setVehicleSettings(initialSettings);
        }
      } catch {
        // Ignore corrupted localStorage
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      const prices = await getDailyFranceFuelPrices(session?.access_token);
      if (!active) return;

      setFuelPrices(prices);
      setRatePerKm(computePerKmRate(initialSettings, prices));
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleOriginChange = (val: string) => {
    setOriginAddress(val);
    window.localStorage.setItem(ORIGIN_STORAGE_KEY, val);
  };

  const updateVehicleSettings = (patch: Partial<VehicleSettings>) => {
    setVehicleSettings((prev) => {
      const next: VehicleSettings = { ...prev, ...patch };
      window.localStorage.setItem(VEHICLE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
      setRatePerKm(computePerKmRate(next, fuelPrices));
      return next;
    });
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
      if (res.originCoords && res.destinationCoords) {
        setRouteCoords({ origin: res.originCoords, dest: res.destinationCoords });
      }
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
    setRouteCoords(null);
    setTollsEuros(0);
    setDiscountValue(0);
    setCopied(false);
    setToast({ text: 'Tous les compteurs ont été remis à zéro.', type: 'success' });
  };

  const breakdown = useMemo(() => {
    return SERVICE_RATES.map((service) => {
      const q = quantities[service.id];
      const fullDayTotal = q.fullDays * service.fullDayRate;
      const halfDayTotal = q.halfDays * service.halfDayRate;
      const hourlyTotal = q.extraHours * service.hourlyRate;
      const halfHourTotal = q.halfHours * service.halfHourRate;
      const subtotal = fullDayTotal + halfDayTotal + hourlyTotal + halfHourTotal;
      const estimatedHours =
        q.fullDays * 8 + q.halfDays * 4 + q.extraHours + q.halfHours * 0.5;

      return {
        service,
        quantities: q,
        fullDayTotal,
        halfDayTotal,
        hourlyTotal,
        halfHourTotal,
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

  const travelDistanceCost = useMemo(() => {
    return Math.round(effectiveTravelKm * ratePerKm * 100) / 100;
  }, [effectiveTravelKm, ratePerKm]);

  const travelCost = useMemo(() => {
    return Math.round((travelDistanceCost + tollsEuros) * 100) / 100;
  }, [travelDistanceCost, tollsEuros]);

  const rawTotal = useMemo(
    () => Math.round((servicesTotal + travelCost) * 100) / 100,
    [servicesTotal, travelCost]
  );

  const discountAmount = useMemo(() => {
    if (discountValue <= 0 || rawTotal <= 0) return 0;
    if (discountType === 'percent') {
      const pct = Math.min(discountValue, 100);
      return Math.round(rawTotal * (pct / 100) * 100) / 100;
    }
    return Math.min(rawTotal, Math.round(discountValue * 100) / 100);
  }, [discountType, discountValue, rawTotal]);

  const grandTotal = useMemo(
    () => Math.max(0, Math.round((rawTotal - discountAmount) * 100) / 100),
    [rawTotal, discountAmount]
  );

  const handleSendToComptabilite = () => {
    if (selectedItems.length === 0 && travelCost <= 0) {
      setToast({
        text: 'Renseignez au moins une prestation ou un déplacement avant d’envoyer en comptabilité.',
        type: 'error',
      });
      return;
    }

    const categoriesSet = new Set<string>();
    const noteParts: string[] = [];

    for (const item of selectedItems) {
      categoriesSet.add(SERVICE_TO_COMPTA_CATEGORY[item.service.id]);
      const details: string[] = [];
      if (item.quantities.fullDays > 0) details.push(`${item.quantities.fullDays} j.`);
      if (item.quantities.halfDays > 0) details.push(`${item.quantities.halfDays} ½ j.`);
      if (item.quantities.extraHours > 0) details.push(`${item.quantities.extraHours} h`);
      if (item.quantities.halfHours > 0) details.push(`${item.quantities.halfHours} ½ h`);
      noteParts.push(`${item.service.title} (${details.join(' + ')} = ${formatEuro(item.subtotal)})`);
    }

    if (travelCost > 0) {
      const tripLabel = tripType === 'round_trip' ? 'A/R' : 'Aller';
      const from = originAddress.trim() || 'Départ local';
      const to = destinationAddress.trim() || 'Destination';
      const tollsNote = tollsEuros > 0 ? ` + ${formatEuro(tollsEuros)} péages` : '';
      noteParts.push(
        `Déplacement de ${from} à ${to} (${tripLabel} · ${effectiveTravelKm} km${tollsNote} = ${formatEuro(travelCost)})`
      );
    }

    if (discountAmount > 0) {
      const discLabel =
        discountType === 'percent' ? `-${discountValue}%` : `-${formatEuro(discountAmount)}`;
      noteParts.push(`Remise commerciale : ${discLabel} (-${formatEuro(discountAmount)})`);
    }

    const draft = {
      budgetEuros: grandTotal,
      categories: Array.from(categoriesSet),
      notes: noteParts.join(' | '),
    };

    window.sessionStorage.setItem(PRESTATIONS_TO_COMPTA_DRAFT_KEY, JSON.stringify(draft));
    router.push('/admin/activite');
  };

  const wazeUrl = routeCoords
    ? `https://www.waze.com/fr/live-map/directions?from=ll.${routeCoords.origin.lat}%2C${routeCoords.origin.lon}&to=ll.${routeCoords.dest.lat}%2C${routeCoords.dest.lon}&navigate=yes`
    : 'https://www.waze.com/fr/live-map';

  const googleMapsUrl =
    originAddress.trim() && destinationAddress.trim()
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
          originAddress.trim()
        )}&destination=${encodeURIComponent(destinationAddress.trim())}`
      : destinationAddress.trim()
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            destinationAddress.trim()
          )}`
        : 'https://www.google.com/maps';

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
      if (item.quantities.halfHours > 0) {
        parts.push(
          `${item.quantities.halfHours} demi-heure${item.quantities.halfHours > 1 ? 's' : ''} (${formatEuro(item.halfHourTotal)})`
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
        `  Détail : ${tripLabel} · ${effectiveTravelKm} km × ${formatEuro(ratePerKm)}/km${
          tollsEuros > 0 ? ` + ${formatEuro(tollsEuros)} péages` : ''
        }`
      );
    }

    if (discountAmount > 0) {
      lines.push('');
      lines.push(`Sous-total brut : ${formatEuro(rawTotal)}`);
      lines.push(
        `Remise commerciale (${
          discountType === 'percent' ? `${discountValue}%` : formatEuro(discountAmount)
        }) : -${formatEuro(discountAmount)}`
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

                    <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                        label="Heures (1 h)"
                        rateLabel={`${formatEuro(service.hourlyRate)} / h`}
                        value={q.extraHours}
                        onChange={(val) => updateQuantity(service.id, 'extraHours', val)}
                      />

                      <QuantityStepper
                        label="Demi-heures (30m)"
                        rateLabel={`${formatEuro(service.halfHourRate)} / ½ h`}
                        value={q.halfHours}
                        onChange={(val) => updateQuantity(service.id, 'halfHours', val)}
                      />
                    </div>

                    <div className="lg:col-span-1 flex items-center justify-between lg:justify-end pt-1.5 lg:pt-0 border-t lg:border-t-0 border-z-border/60">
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
                    Conso réglée :{' '}
                    <span className="text-white/90 font-medium">
                      {vehicleSettings.consumptionPer100} {vehicleSettings.fuelType === 'electrique' ? 'kWh' : 'L'}/100 km
                    </span>{' '}
                    ·{' '}
                    <span className="text-z-blue font-medium">
                      {vehicleSettings.fuelType === 'essence'
                        ? 'Essence'
                        : vehicleSettings.fuelType === 'diesel'
                          ? 'Diesel'
                          : 'Électrique'}
                    </span>{' '}
                    (
                    {getEffectiveFuelUnitPrice(vehicleSettings, fuelPrices)
                      .toFixed(2)
                      .replace('.', ',')}{' '}
                    {vehicleSettings.fuelType === 'electrique' ? '€/kWh' : '€/L'}
                    {vehicleSettings.manualFuelPrice !== null
                      ? ' manuel'
                      : fuelPrices.source === 'gouv'
                        ? ' moy. FR'
                        : ' réf.'}
                    )
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowVehicleModal(true)}
                  title="Régler carburant, consommation moyenne et prix à la pompe"
                  aria-label="Paramètres carburant et consommation"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-z-blue/50 text-[11px] font-medium text-z-muted hover:text-white cursor-pointer transition-colors"
                >
                  <Settings size={13} className="text-z-blue" />
                  Carburant &amp; Conso
                </button>

                <a
                  href={wazeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-cyan-400/50 text-[11px] font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
                  title="Ouvrir la carte web Waze Live Map"
                >
                  <ExternalLink size={12} />
                  Waze
                </a>

                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-emerald-400/50 text-[11px] font-medium text-emerald-300 hover:text-emerald-200 transition-colors"
                  title="Voir l'itinéraire et les péages sur Google Maps"
                >
                  <ExternalLink size={12} />
                  Maps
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

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1 items-end">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center justify-between">
                  <span>Distance aller (km)</span>
                  {durationMinutes !== null && (
                    <span className="font-mono text-z-blue normal-case">~{durationMinutes} min</span>
                  )}
                </label>
                <DecimalInput
                  value={distanceKm}
                  max={9999}
                  ariaLabel="Distance aller en kilomètres"
                  onChangeValue={setDistanceKm}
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
                <DecimalInput
                  value={ratePerKm}
                  max={50}
                  ariaLabel="Tarif au kilomètre en euros"
                  onChangeValue={handleRatePerKmChange}
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                  Péages / frais (€)
                </label>
                <DecimalInput
                  value={tollsEuros}
                  max={5000}
                  ariaLabel="Péages et frais annexes en euros"
                  onChangeValue={setTollsEuros}
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="col-span-2 sm:col-span-1 flex flex-col justify-end items-end pb-1">
                <span className="text-[10px] font-mono text-z-muted">
                  {effectiveTravelKm} km{tollsEuros > 0 ? ` + ${formatEuro(tollsEuros)}` : ''}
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
              {discountAmount > 0 && (
                <p className="text-[11px] font-mono text-emerald-400 mt-1">
                  Brut {formatEuro(rawTotal)} − Remise {formatEuro(discountAmount)}
                </p>
              )}
            </div>

            {/* Remise commerciale */}
            <div className="flex items-center justify-between gap-2 bg-z-bg/80 border border-z-border rounded-xl px-3 py-2">
              <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted">
                Remise
              </span>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex bg-z-card border border-z-border rounded-md p-0.5">
                  <button
                    type="button"
                    onClick={() => setDiscountType('percent')}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                      discountType === 'percent'
                        ? 'bg-z-blue text-white'
                        : 'text-z-muted hover:text-white'
                    }`}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountType('fixed')}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                      discountType === 'fixed'
                        ? 'bg-z-blue text-white'
                        : 'text-z-muted hover:text-white'
                    }`}
                  >
                    €
                  </button>
                </div>
                <DecimalInput
                  value={discountValue}
                  max={discountType === 'percent' ? 100 : 99999}
                  ariaLabel="Montant de la remise"
                  onChangeValue={setDiscountValue}
                  className="w-16 bg-z-card border border-z-border rounded-md px-2 py-1 text-right text-xs font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                />
              </div>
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
                          item.quantities.halfHours > 0
                            ? `${item.quantities.halfHours} ½ h (${formatEuro(item.halfHourTotal)})`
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
                        {tollsEuros > 0 ? ` + ${formatEuro(tollsEuros)} péages` : ''}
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
                onClick={handleSendToComptabilite}
                className="w-full py-2.5 px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-bold uppercase tracking-widest text-emerald-300 hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Send size={13} />
                Envoyer en comptabilité
              </button>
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

      {/* MODALE PARAMÈTRES VÉHICULE & CARBURANT */}
      {showVehicleModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-10 sm:pt-16 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Paramètres véhicule et carburant"
        >
          <div className="w-full max-w-lg rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <Settings size={15} className="text-z-blue" />
                <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white">
                  Paramètres véhicule &amp; carburant
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                aria-label="Fermer les paramètres"
                className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                  Carburant / Motorisation
                </label>
                <div
                  className="grid grid-cols-3 gap-2 bg-z-bg border border-z-border rounded-xl p-1"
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
                    const active = vehicleSettings.fuelType === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateVehicleSettings({ fuelType: opt.id })}
                        className={`py-2 px-3 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? opt.id === 'electrique'
                              ? 'bg-emerald-500 text-[#090D16] shadow'
                              : 'bg-z-blue text-white shadow'
                            : 'text-z-muted hover:text-white'
                        }`}
                      >
                        <Icon size={13} />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                    Consommation réelle ({vehicleSettings.fuelType === 'electrique' ? 'kWh' : 'L'}/100 km)
                  </label>
                  <DecimalInput
                    value={vehicleSettings.consumptionPer100}
                    max={50}
                    ariaLabel="Consommation réelle aux 100 kilomètres"
                    onChangeValue={(val) => updateVehicleSettings({ consumptionPer100: val })}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                  <p className="text-[10px] text-z-muted/75">
                    Moyenne affichée au compteur (ex : 5 L/100).
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                    Usure / entretien (€/km)
                  </label>
                  <DecimalInput
                    value={vehicleSettings.wearPerKm}
                    max={5}
                    ariaLabel="Usure et entretien en euros par kilomètre"
                    onChangeValue={(val) => updateVehicleSettings({ wearPerKm: val })}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                  <p className="text-[10px] text-z-muted/75">
                    Mettre 0 pour ne compter que le carburant pur.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-z-bg border border-z-border space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted">
                    Prix à la pompe ({vehicleSettings.fuelType === 'electrique' ? '€/kWh' : '€/L'})
                  </span>
                  <span className="text-[10px] font-mono text-z-blue">
                    {fuelPrices.source === 'gouv'
                      ? `API data.economie.gouv.fr (${fuelPrices.updatedDate})`
                      : 'Tarif de référence'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateVehicleSettings({ manualFuelPrice: null })}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      vehicleSettings.manualFuelPrice === null
                        ? 'bg-z-blue/15 border-z-blue text-white'
                        : 'bg-z-card border-z-border text-z-muted hover:text-white'
                    }`}
                  >
                    Auto ·{' '}
                    {(vehicleSettings.fuelType === 'essence'
                      ? fuelPrices.essencePerLiter
                      : vehicleSettings.fuelType === 'diesel'
                        ? fuelPrices.dieselPerLiter
                        : fuelPrices.electricPerKwh
                    )
                      .toFixed(2)
                      .replace('.', ',')}{' '}
                    €
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateVehicleSettings({
                        manualFuelPrice: getEffectiveFuelUnitPrice(vehicleSettings, fuelPrices),
                      })
                    }
                    className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      vehicleSettings.manualFuelPrice !== null
                        ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                        : 'bg-z-card border-z-border text-z-muted hover:text-white'
                    }`}
                  >
                    Prix manuel
                  </button>
                </div>

                {vehicleSettings.manualFuelPrice !== null && (
                  <DecimalInput
                    value={vehicleSettings.manualFuelPrice}
                    max={10}
                    ariaLabel="Prix manuel du carburant"
                    onChangeValue={(val) => updateVehicleSettings({ manualFuelPrice: val })}
                    className="w-full bg-z-card border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                )}
              </div>

              <div className="p-3 rounded-xl bg-z-blue/10 border border-z-blue/30 flex items-center justify-between gap-2">
                <div className="text-xs text-z-muted">
                  <span className="font-mono">
                    ({vehicleSettings.consumptionPer100} / 100) ×{' '}
                    {getEffectiveFuelUnitPrice(vehicleSettings, fuelPrices).toFixed(2)} € +{' '}
                    {vehicleSettings.wearPerKm.toFixed(2)} €
                  </span>
                </div>
                <span className="font-display font-bold text-base text-white tabular-nums shrink-0">
                  {ratePerKm.toFixed(3).replace('.', ',')} €/km
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end">
              <button
                type="button"
                onClick={() => setShowVehicleModal(false)}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

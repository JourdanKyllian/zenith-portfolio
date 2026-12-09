'use client';

import { useMemo, useState } from 'react';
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
  type LucideIcon,
} from 'lucide-react';
import Toast from '@/components/ui/Toast';

interface ServiceRate {
  id: 'video_tournage' | 'montage_video' | 'photographie' | 'retouches_photo';
  title: string;
  subtitle: string;
  icon: LucideIcon;
  accentClass: string;
  hourlyRate: number;
  halfDayRate: number;
  fullDayRate: number | null;
}

interface ServiceQuantities {
  fullDays: number;
  halfDays: number;
  extraHours: number;
}

type ServiceId = ServiceRate['id'];
type QuantityField = keyof ServiceQuantities;

const SERVICE_RATES: ServiceRate[] = [
  {
    id: 'video_tournage',
    title: 'Vidéo – Tournage / Prise de vue',
    subtitle: 'Captation sur site, cadrage & prise de son',
    icon: Video,
    accentClass: 'text-z-blue bg-z-blue/15 border-z-blue/30',
    hourlyRate: 60,
    halfDayRate: 190,
    fullDayRate: 320,
  },
  {
    id: 'montage_video',
    title: 'Montage vidéo',
    subtitle: 'Dérushage, montage, étalonnage & mixage',
    icon: Film,
    accentClass: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30',
    hourlyRate: 50,
    halfDayRate: 170,
    fullDayRate: 300,
  },
  {
    id: 'photographie',
    title: 'Photographie',
    subtitle: 'Shooting événementiel, portrait ou produit',
    icon: Camera,
    accentClass: 'text-amber-400 bg-amber-500/15 border-amber-500/30',
    hourlyRate: 40,
    halfDayRate: 120,
    fullDayRate: 210,
  },
  {
    id: 'retouches_photo',
    title: 'Retouches photographiques',
    subtitle: 'Tri, colorimétrie & retouches avancées',
    icon: Sparkles,
    accentClass: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30',
    hourlyRate: 30,
    halfDayRate: 80,
    fullDayRate: null,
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

interface QuantityStepperProps {
  label: string;
  rateLabel: string;
  value: number;
  disabled?: boolean;
  onChange: (nextValue: number) => void;
}

function QuantityStepper({
  label,
  rateLabel,
  value,
  disabled = false,
  onChange,
}: QuantityStepperProps) {
  if (disabled) {
    return (
      <div className="h-[58px] rounded-xl border border-dashed border-z-border/60 bg-z-bg/30 flex flex-col items-center justify-center text-center px-2">
        <span className="text-xs font-mono text-z-muted/50">—</span>
        <span className="text-[10px] text-z-muted/40">Non applicable</span>
      </div>
    );
  }

  const isActive = value > 0;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] px-0.5 lg:hidden">
        <span className="uppercase font-bold tracking-wider text-z-muted">{label}</span>
        <span className="font-mono text-z-muted/80">{rateLabel}</span>
      </div>
      <div
        className={`flex items-center justify-between rounded-xl border px-1.5 py-1 transition-colors ${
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
          className="w-8 h-8 rounded-lg flex items-center justify-center text-z-muted hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
        >
          <Minus size={13} />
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
          className="w-12 bg-transparent text-center font-mono text-sm font-bold text-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
        />

        <button
          type="button"
          onClick={() => onChange(Math.min(999, value + 1))}
          aria-label={`Augmenter ${label}`}
          className="w-8 h-8 rounded-lg flex items-center justify-center text-z-muted hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
        >
          <Plus size={13} />
        </button>
      </div>
      <p className="hidden lg:block text-center text-[10px] font-mono text-z-muted/75">
        {rateLabel}
      </p>
    </div>
  );
}

/**
 * Calculatrice interne de tarification des prestations audiovisuelles.
 * Strictement privée (protégée par le layout administrateur).
 */
export default function AdminPrestationsCalculatorPage() {
  const [quantities, setQuantities] =
    useState<Record<ServiceId, ServiceQuantities>>(INITIAL_QUANTITIES);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const updateQuantity = (serviceId: ServiceId, field: QuantityField, value: number) => {
    setQuantities((prev) => ({
      ...prev,
      [serviceId]: {
        ...prev[serviceId],
        [field]: value,
      },
    }));
  };

  const resetAll = () => {
    setQuantities(INITIAL_QUANTITIES);
    setCopied(false);
    setToast({ text: 'Tous les compteurs ont été remis à zéro.', type: 'success' });
  };

  const breakdown = useMemo(() => {
    return SERVICE_RATES.map((service) => {
      const q = quantities[service.id];
      const fullDayTotal = service.fullDayRate !== null ? q.fullDays * service.fullDayRate : 0;
      const halfDayTotal = q.halfDays * service.halfDayRate;
      const hourlyTotal = q.extraHours * service.hourlyRate;
      const subtotal = fullDayTotal + halfDayTotal + hourlyTotal;
      const estimatedHours =
        (service.fullDayRate !== null ? q.fullDays * 8 : 0) + q.halfDays * 4 + q.extraHours;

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

  const grandTotal = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.subtotal, 0),
    [breakdown]
  );

  const totalEstimatedHours = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.estimatedHours, 0),
    [breakdown]
  );

  const handleCopySummary = async () => {
    if (selectedItems.length === 0) {
      setToast({
        text: 'Renseignez au moins une durée avant de copier le récapitulatif.',
        type: 'error',
      });
      return;
    }

    const lines: string[] = ['RÉCAPITULATIF PRESTATIONS — ZENITH PRODUCTION', ''];

    for (const item of selectedItems) {
      const parts: string[] = [];
      if (item.quantities.fullDays > 0 && item.service.fullDayRate !== null) {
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
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-6">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Outil Interne · Grille Tarifaire
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Calculator className="text-z-blue" size={26} />
            Prestations
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Calculatrice instantanée de devis selon le temps de travail prévu (accès administrateur uniquement).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <button
            type="button"
            onClick={resetAll}
            disabled={grandTotal === 0}
            className="px-3.5 py-2 rounded-lg border border-z-border bg-z-card text-xs font-bold uppercase tracking-wider text-z-muted hover:text-white hover:border-white/25 inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-colors"
          >
            <RotateCcw size={14} />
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

      {/* GRILLE TARIFAIRE INTERACTIVE */}
      <section className="bg-z-card border border-z-border rounded-2xl overflow-hidden shadow-2xl">
        {/* En-tête tableau sur Desktop */}
        <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-5 py-3.5 bg-white/[0.04] border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted font-bold">
          <div className="col-span-4">Prestation &amp; Tarifs</div>
          <div className="col-span-2 text-center">Journées (8 h)</div>
          <div className="col-span-2 text-center">Demi-journées (4 h)</div>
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
                className={`p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:items-center transition-colors ${
                  hasAmount ? 'bg-z-blue/[0.03]' : 'hover:bg-white/[0.015]'
                }`}
              >
                {/* Colonne Prestation + Rappel grille tarifaire */}
                <div className="lg:col-span-4 flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${service.accentClass}`}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="font-bold text-sm sm:text-base text-white leading-snug">
                      {service.title}
                    </h2>
                    <p className="text-xs text-z-muted">{service.subtitle}</p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-mono text-z-muted/90">
                      <span className="px-1.5 py-0.5 rounded bg-z-bg border border-z-border">
                        {formatEuro(service.hourlyRate)}/h
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-z-bg border border-z-border">
                        ½ j. : {formatEuro(service.halfDayRate)}
                      </span>
                      {service.fullDayRate !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-z-bg border border-z-border">
                          Journée : {formatEuro(service.fullDayRate)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Champs interactifs */}
                <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <QuantityStepper
                    label="Journées (8 h)"
                    rateLabel={
                      service.fullDayRate !== null
                        ? `${formatEuro(service.fullDayRate)} / j.`
                        : '—'
                    }
                    value={q.fullDays}
                    disabled={service.fullDayRate === null}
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

                {/* Sous-total de la ligne */}
                <div className="lg:col-span-2 flex items-center justify-between lg:justify-end pt-2 lg:pt-0 border-t lg:border-t-0 border-z-border/60">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-z-muted lg:hidden">
                    Sous-total
                  </span>
                  <span
                    className={`font-display font-bold text-lg sm:text-xl tabular-nums ${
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

      {/* RÉCAPITULATIF & TOTAL GÉNÉRAL */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Détail des prestations sélectionnées */}
        <div className="lg:col-span-8 bg-z-card border border-z-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-z-border pb-3">
            <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
              <Receipt size={15} className="text-z-blue" />
              Récapitulatif détaillé
            </h2>
            {totalEstimatedHours > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-z-muted">
                <Clock size={12} className="text-z-blue" />
                Volume estimé : {totalEstimatedHours} h
              </span>
            )}
          </div>

          {selectedItems.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <p className="text-sm text-z-muted">
                Aucune prestation sélectionnée pour le moment.
              </p>
              <p className="text-xs text-z-muted/70">
                Renseignez un nombre de journées, demi-journées ou heures supplémentaires ci-dessus pour obtenir le détail.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-z-border/70">
              {selectedItems.map((item) => {
                const Icon = item.service.icon;
                return (
                  <div
                    key={item.service.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${item.service.accentClass}`}
                      >
                        <Icon size={14} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-white">
                          {item.service.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-z-muted mt-0.5">
                          {item.quantities.fullDays > 0 && item.service.fullDayRate !== null && (
                            <span>
                              {item.quantities.fullDays} journée
                              {item.quantities.fullDays > 1 ? 's' : ''} ({formatEuro(item.fullDayTotal)})
                            </span>
                          )}
                          {item.quantities.halfDays > 0 && (
                            <span>
                              {item.quantities.halfDays} demi-journée
                              {item.quantities.halfDays > 1 ? 's' : ''} ({formatEuro(item.halfDayTotal)})
                            </span>
                          )}
                          {item.quantities.extraHours > 0 && (
                            <span>
                              {item.quantities.extraHours} h supp. ({formatEuro(item.hourlyTotal)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span className="font-mono font-bold text-sm sm:text-base text-white tabular-nums self-end sm:self-center shrink-0">
                      {formatEuro(item.subtotal)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Encart Total Général mis en évidence */}
        <div className="lg:col-span-4 rounded-2xl p-[1.5px] bg-gradient-to-br from-z-blue/70 via-cyan-400/35 to-z-blue/20 shadow-2xl">
          <div className="h-full rounded-[14px] bg-[#0B101B] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-1.5">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue">
                Estimation Globale
              </span>
              <p className="text-xs text-z-muted">
                Total calculé automatiquement à partir de la grille tarifaire Zenith Production.
              </p>
            </div>

            <div className="py-3 border-y border-white/10">
              <p className="text-[11px] uppercase font-bold tracking-widest text-z-muted">
                Total Général
              </p>
              <p className="font-display font-bold text-4xl sm:text-5xl text-white tabular-nums tracking-tight mt-1">
                {formatEuro(grandTotal)}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2">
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
                disabled={grandTotal === 0}
                className="w-full py-2.5 px-4 rounded-xl border border-z-border bg-white/[0.03] hover:bg-white/[0.07] text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <RotateCcw size={14} />
                Réinitialiser
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

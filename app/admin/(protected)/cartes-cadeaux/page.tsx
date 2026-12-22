'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Gift,
  Plus,
  Search,
  Layers,
  CheckCircle2,
  Clock,
  Ban,
  Edit3,
  Trash2,
  Loader2,
  X,
  UserCheck,
  Sparkles,
  Download,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import {
  generateGiftCardBatch,
  upsertAdminGiftCard,
  markGiftCardAsUsed,
  deleteAdminGiftCard,
  type GiftCard,
  type GiftCardStatus,
} from '@/app/actions/giftCards';
import type { PaymentMethod } from '@/app/actions/activite';

const GIFT_CARD_COLUMNS =
  'id, code, status, amount_cents, payment_method, buyer_name, recipient_name, notes, sold_at, used_at, used_for, created_at, updated_at';

const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'especes', label: 'Espèces' },
  { id: 'cheque', label: 'Chèque' },
  { id: 'virement', label: 'Virement' },
];

const STATUS_META: Record<
  GiftCardStatus,
  { label: string; badgeClass: string }
> = {
  stock: {
    label: 'En stock',
    badgeClass: 'bg-white/5 border-white/15 text-z-muted',
  },
  active: {
    label: 'Active',
    badgeClass: 'bg-z-blue/15 border-z-blue/40 text-z-blue',
  },
  used: {
    label: 'Utilisée',
    badgeClass: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  },
  cancelled: {
    label: 'Annulée',
    badgeClass: 'bg-red-500/15 border-red-500/40 text-red-400',
  },
};

function formatEuros(cents: number): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100);
}

function formatDateFr(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/**
 * Page d'administration des cartes cadeaux (stock physique numéroté #0001...,
 * attribution acheteur/bénéficiaire, suivi de valeur et utilisation unique).
 */
export default function AdminGiftCardsPage() {
  const [cards, setCards] = useState<GiftCard[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFiltering, setIsFiltering] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | GiftCardStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [allStatRows, setAllStatRows] = useState<
    { status: GiftCardStatus; amount_cents: number; code: string }[]
  >([]);

  // Modale création / édition
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<GiftCardStatus>('active');
  const [amountEuros, setAmountEuros] = useState('50');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [buyerName, setBuyerName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [notes, setNotes] = useState('');
  const [usedFor, setUsedFor] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Modale génération de lot
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchQuantity, setBatchQuantity] = useState('50');
  const [batchPrefix, setBatchPrefix] = useState('#');
  const [batchAmount, setBatchAmount] = useState('0');
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);

  // Modale marquer comme utilisée
  const [useTarget, setUseTarget] = useState<GiftCard | null>(null);
  const [useReason, setUseReason] = useState('');
  const [isMarkingUsed, setIsMarkingUsed] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<GiftCard | null>(null);

  const accessTokenRef = useRef<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const isInitialMountRef = useRef(true);

  const loadCardsPage = useCallback(
    async (
      search: string,
      filter: 'all' | GiftCardStatus,
      offset: number,
      limit: number,
      append: boolean
    ) => {
      const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
      if (!supabase || !userId) return;
      const rawSearch = search.trim().replace(/[,%()]/g, ' ');

      let listQuery = supabase
        .from('gift_cards')
        .select(GIFT_CARD_COLUMNS, { count: 'exact' })
        .eq('user_id', userId);

      if (filter !== 'all') {
        listQuery = listQuery.eq('status', filter);
      }
      if (rawSearch) {
        listQuery = listQuery.or(
          `code.ilike.%${rawSearch}%,buyer_name.ilike.%${rawSearch}%,recipient_name.ilike.%${rawSearch}%,notes.ilike.%${rawSearch}%`
        );
      }

      const [listRes, statsRes] = await Promise.all([
        listQuery.order('id', { ascending: true }).range(offset, offset + limit - 1),
        append
          ? Promise.resolve(null)
          : supabase
              .from('gift_cards')
              .select('status, amount_cents, code')
              .eq('user_id', userId),
      ]);

      if (listRes.error) {
        const isMissing =
          listRes.error.code === '42P01' ||
          listRes.error.message.toLowerCase().includes('gift_cards');
        setMissingTable(isMissing);
        return;
      }

      const rows = (listRes.data as GiftCard[] | null) || [];
      const nextTotal = listRes.count ?? rows.length;
      setCards((prev) => {
        if (!append) return rows;
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...rows.filter((c) => !seen.has(c.id))];
      });
      setTotalCount(nextTotal);
      setHasMore(offset + rows.length < nextTotal);
      setMissingTable(false);

      if (statsRes && !statsRes.error) {
        setAllStatRows(
          (statsRes.data as { status: GiftCardStatus; amount_cents: number; code: string }[] | null) ||
            []
        );
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    if (!supabase || !userId) return;

    Promise.all([
      supabase
        .from('gift_cards')
        .select(GIFT_CARD_COLUMNS, { count: 'exact' })
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(0, 24),
      supabase
        .from('gift_cards')
        .select('status, amount_cents, code')
        .eq('user_id', userId),
    ]).then(([listRes, statsRes]) => {
      if (!active) return;
      if (listRes.error) {
        const isMissing =
          listRes.error.code === '42P01' ||
          listRes.error.message.toLowerCase().includes('gift_cards');
        setMissingTable(isMissing);
        setIsLoading(false);
        return;
      }

      const rows = (listRes.data as GiftCard[] | null) || [];
      const nextTotal = listRes.count ?? rows.length;
      setCards(rows);
      setTotalCount(nextTotal);
      setHasMore(rows.length < nextTotal);
      setAllStatRows(
        (statsRes.data as { status: GiftCardStatus; amount_cents: number; code: string }[] | null) ||
          []
      );
      setMissingTable(false);
      setIsLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) accessTokenRef.current = session?.access_token ?? null;
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setIsFiltering(true);
      void loadCardsPage(searchQuery, statusFilter, 0, 25, false).finally(() => {
        setIsFiltering(false);
      });
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, loadCardsPage]);

  useEffect(() => {
    if (!hasMore || isLoading || isFiltering || isLoadingMore) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsLoadingMore(true);
          void loadCardsPage(searchQuery, statusFilter, cards.length, 25, true).finally(() => {
            setIsLoadingMore(false);
          });
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isLoading, isFiltering, isLoadingMore, searchQuery, statusFilter, cards.length, loadCardsPage]);

  const kpis = useMemo(() => {
    let stockCount = 0;
    let activeCount = 0;
    let activeCents = 0;
    let usedCount = 0;
    let usedCents = 0;

    for (const r of allStatRows) {
      if (r.status === 'stock') stockCount += 1;
      else if (r.status === 'active') {
        activeCount += 1;
        activeCents += r.amount_cents;
      } else if (r.status === 'used') {
        usedCount += 1;
        usedCents += r.amount_cents;
      }
    }

    return { stockCount, activeCount, activeCents, usedCount, usedCents };
  }, [allStatRows]);

  const nextSuggestedCode = useMemo(() => {
    let maxNum = 0;
    for (const r of allStatRows) {
      const m = r.code.match(/(\d+)\s*$/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `#${String(maxNum + 1).padStart(4, '0')}`;
  }, [allStatRows]);

  function openNewCardForm() {
    setEditingId(undefined);
    setCode(nextSuggestedCode);
    setStatus('active');
    setAmountEuros('50');
    setPaymentMethod('');
    setBuyerName('');
    setRecipientName('');
    setNotes('');
    setUsedFor('');
    setShowForm(true);
  }

  function openEditCardForm(c: GiftCard, forceActive = false) {
    setEditingId(c.id);
    setCode(c.code);
    setStatus(forceActive ? 'active' : c.status);
    setAmountEuros(c.amount_cents > 0 ? String(c.amount_cents / 100) : forceActive ? '50' : '0');
    setPaymentMethod(c.payment_method ?? '');
    setBuyerName(c.buyer_name ?? '');
    setRecipientName(c.recipient_name ?? '');
    setNotes(c.notes ?? '');
    setUsedFor(c.used_for ?? '');
    setShowForm(true);
  }

  async function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;

    const res = await upsertAdminGiftCard(
      {
        id: editingId,
        code,
        status,
        amount_euros: Number(amountEuros) || 0,
        payment_method: paymentMethod || null,
        buyer_name: buyerName,
        recipient_name: recipientName,
        notes,
        used_for: usedFor,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success) {
      setShowForm(false);
      setFeedback({
        text: editingId ? `Carte ${code} mise à jour.` : `Carte ${code} créée.`,
        type: 'success',
      });
      await loadCardsPage(searchQuery, statusFilter, 0, Math.max(cards.length, 20), false);
    } else {
      setFeedback({ text: res.error || 'Erreur lors de la sauvegarde.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleGenerateBatch(e: React.FormEvent) {
    e.preventDefault();
    if (isGeneratingBatch) return;
    setIsGeneratingBatch(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;

    const res = await generateGiftCardBatch(
      {
        quantity: Number.parseInt(batchQuantity, 10) || 1,
        prefix: batchPrefix,
        defaultAmountEuros: Number.parseFloat(batchAmount) || 0,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success) {
      setShowBatchModal(false);
      setFeedback({
        text: `${res.createdCount} carte${(res.createdCount ?? 0) > 1 ? 's' : ''} ajoutée${(res.createdCount ?? 0) > 1 ? 's' : ''} au stock.`,
        type: 'success',
      });
      await loadCardsPage(searchQuery, statusFilter, 0, 20, false);
    } else {
      setFeedback({ text: res.error || 'Erreur lors de la génération.', type: 'error' });
    }
    setIsGeneratingBatch(false);
  }

  async function handleConfirmMarkUsed(e: React.FormEvent) {
    e.preventDefault();
    if (!useTarget || isMarkingUsed) return;
    setIsMarkingUsed(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;

    const res = await markGiftCardAsUsed(
      useTarget.id,
      useReason,
      token,
      getActiveActorName()
    );

    if (res.success) {
      setUseTarget(null);
      setUseReason('');
      setFeedback({
        text: `Carte ${useTarget.code} marquée comme utilisée.`,
        type: 'success',
      });
      await loadCardsPage(searchQuery, statusFilter, 0, Math.max(cards.length, 20), false);
    } else {
      setFeedback({ text: res.error || 'Action impossible.', type: 'error' });
    }
    setIsMarkingUsed(false);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await deleteAdminGiftCard(target.id, token, getActiveActorName(), target.code);

    if (res.success) {
      setFeedback({ text: `Carte ${target.code} supprimée.`, type: 'success' });
      await loadCardsPage(searchQuery, statusFilter, 0, Math.max(cards.length, 20), false);
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  function handleExportStockCsv() {
    const rows = cards.map((c) => [
      c.code,
      STATUS_META[c.status].label,
      (c.amount_cents / 100).toFixed(2),
      PAYMENT_METHODS.find((p) => p.id === c.payment_method)?.label ?? '',
      c.buyer_name ?? '',
      c.recipient_name ?? '',
      c.used_for ?? '',
    ]);
    const header = ['Code', 'Statut', 'Valeur (€)', 'Mode de paiement', 'Acheteur', 'Offert à', 'Utilisée pour'];
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenith-cartes-cadeaux-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Activité &amp; Stock
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Gift className="text-z-blue" size={26} />
            Cartes Cadeaux
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Gestion du stock numéroté (#0001…), attributions manuelles et suivi d&apos;utilisation unique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={handleExportStockCsv}
            disabled={cards.length === 0}
            className="px-3 py-2 rounded-lg border border-z-border bg-z-card text-xs font-bold uppercase tracking-wider text-z-muted hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download size={13} />
            CSV
          </button>

          <button
            type="button"
            disabled={missingTable}
            onClick={() => setShowBatchModal(true)}
            className="px-3.5 py-2 rounded-lg border border-z-blue/40 bg-z-blue/15 hover:bg-z-blue/25 text-xs font-bold uppercase tracking-wider text-z-blue hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Layers size={14} />
            Générer un lot
          </button>

          <button
            type="button"
            disabled={missingTable}
            onClick={openNewCardForm}
            className="btn-blue px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus size={15} />
            Nouvelle carte
          </button>
        </div>
      </header>

      {feedback && (
        <Toast
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {missingTable && (
        <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Table gift_cards manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">gift_cards</code> dans Supabase SQL Editor pour activer les cartes cadeaux.
          </p>
        </div>
      )}

      {/* KPIs STOCK & VALEURS */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1">
          <div className="flex items-center justify-between text-z-muted">
            <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
              En stock (vierges)
            </span>
            <Layers size={15} />
          </div>
          {isLoading ? (
            <div className="h-8 w-20 bg-white/10 rounded animate-pulse" />
          ) : (
            <p className="font-display font-bold text-2xl text-white tabular-nums">
              {kpis.stockCount} carte{kpis.stockCount > 1 ? 's' : ''}
            </p>
          )}
          <p className="text-[11px] text-z-muted">Prêtes à être vendues / attribuées</p>
        </div>

        <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1">
          <div className="flex items-center justify-between text-z-blue">
            <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
              Actives (en circulation)
            </span>
            <Clock size={15} />
          </div>
          {isLoading ? (
            <div className="flex items-baseline justify-between gap-2">
              <div className="h-8 w-28 bg-z-blue/15 rounded animate-pulse" />
              <div className="h-4 w-16 bg-white/10 rounded animate-pulse" />
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display font-bold text-2xl text-white tabular-nums">
                {formatEuros(kpis.activeCents)}
              </p>
              <span className="text-xs font-mono text-z-muted">
                {kpis.activeCount} carte{kpis.activeCount > 1 ? 's' : ''}
              </span>
            </div>
          )}
          <p className="text-[11px] text-z-muted">Montant total utilisable par les clients</p>
        </div>

        <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1">
          <div className="flex items-center justify-between text-emerald-400">
            <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
              Utilisées (consommées)
            </span>
            <CheckCircle2 size={15} />
          </div>
          {isLoading ? (
            <div className="flex items-baseline justify-between gap-2">
              <div className="h-8 w-28 bg-emerald-500/15 rounded animate-pulse" />
              <div className="h-4 w-16 bg-white/10 rounded animate-pulse" />
            </div>
          ) : (
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display font-bold text-2xl text-white tabular-nums">
                {formatEuros(kpis.usedCents)}
              </p>
              <span className="text-xs font-mono text-z-muted">
                {kpis.usedCount} carte{kpis.usedCount > 1 ? 's' : ''}
              </span>
            </div>
          )}
          <p className="text-[11px] text-z-muted">Cartes déjà déduites d&apos;une prestation</p>
        </div>
      </section>

      {/* FILTRES & RECHERCHE */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-z-card border border-z-border rounded-lg p-1">
          {(
            [
              { id: 'all', label: 'Toutes' },
              { id: 'stock', label: 'En stock' },
              { id: 'active', label: 'Actives' },
              { id: 'used', label: 'Utilisées' },
              { id: 'cancelled', label: 'Annulées' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                if (statusFilter !== opt.id) {
                  setIsFiltering(true);
                  setStatusFilter(opt.id);
                }
              }}
              className={`px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                statusFilter === opt.id
                  ? 'bg-z-blue text-white shadow'
                  : 'text-z-muted hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="N° #0001, acheteur, offert à..."
              className="w-full bg-z-card border border-z-border rounded-lg py-2 pl-8 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>
          <span className="font-mono text-xs text-z-muted tabular-nums shrink-0">
            {isLoading || isFiltering ? (
              <span className="inline-block h-4 w-12 bg-white/10 rounded animate-pulse align-middle" />
            ) : (
              `${cards.length} / ${totalCount}`
            )}
          </span>
        </div>
      </div>

      {/* TABLEAU DES CARTES CADEAUX */}
      <section className="bg-z-card border border-z-border rounded-xl overflow-hidden shadow-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed min-w-[760px]">
            <thead>
              <tr className="bg-white/5 border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                <th className="p-4 font-bold w-[14%]">N° Carte</th>
                <th className="p-4 font-bold w-[14%]">Statut</th>
                <th className="p-4 font-bold w-[14%]">Valeur</th>
                <th className="p-4 font-bold w-[28%]">Acheteur → Offert à</th>
                <th className="p-4 font-bold w-[16%]">Suivi</th>
                <th className="p-4 font-bold w-[14%] text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-z-border text-xs">
              {isLoading || isFiltering ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="p-4">
                      <div className="h-4 w-14 bg-white/15 rounded" />
                    </td>
                    <td className="p-4">
                      <div className="h-6 w-20 bg-white/10 rounded-md border border-white/10" />
                    </td>
                    <td className="p-4">
                      <div className="space-y-1.5">
                        <div className="h-5 w-16 bg-white/10 rounded" />
                        <div className="h-3 w-14 bg-white/5 rounded" />
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-36 bg-white/15 rounded" />
                        <div className="h-3 w-44 bg-white/10 rounded" />
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="h-3.5 w-24 bg-white/10 rounded" />
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <div className="h-7 w-20 bg-z-blue/15 rounded-lg" />
                        <div className="h-[31px] w-[31px] bg-white/10 rounded-lg" />
                        <div className="h-[31px] w-[31px] bg-red-500/10 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))
              ) : cards.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-z-muted">
                    <Gift size={38} className="mx-auto text-z-muted/30 mb-3" />
                    Aucune carte cadeau pour ce filtre. Cliquez sur « Générer un lot » pour créer votre stock.
                  </td>
                </tr>
              ) : (
                cards.map((c) => {
                  const meta = STATUS_META[c.status];
                  return (
                    <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4 font-mono font-bold text-white">{c.code}</td>
                      <td className="p-4">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-md border text-[10px] font-sub font-bold uppercase tracking-wider ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="p-4">
                        <p className="font-display font-bold text-sm text-white tabular-nums">
                          {c.amount_cents > 0 ? formatEuros(c.amount_cents) : '—'}
                        </p>
                        {c.payment_method && (
                          <p className="text-[11px] text-z-muted mt-0.5">
                            {PAYMENT_METHODS.find((p) => p.id === c.payment_method)?.label}
                          </p>
                        )}
                      </td>
                      <td className="p-4">
                        {c.buyer_name || c.recipient_name ? (
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-white font-semibold truncate">
                              {c.buyer_name || 'Acheteur non renseigné'}
                            </p>
                            <p className="text-z-muted truncate">
                              Offert à : <span className="text-z-text/90">{c.recipient_name || '—'}</span>
                            </p>
                          </div>
                        ) : (
                          <span className="text-z-muted/50 italic">Non attribuée</span>
                        )}
                      </td>
                      <td className="p-4 text-[11px] text-z-muted">
                        {c.status === 'used' ? (
                          <div className="space-y-0.5">
                            <p className="text-emerald-300">Le {formatDateFr(c.used_at)}</p>
                            {c.used_for && (
                              <p className="truncate" title={c.used_for}>
                                {c.used_for}
                              </p>
                            )}
                          </div>
                        ) : c.status === 'active' ? (
                          <span>Vendue le {formatDateFr(c.sold_at)}</span>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {c.status === 'stock' && (
                            <button
                              type="button"
                              onClick={() => openEditCardForm(c, true)}
                              title="Attribuer / Vendre cette carte"
                              className="px-2.5 py-1.5 rounded-lg bg-z-blue/15 border border-z-blue/40 text-z-blue hover:bg-z-blue hover:text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center gap-1"
                            >
                              <UserCheck size={12} />
                              Attribuer
                            </button>
                          )}
                          {c.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setUseTarget(c);
                                setUseReason('');
                              }}
                              title="Marquer comme utilisée (usage unique)"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500 hover:text-[#090D16] text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center gap-1"
                            >
                              <CheckCircle2 size={12} />
                              Utiliser
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditCardForm(c)}
                            title="Modifier"
                            className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer transition-colors"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            title="Supprimer"
                            className="p-2 rounded-lg border border-z-border bg-z-bg text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {hasMore && (
        <div ref={sentinelRef} className="py-3 flex items-center justify-center text-xs text-z-muted">
          {isLoadingMore ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-z-blue" />
              Chargement des 25 cartes suivantes...
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsLoadingMore(true);
                void loadCardsPage(searchQuery, statusFilter, cards.length, 25, true).finally(() => {
                  setIsLoadingMore(false);
                });
              }}
              className="px-4 py-1.5 rounded-lg border border-z-border bg-z-card hover:border-z-blue/40 text-z-muted hover:text-white transition-colors cursor-pointer"
            >
              Afficher 25 résultats suivants ({cards.length} / {totalCount})
            </button>
          )}
        </div>
      )}

      {/* MODALE CRÉATION / ÉDITION CARTE CADEAU */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-8 sm:pt-14 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Fiche carte cadeau"
        >
          <form
            onSubmit={handleSaveCard}
            className="w-full max-w-xl rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <Gift size={15} className="text-z-blue" />
                {editingId ? `Modifier la carte ${code}` : 'Nouvelle carte cadeau'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    N° Carte (ID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="#0001"
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Valeur (€)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={amountEuros}
                    onChange={(e) => setAmountEuros(e.target.value)}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-display font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Mode de paiement
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none cursor-pointer"
                >
                  <option value="">Non précisé</option>
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm.id} value={pm.id}>
                      {pm.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Statut
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['stock', 'En stock', Layers],
                      ['active', 'Active', Clock],
                      ['used', 'Utilisée', CheckCircle2],
                      ['cancelled', 'Annulée', Ban],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatus(key)}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        status === key
                          ? 'bg-z-blue/15 border-z-blue text-white'
                          : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                      }`}
                    >
                      <Icon size={13} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Acheteur (Nom &amp; Prénom)
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Ex : Marie Martin"
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Offert à (Bénéficiaire)
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Ex : Lucas Martin"
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
              </div>

              {status === 'used' && (
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block">
                    Utilisée pour (prestation / déduction)
                  </label>
                  <input
                    type="text"
                    value={usedFor}
                    onChange={(e) => setUsedFor(e.target.value)}
                    placeholder="Ex : Shooting photo journée (60 € → 40 € réglés)"
                    className="w-full bg-z-bg border border-emerald-500/40 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mode de règlement, prestation souhaitée..."
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-z-blue focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isSaving && <Loader2 size={14} className="animate-spin" />}
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALE GÉNÉRATION DE LOT EN STOCK */}
      {showBatchModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-12 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Générer un lot de cartes cadeaux"
        >
          <form
            onSubmit={handleGenerateBatch}
            className="w-full max-w-md rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-white flex items-center gap-2">
                <Sparkles size={14} className="text-z-blue" />
                Générer un lot en stock
              </h2>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-z-muted">
                Crée automatiquement des cartes vierges numérotées à la suite du dernier ID (prochain :{' '}
                <strong className="text-white font-mono">{nextSuggestedCode}</strong>).
              </p>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Quantité
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    required
                    value={batchQuantity}
                    onChange={(e) => setBatchQuantity(e.target.value)}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Préfixe
                  </label>
                  <input
                    type="text"
                    value={batchPrefix}
                    onChange={(e) => setBatchPrefix(e.target.value)}
                    placeholder="#"
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                    Valeur (€)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={batchAmount}
                    onChange={(e) => setBatchAmount(e.target.value)}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono font-bold text-white focus:border-z-blue focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isGeneratingBatch}
                className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isGeneratingBatch && <Loader2 size={14} className="animate-spin" />}
                Créer le stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODALE MARQUER UTILISÉE (USAGE UNIQUE) */}
      {useTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-16 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Utiliser la carte cadeau"
        >
          <form
            onSubmit={handleConfirmMarkUsed}
            className="w-full max-w-md rounded-2xl bg-z-card border border-emerald-500/40 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-emerald-300 flex items-center gap-2">
                <CheckCircle2 size={15} />
                Utiliser la carte {useTarget.code}
              </h2>
              <button
                type="button"
                onClick={() => setUseTarget(null)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-xs text-z-muted">
                Valeur à déduire : <strong className="text-white">{formatEuros(useTarget.amount_cents)}</strong>{' '}
                (usage unique — la carte sera définitivement marquée comme utilisée).
              </p>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                  Prestation réglée / Détail (optionnel)
                </label>
                <input
                  type="text"
                  value={useReason}
                  onChange={(e) => setUseReason(e.target.value)}
                  placeholder="Ex : Shooting photo journée (60 € − 20 € = 40 €)"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUseTarget(null)}
                className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={isMarkingUsed}
                className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#090D16] text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isMarkingUsed && <Loader2 size={14} className="animate-spin" />}
                Confirmer l&apos;utilisation
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={deleteTarget ? `Supprimer la carte ${deleteTarget.code} ?` : 'Supprimer cette carte ?'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  Download,
  Upload,
  ChevronDown,
  Edit3,
  Trash2,
  Loader2,
  X,
  TrendingUp,
  Clock,
  CheckCircle2,
  Ban,
  Calendar as CalendarIcon,
  List,
  ChevronLeft,
  ChevronRight,
  History,
  Columns2,
  Rows2,
  Banknote,
  ScrollText,
  Landmark,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  ACTIVE_PROFILE_STORAGE_KEY,
  getActiveActorName,
} from '@/components/admin/AdminProfileSelector';
import {
  getAdminActivityLogs,
  type AdminActivityLog,
  type LogSortField,
} from '@/app/actions/auditLog';
import {
  upsertAdminMission,
  importAdminMissions,
  deleteAdminMission,
  type ClientMission,
  type MissionStatus,
  type PaymentMethod,
  type MissionKpiSummary,
  type UpsertMissionInput,
} from '@/app/actions/activite';

const MISSION_COLUMNS =
  'id, client_name, title, category, status, budget_cents, deposit_cents, payment_method, tiime_ref, planned_date, cancel_reason, notes, created_at, updated_at';

const PAYMENT_METHODS: { id: PaymentMethod; label: string; icon: typeof Banknote }[] = [
  { id: 'especes', label: 'Espèces', icon: Banknote },
  { id: 'cheque', label: 'Chèque', icon: ScrollText },
  { id: 'virement', label: 'Virement', icon: Landmark },
];

function applyNetFactor(cents: number, method?: PaymentMethod | null): number {
  return method === 'virement' ? Math.round(cents * 0.75) : cents;
}

function computeStatsFromRows(
  rows: {
    status: MissionStatus;
    budget_cents: number;
    deposit_cents: number;
    payment_method?: PaymentMethod | null;
  }[]
): MissionKpiSummary {
  let potentialCents = 0;
  let potentialNetCents = 0;
  let activeTotalCents = 0;
  let activeNetCents = 0;
  let remainingToCollectCents = 0;
  let remainingToCollectNetCents = 0;
  let collectedCents = 0;
  let collectedNetCents = 0;
  let canceledCents = 0;
  let canceledCount = 0;

  for (const m of rows) {
    if (m.status === 'prospect') {
      potentialCents += m.budget_cents;
      potentialNetCents += applyNetFactor(m.budget_cents, m.payment_method);
    } else if (m.status === 'en_cours') {
      const rem = Math.max(0, m.budget_cents - m.deposit_cents);
      activeTotalCents += m.budget_cents;
      activeNetCents += applyNetFactor(m.budget_cents, m.payment_method);
      collectedCents += m.deposit_cents;
      collectedNetCents += applyNetFactor(m.deposit_cents, m.payment_method);
      remainingToCollectCents += rem;
      remainingToCollectNetCents += applyNetFactor(rem, m.payment_method);
    } else if (m.status === 'facturee') {
      collectedCents += m.budget_cents;
      collectedNetCents += applyNetFactor(m.budget_cents, m.payment_method);
    } else if (m.status === 'annulee') {
      canceledCents += m.budget_cents;
      canceledCount += 1;
    }
  }

  return {
    potentialCents,
    activeTotalCents,
    remainingToCollectCents,
    collectedCents,
    canceledCents,
    canceledCount,
    cancelRate: rows.length > 0 ? Math.round((canceledCount / rows.length) * 100) : 0,
    activeNetCents,
    collectedNetCents,
    forecastNetCents: potentialNetCents + remainingToCollectNetCents,
  };
}

const CATEGORIES = [
  'Montage Vidéo',
  'Cadrage / Captation',
  'Design Graphique',
  'Stratégie Social Media',
  'Photographie',
  'Autre',
];

const STATUS_META: Record<
  MissionStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  prospect: {
    label: 'Devis / Potentiel',
    shortLabel: 'Potentiel',
    badgeClass: 'bg-z-blue/15 text-z-blue border-z-blue/30',
  },
  en_cours: {
    label: 'Validée / En cours',
    shortLabel: 'En cours',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  facturee: {
    label: 'Facturée / Payée',
    shortLabel: 'Payée',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  annulee: {
    label: 'Annulée',
    shortLabel: 'Annulée',
    badgeClass: 'bg-red-500/15 text-red-400 border-red-500/30',
  },
};

function formatEuros(cents: number): string {
  return `${(cents / 100).toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

/**
 * Tableau de bord de suivi d'activité (prestations, devis/budget potentiel,
 * acomptes, annulations et références Tiime avec export CSV).
 */
/**
 * Normalise un libellé de statut issu d'un fichier CSV/TSV/JSON vers MissionStatus.
 */
function normalizeMissionStatus(raw: string | undefined): MissionStatus {
  const s = (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (s === 'en_cours' || s.includes('cours')) return 'en_cours';
  if (s === 'facturee' || s.includes('factur') || s.includes('paye')) return 'facturee';
  if (s === 'annulee' || s.includes('annul')) return 'annulee';
  return 'prospect';
}

function parseDelimitedRow(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseEuroAmount(val: string | number | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const cleaned = val.replace(/\s+/g, '').replace('€', '').replace(',', '.');
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Parse un fichier CSV, TSV ou JSON en tableau de UpsertMissionInput.
 */
function parseMissionsImportFile(text: string, fileName: string): UpsertMissionInput[] {
  const stripped = text.replace(/^\uFEFF/, '').trim();
  if (!stripped) return [];

  if (fileName.toLowerCase().endsWith('.json') || stripped.startsWith('[') || stripped.startsWith('{')) {
    const parsed = JSON.parse(stripped) as Record<string, unknown>[] | { missions?: Record<string, unknown>[] };
    const rows = Array.isArray(parsed) ? parsed : parsed.missions ?? [];
    return rows.map((row) => ({
      client_name: String(row.client_name ?? row.client ?? ''),
      title: String(row.title ?? row.prestation ?? ''),
      category: String(row.category ?? row.categorie ?? 'Autre'),
      status: normalizeMissionStatus(String(row.status ?? row.statut ?? 'prospect')),
      budget_euros:
        row.budget_cents !== undefined
          ? Number(row.budget_cents) / 100
          : parseEuroAmount(row.budget_euros as string | number | undefined),
      deposit_euros:
        row.deposit_cents !== undefined
          ? Number(row.deposit_cents) / 100
          : parseEuroAmount(row.deposit_euros as string | number | undefined),
      tiime_ref: String(row.tiime_ref ?? row.ref_tiime ?? ''),
      planned_date: String(row.planned_date ?? row.date_prevue ?? ''),
      cancel_reason: String(row.cancel_reason ?? row.motif_annulation ?? ''),
      notes: String(row.notes ?? ''),
    }));
  }

  const lines = stripped.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
  const headers = parseDelimitedRow(firstLine, delimiter).map((h) =>
    h
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  );

  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxClient = findCol(['client', 'client_name', 'marque']);
  const idxTitle = findCol(['prestation', 'title', 'titre', 'mission']);
  const idxCat = findCol(['categorie', 'category']);
  const idxStatus = findCol(['statut', 'status']);
  const idxBudget = findCol(['montant', 'budget']);
  const idxDeposit = findCol(['acompte', 'deposit']);
  const idxTiime = findCol(['tiime', 'ref_tiime', 'tiime_ref']);
  const idxDate = findCol(['date', 'date_prevue', 'planned_date']);
  const idxCancel = findCol(['motif', 'cancel_reason']);
  const idxNotes = findCol(['notes', 'note']);

  if (idxClient === -1 || idxTitle === -1) return [];

  return lines.slice(1).map((line) => {
    const cols = parseDelimitedRow(line, delimiter);
    return {
      client_name: cols[idxClient] ?? '',
      title: cols[idxTitle] ?? '',
      category: idxCat >= 0 ? cols[idxCat] || 'Autre' : 'Autre',
      status: normalizeMissionStatus(idxStatus >= 0 ? cols[idxStatus] : 'prospect'),
      budget_euros: idxBudget >= 0 ? parseEuroAmount(cols[idxBudget]) : 0,
      deposit_euros: idxDeposit >= 0 ? parseEuroAmount(cols[idxDeposit]) : 0,
      tiime_ref: idxTiime >= 0 ? cols[idxTiime] ?? '' : '',
      planned_date: idxDate >= 0 ? cols[idxDate] ?? '' : '',
      cancel_reason: idxCancel >= 0 ? cols[idxCancel] ?? '' : '',
      notes: idxNotes >= 0 ? cols[idxNotes] ?? '' : '',
    };
  });
}

export default function AdminActivitePage() {
  const [missions, setMissions] = useState<ClientMission[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [stats, setStats] = useState<MissionKpiSummary>({
    potentialCents: 0,
    activeTotalCents: 0,
    remainingToCollectCents: 0,
    collectedCents: 0,
    canceledCents: 0,
    canceledCount: 0,
    cancelRate: 0,
    activeNetCents: 0,
    collectedNetCents: 0,
    forecastNetCents: 0,
  });
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFiltering, setIsFiltering] = useState(false);
  const [kpiLayout, setKpiLayout] = useState<'sidebar' | 'top'>('sidebar');
  const [statusFilter, setStatusFilter] = useState<'all' | MissionStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const missionSentinelRef = useRef<HTMLDivElement>(null);
  const isInitialMountRef = useRef(true);
  const [viewMode, setViewMode] = useState<'list' | 'calendar' | 'logs'>('list');
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [logsMissingTable, setLogsMissingTable] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logActorFilter, setLogActorFilter] = useState<string>('ALL');
  const [logEntityFilter, setLogEntityFilter] = useState<string>('ALL');
  const [logSortBy, setLogSortBy] = useState<LogSortField>('created_at');
  const [logAscending, setLogAscending] = useState<boolean>(false);
  const isGabinProfile =
    typeof window !== 'undefined' &&
    window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) === 'grass';

  const fetchLogs = useCallback(
    async (
      actor = logActorFilter,
      entityType = logEntityFilter,
      sortBy = logSortBy,
      ascending = logAscending
    ) => {
      setLogsLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const profileId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
      const res = await getAdminActivityLogs(session?.access_token, {
        actor,
        entityType,
        sortBy,
        ascending,
        limit: 50,
        profileId,
      });
      setLogs(res.logs);
      setLogsMissingTable(res.missingTable);
      setLogsLoading(false);
    },
    [logActorFilter, logEntityFilter, logSortBy, logAscending]
  );
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [clientName, setClientName] = useState('');
  const [title, setTitle] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([CATEGORIES[0]]);
  const [status, setStatus] = useState<MissionStatus>('prospect');
  const [budgetEuros, setBudgetEuros] = useState('');
  const [depositEuros, setDepositEuros] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [tiimeRef, setTiimeRef] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientMission | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const loadMissionsChunk = useCallback(
    async (
      search: string,
      statusVal: 'all' | MissionStatus,
      offset: number,
      limit: number,
      append: boolean
    ) => {
      const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
      if (!supabase || !userId) return;
      const rawSearch = search.trim().replace(/[,%()]/g, ' ');

      let query = supabase
        .from('client_missions')
        .select(MISSION_COLUMNS, { count: 'exact' })
        .eq('user_id', userId);

      if (statusVal !== 'all') {
        query = query.eq('status', statusVal);
      }
      if (rawSearch) {
        query = query.or(
          `client_name.ilike.%${rawSearch}%,title.ilike.%${rawSearch}%,category.ilike.%${rawSearch}%,tiime_ref.ilike.%${rawSearch}%`
        );
      }

      const { data, count, error } = await query
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) {
        const isMissing =
          error.code === '42P01' || error.message.toLowerCase().includes('client_missions');
        setMissingTable(isMissing);
        return;
      }

      const rows = (data as ClientMission[] | null) || [];
      const nextTotal = count ?? rows.length;
      setMissions((prev) => {
        if (!append) return rows;
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...rows.filter((m) => !seen.has(m.id))];
      });
      setTotalCount(nextTotal);
      setHasMore(offset + rows.length < nextTotal);
      setMissingTable(false);
    },
    []
  );

  const refreshMissions = useCallback(async () => {
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    if (!supabase || !userId) return;
    const rawSearch = searchQuery.trim().replace(/[,%()]/g, ' ');

    let listQuery = supabase
      .from('client_missions')
      .select(MISSION_COLUMNS, { count: 'exact' })
      .eq('user_id', userId);

    if (statusFilter !== 'all') {
      listQuery = listQuery.eq('status', statusFilter);
    }
    if (rawSearch) {
      listQuery = listQuery.or(
        `client_name.ilike.%${rawSearch}%,title.ilike.%${rawSearch}%,category.ilike.%${rawSearch}%,tiime_ref.ilike.%${rawSearch}%`
      );
    }

    const [listRes, statsRes] = await Promise.all([
      listQuery.order('created_at', { ascending: false }).range(0, 24),
      supabase
        .from('client_missions')
        .select('status, budget_cents, deposit_cents, payment_method')
        .eq('user_id', userId),
    ]);

    if (listRes.error) {
      const isMissing =
        listRes.error.code === '42P01' || listRes.error.message.toLowerCase().includes('client_missions');
      setMissingTable(isMissing);
      const profileId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) || 'default';
      const savedLayout = window.localStorage.getItem(`zenith_activite_layout_${profileId}`);
      if (savedLayout === 'top' || savedLayout === 'sidebar') {
        setKpiLayout(savedLayout);
      } else if (window.innerWidth >= 1440) {
        setKpiLayout('top');
      }
      setIsLoading(false);
      return;
    }

    const rows = (listRes.data as ClientMission[] | null) || [];
    const nextTotal = listRes.count ?? rows.length;
    setMissions(rows);
    setTotalCount(nextTotal);
    setHasMore(rows.length < nextTotal);
    setMissingTable(false);
    setStats(
      computeStatsFromRows(
        (statsRes.data as
          | {
              status: MissionStatus;
              budget_cents: number;
              deposit_cents: number;
              payment_method?: PaymentMethod | null;
            }[]
          | null) || []
      )
    );
    setIsLoading(false);
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    if (!supabase || !userId) return;

    Promise.all([
      supabase
        .from('client_missions')
        .select(MISSION_COLUMNS, { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(0, 24),
      supabase
        .from('client_missions')
        .select('status, budget_cents, deposit_cents, payment_method')
        .eq('user_id', userId),
    ]).then(([listRes, statsRes]) => {
      if (!active) return;
      const savedLayout = window.localStorage.getItem('zenith_activite_layout');
      if (savedLayout === 'top' || savedLayout === 'sidebar') {
        setKpiLayout(savedLayout);
      } else if (window.innerWidth >= 1440) {
        setKpiLayout('top');
      }
      if (listRes.error) {
        const isMissing =
          listRes.error.code === '42P01' || listRes.error.message.toLowerCase().includes('client_missions');
        setMissingTable(isMissing);
        const profileId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) || 'default';
      const savedLayout = window.localStorage.getItem(`zenith_activite_layout_${profileId}`);
      if (savedLayout === 'top' || savedLayout === 'sidebar') {
        setKpiLayout(savedLayout);
      } else if (window.innerWidth >= 1440) {
        setKpiLayout('top');
      }
      setIsLoading(false);
        return;
      }
      const rows = (listRes.data as ClientMission[] | null) || [];
      const nextTotal = listRes.count ?? rows.length;
      setMissions(rows);
      setTotalCount(nextTotal);
      setHasMore(rows.length < nextTotal);
      setMissingTable(false);
      setStats(
        computeStatsFromRows(
          (statsRes.data as
            | {
                status: MissionStatus;
                budget_cents: number;
                deposit_cents: number;
                payment_method?: PaymentMethod | null;
              }[]
            | null) || []
        )
      );
      setIsLoading(false);

      // Pré-remplissage depuis le calculateur Prestations -> Comptabilité
      try {
        const rawDraft = window.sessionStorage.getItem(
          'zenith_prestations_to_comptabilite_draft'
        );
        if (rawDraft) {
          window.sessionStorage.removeItem('zenith_prestations_to_comptabilite_draft');
          const draft = JSON.parse(rawDraft) as {
            budgetEuros?: number;
            categories?: string[];
            notes?: string;
          };
          const validCats = Array.isArray(draft.categories)
            ? draft.categories.filter((c) => CATEGORIES.includes(c))
            : [];
          setEditingId(undefined);
          setClientName('');
          setTitle('');
          setSelectedCategories(validCats.length > 0 ? validCats : [CATEGORIES[0]]);
          setStatus('prospect');
          setBudgetEuros(
            typeof draft.budgetEuros === 'number' && draft.budgetEuros > 0
              ? String(draft.budgetEuros)
              : ''
          );
          setDepositEuros('0');
          setPaymentMethod('');
          setTiimeRef('');
          setPlannedDate('');
          setCancelReason('');
          setNotes(typeof draft.notes === 'string' ? draft.notes : '');
          setShowForm(true);
        }
      } catch {
        // Ignore invalid draft
      }
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    setIsFiltering(true);
    const delay = searchQuery.trim() ? 220 : 0;
    const timer = setTimeout(() => {
      void loadMissionsChunk(searchQuery, statusFilter, 0, 25, false).finally(() => {
        setIsFiltering(false);
      });
    }, delay);
    return () => clearTimeout(timer);
  }, [searchQuery, statusFilter, loadMissionsChunk]);

  useEffect(() => {
    if (viewMode !== 'list' || !hasMore || isLoading || isLoadingMore) return;
    const node = missionSentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsLoadingMore(true);
          void loadMissionsChunk(
            searchQuery,
            statusFilter,
            missions.length,
            25,
            true
          ).finally(() => {
            setIsLoadingMore(false);
          });
        }
      },
      { root: tableContainerRef.current, rootMargin: '160px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [
    viewMode,
    hasMore,
    isLoading,
    isLoadingMore,
    searchQuery,
    statusFilter,
    missions.length,
    loadMissionsChunk,
  ]);

  const filteredMissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missions.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.client_name.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.tiime_ref ?? '').toLowerCase().includes(q)
      );
    });
  }, [missions, statusFilter, searchQuery]);

  function openNewForm() {
    setEditingId(undefined);
    setClientName('');
    setTitle('');
    setSelectedCategories([CATEGORIES[0]]);
    setStatus('prospect');
    setBudgetEuros('');
    setDepositEuros('0');
    setPaymentMethod('');
    setTiimeRef('');
    setPlannedDate('');
    setCancelReason('');
    setNotes('');
    setShowForm(true);
  }

  function openEditForm(m: ClientMission) {
    setEditingId(m.id);
    setClientName(m.client_name);
    setTitle(m.title);
    const parsedCats = m.category
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSelectedCategories(parsedCats.length > 0 ? parsedCats : [CATEGORIES[0]]);
    setStatus(m.status);
    setBudgetEuros((m.budget_cents / 100).toString());
    setDepositEuros((m.deposit_cents / 100).toString());
    setPaymentMethod(m.payment_method ?? '');
    setTiimeRef(m.tiime_ref ?? '');
    setPlannedDate(m.planned_date ?? '');
    setCancelReason(m.cancel_reason ?? '');
    setNotes(m.notes ?? '');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await upsertAdminMission(
      {
        id: editingId,
        client_name: clientName,
        title,
        category: selectedCategories.join(', '),
        status,
        budget_euros: Number(budgetEuros) || 0,
        deposit_euros: Number(depositEuros) || 0,
        payment_method: paymentMethod || null,
        tiime_ref: tiimeRef,
        planned_date: plannedDate,
        cancel_reason: cancelReason,
        notes,
        actor: getActiveActorName(),
      },
      session?.access_token
    );

    if (res.success) {
      setShowForm(false);
      setFeedback({
        text: editingId ? 'Prestation mise à jour.' : 'Prestation ajoutée au suivi.',
        type: 'success',
      });
      await refreshMissions();
    } else {
      setFeedback({ text: res.error || 'Erreur lors de l’enregistrement.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await deleteAdminMission(
      target.id,
      session?.access_token,
      getActiveActorName(),
      `${target.client_name} — ${target.title}`
    );
    if (res.success) {
      setMissions((prev) => prev.filter((m) => m.id !== target.id));
      setFeedback({ text: `Prestation « ${target.title} » supprimée.`, type: 'success' });
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  function handleExportCsv() {
    const header = [
      'Client',
      'Prestation',
      'Categorie',
      'Statut',
      'Budget_EUR',
      'Acompte_EUR',
      'Reste_EUR',
      'Ref_Tiime',
      'Date_Prevue',
      'Motif_Annulation',
      'Notes',
    ];

    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const rows = filteredMissions.map((m) => {
      const remaining =
        m.status === 'annulee' || m.status === 'facturee'
          ? 0
          : Math.max(0, m.budget_cents - m.deposit_cents);
      return [
        m.client_name,
        m.title,
        m.category,
        STATUS_META[m.status].label,
        (m.budget_cents / 100).toFixed(2).replace('.', ','),
        (m.deposit_cents / 100).toFixed(2).replace('.', ','),
        (remaining / 100).toFixed(2).replace('.', ','),
        m.tiime_ref ?? '',
        m.planned_date ?? '',
        m.cancel_reason ?? '',
        m.notes ?? '',
      ]
        .map(escapeCsv)
        .join(';');
    });

    const csvContent = '\uFEFF' + [header.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenith-activite-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportKpiPdf(scope: 'potential' | 'active' | 'collected' | 'forecast') {
    const config: Record<
      typeof scope,
      { title: string; totalCents: number; rows: ClientMission[] }
    > = {
      potential: {
        title: 'Budget potentiel (Devis / Prospects)',
        totalCents: stats.potentialCents,
        rows: missions.filter((m) => m.status === 'prospect'),
      },
      active: {
        title: 'Prestations en cours (Reste dû)',
        totalCents: stats.remainingToCollectCents,
        rows: missions.filter((m) => m.status === 'en_cours'),
      },
      collected: {
        title: 'Encaissé / Facturé',
        totalCents: stats.collectedCents,
        rows: missions.filter(
          (m) => m.status === 'facturee' || (m.status === 'en_cours' && m.deposit_cents > 0)
        ),
      },
      forecast: {
        title: 'Budget prévisionnel (Potentiel + Reste à encaisser)',
        totalCents: stats.potentialCents + stats.remainingToCollectCents,
        rows: missions.filter((m) => m.status === 'prospect' || m.status === 'en_cours'),
      },
    };

    const { title, totalCents, rows } = config[scope];
    if (rows.length === 0) {
      setFeedback({ text: `Aucune ligne à exporter pour « ${title} ».`, type: 'error' });
      return;
    }

    const esc = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const tableRows = rows
      .map((m) => {
        const remaining =
          m.status === 'annulee' || m.status === 'facturee'
            ? 0
            : Math.max(0, m.budget_cents - m.deposit_cents);
        return `
          <tr>
            <td><strong>${esc(m.client_name)}</strong></td>
            <td>${esc(m.title)}<br><small style="color:#64748b">${esc(m.category)}${m.tiime_ref ? ` · Tiime: ${esc(m.tiime_ref)}` : ''}</small></td>
            <td>${esc(STATUS_META[m.status].label)}</td>
            <td>${m.planned_date ? esc(m.planned_date) : '—'}</td>
            <td style="text-align:right">${esc(formatEuros(m.budget_cents))}</td>
            <td style="text-align:right">${esc(formatEuros(m.deposit_cents))}</td>
            <td style="text-align:right"><strong>${esc(formatEuros(remaining))}</strong></td>
            <td><small>${esc(m.cancel_reason || m.notes || '—')}</small></td>
          </tr>
        `;
      })
      .join('');

    const html = `<!doctype html>
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>Zenith Production — ${esc(title)}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 32px; }
            .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #007bff; padding-bottom: 14px; margin-bottom: 20px; }
            .brand { font-size: 20px; font-weight: 800; letter-spacing: 0.08em; }
            .sub { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.14em; }
            .summary { background: #f1f5f9; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: center; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th { text-align: left; background: #0f172a; color: #fff; padding: 8px 10px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; }
            td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
            @media print { body { margin: 16px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="brand">ZENITH PRODUCTION</div>
              <div class="sub">${esc(title)}</div>
            </div>
            <div style="text-align:right;font-size:11px;color:#475569">
              Édité le ${new Date().toLocaleDateString('fr-FR')}
            </div>
          </div>
          <div class="summary">
            <span><strong>${rows.length}</strong> prestation${rows.length > 1 ? 's' : ''}</span>
            <span>Total : <strong style="font-size:15px">${esc(formatEuros(totalCents))}</strong></span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Prestation</th>
                <th>Statut</th>
                <th>Date prévue</th>
                <th style="text-align:right">Montant</th>
                <th style="text-align:right">Acompte</th>
                <th style="text-align:right">Reste dû</th>
                <th>Infos / Notes</th>
              </tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>`;

    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (!printWin) {
      setFeedback({ text: 'Autorisez les pop-ups pour générer le PDF imprimable.', type: 'error' });
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }

  function handleExportJson() {
    if (filteredMissions.length === 0) return;
    const payload = filteredMissions.map((m) => ({
      client_name: m.client_name,
      title: m.title,
      category: m.category,
      status: m.status,
      budget_euros: Number((m.budget_cents / 100).toFixed(2)),
      deposit_euros: Number((m.deposit_cents / 100).toFixed(2)),
      tiime_ref: m.tiime_ref ?? '',
      planned_date: m.planned_date ?? '',
      cancel_reason: m.cancel_reason ?? '',
      notes: m.notes ?? '',
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenith-prestations-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExportExcel() {
    if (filteredMissions.length === 0) return;
    const esc = (str: string) =>
      str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rows = filteredMissions
      .map((m) => {
        const remaining =
          m.status === 'annulee' || m.status === 'facturee'
            ? 0
            : Math.max(0, m.budget_cents - m.deposit_cents);
        return `<tr>
          <td>${esc(m.client_name)}</td>
          <td>${esc(m.title)}</td>
          <td>${esc(m.category)}</td>
          <td>${esc(STATUS_META[m.status].label)}</td>
          <td>${(m.budget_cents / 100).toFixed(2).replace('.', ',')}</td>
          <td>${(m.deposit_cents / 100).toFixed(2).replace('.', ',')}</td>
          <td>${(remaining / 100).toFixed(2).replace('.', ',')}</td>
          <td>${esc(m.tiime_ref ?? '')}</td>
          <td>${esc(m.planned_date ?? '')}</td>
          <td>${esc(m.cancel_reason ?? '')}</td>
          <td>${esc(m.notes ?? '')}</td>
        </tr>`;
      })
      .join('');
    const html = `<html><head><meta charset="utf-8" /></head><body><table>
      <thead><tr>
        <th>Client</th><th>Prestation</th><th>Catégorie</th><th>Statut</th>
        <th>Montant (€)</th><th>Acompte (€)</th><th>Reste dû (€)</th>
        <th>Réf. Tiime</th><th>Date prévue</th><th>Motif annulation</th><th>Notes</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></body></html>`;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenith-prestations-${new Date().toISOString().slice(0, 10)}.xls`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleExportAllPdf() {
    if (filteredMissions.length === 0) return;
    const esc = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const totalCents = filteredMissions.reduce(
      (sum, m) => sum + (m.status === 'annulee' ? 0 : m.budget_cents),
      0
    );
    const rowsHtml = filteredMissions
      .map((m) => {
        const remaining =
          m.status === 'annulee' || m.status === 'facturee'
            ? 0
            : Math.max(0, m.budget_cents - m.deposit_cents);
        return `<tr>
          <td><strong>${esc(m.client_name)}</strong></td>
          <td>${esc(m.title)}<br><small style="color:#64748b">${esc(m.category)}</small></td>
          <td>${esc(STATUS_META[m.status].label)}</td>
          <td>${m.planned_date ? esc(m.planned_date) : '—'}</td>
          <td style="text-align:right">${esc(formatEuros(m.budget_cents))}</td>
          <td style="text-align:right">${esc(formatEuros(m.deposit_cents))}</td>
          <td style="text-align:right"><strong>${esc(formatEuros(remaining))}</strong></td>
        </tr>`;
      })
      .join('');
    const printWin = window.open('', '_blank', 'width=960,height=720');
    if (!printWin) {
      setFeedback({ text: 'Autorisez les pop-ups pour exporter en PDF.', type: 'error' });
      return;
    }
    printWin.document.open();
    printWin.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8" /><title>Zenith Production — Prestations</title>
      <style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;margin:32px;}
      .header{display:flex;justify-content:space-between;border-bottom:2px solid #007bff;padding-bottom:12px;margin-bottom:18px;}
      table{width:100%;border-collapse:collapse;font-size:12px;}th{text-align:left;background:#0f172a;color:#fff;padding:8px 10px;font-size:10px;text-transform:uppercase;}
      td{padding:8px 10px;border-bottom:1px solid #e2e8f0;}</style></head>
      <body><div class="header"><div><strong>ZENITH PRODUCTION</strong><div>Export complet des prestations</div></div><div>${new Date().toLocaleDateString('fr-FR')} · Total hors annulées : <strong>${esc(formatEuros(totalCents))}</strong></div></div>
      <table><thead><tr><th>Client</th><th>Prestation</th><th>Statut</th><th>Date</th><th style="text-align:right">Montant</th><th style="text-align:right">Acompte</th><th style="text-align:right">Reste dû</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=()=>{window.print();};</script></body></html>`);
    printWin.document.close();
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const text = await file.text();
      const parsed = parseMissionsImportFile(text, file.name);
      if (parsed.length === 0) {
        setFeedback({
          text: 'Fichier vide ou colonnes Client / Prestation introuvables (formats : CSV, TSV, JSON).',
          type: 'error',
        });
        setIsImporting(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const res = await importAdminMissions(
        parsed,
        session?.access_token,
        getActiveActorName()
      );
      if (res.success) {
        setFeedback({
          text: `${res.importedCount} prestation${res.importedCount > 1 ? 's' : ''} importée${res.importedCount > 1 ? 's' : ''} avec succès.`,
          type: 'success',
        });
        await refreshMissions();
      } else {
        setFeedback({ text: res.error || 'Importation impossible.', type: 'error' });
      }
    } catch {
      setFeedback({ text: 'Format de fichier invalide.', type: 'error' });
    }
    setIsImporting(false);
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-4">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-z-border pb-3.5">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Activité &amp; Suivi
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Briefcase className="text-z-blue" size={26} />
            Comptabilité
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Centralisez vos devis, budgets potentiels, acomptes et annulations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={importInputRef}
            type="file"
            accept=".csv,.tsv,.json,.txt"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            disabled={missingTable || isImporting}
            onClick={() => importInputRef.current?.click()}
            title="Importer depuis CSV, TSV ou JSON"
            className="px-4 py-2.5 rounded-lg bg-z-card border border-z-border hover:border-z-blue/40 text-xs font-bold uppercase tracking-widest text-z-text hover:text-white inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-40"
          >
            {isImporting ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            Importer
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu((prev) => !prev)}
              disabled={filteredMissions.length === 0}
              className="px-4 py-2.5 rounded-lg bg-z-card border border-z-border hover:border-z-blue/40 text-xs font-bold uppercase tracking-widest text-z-text hover:text-white inline-flex items-center gap-2 cursor-pointer transition-colors disabled:opacity-40"
            >
              <Download size={14} />
              Exporter
              <ChevronDown size={13} className={`transition-transform ${showExportMenu ? 'rotate-180' : ''}`} />
            </button>

            {showExportMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowExportMenu(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 mt-2 w-48 rounded-xl bg-[#0D1322] border border-z-border shadow-2xl p-1.5 z-40 space-y-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleExportCsv();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-z-text hover:bg-z-blue/15 hover:text-z-blue cursor-pointer transition-colors"
                  >
                    CSV (.csv) · Tiime
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleExportExcel();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-z-text hover:bg-z-blue/15 hover:text-z-blue cursor-pointer transition-colors"
                  >
                    Excel (.xls) · Tableur
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleExportJson();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-z-text hover:bg-z-blue/15 hover:text-z-blue cursor-pointer transition-colors"
                  >
                    JSON (.json) · Sauvegarde
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      handleExportAllPdf();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-z-text hover:bg-z-blue/15 hover:text-z-blue cursor-pointer transition-colors"
                  >
                    PDF (.pdf) · Impression
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = kpiLayout === 'sidebar' ? 'top' : 'sidebar';
              window.localStorage.setItem('zenith_activite_layout', next);
              setKpiLayout(next);
            }}
            aria-label="Basculer la disposition des montants"
            title={
              kpiLayout === 'sidebar'
                ? 'Disposition : Montants à gauche (cliquer pour mettre en haut)'
                : 'Disposition : Montants en haut (cliquer pour mettre à gauche)'
            }
            className="hidden xl:inline-flex relative items-center bg-z-card border border-z-border hover:border-z-blue/50 rounded-lg p-1 cursor-pointer transition-colors"
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 bottom-1 w-8 rounded-md bg-z-blue shadow transition-transform duration-200 ${
                kpiLayout === 'top' ? 'translate-x-8' : 'translate-x-0'
              }`}
            />
            <span
              className={`relative z-10 w-8 h-7 inline-flex items-center justify-center transition-colors ${
                kpiLayout === 'sidebar' ? 'text-white' : 'text-z-muted'
              }`}
            >
              <Columns2 size={13} />
            </span>
            <span
              className={`relative z-10 w-8 h-7 inline-flex items-center justify-center transition-colors ${
                kpiLayout === 'top' ? 'text-white' : 'text-z-muted'
              }`}
            >
              <Rows2 size={13} />
            </span>
          </button>

          <button
            type="button"
            disabled={missingTable}
            onClick={openNewForm}
            className="btn-blue px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Plus size={15} /> Nouvelle prestation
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
            Table client_missions manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">client_missions</code> dans Supabase SQL Editor pour activer le suivi d’activité.
          </p>
        </div>
      )}

      {/* Vue configurable par profil : Finances à gauche OU en haut */}
      <div
        className={
          kpiLayout === 'top'
            ? 'space-y-4'
            : 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'
        }
      >
        {/* KPIs financiers */}
        <aside
          className={
            kpiLayout === 'top'
              ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3'
              : 'xl:col-span-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3'
          }
        >
          <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1.5">
            <div className="flex items-center justify-between text-z-blue">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
                Budget potentiel
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportKpiPdf('potential')}
                  title="Télécharger / Imprimer en PDF"
                  aria-label="Télécharger Budget potentiel en PDF"
                  className="p-1.5 rounded-lg bg-z-blue/10 hover:bg-z-blue text-z-blue hover:text-white transition-colors cursor-pointer"
                >
                  <Download size={13} />
                </button>
                <Clock size={15} />
              </div>
            </div>
            {isLoading ? (
              <div className="h-8 w-28 bg-z-blue/15 rounded-lg animate-pulse my-0.5" />
            ) : (
              <p className="font-display font-bold text-2xl text-white tabular-nums">
                {formatEuros(stats.potentialCents)}
              </p>
            )}
            <p className="text-[11px] text-z-muted">Devis en attente / prospects</p>
          </div>

          <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1.5">
            <div className="flex items-center justify-between text-amber-300">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
                En cours (reste dû)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportKpiPdf('active')}
                  title="Télécharger / Imprimer en PDF"
                  aria-label="Télécharger En cours en PDF"
                  className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-400 text-amber-300 hover:text-black transition-colors cursor-pointer"
                >
                  <Download size={13} />
                </button>
                <TrendingUp size={15} />
              </div>
            </div>
            {isLoading ? (
              <>
                <div className="h-8 w-28 bg-amber-400/15 rounded-lg animate-pulse my-0.5" />
                <div className="h-3.5 w-36 bg-white/10 rounded animate-pulse" />
              </>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-display font-bold text-2xl text-white tabular-nums">
                    {formatEuros(stats.activeTotalCents)}
                  </p>
                  <span
                    className="text-xs font-mono text-z-muted/75 tabular-nums shrink-0"
                    title="Espèces + Chèques (100 %) + Virements (−25 %)"
                  >
                    {formatEuros(stats.activeNetCents)}
                  </span>
                </div>
                <p className="text-[11px] text-z-muted tabular-nums">
                  Reste à encaisser : <strong className="text-amber-300">{formatEuros(stats.remainingToCollectCents)}</strong>
                </p>
              </>
            )}
          </div>

          <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1.5">
            <div className="flex items-center justify-between text-emerald-400">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
                Encaissé / Facturé
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportKpiPdf('collected')}
                  title="Télécharger / Imprimer en PDF"
                  aria-label="Télécharger Encaissé / Facturé en PDF"
                  className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-400 text-emerald-400 hover:text-black transition-colors cursor-pointer"
                >
                  <Download size={13} />
                </button>
                <CheckCircle2 size={15} />
              </div>
            </div>
            {isLoading ? (
              <div className="h-8 w-28 bg-emerald-400/15 rounded-lg animate-pulse my-0.5" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {formatEuros(stats.collectedCents)}
                </p>
                <span
                  className="text-xs font-mono text-z-muted/75 tabular-nums shrink-0"
                  title="Espèces + Chèques (100 %) + Virements (−25 %)"
                >
                  {formatEuros(stats.collectedNetCents)}
                </span>
              </div>
            )}
            <p className="text-[11px] text-z-muted">Factures payées + acomptes</p>
          </div>

          <div className="p-4 rounded-xl bg-z-card border border-z-border space-y-1.5">
            <div className="flex items-center justify-between text-cyan-300">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.2em]">
                Budget prévisionnel
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportKpiPdf('forecast')}
                  title="Télécharger / Imprimer en PDF"
                  aria-label="Télécharger Budget prévisionnel en PDF"
                  className="p-1.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-400 text-cyan-300 hover:text-black transition-colors cursor-pointer"
                >
                  <Download size={13} />
                </button>
                <TrendingUp size={15} />
              </div>
            </div>
            {isLoading ? (
              <div className="h-8 w-28 bg-cyan-400/15 rounded-lg animate-pulse my-0.5" />
            ) : (
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {formatEuros(stats.potentialCents + stats.remainingToCollectCents)}
                </p>
                <span
                  className="text-xs font-mono text-z-muted/75 tabular-nums shrink-0"
                  title="Espèces + Chèques (100 %) + Virements (−25 %)"
                >
                  {formatEuros(stats.forecastNetCents)}
                </span>
              </div>
            )}
            <p className="text-[11px] text-z-muted">Potentiel + reste à encaisser</p>
          </div>
        </aside>

      {/* Liste / Calendrier / Journal */}
      <section
        className={`${
          kpiLayout === 'top'
            ? 'xl:h-[calc(100vh-20.5rem)]'
            : 'xl:col-span-8 xl:h-[calc(100vh-11.5rem)]'
        } bg-z-card border border-z-border rounded-xl p-5 space-y-4 shadow-xl flex flex-col overflow-hidden`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex bg-z-bg p-1 rounded-lg border border-z-border mr-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[10px] font-sub font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  viewMode === 'list' ? 'bg-z-blue text-white' : 'text-z-muted hover:text-white'
                }`}
              >
                <List size={13} /> Liste
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[10px] font-sub font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  viewMode === 'calendar' ? 'bg-z-blue text-white' : 'text-z-muted hover:text-white'
                }`}
              >
                <CalendarIcon size={13} /> Calendrier
              </button>
              {isGabinProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('logs');
                    void fetchLogs();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[10px] font-sub font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                    viewMode === 'logs' ? 'bg-z-blue text-white' : 'text-z-muted hover:text-white'
                  }`}
                >
                  <History size={13} /> Journal
                </button>
              )}
            </div>
            {(
              [
                ['all', 'Toutes'],
                ['prospect', 'Devis'],
                ['en_cours', 'En cours'],
                ['facturee', 'Facturées'],
                ['annulee', 'Annulées'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-sub font-bold uppercase tracking-wider border cursor-pointer transition-colors whitespace-nowrap ${
                  statusFilter === key
                    ? 'bg-z-blue text-white border-z-blue'
                    : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-52">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Client, prestation..."
              className="w-full bg-z-bg border border-z-border rounded-lg py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>
        </div>

        {isLoading || isFiltering ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-fixed min-w-[620px]">
              <thead>
                <tr className="border-b border-z-border text-[10px] font-sub uppercase tracking-widest text-z-muted">
                  <th className="py-3 pr-4 w-[44%]">Client &amp; Prestation</th>
                  <th className="py-3 pr-4 w-[13%]">Statut</th>
                  <th className="py-3 pr-4 w-[13%]">Paiement</th>
                  <th className="py-3 pr-4 w-[18%]">Budget</th>
                  <th className="py-3 w-[12%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx} className="animate-pulse">
                    <td className="py-3.5 pr-4">
                      <div className="h-4 w-40 bg-z-blue/15 rounded mb-1.5" />
                      <div className="h-3 w-52 bg-white/10 rounded" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="h-6 w-20 bg-white/10 rounded-md" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="h-6 w-20 bg-white/10 rounded-md" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="h-4 w-16 bg-z-blue/15 rounded" />
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <div className="h-8 w-8 bg-white/10 rounded-lg" />
                        <div className="h-8 w-8 bg-red-500/10 rounded-lg" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : viewMode === 'logs' ? (
          <div className="space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'Morgan', 'Axel', 'Gabin'] as const).map((actor) => (
                  <button
                    key={actor}
                    type="button"
                    onClick={() => {
                      setLogActorFilter(actor);
                      void fetchLogs(actor, logEntityFilter, logSortBy, logAscending);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-sub font-bold uppercase tracking-wider border cursor-pointer transition-colors ${
                      logActorFilter === actor
                        ? 'bg-z-blue text-white border-z-blue'
                        : 'bg-z-bg text-z-muted border-z-border hover:text-white'
                    }`}
                  >
                    {actor === 'ALL' ? 'Tous les profils' : actor}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={logEntityFilter}
                  onChange={(e) => {
                    const nextEntity = e.target.value;
                    setLogEntityFilter(nextEntity);
                    void fetchLogs(logActorFilter, nextEntity, logSortBy, logAscending);
                  }}
                  aria-label="Filtrer par section"
                  className="bg-z-bg border border-z-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-z-blue focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Toutes sections</option>
                  <option value="Projet">Projet</option>
                  <option value="Catégorie">Catégorie</option>
                  <option value="Client">Client</option>
                  <option value="Prestation">Prestation</option>
                  <option value="Tâche">Tâche</option>
                </select>

                <select
                  value={`${logSortBy}:${logAscending ? 'asc' : 'desc'}`}
                  onChange={(e) => {
                    const [field, dir] = e.target.value.split(':') as [LogSortField, 'asc' | 'desc'];
                    const asc = dir === 'asc';
                    setLogSortBy(field);
                    setLogAscending(asc);
                    void fetchLogs(logActorFilter, logEntityFilter, field, asc);
                  }}
                  aria-label="Trier les logs"
                  className="bg-z-bg border border-z-border rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-white focus:border-z-blue focus:outline-none cursor-pointer"
                >
                  <option value="created_at:desc">Date : Plus récent</option>
                  <option value="created_at:asc">Date : Plus ancien</option>
                  <option value="actor:asc">Profil : A → Z</option>
                  <option value="actor:desc">Profil : Z → A</option>
                  <option value="entity_type:asc">Section : A → Z</option>
                  <option value="entity_type:desc">Section : Z → A</option>
                </select>
              </div>
            </div>

            {logsMissingTable ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                Exécutez le script SQL de création de <code className="text-white">admin_activity_logs</code> dans Supabase pour activer la journalisation.
              </div>
            ) : logsLoading ? (
              <div className="space-y-2 animate-pulse">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-11 rounded-lg bg-z-bg border border-z-border" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse table-fixed min-w-[680px]">
                  <thead>
                    <tr className="border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                      <th className="py-3 pr-3 font-bold w-[16%]">Profil</th>
                      <th className="py-3 pr-3 font-bold w-[18%]">Action</th>
                      <th className="py-3 pr-3 font-bold w-[16%]">Section</th>
                      <th className="py-3 pr-3 font-bold w-[30%]">Élément</th>
                      <th className="py-3 font-bold w-[20%] text-right">Date &amp; Heure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-z-border/60 text-xs">
                    {logs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 pr-3 font-bold text-white truncate">{log.actor}</td>
                        <td className="py-3 pr-3 text-z-blue font-semibold truncate">{log.action}</td>
                        <td className="py-3 pr-3 text-z-muted truncate">{log.entity_type}</td>
                        <td className="py-3 pr-3 text-z-text truncate" title={log.entity_label}>
                          {log.entity_label}
                        </td>
                        <td className="py-3 text-right font-mono text-[11px] text-z-muted tabular-nums">
                          {new Intl.DateTimeFormat('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(log.created_at))}
                        </td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-z-muted">
                          Aucune action journalisée pour ces critères.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : viewMode === 'calendar' ? (
          <div className="space-y-5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl uppercase tracking-wide text-white">
                {new Intl.DateTimeFormat('fr-FR', {
                  month: 'long',
                  year: 'numeric',
                }).format(new Date(calendarCursor.year, calendarCursor.month, 1))}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor((prev) =>
                      prev.month === 0
                        ? { year: prev.year - 1, month: 11 }
                        : { year: prev.year, month: prev.month - 1 }
                    )
                  }
                  aria-label="Mois précédent"
                  className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarCursor({ year: now.getFullYear(), month: now.getMonth() });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-z-border bg-z-bg text-[10px] font-sub font-bold uppercase tracking-wider text-z-muted hover:text-white cursor-pointer"
                >
                  Aujourd&apos;hui
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarCursor((prev) =>
                      prev.month === 11
                        ? { year: prev.year + 1, month: 0 }
                        : { year: prev.year, month: prev.month + 1 }
                    )
                  }
                  aria-label="Mois suivant"
                  className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            {(() => {
              const firstDayOfMonth = new Date(calendarCursor.year, calendarCursor.month, 1);
              const startOffset = (firstDayOfMonth.getDay() + 6) % 7; // Lundi = 0
              const daysInMonth = new Date(
                calendarCursor.year,
                calendarCursor.month + 1,
                0
              ).getDate();
              const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
              const todayKey = new Date().toISOString().slice(0, 10);

              const cells = Array.from({ length: totalCells }, (_, i) => {
                const dayNumber = i - startOffset + 1;
                if (dayNumber < 1 || dayNumber > daysInMonth) return null;
                const dateKey = `${calendarCursor.year}-${String(calendarCursor.month + 1).padStart(2, '0')}-${String(dayNumber).padStart(2, '0')}`;
                const dayMissions = filteredMissions.filter(
                  (m) => m.planned_date === dateKey
                );
                return { dayNumber, dateKey, dayMissions };
              });

              return (
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                  {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
                    <div
                      key={d}
                      className="text-center font-sub text-[10px] font-bold uppercase tracking-widest text-z-muted py-1.5"
                    >
                      {d}
                    </div>
                  ))}
                  {cells.map((cell, idx) =>
                    !cell ? (
                      <div
                        key={`empty-${idx}`}
                        className="min-h-20 sm:min-h-24 rounded-lg bg-z-bg/30 border border-white/[0.03]"
                      />
                    ) : (
                      <div
                        key={cell.dateKey}
                        className={`min-h-20 sm:min-h-24 rounded-lg p-1.5 sm:p-2 border flex flex-col gap-1 ${
                          cell.dateKey === todayKey
                            ? 'bg-z-blue/10 border-z-blue/40'
                            : 'bg-z-bg/70 border-z-border/70'
                        }`}
                      >
                        <span
                          className={`text-[10px] font-sub font-bold tabular-nums ${
                            cell.dateKey === todayKey ? 'text-z-blue' : 'text-z-muted'
                          }`}
                        >
                          {cell.dayNumber}
                        </span>
                        <div className="space-y-1 overflow-y-auto max-h-20">
                          {cell.dayMissions.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => openEditForm(m)}
                              title={`${m.client_name} — ${m.title} (${formatEuros(m.budget_cents)})`}
                              className={`w-full text-left px-1.5 py-1 rounded border text-[10px] truncate cursor-pointer transition-opacity hover:opacity-85 ${STATUS_META[m.status].badgeClass}`}
                            >
                              {m.client_name} · {Math.round(m.budget_cents / 100)}€
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  )}
                </div>
              );
            })()}

            <div className="pt-4 border-t border-z-border space-y-2">
              <p className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-muted">
                Prochaines échéances à suivre (non facturées)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredMissions
                  .filter(
                    (m) =>
                      m.planned_date &&
                      m.status !== 'facturee' &&
                      m.status !== 'annulee'
                  )
                  .sort((a, b) =>
                    (a.planned_date ?? '').localeCompare(b.planned_date ?? '')
                  )
                  .slice(0, 6)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openEditForm(m)}
                      className="text-left p-3 rounded-lg bg-z-bg border border-z-border hover:border-z-blue/40 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">
                          {m.client_name}
                        </p>
                        <p className="text-[11px] text-z-muted truncate">
                          {m.planned_date
                            ? new Date(m.planned_date).toLocaleDateString('fr-FR')
                            : ''}{' '}
                          · {m.tiime_ref || m.title}
                        </p>
                      </div>
                      <span className="font-sub text-xs font-bold text-z-blue tabular-nums shrink-0">
                        {formatEuros(m.budget_cents)}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        ) : filteredMissions.length === 0 ? (
          <p className="text-xs text-z-muted py-10 text-center">
            Aucune prestation enregistrée pour ce filtre.
          </p>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col">
            <div
              ref={tableContainerRef}
              className="flex-1 min-h-0 overflow-x-auto overflow-y-auto custom-scrollbar"
            >
              <table className="w-full text-left border-collapse table-fixed min-w-[620px]">
              <thead className="sticky top-0 bg-z-card z-10">
                <tr className="border-b border-z-border text-[10px] font-sub uppercase tracking-widest text-z-muted">
                  <th className="py-3 pr-4 w-[44%]">Client &amp; Prestation</th>
                  <th className="py-3 pr-4 w-[13%]">Statut</th>
                  <th className="py-3 pr-4 w-[13%]">Paiement</th>
                  <th className="py-3 pr-4 w-[18%]">Budget</th>
                  <th className="py-3 w-[12%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {filteredMissions.map((m) => {
                  const meta = STATUS_META[m.status];
                  return (
                    <tr key={m.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-bold text-white">{m.client_name}</p>
                        <p className="text-z-muted">
                          {m.title} · <span className="text-z-text/60">{m.category}</span>
                        </p>
                        {m.status === 'annulee' && m.cancel_reason && (
                          <p className="text-[11px] text-red-400/90 mt-0.5">
                            Motif : {m.cancel_reason}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <span
                          title={meta.label}
                          className={`inline-block px-2.5 py-1 rounded-md border text-[10px] font-sub font-bold uppercase tracking-wider whitespace-nowrap ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        {m.payment_method ? (
                          <span className="inline-block px-2.5 py-1 rounded-md border border-white/10 bg-white/5 text-[10px] font-sub font-bold uppercase tracking-wider text-z-text/90 whitespace-nowrap">
                            {PAYMENT_METHODS.find((p) => p.id === m.payment_method)?.label}
                          </span>
                        ) : (
                          <span className="text-z-muted/50">—</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 tabular-nums">
                        <p className="font-sub font-bold text-white">
                          {formatEuros(m.budget_cents)}
                        </p>
                        {m.status === 'en_cours' && m.deposit_cents > 0 && (
                          <p className="text-[10px] text-emerald-400">
                            Acompte : {formatEuros(m.deposit_cents)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditForm(m)}
                            title="Modifier"
                            className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer transition-colors"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            title="Supprimer"
                            className="p-2 rounded-lg border border-z-border bg-z-bg text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
              {hasMore && (
                <div ref={missionSentinelRef} className="py-3 flex items-center justify-center text-xs text-z-muted">
                  {isLoadingMore ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 size={13} className="animate-spin text-z-blue" />
                      Chargement des 25 lignes suivantes...
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setIsLoadingMore(true);
                        void loadMissionsChunk(
                          searchQuery,
                          statusFilter,
                          missions.length,
                          25,
                          true
                        ).finally(() => {
                          setIsLoadingMore(false);
                        });
                      }}
                      className="px-4 py-1.5 rounded-lg border border-z-border bg-z-bg hover:border-z-blue/40 text-z-muted hover:text-white transition-colors cursor-pointer"
                    >
                      Afficher 25 résultats suivants ({filteredMissions.length} / {totalCount})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 mt-2 border-t border-z-border flex items-center justify-between gap-4 text-xs text-z-muted shrink-0">
              <span className="tabular-nums">
                {filteredMissions.length} / {totalCount} prestation{totalCount > 1 ? 's' : ''}
              </span>
            </div>
          </div>
        )}
      </section>
      </div>

      {/* MODALE IMMERSIVE BON DE PRESTATION — ZENITH PRODUCTION */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Bon de prestation Zenith Production"
        >
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-3xl rounded-2xl p-[2px] bg-gradient-to-br from-z-blue/75 via-cyan-400/35 to-amber-400/45 shadow-[0_30px_90px_rgba(0,0,0,0.85)] my-auto"
          >
            <div className="rounded-[14px] bg-[#0B101B] overflow-hidden relative">
              <div className="px-5 py-3.5 bg-gradient-to-r from-z-blue/20 via-[#101828] to-z-blue/10 border-b border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-z-blue/20 border border-z-blue/50 flex items-center justify-center shadow-inner shrink-0 overflow-hidden">
                    <img
                      src="/zenith-logo.webp"
                      alt="Logo Zenith Production"
                      className="w-7 h-7 object-contain"
                    />
                  </div>
                  <div>
                    <span className="font-martyric text-lg tracking-wider text-white leading-none block">
                      ZENITH PRODUCTION
                    </span>
                    <p className="text-[10px] font-sub uppercase tracking-[0.24em] text-z-muted mt-0.5">
                      {editingId ? 'Modifier la prestation' : 'Nouveau bon de prestation'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  aria-label="Fermer la modale"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-z-muted hover:text-white cursor-pointer transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto custom-scrollbar">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                    Avancement de la prestation
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['prospect', 'Devis / Potentiel', Clock],
                        ['en_cours', 'En cours', TrendingUp],
                        ['facturee', 'Facturée', CheckCircle2],
                        ['annulee', 'Annulée', Ban],
                      ] as const
                    ).map(([key, label, Icon]) => {
                      const active = status === key;
                      const meta = STATUS_META[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setStatus(key)}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                            active
                              ? `${meta.badgeClass} shadow-lg scale-[1.01]`
                              : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                          }`}
                        >
                          <Icon size={14} />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                      Client / Marque *
                    </label>
                    <input
                      type="text"
                      required
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Ex : Club Triathlon Châlons"
                      className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm font-semibold text-white focus:border-z-blue focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                      Intitulé de la prestation *
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex : Aftermovie + 5 Reels"
                      className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm font-semibold text-white focus:border-z-blue focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                    Catégories (multi-sélection)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => {
                      const isSelected = selectedCategories.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setSelectedCategories((prev) => {
                              if (prev.includes(c)) {
                                return prev.length > 1 ? prev.filter((item) => item !== c) : prev;
                              }
                              return [...prev, c];
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-z-blue/20 border-z-blue text-z-blue'
                              : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#070A12] border border-white/10 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted">
                        Budget total (€) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={budgetEuros}
                        onChange={(e) => setBudgetEuros(e.target.value)}
                        placeholder="850"
                        className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-base font-display font-bold text-white tabular-nums focus:border-z-blue focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted">
                          Acompte (€)
                        </label>
                        <div className="flex items-center gap-1">
                          {[0, 30, 50, 100].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                const b = Number(budgetEuros) || 0;
                                setDepositEuros(String(Math.round(b * (pct / 100) * 100) / 100));
                              }}
                              className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-z-blue/20 text-[9px] font-mono text-z-muted hover:text-z-blue cursor-pointer"
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={depositEuros}
                        onChange={(e) => setDepositEuros(e.target.value)}
                        placeholder="0"
                        className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-base font-display font-bold text-emerald-300 tabular-nums focus:border-z-blue focus:outline-none"
                      />
                    </div>

                    <div className="p-2.5 rounded-lg bg-white/[0.03] border border-white/10">
                      <span className="block text-[9px] uppercase font-bold tracking-widest text-z-muted">
                        Reste à encaisser
                      </span>
                      <span className="font-display font-bold text-lg text-amber-300 tabular-nums">
                        {formatEuros(
                          status === 'annulee' || status === 'facturee'
                            ? 0
                            : Math.max(
                                0,
                                Math.round(((Number(budgetEuros) || 0) - (Number(depositEuros) || 0)) * 100)
                              )
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted block">
                      Mode de règlement
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {PAYMENT_METHODS.map((pm) => {
                        const active = paymentMethod === pm.id;
                        const Icon = pm.icon;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(active ? '' : pm.id)}
                            className={`px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? 'bg-z-blue/15 border-z-blue text-white'
                                : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                            }`}
                          >
                            <Icon size={13} className={active ? 'text-z-blue' : ''} />
                            {pm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {status === 'annulee' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-red-400 ml-0.5">
                      Motif d&apos;annulation
                    </label>
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Ex : Budget client reporté / météo"
                      className="w-full bg-z-bg border border-red-500/40 rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-red-400 focus:outline-none"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                    Notes internes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Livrables, matériel prévu, contact..."
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3.5 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#070A12] border-t border-white/10 flex items-center justify-end gap-2.5">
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
                  {editingId ? 'Mettre à jour' : 'Enregistrer la prestation'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Supprimer la prestation « ${deleteTarget.title} » ?`
            : 'Supprimer cette prestation ?'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

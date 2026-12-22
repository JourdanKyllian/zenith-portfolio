'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import {
  Users,
  Plus,
  Search,
  Edit3,
  Trash2,
  Loader2,
  X,
  Phone,
  Mail,
  Copy,
  Check,
  LayoutGrid,
  List,
  Image as ImageIcon,
  MapPin,
  Building2,
  ShieldCheck,
  PhoneCall,
  AlertTriangle,
  ArrowRightLeft,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  InstagramIcon,
  ComeupIcon,
  FacebookIcon,
  TiktokIcon,
} from '@/components/SocialIcons';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import {
  upsertAdminClient,
  deleteAdminClient,
  findPotentialClientDuplicates,
  type ClientProfile,
  type ClientDuplicateMatch,
} from '@/app/actions/clients';

const CLIENT_PUBLIC_COLUMNS =
  'id, name, company, email, phone, siret, address, social_links, photo_url, notes, to_recontact, created_at, updated_at';

const CLIENT_SOCIALS = [
  {
    id: 'instagram',
    label: 'Instagram',
    icon: InstagramIcon,
    placeholder: '@pseudo ou lien instagram.com/...',
    baseUrl: 'https://instagram.com/',
    badgeClass: 'text-pink-300 border-pink-500/30 bg-pink-500/10 hover:bg-pink-500/20',
  },
  {
    id: 'comeup',
    label: 'ComeUp',
    icon: ComeupIcon,
    placeholder: '@pseudo ou lien comeup.com/...',
    baseUrl: 'https://comeup.com/fr/@',
    badgeClass: 'text-amber-300 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    icon: FacebookIcon,
    placeholder: 'Nom de page ou lien facebook.com/...',
    baseUrl: 'https://facebook.com/',
    badgeClass: 'text-blue-300 border-blue-500/30 bg-blue-500/10 hover:bg-blue-500/20',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    icon: TiktokIcon,
    placeholder: '@pseudo ou lien tiktok.com/...',
    baseUrl: 'https://tiktok.com/@',
    badgeClass: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20',
  },
] as const;

type ClientSocialId = (typeof CLIENT_SOCIALS)[number]['id'];

function resolveClientSocialUrl(
  net: (typeof CLIENT_SOCIALS)[number],
  rawValue: string
): string {
  const trimmed = rawValue.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const clean = trimmed.replace(/^@/, '');
  return `${net.baseUrl}${encodeURIComponent(clean)}`;
}

function formatClientSocialLabel(
  netId: ClientSocialId,
  rawValue: string
): string {
  const trimmed = rawValue.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const seg = u.pathname.split('/').filter(Boolean).pop();
      return seg ? seg : u.hostname;
    } catch {
      return trimmed;
    }
  }
  const clean = trimmed.replace(/^@/, '');
  return netId === 'facebook' ? clean : `@${clean}`;
}

/**
 * Résout une URL Google Drive (ou un ID de fichier Drive) vers une miniature exploitable.
 */
function resolveDriveImageUrl(
  urlOrId: string | null | undefined,
  size: 'w500' | 'w800' = 'w500'
): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http') && !trimmed.includes('drive.google.com')) {
    return trimmed;
  }
  if (!trimmed.includes('/')) {
    return `https://drive.google.com/thumbnail?id=${trimmed}&sz=${size}`;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) {
    return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=${size}`;
  }
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) {
    return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=${size}`;
  }
  return null;
}

/**
 * Formate un identifiant client (UUID ou numérique) en numéro court (#0FBCFA ou #0001)
 * pour l'affichage sur les cartes de collection.
 */
function formatSerial(id: string | number): string {
  const raw = String(id).trim();
  if (/^\d+$/.test(raw)) {
    return `#${raw.padStart(4, '0')}`;
  }
  return `#${raw.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

/**
 * Génère la bande MRZ (Machine Readable Zone) d'une carte d'identité Zenith Production.
 */
function buildMrzLine(name: string, company: string): string {
  const cleanName = (name || 'NOUVEAU CLIENT')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');
  const cleanCompany = (company || 'PARTICULIER')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');
  return `IDZENITH<<${cleanName}<<${cleanCompany}`.slice(0, 44).padEnd(44, '<');
}

/**
 * Répertoire d'administration des fiches clients :
 * - Vue Collection (cartes visuelles style Kiara) & Vue Liste (tableau fixe)
 * - Modale "Carte d'Identité — Zenith Production" pour créer / modifier une fiche
 */
export default function AdminClientsPage() {
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isFiltering, setIsFiltering] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [recontactFilter, setRecontactFilter] = useState<'regular' | 'recontact'>('regular');
  const [viewMode, setViewMode] = useState<'collection' | 'list'>('collection');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [siret, setSiret] = useState('');
  const [address, setAddress] = useState('');
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>({});
  const [activeSocialIds, setActiveSocialIds] = useState<ClientSocialId[]>([]);
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [toRecontact, setToRecontact] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<ClientDuplicateMatch[]>([]);
  const [ignoredDuplicateIds, setIgnoredDuplicateIds] = useState<number[]>([]);
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientProfile | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const isInitialMountRef = useRef(true);

  const loadClientsPage = useCallback(
    async (
      search: string,
      filter: 'regular' | 'recontact',
      offset: number,
      limit: number,
      append: boolean
    ) => {
      const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
      if (!supabase || !userId) return;
      const rawSearch = search.trim().replace(/[,%()]/g, ' ');

      let query = supabase
        .from('clients')
        .select(CLIENT_PUBLIC_COLUMNS, { count: 'exact' })
        .eq('user_id', userId);

      if (filter === 'recontact') {
        query = query.eq('to_recontact', true);
      }

      if (rawSearch) {
        query = query.or(
          `name.ilike.%${rawSearch}%,company.ilike.%${rawSearch}%,email.ilike.%${rawSearch}%,siret.ilike.%${rawSearch}%`
        );
      }

      const { data, count, error } = await query
        .order('name', { ascending: true })
        .range(offset, offset + limit - 1);

      if (error) {
        const isMissing =
          error.code === '42P01' || error.message.toLowerCase().includes('clients');
        setMissingTable(isMissing);
        return;
      }

      const rows = (data as ClientProfile[] | null) || [];
      const nextTotal = count ?? rows.length;
      setClients((prev) => {
        if (!append) return rows;
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...rows.filter((c) => !seen.has(c.id))];
      });
      setTotalCount(nextTotal);
      setHasMore(offset + rows.length < nextTotal);
      setMissingTable(false);
    },
    []
  );

  useEffect(() => {
    let active = true;
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    if (!supabase || !userId) return;

    supabase
      .from('clients')
      .select(CLIENT_PUBLIC_COLUMNS, { count: 'exact' })
      .eq('user_id', userId)
      .order('name', { ascending: true })
      .range(0, 24)
      .then(({ data, count, error }) => {
        if (!active) return;
        if (error) {
          const isMissing =
            error.code === '42P01' || error.message.toLowerCase().includes('clients');
          setMissingTable(isMissing);
          setIsLoading(false);
          return;
        }
        const rows = (data as ClientProfile[] | null) || [];
        const nextTotal = count ?? rows.length;
        setClients(rows);
        setTotalCount(nextTotal);
        setHasMore(rows.length < nextTotal);
        setMissingTable(false);
        setIsLoading(false);
      });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) accessTokenRef.current = session?.access_token ?? null;
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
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
      void loadClientsPage(searchQuery, recontactFilter, 0, 25, false).finally(() => {
        setIsFiltering(false);
      });
    }, 200);
  return () => clearTimeout(timer);
  }, [searchQuery, recontactFilter, loadClientsPage]);

  useEffect(() => {
    if (!hasMore || isLoading || isFiltering || isLoadingMore) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setIsLoadingMore(true);
          void loadClientsPage(searchQuery, recontactFilter, clients.length, 25, true).finally(() => {
            setIsLoadingMore(false);
          });
        }
      },
      { rootMargin: '220px' }
    );

    observer.observe(node);
  return () => observer.disconnect();
  }, [hasMore, isLoading, isFiltering, isLoadingMore, searchQuery, recontactFilter, clients.length, loadClientsPage]);

  useEffect(() => {
    if (!showForm) return;
    const hasInput =
      name.trim().length >= 3 ||
      email.trim().length >= 4 ||
      phone.replace(/\D/g, '').length >= 6 ||
      Object.values(socialLinks).some((v) => v.trim().length >= 2);

    if (!hasInput) {
      void Promise.resolve().then(() => setDuplicateMatches([]));
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setIsCheckingDuplicates(true);
      void (async () => {
        const token =
          accessTokenRef.current ??
          (await supabase.auth.getSession()).data.session?.access_token;
        const matches = await findPotentialClientDuplicates(
          {
            excludeId: editingId,
            name,
            email,
            phone,
            socialLinks,
          },
          token
        );
        if (!active) return;
        setDuplicateMatches(matches);
        setIsCheckingDuplicates(false);
      })();
    }, 900);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [showForm, editingId, name, email, phone, socialLinks]);

  function openNewForm() {
    setEditingId(undefined);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setSiret('');
    setAddress('');
    setSocialLinks({});
    setActiveSocialIds([]);
    setPhotoUrl('');
    setNotes('');
    setToRecontact(recontactFilter === 'recontact');
    setDuplicateMatches([]);
    setIgnoredDuplicateIds([]);
    setShowForm(true);
  }

  function openEditForm(c: ClientProfile) {
    const existingSocials: Record<string, string> = { ...(c.social_links ?? {}) };
    setEditingId(c.id);
    setName(c.name);
    setCompany(c.company ?? '');
    setEmail(c.email ?? '');
    setPhone(c.phone ?? '');
    setSiret(c.siret ?? '');
    setAddress(c.address ?? '');
    setSocialLinks(existingSocials);
    setActiveSocialIds(
      CLIENT_SOCIALS.map((n) => n.id).filter((id) => Boolean(existingSocials[id]?.trim()))
    );
    setPhotoUrl(c.photo_url ?? '');
    setNotes(c.notes ?? '');
    setToRecontact(Boolean(c.to_recontact));
    setDuplicateMatches([]);
    setIgnoredDuplicateIds([]);
    setShowForm(true);
  }

  async function handleMergeWithExisting(existing: ClientProfile) {
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const mergedSocials: Record<string, string> = { ...(existing.social_links ?? {}) };
    for (const [k, v] of Object.entries(socialLinks)) {
      if (v.trim()) mergedSocials[k] = v.trim();
    }

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await upsertAdminClient(
      {
        id: existing.id,
        name: existing.name || name,
        company: company.trim() || existing.company || '',
        email: email.trim() || existing.email || '',
        phone: phone.trim() || existing.phone || '',
        siret: siret.trim() || existing.siret || '',
        address: address.trim() || existing.address || '',
        social_links: mergedSocials,
        photo_url: photoUrl.trim() || existing.photo_url || '',
        notes: notes.trim() || existing.notes || '',
        to_recontact: toRecontact,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success && res.client) {
      const savedClient = res.client;
      const matchesFilter =
        recontactFilter === 'regular' || Boolean(savedClient.to_recontact);

      setClients((prev) => {
        if (!matchesFilter) {
          return prev.filter((item) => item.id !== savedClient.id);
        }
        const exists = prev.some((item) => item.id === savedClient.id);
        const next = exists
          ? prev.map((item) => (item.id === savedClient.id ? savedClient : item))
          : [...prev, savedClient];
        return next.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      });
      setShowForm(false);
      setDuplicateMatches([]);
      setFeedback({
        text: `Fiche « ${savedClient.name} » mise à jour (${
          savedClient.to_recontact ? 'À recontacter' : 'Client actif'
        }) sans doublon.`,
        type: 'success',
      });
    } else {
      setFeedback({ text: res.error || 'Erreur lors de la fusion.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await upsertAdminClient(
      {
        id: editingId,
        name,
        company,
        email,
        phone,
        siret,
        address,
        social_links: socialLinks,
        photo_url: photoUrl,
        notes,
        to_recontact: toRecontact,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success && res.client) {
      const savedClient = res.client;
      const matchesFilter =
        recontactFilter === 'regular' || Boolean(savedClient.to_recontact);

      setClients((prev) => {
        if (!matchesFilter) {
          return prev.filter((item) => item.id !== savedClient.id);
        }
        const exists = prev.some((item) => item.id === savedClient.id);
        const next = exists
          ? prev.map((item) => (item.id === savedClient.id ? savedClient : item))
          : [...prev, savedClient];
        return next.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      });
      if (!editingId && matchesFilter) {
        setTotalCount((c) => c + 1);
      } else if (editingId && !matchesFilter) {
        setTotalCount((c) => Math.max(0, c - 1));
      }
      setShowForm(false);
      setFeedback({
        text: editingId ? 'Carte d’identité client mise à jour.' : 'Client ajouté à la collection.',
        type: 'success',
      });
    } else {
      setFeedback({ text: res.error || 'Erreur lors de l’enregistrement.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const snapshot = clients;
    setDeleteTarget(null);
    setClients((prev) => prev.filter((c) => c.id !== target.id));
    setTotalCount((c) => Math.max(0, c - 1));

    const token =
      accessTokenRef.current ?? (await supabase.auth.getSession()).data.session?.access_token;
    const res = await deleteAdminClient(
      target.id,
      token,
      getActiveActorName(),
      target.name
    );
    if (res.success) {
      setFeedback({ text: `Fiche de « ${target.name} » supprimée.`, type: 'success' });
    } else {
      setClients(snapshot);
      setTotalCount(snapshot.length);
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  async function handleCopy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
    }
  }

  const previewPhotoUrl = resolveDriveImageUrl(photoUrl, 'w800');

  const socialPickerBlock = (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
          Réseaux sociaux
        </label>
        <span className="text-[10px] text-z-muted/70">
          @pseudo ou URL complète
        </span>
      </div>

      {activeSocialIds.length > 0 && (
        <div className="space-y-2">
          {activeSocialIds.map((netId) => {
            const net = CLIENT_SOCIALS.find((n) => n.id === netId);
            if (!net) return null;
            const Icon = net.icon;
            return (
              <div key={net.id} className="flex items-center gap-2">
                <div
                  className="w-9 h-9 rounded-lg bg-z-bg border border-z-border flex items-center justify-center text-z-muted shrink-0"
                  title={net.label}
                >
                  <Icon size={16} />
                </div>
                <input
                  type="text"
                  value={socialLinks[net.id] || ''}
                  onChange={(e) =>
                    setSocialLinks((prev) => ({ ...prev, [net.id]: e.target.value }))
                  }
                  placeholder={net.placeholder}
                  className="flex-1 bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSocialLinks((prev) => {
                      const next = { ...prev };
                      delete next[net.id];
                      return next;
                    });
                    setActiveSocialIds((prev) => prev.filter((id) => id !== net.id));
                  }}
                  title={`Retirer ${net.label}`}
                  className="w-9 h-9 rounded-lg border border-transparent text-z-muted hover:text-red-400 hover:bg-red-400/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {CLIENT_SOCIALS.some((n) => !activeSocialIds.includes(n.id)) && (
        <div className="flex flex-wrap gap-1.5">
          {CLIENT_SOCIALS.filter((n) => !activeSocialIds.includes(n.id)).map((net) => {
            const Icon = net.icon;
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => setActiveSocialIds((prev) => [...prev, net.id])}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-z-border hover:border-z-blue/50 bg-z-bg/60 hover:bg-z-blue/10 text-[11px] font-medium text-z-muted hover:text-white cursor-pointer transition-colors"
              >
                <Plus size={12} className="text-z-blue" />
                <Icon size={13} />
                {net.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Comptabilité &amp; Répertoire
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Users className="text-z-blue" size={26} />
            Fiches Clients
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Cartes d&apos;identité clients Zenith Production et contacts à recontacter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="relative w-48 sm:w-60">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-z-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nom, société, Instagram..."
              className="w-full bg-z-card border border-z-border rounded-lg py-2 pl-8 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>

          {recontactFilter !== 'recontact' && (
            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === 'collection' ? 'list' : 'collection'))
              }
              title={viewMode === 'collection' ? 'Passer en vue Liste' : 'Passer en vue Cartes'}
              aria-label="Basculer entre vue Cartes et vue Liste"
              aria-pressed={viewMode === 'list'}
              className="relative inline-flex items-center bg-z-card border border-z-border hover:border-z-blue/50 rounded-lg p-1 cursor-pointer transition-colors"
            >
              <span
                aria-hidden="true"
                className={`absolute top-1 bottom-1 w-8 rounded-md bg-z-blue shadow transition-transform duration-200 ${
                  viewMode === 'list' ? 'translate-x-8' : 'translate-x-0'
                }`}
              />
              <span
                className={`relative z-10 w-8 h-7 inline-flex items-center justify-center transition-colors ${
                  viewMode === 'collection' ? 'text-white' : 'text-z-muted'
                }`}
              >
                <LayoutGrid size={13} />
              </span>
              <span
                className={`relative z-10 w-8 h-7 inline-flex items-center justify-center transition-colors ${
                  viewMode === 'list' ? 'text-white' : 'text-z-muted'
                }`}
              >
                <List size={13} />
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={missingTable}
            onClick={openNewForm}
            className="btn-blue px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Plus size={15} /> Nouveau Client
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
            Table clients manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">clients</code> dans Supabase SQL Editor pour activer les fiches clients.
          </p>
        </div>
      )}

      {/* BARRE DE FILTRES STATUT CLIENT */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center gap-1.5 bg-z-card border border-z-border rounded-lg p-1"
          role="group"
          aria-label="Filtrer par catégorie client"
        >
          {(
            [
              { id: 'regular', label: 'Clients' },
              { id: 'recontact', label: 'À recontacter' },
            ] as const
          ).map((opt) => {
            const active = recontactFilter === opt.id;
  return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  if (recontactFilter !== opt.id) {
                    setIsFiltering(true);
                    setRecontactFilter(opt.id);
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? opt.id === 'recontact'
                      ? 'bg-amber-500 text-[#090D16] shadow'
                      : 'bg-z-blue text-white shadow'
                    : 'text-z-muted hover:text-white'
                }`}
              >
                {opt.id === 'recontact' && <PhoneCall size={12} />}
                {opt.label}
              </button>
            );
          })}
        </div>

        <span className="font-mono tabular-nums text-xs text-z-muted px-1">
          {clients.length} / {totalCount} fiche{totalCount > 1 ? 's' : ''}
        </span>
      </div>

      {/* VUE COLLECTION STYLE KIARA (uniquement pour Clients) */}
      {recontactFilter !== 'recontact' && viewMode === 'collection' ? (
        <section className="space-y-4">
          {isLoading || isFiltering ? (
            <div className="flex flex-wrap gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="w-[168px] sm:w-[184px] space-y-2 animate-pulse">
                  <div className="w-[168px] sm:w-[184px] h-[228px] sm:h-[248px] rounded-2xl bg-z-card border border-z-border" />
                  <div className="h-10 w-full rounded-xl bg-z-card border border-z-border" />
                </div>
              ))}
            </div>
          ) : clients.length === 0 ? (
            <div className="bg-z-card border border-z-border rounded-xl p-12 text-center text-z-muted">
              <Users size={40} className="mx-auto text-z-muted/30 mb-3" />
              <p className="text-xs">
                {searchQuery.trim()
                  ? 'Aucun client ne correspond à cette recherche.'
                  : 'Aucun client enregistré pour le moment.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-5">
              {clients.map((c) => {
                const imgSrc = resolveDriveImageUrl(c.photo_url);
  return (
                  <div
                    key={c.id}
                    className="group w-[168px] sm:w-[184px] flex flex-col gap-0 shrink-0 rounded-2xl shadow-lg transition-transform duration-150 hover:-translate-y-1 will-change-transform"
                  >
                    {/* Carte Collector style Kiara — taille fixe, collée à sa barre d'actions */}
                    <button
                      type="button"
                      onClick={() => openEditForm(c)}
                      className="relative w-[168px] sm:w-[184px] h-[228px] sm:h-[248px] shrink-0 text-left rounded-t-2xl p-[2px] pb-0 bg-gradient-to-br from-z-blue/75 via-cyan-400/40 to-amber-400/55 hover:from-z-blue hover:via-cyan-300 hover:to-amber-300 cursor-pointer focus:outline-none"
                    >
                      <div className="relative w-full h-full rounded-t-[14px] overflow-hidden bg-[#090D16]">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={c.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(45,127,249,0.22),rgba(9,13,22,0.96))] px-3 text-center">
                            <span className="font-martyric text-5xl text-white/15 select-none leading-none">
                              Z
                            </span>
                            <span className="mt-2 font-display font-bold text-lg text-white/75 tracking-wider">
                              {c.name
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((w) => w[0]?.toUpperCase())
                                .join('')}
                            </span>
                          </div>
                        )}

                        {/* Dégradés haut / bas pour lisibilité */}
                        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/85 via-black/40 to-transparent pointer-events-none" />
                        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/95 via-black/55 to-transparent pointer-events-none" />

                        {/* En-tête carte : Nom + badge Z */}
                        <div className="absolute top-2.5 inset-x-2.5 flex items-start justify-between gap-1.5">
                          <p
                            className="font-display font-bold text-base sm:text-lg text-white leading-tight truncate drop-shadow"
                            title={c.name}
                          >
                            {c.name}
                          </p>
                          <span
                            className="w-6 h-6 rounded-full bg-z-blue border border-white/30 flex items-center justify-center shrink-0 shadow-md"
                            title="Carte Zenith Production"
                          >
                            <span className="font-martyric text-xs text-white leading-none">Z</span>
                          </span>
                        </div>

                        {/* Pied de carte : Badge À recontacter + Société/Club */}
                        <div className="absolute bottom-2.5 inset-x-2.5 space-y-1">
                          {c.to_recontact && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/95 text-[#090D16] font-bold text-[9px] uppercase tracking-wider shadow">
                              <PhoneCall size={9} />
                              À recontacter
                            </span>
                          )}
                          <p
                            className="text-xs sm:text-sm text-white/90 truncate font-semibold drop-shadow"
                            title={c.company || 'Particulier'}
                          >
                            {c.company || 'Particulier'}
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* Barre d'actions rapide collée directement sous la photo */}
                    <div className="h-10 w-full flex items-center justify-between gap-1 px-2.5 rounded-b-2xl bg-z-card border border-t-0 border-z-border text-xs">
                      <div className="flex items-center gap-1 min-w-0">
                        {c.email && (
                          <a
                            href={`mailto:${c.email}`}
                            title={c.email}
                            className="p-1.5 rounded-lg text-z-muted hover:text-z-blue hover:bg-white/5 transition-colors"
                          >
                            <Mail size={13} />
                          </a>
                        )}
                        {c.phone && (
                          <a
                            href={`tel:${c.phone.replace(/\s+/g, '')}`}
                            title={c.phone}
                            className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 transition-colors"
                          >
                            <Phone size={13} />
                          </a>
                        )}
                        {!c.email && !c.phone && (
                          <div className="flex items-center gap-1 min-w-0">
                            {CLIENT_SOCIALS.filter((n) => c.social_links?.[n.id]?.trim()).length >
                            0 ? (
                              CLIENT_SOCIALS.filter((n) => c.social_links?.[n.id]?.trim()).map(
                                (net) => {
                                  const Icon = net.icon;
                                  const rawVal = c.social_links![net.id]!;
  return (
                                    <a
                                      key={net.id}
                                      href={resolveClientSocialUrl(net, rawVal)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title={`${net.label} : ${rawVal}`}
                                      className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 transition-colors"
                                    >
                                      <Icon size={13} />
                                    </a>
                                  );
                                }
                              )
                            ) : (
                              <span className="text-[10px] font-mono text-z-muted/65 px-1 truncate">
                                Aucun contact
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(c)}
                          title="Ouvrir la carte d'identité"
                          className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          title="Supprimer"
                          className="p-1.5 rounded-lg text-red-400/80 hover:text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* VUE LISTE (TABLEAU FIXE) */
        <section className="bg-z-card border border-z-border rounded-xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            {recontactFilter === 'recontact' ? (
              <table className="w-full text-left border-collapse table-fixed min-w-[640px]">
                <thead>
                  <tr className="bg-white/5 border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    <th className="p-4 font-bold w-[30%]">Nom &amp; Société</th>
                    <th className="p-4 font-bold w-[32%]">Coordonnées</th>
                    <th className="p-4 font-bold w-[26%]">Réseaux</th>
                    <th className="p-4 font-bold w-[12%] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-z-border text-xs">
                  {isLoading || isFiltering ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="p-4">
                          <div className="h-4 w-36 bg-amber-500/15 rounded mb-1.5" />
                          <div className="h-3 w-28 bg-white/10 rounded" />
                        </td>
                        <td className="p-4">
                          <div className="h-3 w-44 bg-white/10 rounded mb-1.5" />
                          <div className="h-3 w-28 bg-white/10 rounded" />
                        </td>
                        <td className="p-4">
                          <div className="h-3 w-28 bg-white/10 rounded" />
                        </td>
                        <td className="p-4 text-right">
                          <div className="inline-flex gap-1.5">
                            <div className="h-8 w-8 bg-white/10 rounded-lg" />
                            <div className="h-8 w-8 bg-red-500/10 rounded-lg" />
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : clients.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-12 text-center text-z-muted">
                        <PhoneCall size={36} className="mx-auto text-z-muted/30 mb-3" />
                        {searchQuery.trim()
                          ? 'Aucun contact à recontacter ne correspond à cette recherche.'
                          : 'Aucun client à recontacter pour le moment.'}
                      </td>
                    </tr>
                  ) : (
                    clients.map((c) => {
                      const activeSocials = CLIENT_SOCIALS.filter((n) =>
                        c.social_links?.[n.id]?.trim()
                      );
  return (
                        <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="p-4">
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate" title={c.name}>
                                {c.name}
                              </p>
                              <p className="text-z-muted truncate mt-0.5" title={c.company || ''}>
                                {c.company || 'Particulier'}
                              </p>
                            </div>
                          </td>
                          <td className="p-4 space-y-1">
                            {c.email ? (
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Mail size={12} className="text-z-blue shrink-0" />
                                <a
                                  href={`mailto:${c.email}`}
                                  className="text-z-text/85 hover:text-z-blue truncate"
                                  title={c.email}
                                >
                                  {c.email}
                                </a>
                              </div>
                            ) : (
                              <span className="text-z-muted/50">—</span>
                            )}
                            {c.phone && (
                              <div className="flex items-center gap-1.5">
                                <Phone size={12} className="text-z-blue shrink-0" />
                                <a
                                  href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                  className="text-z-muted hover:text-white tabular-nums"
                                >
                                  {c.phone}
                                </a>
                              </div>
                            )}
                          </td>
                          <td className="p-4">
                            {activeSocials.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {activeSocials.map((net) => {
                                  const Icon = net.icon;
                                  const rawVal = c.social_links![net.id]!;
  return (
                                    <a
                                      key={net.id}
                                      href={resolveClientSocialUrl(net, rawVal)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors max-w-[160px] ${net.badgeClass}`}
                                      title={`${net.label} : ${rawVal}`}
                                    >
                                      <Icon size={12} className="shrink-0" />
                                      <span className="truncate">
                                        {formatClientSocialLabel(net.id, rawVal)}
                                      </span>
                                    </a>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-z-muted/50">—</span>
                            )}
                          </td>
                          <td className="p-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditForm(c)}
                                title="Modifier"
                                className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer transition-colors"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                title="Supprimer"
                                className="p-2 rounded-lg border border-z-border bg-z-bg text-red-400 hover:bg-red-500/10 cursor-pointer transition-colors"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse table-fixed min-w-[740px]">
                <thead>
                  <tr className="bg-white/5 border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                    <th className="p-4 font-bold w-[28%]">Client / Société</th>
                    <th className="p-4 font-bold w-[30%]">Coordonnées</th>
                    <th className="p-4 font-bold w-[18%]">SIRET</th>
                    <th className="p-4 font-bold w-[14%]">Adresse</th>
                    <th className="p-4 font-bold w-[10%] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-z-border text-xs">
                  {isLoading || isFiltering ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td className="p-4">
                          <div className="h-4 w-36 bg-z-blue/15 rounded mb-1.5" />
                          <div className="h-3 w-28 bg-white/10 rounded" />
                        </td>
                        <td className="p-4">
                          <div className="h-3 w-44 bg-white/10 rounded mb-1.5" />
                          <div className="h-3 w-28 bg-white/10 rounded" />
                        </td>
                        <td className="p-4">
                          <div className="h-3 w-32 bg-white/10 rounded" />
                        </td>
                        <td className="p-4">
                          <div className="h-3 w-20 bg-white/10 rounded" />
                        </td>
                        <td className="p-4 text-right">
                          <div className="inline-flex gap-1.5">
                            <div className="h-8 w-8 bg-white/10 rounded-lg" />
                            <div className="h-8 w-8 bg-red-500/10 rounded-lg" />
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : clients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-12 text-center text-z-muted">
                        <Users size={40} className="mx-auto text-z-muted/30 mb-3" />
                        Aucun client enregistré pour le moment.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {clients.map((c) => {
                        const imgSrc = resolveDriveImageUrl(c.photo_url);
                        const activeSocials = CLIENT_SOCIALS.filter((n) =>
                          c.social_links?.[n.id]?.trim()
                        );
  return (
                          <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                            <td className="p-4">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-9 h-9 rounded-lg overflow-hidden bg-z-bg border border-z-border shrink-0 flex items-center justify-center">
                                  {imgSrc ? (
                                    <img src={imgSrc} alt={c.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <span className="font-martyric text-sm text-z-blue">Z</span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <p className="font-bold text-white truncate" title={c.name}>
                                      {c.name}
                                    </p>
                                    {c.to_recontact && (
                                      <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-[9px] font-sub font-bold uppercase tracking-wider text-amber-300">
                                        À recontacter
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-z-muted truncate mt-0.5" title={c.company || ''}>
                                    {c.company || 'Particulier'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="p-4 space-y-1">
                              {c.email ? (
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <Mail size={12} className="text-z-blue shrink-0" />
                                  <a
                                    href={`mailto:${c.email}`}
                                    className="text-z-text/85 hover:text-z-blue truncate"
                                    title={c.email}
                                  >
                                    {c.email}
                                  </a>
                                </div>
                              ) : (
                                <span className="text-z-muted/50">—</span>
                              )}
                              {c.phone && (
                                <div className="flex items-center gap-1.5">
                                  <Phone size={12} className="text-z-blue shrink-0" />
                                  <a
                                    href={`tel:${c.phone.replace(/\s+/g, '')}`}
                                    className="text-z-muted hover:text-white tabular-nums"
                                  >
                                    {c.phone}
                                  </a>
                                </div>
                              )}
                              {activeSocials.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {activeSocials.map((net) => {
                                    const Icon = net.icon;
                                    const rawVal = c.social_links![net.id]!;
  return (
                                      <a
                                        key={net.id}
                                        href={resolveClientSocialUrl(net, rawVal)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] transition-colors ${net.badgeClass}`}
                                        title={`${net.label} : ${rawVal}`}
                                      >
                                        <Icon size={11} className="shrink-0" />
                                        <span className="truncate max-w-[100px]">
                                          {formatClientSocialLabel(net.id, rawVal)}
                                        </span>
                                      </a>
                                    );
                                  })}
                                </div>
                              )}
                            </td>
                            <td className="p-4">
                              {c.siret ? (
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`siret-${c.id}`, c.siret!)}
                                  title="Copier le SIRET"
                                  className="inline-flex items-center gap-1.5 font-mono text-[11px] text-z-text/85 hover:text-z-blue cursor-pointer truncate max-w-full"
                                >
                                  {copiedId === `siret-${c.id}` ? (
                                    <Check size={12} className="text-emerald-400 shrink-0" />
                                  ) : (
                                    <Copy size={12} className="text-z-muted shrink-0" />
                                  )}
                                  <span className="truncate">{c.siret}</span>
                                </button>
                              ) : (
                                <span className="text-z-muted/50">—</span>
                              )}
                            </td>
                            <td className="p-4">
                              <p className="text-z-muted truncate" title={c.address || ''}>
                                {c.address || '—'}
                              </p>
                            </td>
                            <td className="p-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditForm(c)}
                                  title="Modifier"
                                  className="p-2 rounded-lg border border-z-border bg-z-bg text-z-muted hover:text-white hover:border-z-blue/40 cursor-pointer transition-colors"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(c)}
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
                    </>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {hasMore && (
        <div ref={sentinelRef} className="py-4 flex items-center justify-center text-xs text-z-muted">
          {isLoadingMore ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 size={14} className="animate-spin text-z-blue" />
              Chargement des 25 fiches suivantes...
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsLoadingMore(true);
                void loadClientsPage(searchQuery, recontactFilter, clients.length, 25, true).finally(() => {
                  setIsLoadingMore(false);
                });
              }}
              className="px-4 py-1.5 rounded-lg border border-z-border bg-z-card hover:border-z-blue/40 text-z-muted hover:text-white transition-colors cursor-pointer"
            >
              Afficher 25 résultats suivants ({clients.length} / {totalCount})
            </button>
          )}
        </div>
      )}

      {/* MODALE CARTE D'IDENTITÉ — ZENITH PRODUCTION */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-start justify-center p-3 pt-6 sm:p-6 sm:pt-12 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Carte d'identité client Zenith Production"
        >
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-3xl rounded-2xl p-[2px] bg-gradient-to-br from-z-blue/80 via-cyan-400/40 to-amber-400/50 shadow-[0_30px_90px_rgba(0,0,0,0.85)]"
          >
            <div className="rounded-[14px] bg-[#0B101B] overflow-hidden relative">
              {/* Filigrane subtil en fond */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -bottom-10 font-martyric text-[160px] text-white/[0.02] select-none leading-none"
              >
                Z
              </div>

              {/* Bandeau officiel République de Zenith Production */}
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
                    <div className="flex items-center gap-2">
                      <span className="font-martyric text-lg tracking-wider text-white leading-none">
                        ZENITH PRODUCTION
                      </span>
                      <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-z-blue/15 border border-z-blue/30 text-[9px] font-mono uppercase tracking-widest text-z-blue">
                        <ShieldCheck size={10} /> Officiel
                      </span>
                    </div>
                    <p className="text-[10px] font-sub uppercase tracking-[0.25em] text-z-muted mt-0.5">
                      Carte Nationale d&apos;Identité Client · {editingId ? formatSerial(editingId) : 'NOUVEAU TITRE'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  aria-label="Fermer la carte"
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-z-muted hover:text-white cursor-pointer transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Corps de la fiche */}
              <div className="p-5 sm:p-6 space-y-5 relative z-10">
                {/* Catégorie tout en haut pour être saisie en premier */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 block">
                      Catégorie / Suivi
                    </label>
                    {isCheckingDuplicates && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono text-z-muted">
                        <Loader2 size={10} className="animate-spin text-z-blue" />
                        Vérification doublons...
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setToRecontact(false)}
                      className={`px-3 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors focus:outline-none ${
                        !toRecontact
                          ? 'bg-z-blue/15 border-z-blue text-white'
                          : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                      }`}
                    >
                      Client actif
                    </button>
                    <button
                      type="button"
                      onClick={() => setToRecontact(true)}
                      className={`px-3 py-2 rounded-lg border text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus:outline-none ${
                        toRecontact
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                      }`}
                    >
                      <PhoneCall size={13} />
                      À recontacter
                    </button>
                  </div>
                </div>

                {/* Alerte doublon potentiel */}
                {duplicateMatches.filter((m) => !ignoredDuplicateIds.includes(m.client.id)).length >
                  0 && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-300">
                      <AlertTriangle size={15} className="shrink-0" />
                      <p className="text-xs font-bold uppercase tracking-wider">
                        Attention : une fiche correspondante existe déjà
                      </p>
                    </div>

                    <div className="space-y-2">
                      {duplicateMatches
                        .filter((m) => !ignoredDuplicateIds.includes(m.client.id))
                        .map(({ client: existing, reasons }) => (
                          <div
                            key={existing.id}
                            className="rounded-lg bg-[#090D16]/90 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-sm text-white">
                                  {existing.name}
                                </span>
                                {existing.company && (
                                  <span className="text-xs text-z-muted">
                                    · {existing.company}
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                    existing.to_recontact
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-z-blue/20 text-z-blue border border-z-blue/30'
                                  }`}
                                >
                                  {existing.to_recontact ? 'À recontacter' : 'Client actif'}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {reasons.map((r) => (
                                  <span
                                    key={r}
                                    className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 text-[10px] font-medium"
                                  >
                                    {r}
                                  </span>
                                ))}
                                {existing.email && (
                                  <span className="text-[11px] text-z-muted truncate">
                                    {existing.email}
                                  </span>
                                )}
                                {existing.phone && (
                                  <span className="text-[11px] text-z-muted tabular-nums">
                                    {existing.phone}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleMergeWithExisting(existing)}
                                disabled={isSaving}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#090D16] text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <ArrowRightLeft size={11} />
                                {toRecontact && !existing.to_recontact
                                  ? 'Migrer vers À recontacter'
                                  : 'Fusionner & mettre à jour'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditForm(existing)}
                                className="px-2.5 py-1.5 rounded-lg border border-z-border bg-z-card hover:text-white text-[10px] font-bold uppercase tracking-wider text-z-muted cursor-pointer transition-colors"
                              >
                                Ouvrir
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setIgnoredDuplicateIds((prev) => [...prev, existing.id])
                                }
                                className="px-2 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider text-z-muted/70 hover:text-white cursor-pointer"
                              >
                                Ignorer
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {toRecontact ? (
                  /* Formulaire simplifié pour les clients à recontacter (sans photo, adresse, SIRET ni notes) */
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                          Nom &amp; Prénom *
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ex : Jean Dupont"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-semibold text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                          <Building2 size={11} className="text-z-blue" />
                          Société / Club / Association
                        </label>
                        <input
                          type="text"
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder="Ex : Châlons Bowling"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                          <Mail size={11} className="text-z-blue" />
                          E-mail
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="contact@client.fr"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                          <Phone size={11} className="text-z-blue" />
                          Téléphone
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="06 12 34 56 78"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>
                    </div>

                    {socialPickerBlock}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                    {/* Colonne Gauche : Photo d'identité Google Drive */}
                    <div className="md:col-span-4 flex flex-col gap-3">
                      <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-white/15 bg-[#070A12] shadow-inner group">
                        {previewPhotoUrl ? (
                          <img
                            src={previewPhotoUrl}
                            alt={name || 'Aperçu photo client'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-center p-4 bg-[radial-gradient(circle_at_50%_40%,rgba(45,127,249,0.18),transparent_70%)]">
                            <span className="font-martyric text-6xl text-white/15 leading-none select-none">
                              Z
                            </span>
                            <ImageIcon size={22} className="text-z-blue/60 mt-3 mb-1.5" />
                            <p className="text-[11px] text-z-muted">
                              Photo d&apos;identité Drive
                            </p>
                          </div>
                        )}

                        {/* Badge Z incrusté sur la photo */}
                        <div className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-z-blue/90 border border-white/30 flex items-center justify-center shadow">
                          <span className="font-martyric text-sm text-white leading-none">Z</span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1.5">
                          <ImageIcon size={11} className="text-z-blue" />
                          Image Google Drive / URL
                        </label>
                        <input
                          type="text"
                          value={photoUrl}
                          onChange={(e) => setPhotoUrl(e.target.value)}
                          placeholder="https://drive.google.com/file/d/..."
                          className="w-full bg-z-bg border border-z-border rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Colonne Droite : État civil & Coordonnées */}
                    <div className="md:col-span-8 space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                            Nom &amp; Prénom *
                          </label>
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Ex : Jean Dupont"
                            className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-semibold text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                            <Building2 size={11} className="text-z-blue" />
                            Société / Club / Association
                          </label>
                          <input
                            type="text"
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            placeholder="Ex : Châlons Bowling"
                            className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                            <Mail size={11} className="text-z-blue" />
                            E-mail
                          </label>
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="contact@client.fr"
                            className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                            <Phone size={11} className="text-z-blue" />
                            Téléphone
                          </label>
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="06 12 34 56 78"
                            className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                          SIRET / N° TVA
                        </label>
                        <input
                          type="text"
                          value={siret}
                          onChange={(e) => setSiret(e.target.value)}
                          placeholder="123 456 789 00012"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                          <MapPin size={11} className="text-z-blue" />
                          Adresse
                        </label>
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="12 rue de la Paix, 51000 Châlons-en-Champagne"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      {socialPickerBlock}

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                          Notes / Préférences
                        </label>
                        <input
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Paiement 30j, formats préférés..."
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bande MRZ + Actions de validation */}
              <div className="px-5 py-3.5 bg-[#070A12] border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="font-mono text-[10px] tracking-[0.18em] text-z-muted/60 truncate select-none">
                  {buildMrzLine(name, company)}
                </p>

                <div className="flex items-center gap-2.5 self-end sm:self-auto shrink-0">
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
                    {editingId ? 'Mettre à jour' : 'Délivrer la carte'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Supprimer la fiche de « ${deleteTarget.name} » ?`
            : 'Supprimer ce client ?'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

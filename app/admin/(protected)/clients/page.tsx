'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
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
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Image as ImageIcon,
  MapPin,
  Building2,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import {
  getAdminClients,
  upsertAdminClient,
  deleteAdminClient,
  type ClientProfile,
} from '@/app/actions/clients';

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
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'collection' | 'list'>('collection');
  const [currentPage, setCurrentPage] = useState(1);
  const [listPageSize, setListPageSize] = useState(6);
  const [collectionPageSize, setCollectionPageSize] = useState(12);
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
  const [tiimeClientRef, setTiimeClientRef] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientProfile | null>(null);
  const accessTokenRef = useRef<string | null>(null);

  useEffect(() => {
    const computeSizes = () => {
      if (window.innerWidth < 768) {
        setListPageSize(6);
        setCollectionPageSize(6);
      } else {
        const rows = Math.floor((window.innerHeight - 360) / 68);
        setListPageSize(Math.max(5, Math.min(9, rows)));
        setCollectionPageSize(window.innerWidth >= 1280 ? 12 : 8);
      }
    };
    computeSizes();
    window.addEventListener('resize', computeSizes);
    return () => window.removeEventListener('resize', computeSizes);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      accessTokenRef.current = session?.access_token ?? null;
      getAdminClients(session?.access_token).then((res) => {
        if (!active) return;
        setClients(res.clients);
        setMissingTable(res.missingTable);
        setIsLoading(false);
      });
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.company, c.email, c.phone, c.siret, c.tiime_client_ref, c.address]
        .filter(Boolean)
        .some((val) => (val ?? '').toLowerCase().includes(q))
    );
  }, [clients, searchQuery]);

  const activePageSize = viewMode === 'collection' ? collectionPageSize : listPageSize;
  const totalPages = Math.max(1, Math.ceil(filteredClients.length / activePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (safePage - 1) * activePageSize;
    return filteredClients.slice(start, start + activePageSize);
  }, [filteredClients, safePage, activePageSize]);

  function openNewForm() {
    setEditingId(undefined);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setSiret('');
    setAddress('');
    setTiimeClientRef('');
    setPhotoUrl('');
    setNotes('');
    setShowForm(true);
  }

  function openEditForm(c: ClientProfile) {
    setEditingId(c.id);
    setName(c.name);
    setCompany(c.company ?? '');
    setEmail(c.email ?? '');
    setPhone(c.phone ?? '');
    setSiret(c.siret ?? '');
    setAddress(c.address ?? '');
    setTiimeClientRef(c.tiime_client_ref ?? '');
    setPhotoUrl(c.photo_url ?? '');
    setNotes(c.notes ?? '');
    setShowForm(true);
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
        tiime_client_ref: tiimeClientRef,
        photo_url: photoUrl,
        notes,
        actor: getActiveActorName(),
      },
      token
    );

    if (res.success && res.client) {
      const savedClient = res.client;
      setClients((prev) => {
        const next = editingId
          ? prev.map((item) => (item.id === savedClient.id ? savedClient : item))
          : [...prev, savedClient];
        return next.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      });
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
            Cartes d&apos;identité clients Zenith Production, coordonnées de facturation et références Tiime.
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
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Nom, société, SIRET..."
              className="w-full bg-z-card border border-z-border rounded-lg py-2 pl-8 pr-3 text-xs text-white placeholder:text-z-muted/50 focus:border-z-blue focus:outline-none"
            />
          </div>

          <div
            className="inline-flex items-center bg-z-card border border-z-border rounded-lg p-0.5"
            role="group"
            aria-label="Mode d'affichage"
          >
            <button
              type="button"
              onClick={() => {
                setViewMode('collection');
                setCurrentPage(1);
              }}
              title="Vue Collection (cartes)"
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'collection'
                  ? 'bg-z-blue text-white shadow'
                  : 'text-z-muted hover:text-white'
              }`}
            >
              <LayoutGrid size={13} />
              <span className="hidden sm:inline">Cartes</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setCurrentPage(1);
              }}
              title="Vue Liste"
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-z-blue text-white shadow'
                  : 'text-z-muted hover:text-white'
              }`}
            >
              <List size={13} />
              <span className="hidden sm:inline">Liste</span>
            </button>
          </div>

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

      {/* VUE COLLECTION STYLE KIARA */}
      {viewMode === 'collection' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between text-xs text-z-muted px-1">
            <span className="font-mono tabular-nums">
              {filteredClients.length} carte{filteredClients.length > 1 ? 's' : ''}
            </span>
            {!isLoading && filteredClients.length > 0 && (
              <span className="tabular-nums">
                Page {safePage}/{totalPages}
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-2 animate-pulse">
                  <div className="aspect-[3/4] rounded-2xl bg-z-card border border-z-border" />
                  <div className="h-8 rounded-xl bg-z-card border border-z-border" />
                </div>
              ))}
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="bg-z-card border border-z-border rounded-xl p-12 text-center text-z-muted">
              <Users size={40} className="mx-auto text-z-muted/30 mb-3" />
              <p className="text-xs">Aucun client enregistré pour le moment.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {paginatedClients.map((c) => {
                const imgSrc = resolveDriveImageUrl(c.photo_url);
                return (
                  <div key={c.id} className="group flex flex-col gap-2">
                    {/* Carte Collector style Kiara */}
                    <button
                      type="button"
                      onClick={() => openEditForm(c)}
                      className="relative aspect-[3/4] w-full text-left rounded-2xl p-[2px] bg-gradient-to-br from-z-blue/75 via-cyan-400/40 to-amber-400/55 hover:from-z-blue hover:via-cyan-300 hover:to-amber-300 shadow-lg transition-transform duration-150 hover:-translate-y-1 cursor-pointer focus:outline-none will-change-transform"
                    >
                      <div className="relative w-full h-full rounded-[14px] overflow-hidden bg-[#090D16]">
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
                            className="font-display font-bold text-xs sm:text-sm text-white leading-tight truncate drop-shadow"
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

                        {/* Pied de carte : Société/Club + N° série */}
                        <div className="absolute bottom-2.5 inset-x-2.5 flex items-end justify-between gap-1.5">
                          <p
                            className="text-[10px] text-white/85 truncate font-medium"
                            title={c.company || 'Particulier'}
                          >
                            {c.company || 'Particulier'}
                          </p>
                          <span className="text-[10px] font-mono text-white/70 shrink-0 tabular-nums">
                            {formatSerial(c.id)}
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Barre d'actions rapide sous la carte */}
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-z-card border border-z-border text-xs">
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
                          <span className="text-[10px] font-mono text-z-muted/60 px-1 truncate">
                            {c.tiime_client_ref || 'Fiche Z'}
                          </span>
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

          {!isLoading && filteredClients.length > 0 && (
            <div className="px-4 py-3 rounded-xl bg-z-card border border-z-border flex items-center justify-between gap-4 text-xs text-z-muted">
              <span className="tabular-nums">
                {filteredClients.length} carte{filteredClients.length > 1 ? 's' : ''} · Page {safePage}/{totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Page précédente"
                  className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Page suivante"
                  className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* VUE LISTE (TABLEAU FIXE) */
        <section className="bg-z-card border border-z-border rounded-xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse table-fixed min-w-[740px]">
              <thead>
                <tr className="bg-white/5 border-b border-z-border font-sub text-[10px] uppercase tracking-widest text-z-muted">
                  <th className="p-4 font-bold w-[28%]">Client / Société</th>
                  <th className="p-4 font-bold w-[30%]">Coordonnées</th>
                  <th className="p-4 font-bold w-[20%]">SIRET &amp; Tiime</th>
                  <th className="p-4 font-bold w-[12%]">Adresse</th>
                  <th className="p-4 font-bold w-[10%] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-z-border text-xs">
                {isLoading ? (
                  Array.from({ length: listPageSize }).map((_, idx) => (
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
                ) : filteredClients.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-12 text-center text-z-muted">
                      <Users size={40} className="mx-auto text-z-muted/30 mb-3" />
                      Aucun client enregistré pour le moment.
                    </td>
                  </tr>
                ) : (
                  <>
                    {paginatedClients.map((c) => {
                      const imgSrc = resolveDriveImageUrl(c.photo_url);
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
                                <p className="font-bold text-white truncate" title={c.name}>
                                  {c.name}
                                </p>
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
                            {c.tiime_client_ref && (
                              <p className="text-[10px] font-mono text-z-blue mt-0.5 truncate">
                                Tiime : {c.tiime_client_ref}
                              </p>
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
                    {Array.from({
                      length: Math.max(0, listPageSize - paginatedClients.length),
                    }).map((_, idx) => (
                      <tr key={`spacer-${idx}`} aria-hidden="true" className="select-none pointer-events-none">
                        <td colSpan={5} className="p-4">
                          <p className="font-bold invisible">&nbsp;</p>
                          <p className="mt-0.5 invisible">&nbsp;</p>
                        </td>
                      </tr>
                    ))}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {!isLoading && filteredClients.length > 0 && (
            <div className="px-4 py-3 border-t border-z-border bg-white/[0.02] flex items-center justify-between gap-4 text-xs text-z-muted">
              <span className="tabular-nums">
                {filteredClients.length} client{filteredClients.length > 1 ? 's' : ''} · Page {safePage}/{totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  aria-label="Page précédente"
                  className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Page suivante"
                  className="w-8 h-8 rounded-lg border border-z-border bg-z-bg flex items-center justify-center hover:text-white hover:border-z-blue/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* MODALE CARTE D'IDENTITÉ — ZENITH PRODUCTION */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Carte d'identité client Zenith Production"
        >
          <form
            onSubmit={handleSubmit}
            className="relative w-full max-w-3xl rounded-2xl p-[2px] bg-gradient-to-br from-z-blue/80 via-cyan-400/40 to-amber-400/50 shadow-[0_30px_90px_rgba(0,0,0,0.85)] my-auto"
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

              {/* Corps de la Carte d'Identité */}
              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 relative z-10">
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
                    <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5 flex items-center gap-1">
                      <MapPin size={11} className="text-z-blue" />
                      Adresse de facturation
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="12 rue de la Paix, 51000 Châlons-en-Champagne"
                      className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                      <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                        Réf. Client Tiime
                      </label>
                      <input
                        type="text"
                        value={tiimeClientRef}
                        onChange={(e) => setTiimeClientRef(e.target.value)}
                        placeholder="Ex : CLI-042"
                        className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-sm font-mono text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                      />
                    </div>
                  </div>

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

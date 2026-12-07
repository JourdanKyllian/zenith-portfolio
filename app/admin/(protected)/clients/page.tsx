'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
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
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Alert from '@/components/ui/Alert';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  getAdminClients,
  upsertAdminClient,
  deleteAdminClient,
  type ClientProfile,
} from '@/app/actions/clients';

/**
 * Répertoire d'administration des fiches clients (coordonnées, SIRET, adresse,
 * référence Tiime et notes) avec pagination fixe et recherche instantanée.
 */
export default function AdminClientsPage() {
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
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
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ClientProfile | null>(null);

  useEffect(() => {
    const computeSize = () => {
      if (window.innerWidth < 768) {
        setPageSize(6);
      } else {
        const rows = Math.floor((window.innerHeight - 360) / 68);
        setPageSize(Math.max(5, Math.min(9, rows)));
      }
    };
    computeSize();
    window.addEventListener('resize', computeSize);
    return () => window.removeEventListener('resize', computeSize);
  }, []);

  const refreshClients = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await getAdminClients(session?.access_token);
    setClients(res.clients);
    setMissingTable(res.missingTable);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      getAdminClients(session?.access_token).then((res) => {
        if (!active) return;
        setClients(res.clients);
        setMissingTable(res.missingTable);
        setIsLoading(false);
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.company, c.email, c.phone, c.siret, c.tiime_client_ref]
        .filter(Boolean)
        .some((val) => (val ?? '').toLowerCase().includes(q))
    );
  }, [clients, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredClients.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredClients.slice(start, start + pageSize);
  }, [filteredClients, safePage, pageSize]);

  function openNewForm() {
    setEditingId(undefined);
    setName('');
    setCompany('');
    setEmail('');
    setPhone('');
    setSiret('');
    setAddress('');
    setTiimeClientRef('');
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
    setNotes(c.notes ?? '');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const { data: { session } } = await supabase.auth.getSession();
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
        notes,
      },
      session?.access_token
    );

    if (res.success) {
      setShowForm(false);
      setFeedback({
        text: editingId ? 'Fiche client mise à jour.' : 'Client ajouté au répertoire.',
        type: 'success',
      });
      await refreshClients();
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
    const res = await deleteAdminClient(target.id, session?.access_token);
    if (res.success) {
      setClients((prev) => prev.filter((c) => c.id !== target.id));
      setFeedback({ text: `Fiche de « ${target.name} » supprimée.`, type: 'success' });
    } else {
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

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Comptabilité &amp; Répertoire
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Users className="text-z-blue" size={26} />
            Fiches Clients
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Coordonnées de facturation, SIRET et références Tiime centralisés.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <div className="relative w-48 sm:w-64">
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

      {feedback && <Alert type={feedback.type}>{feedback.text}</Alert>}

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

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-z-card border border-z-blue/35 rounded-xl p-6 space-y-4 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-z-border pb-3">
            <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue">
              {editingId ? 'Modifier la fiche client' : 'Nouvelle fiche client'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-z-muted hover:text-white cursor-pointer"
              aria-label="Fermer le formulaire"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Nom / Contact *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex : Jean Dupont"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Société / Club / Association
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Ex : Châlons Bowling"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@client.fr"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Téléphone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="06 12 34 56 78"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                SIRET / N° TVA
              </label>
              <input
                type="text"
                value={siret}
                onChange={(e) => setSiret(e.target.value)}
                placeholder="123 456 789 00012"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Réf. Client Tiime
              </label>
              <input
                type="text"
                value={tiimeClientRef}
                onChange={(e) => setTiimeClientRef(e.target.value)}
                placeholder="Ex : CLI-042"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Adresse de facturation
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="12 rue de la Paix, 51000 Châlons-en-Champagne"
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Notes / Préférences
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Paiement 30j, formats préférés..."
                className="w-full bg-z-bg border border-z-border rounded-lg p-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="btn-blue px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSaving && <Loader2 size={14} className="animate-spin" />}
              {editingId ? 'Mettre à jour' : 'Enregistrer'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2.5 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </form>
      )}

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
                Array.from({ length: pageSize }).map((_, idx) => (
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
                  {paginatedClients.map((c) => (
                    <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4">
                        <p className="font-bold text-white truncate" title={c.name}>
                          {c.name}
                        </p>
                        <p className="text-z-muted truncate mt-0.5" title={c.company || ''}>
                          {c.company || 'Particulier'}
                        </p>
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
                  ))}
                  {Array.from({
                    length: Math.max(0, pageSize - paginatedClients.length),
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

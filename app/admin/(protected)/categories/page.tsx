"use client";

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Plus } from 'lucide-react';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DeleteBlockerModal from '@/components/ui/DeleteBlockerModal';
import Toast from '@/components/ui/Toast';
import { recordAdminActivity } from '@/app/actions/auditLog';
import { getActiveActorName } from '@/components/admin/AdminProfileSelector';
import { purgeCache } from '@/app/actions/revalidate';
import CategoryForm from '@/components/admin/CategoryForm';
import CategoryTable from '@/components/admin/CategoryTable';
import { Categorie } from '@/types';

/**
 * Vue principale d'administration des catégories.
 * Orchestre l'affichage du tableau de données, le formulaire de création/édition
 * et gère les processus de suppression avec vérification de l'intégrité relationnelle.
 */
export default function CategoriesPage() {
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [showForm, setShowForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Categorie | null>(null);
  const [globalMessage, setGlobalMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{ id: number, name: string } | null>(null);
  const [blockerTarget, setBlockerTarget] = useState<{ id: number, name: string, count: number } | null>(null);
  const [isForceDeleting, setIsForceDeleting] = useState(false);

  useEffect(() => {
    const fetchCategories = async () => {
      const { data, error } = await supabase
        .from('categorie')
        .select('id, name, slug, color, projet(id)')
        .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
        .order('name', { ascending: true });

      if (!error && data) setCategories(data as Categorie[]);
      setIsLoading(false);
    };
    fetchCategories();
  }, []);

  /**
   * Effet de nettoyage automatique des messages d'alerte globaux après 4 secondes.
   */
  useEffect(() => {
    if (!globalMessage) return;
    const timer = setTimeout(() => setGlobalMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [globalMessage]);

  /**
   * Actualise le tableau local après une opération de sauvegarde réussie.
   * Trie automatiquement la liste par ordre alphabétique.
   *
   * @param {Categorie} cat - L'entité catégorie insérée ou modifiée.
   * @param {boolean} isNew - Détermine s'il s'agit d'une création ou d'une mise à jour.
   */
  const handleFormSuccess = (cat: Categorie, isNew: boolean) => {
    void supabase.auth.getSession().then(({ data: { session } }) => {
      void recordAdminActivity(
        {
          actor: getActiveActorName(),
          action: isNew ? 'Création' : 'Modification',
          entity_type: 'Catégorie',
          entity_label: cat.name,
        },
        session?.access_token
      );
    });
    if (isNew) {
      setCategories([...categories, cat].sort((a, b) => a.name.localeCompare(b.name)));
    } else {
      setCategories(categories.map(c => c.id === cat.id ? cat : c).sort((a, b) => a.name.localeCompare(b.name)));
    }
    setShowForm(false);
    setEditingCategory(null);
  };

  /**
   * Initialise le formulaire en mode édition pour une catégorie existante.
   *
   * @param {Categorie} cat - La catégorie sélectionnée pour modification.
   */
  const handleEditClick = (cat: Categorie) => {
    setEditingCategory(cat);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /**
   * Évalue la faisabilité d'une suppression de catégorie.
   * Intercepte l'action si des projets y sont encore rattachés (Delete Blocker).
   *
   * @param {Categorie} cat - La catégorie ciblée par la suppression.
   */
  const requestDelete = (cat: Categorie) => {
    const linkedProjectsCount = cat.projet?.length || 0;
    if (linkedProjectsCount > 0) {
      setBlockerTarget({ id: Number(cat.id), name: cat.name, count: linkedProjectsCount });
      return;
    }

    const skipUntil = localStorage.getItem('skipDeleteConfirmUntil');
    if (skipUntil && parseInt(skipUntil) > new Date().getTime()) executeDelete(Number(cat.id));
    else setDeleteTarget({ id: Number(cat.id), name: cat.name });
  };

  /**
   * Supprime définitivement une catégorie isolée (sans dépendances) de la base de données.
   *
   * @param {number} id - L'identifiant de la catégorie.
   */
  const executeDelete = async (id: number) => {
    setDeleteTarget(null);
    const target = categories.find(c => Number(c.id) === id);
    const { error } = await supabase.from('categorie').delete().eq('id', id);
    if (!error) {
      await purgeCache(); 
      setCategories(categories.filter(c => Number(c.id) !== id));
      setGlobalMessage({
        text: `La catégorie "${target?.name ?? ''}" a été supprimée.`,
        type: 'success',
      });
    } else {
      setGlobalMessage({
        text: error.message || "Impossible de supprimer cette catégorie.",
        type: 'error',
      });
    }
  };

  /**
   * Force la suppression d'une catégorie en rompant préalablement toutes ses relations existantes (SET NULL manuel).
   */
  const handleForceDeleteCategory = async () => {
    if (!blockerTarget) return;
    setIsForceDeleting(true);
    await supabase.from('projet').update({ categorie_id: null }).eq('categorie_id', blockerTarget.id);
    const { error } = await supabase.from('categorie').delete().eq('id', blockerTarget.id);

    if (!error) {
      await purgeCache();
      setCategories(categories.filter(c => Number(c.id) !== blockerTarget.id));
      setGlobalMessage({
        text: `"${blockerTarget.name}" a été détachée de ${blockerTarget.count} projet(s) puis supprimée.`,
        type: 'success',
      });
      setBlockerTarget(null);
    } else {
      setGlobalMessage({
        text: error.message || "La suppression forcée a échoué.",
        type: 'error',
      });
    }
    setIsForceDeleting(false);
  };

  return (
    <>
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 relative z-10">
        <div>
          <h1 className="font-display font-bold text-3xl uppercase tracking-wider text-white">Catégories</h1>
          <p className="font-body text-sm text-z-muted mt-1">Organisez vos projets par type de prestation.</p>
        </div>
        {!showForm && (
          <button 
            onClick={() => { setEditingCategory(null); setShowForm(true); }} 
            className="btn-blue px-5 py-2.5 rounded-lg flex items-center justify-center gap-2 text-xs font-bold tracking-widest shadow-lg shadow-z-blue/20 hover:scale-105 transition-all"
          >
            <Plus size={16} /> Nouvelle Catégorie
          </button>
        )}
      </header>

      {globalMessage && (
        <div className="mb-8 animate-in fade-in slide-in-from-top-2 duration-300">
          <Toast
            type={globalMessage.type}
            message={globalMessage.text}
            onClose={() => setGlobalMessage(null)}
          />
        </div>
      )}

      {showForm && (
        <CategoryForm 
          key={editingCategory?.id ?? 'new'}
          initialData={editingCategory}
          onSuccess={handleFormSuccess}
          onCancel={() => { setShowForm(false); setEditingCategory(null); }}
        />
      )}

      <CategoryTable 
        categories={categories}
        isLoading={isLoading}
        onEdit={handleEditClick}
        onDelete={requestDelete}
      />

      <ConfirmModal 
        isOpen={deleteTarget !== null} 
        title={deleteTarget?.name || ''} 
        onConfirm={() => deleteTarget && executeDelete(deleteTarget.id)} 
        onCancel={() => setDeleteTarget(null)} 
      />
      
      <DeleteBlockerModal 
        isOpen={blockerTarget !== null}
        title={blockerTarget?.name || ''}
        dependencyCount={blockerTarget?.count || 0}
        dependencyName="projet(s)"
        explanation="En forçant la suppression, tous les projets liés perdront cette catégorie et passeront au statut 'Général'. Cette action est irréversible, mais aucun de vos projets ne sera supprimé."
        forceDeleteLabel="Détacher et supprimer"
        isForceDeleting={isForceDeleting}
        onClose={() => setBlockerTarget(null)}
        onForceDelete={handleForceDeleteCategory}
      />
    </>
  );
}

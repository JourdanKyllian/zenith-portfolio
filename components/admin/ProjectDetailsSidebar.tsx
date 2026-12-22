"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { purgeCache } from "@/app/actions/revalidate";
import {
  Video,
  HardDrive,
  ListOrdered,
  Trash2,
  GripVertical,
  Plus,
  Layers,
  CheckCircle2,
} from "lucide-react";
import RichTextEditor from "@/components/ui/RichTextEditor";
import Alert from "@/components/ui/Alert";
import ConfirmModal from "@/components/ui/ConfirmModal";
import SubmitButton, { SubmitStatus } from "@/components/ui/SubmitButton";
import { SousProjet } from "@/types";

interface ProjectDetailsSidebarProps {
  projetId: string;
  initialSousProjets: SousProjet[];
  onUpdatePreview: (sousProjets: SousProjet[]) => void;
}

function getYoutubeEmbedUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.includes("youtube.com/embed/") || trimmed.includes("youtube-nocookie.com/embed/")) {
    return trimmed;
  }
  const match = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (!match) return null;
  return `https://www.youtube-nocookie.com/embed/${match[1]}`;
}

/**
 * Éditeur de séquences médias (sous-projets) en double panneau :
 * - À gauche : liste réordonnable par glisser-déposer (Drag & Drop) + bouton d'ajout + sauvegarde batch
 * - À droite : formulaire compact 2 colonnes pour le détail sélectionné (sans scroll superflu)
 */
export default function ProjectDetailsSidebar({
  projetId,
  initialSousProjets,
  onUpdatePreview,
}: ProjectDetailsSidebarProps) {
  const [prevInitial, setPrevInitial] = useState(initialSousProjets);
  const [sousProjets, setSousProjets] = useState<SousProjet[]>(initialSousProjets);

  if (initialSousProjets !== prevInitial) {
    setPrevInitial(initialSousProjets);
    setSousProjets(initialSousProjets);
  }

  const [deletedSpIds, setDeletedSpIds] = useState<number[]>([]);
  const [editingSpId, setEditingSpId] = useState<number | null>(
    initialSousProjets[0]?.id ?? null
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [detailsStatus, setDetailsStatus] = useState<SubmitStatus>("idle");
  const [detailsMessage, setDetailsMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);
  const [deleteSpTarget, setDeleteSpTarget] = useState<{
    id: number;
    titre: string;
  } | null>(null);

  useEffect(() => {
    onUpdatePreview(sousProjets);
  }, [sousProjets, onUpdatePreview]);

  const handleAddSp = () => {
    const newId = -Date.now();
    const newItem: SousProjet = {
      id: newId,
      projet_id: parseInt(projetId),
      titre: "",
      description: "",
      youtube_url: "",
      drive_url: "",
      ordre: sousProjets.length + 1,
      created_at: new Date().toISOString(),
    };
    setSousProjets((prev) => [...prev, newItem]);
    setEditingSpId(newId);
    setHasUnsavedChanges(true);
  };

  const requestDeleteSp = (id: number, titre: string | null) => {
    const skipUntil = localStorage.getItem("skipDeleteConfirmUntil");
    if (skipUntil && parseInt(skipUntil) > new Date().getTime()) {
      executeDeleteSp(id);
    } else {
      setDeleteSpTarget({ id, titre: titre || "Séquence média" });
    }
  };

  const executeDeleteSp = (id: number) => {
    if (id > 0) setDeletedSpIds((prev) => [...prev, id]);
    const remaining = sousProjets
      .filter((sp) => sp.id !== id)
      .map((sp, idx) => ({ ...sp, ordre: idx + 1 }));
    setSousProjets(remaining);
    if (editingSpId === id) {
      setEditingSpId(remaining[0]?.id ?? null);
    }
    setHasUnsavedChanges(true);
    setDeleteSpTarget(null);
  };

  const updateActiveSp = (
    field: keyof SousProjet,
    value: string | number | null
  ) => {
    setSousProjets((prev) =>
      prev.map((sp) => (sp.id === activeSp?.id ? { ...sp, [field]: value } : sp))
    );
    setHasUnsavedChanges(true);
  };

  const handleSaveDetails = async () => {
    setDetailsStatus("loading");
    setDetailsMessage(null);
    try {
      if (deletedSpIds.length > 0) {
        await supabase.from("sousprojet").delete().in("id", deletedSpIds);
      }

      const toUpdate = sousProjets
        .filter((sp) => sp.id > 0)
        .map((sp) => ({
          id: sp.id,
          projet_id: sp.projet_id,
          titre: sp.titre,
          description: sp.description,
          youtube_url: sp.youtube_url,
          drive_url: sp.drive_url,
          ordre: sp.ordre,
        }));
      if (toUpdate.length > 0) {
        await supabase.from("sousprojet").upsert(toUpdate);
      }

      const toInsert = sousProjets
        .filter((sp) => sp.id < 0)
        .map((sp) => ({
          projet_id: sp.projet_id,
          titre: sp.titre,
          description: sp.description,
          youtube_url: sp.youtube_url,
          drive_url: sp.drive_url,
          ordre: sp.ordre,
        }));
      if (toInsert.length > 0) {
        await supabase.from("sousprojet").insert(toInsert);
      }

      await purgeCache();
      setDeletedSpIds([]);
      setHasUnsavedChanges(false);

      const { data } = await supabase
        .from("sousprojet")
        .select("*")
        .eq("projet_id", projetId)
        .order("ordre");
      if (data) {
        const refreshed = data as SousProjet[];
        setSousProjets(refreshed);
        setEditingSpId((prev) =>
          refreshed.some((sp) => sp.id === prev) ? prev : (refreshed[0]?.id ?? null)
        );
      }

      setDetailsStatus("success");
      setDetailsMessage({
        text: "Séquençage mis à jour avec succès !",
        type: "success",
      });
      setTimeout(() => {
        setDetailsStatus("idle");
        setDetailsMessage(null);
      }, 3000);
    } catch (err) {
      setDetailsStatus("error");
      setDetailsMessage({
        text: err instanceof Error ? err.message : "Erreur lors de la sauvegarde.",
        type: "error",
      });
      setTimeout(() => {
        setDetailsStatus("idle");
        setDetailsMessage(null);
      }, 3000);
    }
  };

  const handleDragStart = (e: React.DragEvent, id: number) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, id: number) => {
    e.preventDefault();
    if (dragOverId !== id) setDragOverId(id);
  };

  const handleDrop = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    setDragOverId(null);
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }

    const draggedIndex = sousProjets.findIndex((sp) => sp.id === draggedId);
    const targetIndex = sousProjets.findIndex((sp) => sp.id === targetId);
    if (draggedIndex < 0 || targetIndex < 0) return;

    const newItems = [...sousProjets];
    const [draggedItem] = newItems.splice(draggedIndex, 1);
    newItems.splice(targetIndex, 0, draggedItem);

    setSousProjets(newItems.map((sp, index) => ({ ...sp, ordre: index + 1 })));
    setDraggedId(null);
    setHasUnsavedChanges(true);
  };

  const activeSp =
    sousProjets.find((sp) => sp.id === editingSpId) ?? sousProjets[0] ?? null;
  const activeEmbedUrl = getYoutubeEmbedUrl(activeSp?.youtube_url);

  return (
    <>
      <div className="grid h-full min-h-0 gap-4 lg:grid-cols-12">
        {/* Colonne gauche : Liste Drag & Drop */}
        <aside className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-z-border bg-z-card/80 shadow-xl lg:col-span-3">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-z-border bg-z-card/50 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-2 min-w-0">
              <Video size={15} className="shrink-0 text-z-blue" />
              <span className="truncate font-sub text-[11px] font-bold uppercase tracking-[0.18em] text-white">
                Détails ({sousProjets.length})
              </span>
            </div>
            {hasUnsavedChanges ? (
              <SubmitButton
                status={detailsStatus}
                onClick={handleSaveDetails}
                type="button"
                idleText="Sauver"
                className="h-7 shrink-0 px-2.5 text-[10px]"
              />
            ) : (
              <span className="text-[10px] text-z-muted">Glisser-déposer</span>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3 custom-scrollbar">
            {detailsMessage && (
              <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                <Alert type={detailsMessage.type}>{detailsMessage.text}</Alert>
              </div>
            )}

            {sousProjets.length === 0 ? (
              <p className="py-8 text-center text-xs italic text-z-muted">
                Aucun détail lié.
              </p>
            ) : (
              sousProjets.map((sp) => {
                const isSelected = sp.id === activeSp?.id;
                const isDragOver = dragOverId === sp.id && draggedId !== sp.id;
                return (
                  <div
                    key={sp.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, sp.id)}
                    onDragOver={(e) => handleDragOver(e, sp.id)}
                    onDrop={(e) => handleDrop(e, sp.id)}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onClick={() => setEditingSpId(sp.id)}
                    className={`group flex cursor-grab items-center justify-between gap-2 rounded-lg border p-2.5 transition-all active:cursor-grabbing ${
                      isDragOver
                        ? "translate-y-0.5 border-z-blue bg-z-blue/15"
                        : isSelected
                          ? "border-z-blue bg-z-blue/10"
                          : "border-z-border bg-z-bg hover:border-z-blue/50"
                    } ${
                      draggedId === sp.id
                        ? "scale-95 border-dashed border-z-blue opacity-40"
                        : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GripVertical
                        size={15}
                        className={`shrink-0 transition-colors ${
                          isSelected
                            ? "text-z-blue"
                            : "text-z-muted/40 group-hover:text-white"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {sp.titre || "Séquence Média"}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2.5 text-[10px] text-z-muted">
                          <span className="inline-flex items-center gap-1 font-bold text-z-blue">
                            <ListOrdered size={11} /> {sp.ordre}
                          </span>
                          {sp.youtube_url && (
                            <span title="Vidéo YouTube">
                              <Video size={11} />
                            </span>
                          )}
                          {sp.drive_url && (
                            <span title="Lien Drive">
                              <HardDrive size={11} />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        requestDeleteSp(sp.id, sp.titre);
                      }}
                      title="Supprimer"
                      className="shrink-0 cursor-pointer p-1 text-z-muted transition-colors hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })
            )}

            <button
              type="button"
              onClick={handleAddSp}
              className="mt-2 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-z-blue/50 text-[11px] font-bold uppercase tracking-widest text-z-blue transition-colors hover:bg-z-blue/10"
            >
              <Plus size={15} /> Ajouter un détail
            </button>
          </div>
        </aside>

        {/* Colonne droite : Édition compacte 2 colonnes */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-z-border bg-z-card/80 p-5 shadow-xl lg:col-span-9">
          {!activeSp ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <Layers size={32} className="text-z-muted/40" />
              <p className="mt-3 text-sm font-medium text-white">
                Aucune section sélectionnée
              </p>
              <button
                type="button"
                onClick={handleAddSp}
                className="mt-4 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-z-blue px-4 text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-z-blue/90"
              >
                <Plus size={14} /> Créer un détail
              </button>
            </div>
          ) : (
            <div className="flex h-full min-h-0 flex-col">
              <div className="mb-4 flex shrink-0 items-center justify-between border-b border-z-border pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue">
                    {activeSp.id < 0 ? "Nouveau Détail" : `Détail #${activeSp.ordre}`}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-emerald-400">
                    <CheckCircle2 size={11} /> Actif
                  </span>
                </div>
                {hasUnsavedChanges && (
                  <SubmitButton
                    status={detailsStatus}
                    onClick={handleSaveDetails}
                    type="button"
                    idleText="Sauver les détails"
                    className="h-8 px-3 text-[10px]"
                  />
                )}
              </div>

              <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-12">
                {/* Titre + Description */}
                <div className="flex min-h-0 flex-col space-y-4 lg:col-span-6">
                  <div className="space-y-1.5">
                    <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                      Titre du détail
                    </label>
                    <input
                      type="text"
                      placeholder="Ex : Teaser, Vidéothèque…"
                      value={activeSp.titre || ""}
                      onChange={(e) => updateActiveSp("titre", e.target.value)}
                      className="w-full rounded-lg border border-z-border bg-z-bg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
                    />
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                    <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                      Description (optionnelle)
                    </label>
                    <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                      <RichTextEditor
                        key={activeSp.id}
                        value={activeSp.description || ""}
                        onChange={(val) => updateActiveSp("description", val)}
                        placeholder="Description optionnelle..."
                        minHeight="180px"
                      />
                    </div>
                  </div>
                </div>

                {/* YouTube + Google Drive */}
                <div className="flex flex-col space-y-5 border-t border-z-border pt-4 lg:col-span-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
                  <div className="space-y-1.5">
                    <label className="ml-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                      <Video size={12} className="text-z-blue" /> URL YouTube
                    </label>
                    <input
                      type="url"
                      placeholder="https://www.youtube.com/watch?v=... ou URL iframe"
                      value={activeSp.youtube_url || ""}
                      onChange={(e) =>
                        updateActiveSp("youtube_url", e.target.value)
                      }
                      className="w-full rounded-lg border border-z-border bg-z-bg p-3 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                    />
                    {activeEmbedUrl && (
                      <div className="mt-2 aspect-video max-h-48 w-full overflow-hidden rounded-lg border border-z-border bg-black">
                        <iframe
                          src={activeEmbedUrl}
                          title={activeSp.titre || "Aperçu YouTube"}
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="ml-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                        <HardDrive size={12} className="text-z-blue" /> Fichier Drive
                      </label>
                      <span className="rounded border border-z-blue/15 bg-z-blue/5 px-2 py-0.5 text-[9px] italic text-z-blue/80">
                        Drive direct
                      </span>
                    </div>
                    <input
                      type="url"
                      placeholder="https://drive.google.com/uc?id=..."
                      value={activeSp.drive_url || ""}
                      onChange={(e) =>
                        updateActiveSp("drive_url", e.target.value)
                      }
                      className="w-full rounded-lg border border-z-border bg-z-bg p-3 text-sm text-white placeholder:text-z-muted/40 focus:border-z-blue focus:outline-none"
                    />
                    <p className="ml-1 text-[11px] leading-relaxed text-z-muted/80">
                      Collez un lien de dossier, photo ou PDF Google Drive partagé en lecture publique.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={deleteSpTarget !== null}
        title={deleteSpTarget?.titre || ""}
        onConfirm={() => deleteSpTarget && executeDeleteSp(deleteSpTarget.id)}
        onCancel={() => setDeleteSpTarget(null)}
      />
    </>
  );
}

"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  ArrowLeft,
  Image as ImageIcon,
  Link2,
  FileText,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import Link from "next/link";
import { Categorie } from "@/types";
import Alert from "@/components/ui/Alert";
import { purgeCache } from "@/app/actions/revalidate";
import { recordAdminActivity } from "@/app/actions/auditLog";
import { getActiveActorName } from "@/components/admin/AdminProfileSelector";
import RichTextEditor from "@/components/ui/RichTextEditor";
import DynamicSocialLinks from "@/components/admin/DynamicSocialLinks";
import TagInput from "@/components/admin/TagInput";
import SubmitButton, { SubmitStatus } from "@/components/ui/SubmitButton";
import { AVAILABLE_SOCIALS } from "@/config/socials";
import { normalizeTags } from "@/lib/tags";

/**
 * Interface de création d'un nouveau projet.
 * Gère la saisie des métadonnées initiales, la génération automatique du slug,
 * et l'initialisation des paramètres de visibilité.
 */
export default function NouveauProjetPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [titre, setTitre] = useState("");
  const [slug, setSlug] = useState("");
  const [categorieId, setCategorieId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [enLigne, setEnLigne] = useState(false);
  const [miniatureUrl, setMiniatureUrl] = useState("");

  const initialLinks = AVAILABLE_SOCIALS.reduce(
    (acc, net) => ({ ...acc, [net.id]: "" }),
    {},
  );
  const [links, setLinks] = useState<Record<string, string>>(initialLinks);
  const [activeLinks, setActiveLinks] = useState<string[]>([]);

  useEffect(() => {
    const fetchCategories = async () => {
      const { data } = await supabase
        .from("categorie")
        .select("*")
        .eq("user_id", process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
        .order("name");
      if (data) setCategories(data as Categorie[]);
    };
    fetchCategories();
  }, []);

  /**
   * Met à jour le titre du projet et génère un slug normalisé à la volée.
   * Supprime les accents et remplace les espaces par des tirets pour les URLs.
   *
   * @param {React.ChangeEvent<HTMLInputElement>} e - Événement de saisie.
   */
  const handleTitreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitre(val);
    setErrorMessage(null);
    setSlug(
      val
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-"),
    );
  };

  /**
   * Exécute les vérifications d'intégrité (unicité du slug) et procède à l'insertion
   * du projet en base de données. Redirige l'utilisateur vers l'éditeur de séquences en cas de succès.
   *
   * @param {React.SyntheticEvent} [e] - Événement de soumission.
   */
  const handleSubmit = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    setStatus("loading");
    setErrorMessage(null);

    const safeTitre = titre.replace(/"/g, '""');
    const { data: existingData } = await supabase
      .from("projet")
      .select("id")
      .eq("user_id", process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
      .or(`titre.eq."${safeTitre}",slug.eq."${slug}"`);

    if (existingData && existingData.length > 0) {
      setStatus("error");
      setErrorMessage(
        "Impossible d'enregistrer : un projet avec ce titre/slug existe déjà.",
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      setTimeout(() => setStatus("idle"), 3000);
      return;
    }

    const socialPayload = AVAILABLE_SOCIALS.reduce(
      (acc, net) => {
        acc[`link_${net.id}`] = links[net.id] || null;
        return acc;
      },
      {} as Record<string, string | null>,
    );

    const newProjet = {
      titre,
      slug,
      categorie_id: categorieId ? parseInt(categorieId) : null,
      description: description || null,
      tags: normalizeTags(tags),
      en_ligne: enLigne,
      miniature_url: miniatureUrl || null,
      ...socialPayload,
      user_id: process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID,
    };

    const { data, error } = await supabase
      .from("projet")
      .insert([newProjet])
      .select("id")
      .single();

    if (error) {
      setStatus("error");
      setErrorMessage(error.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
      setTimeout(() => setStatus("idle"), 3000);
    } else if (data) {
      const { data: { session } } = await supabase.auth.getSession();
      void recordAdminActivity(
        {
          actor: getActiveActorName(),
          action: 'Création',
          entity_type: 'Projet',
          entity_label: titre,
        },
        session?.access_token
      );
      setStatus("success");
      await purgeCache();
      setTimeout(() => router.push(`/admin/dashboard/projet/${data.id}`), 1000);
    }
  };

  return (
    <div className="max-w-4xl mx-auto pb-12 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/dashboard"
            className="w-10 h-10 rounded-lg bg-z-card border border-z-border flex items-center justify-center text-z-muted hover:text-white hover:border-z-blue transition-all"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="font-display font-bold text-3xl uppercase tracking-wider text-white">
              Nouveau Projet
            </h1>
          </div>
        </div>
        <SubmitButton
          status={status}
          onClick={handleSubmit}
          type="button"
          idleText="Créer et continuer"
          loadingText="Création..."
          className="px-6 py-3 text-xs"
        />
      </header>

      {errorMessage && (
        <div className="mb-8">
          <Alert type="error">{errorMessage}</Alert>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-xl">
          <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue mb-6 flex items-center gap-2">
            <FileText size={16} /> Informations
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Titre du projet *
              </label>
              <input
                required
                type="text"
                value={titre}
                onChange={handleTitreChange}
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm focus:border-z-blue focus:outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Slug (URL) *
              </label>
              <input
                required
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setErrorMessage(null);
                }}
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-z-muted focus:border-z-blue focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="space-y-2">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
                Catégorie
              </label>
              <select
                value={categorieId}
                onChange={(e) => setCategorieId(e.target.value)}
                className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm text-white focus:border-z-blue focus:outline-none appearance-none"
              >
                <option value="">-- Sans catégorie --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2 flex flex-col justify-center">
              <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 mb-2">
                Visibilité
              </label>
              <button
                type="button"
                onClick={() => setEnLigne(!enLigne)}
                className={`flex items-center gap-3 w-fit px-4 py-2 rounded-lg font-bold text-xs uppercase tracking-widest transition-colors ${enLigne ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" : "bg-z-bg border border-z-border text-z-muted"}`}
              >
                {enLigne ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}{" "}
                {enLigne ? "Public (En ligne)" : "Brouillon (Masqué)"}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1">
              Description
            </label>
            <RichTextEditor
              value={description}
              onChange={setDescription}
              minHeight="200px"
            />
          </div>
          <TagInput value={tags} onChange={setTags} />
        </section>

        <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-xl">
          <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue mb-6 flex items-center gap-2">
            <ImageIcon size={16} /> Visuel
          </h2>
          <input
            type="url"
            value={miniatureUrl}
            onChange={(e) => setMiniatureUrl(e.target.value)}
            className="w-full bg-z-bg border border-z-border rounded-lg p-3 text-sm focus:border-z-blue focus:outline-none placeholder:text-z-muted/30"
            placeholder="https://drive.google.com/uc?id=..."
          />
        </section>

        <section className="bg-z-card border border-z-border rounded-xl p-6 shadow-xl">
          <h2 className="font-sub text-xs uppercase tracking-[0.2em] text-z-blue mb-6 flex items-center gap-2">
            <Link2 size={16} /> Réseaux liés au projet
          </h2>
          <DynamicSocialLinks
            links={links}
            setLinks={setLinks}
            activeLinks={activeLinks}
            setActiveLinks={setActiveLinks}
          />
        </section>
      </form>
    </div>
  );
}

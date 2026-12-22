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

type CreateTab = "essentiel" | "recit";

function resolveCoverPreview(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http") && !trimmed.includes("drive.google.com")) {
    return trimmed;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=w1200`;
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=w1200`;
  if (!trimmed.includes("/")) return `https://drive.google.com/thumbnail?id=${trimmed}&sz=w1200`;
  return null;
}

/**
 * Interface de création d'un nouveau projet (navigation par onglets plein écran).
 */
export default function NouveauProjetPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [activeTab, setActiveTab] = useState<CreateTab>("essentiel");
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
    {}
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
        .replace(/\s+/g, "-")
    );
  };

  const handleSubmit = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (!titre.trim() || !slug.trim()) {
      setActiveTab("essentiel");
      setErrorMessage("Merci de saisir un titre et un slug.");
      return;
    }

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
        "Impossible d'enregistrer : un projet avec ce titre/slug existe déjà."
      );
      setActiveTab("essentiel");
      setTimeout(() => setStatus("idle"), 3000);
      return;
    }

    const socialPayload = AVAILABLE_SOCIALS.reduce(
      (acc, net) => {
        acc[`link_${net.id}`] = links[net.id] || null;
        return acc;
      },
      {} as Record<string, string | null>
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
      setTimeout(() => setStatus("idle"), 3000);
    } else if (data) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      void recordAdminActivity(
        {
          actor: getActiveActorName(),
          action: "Création",
          entity_type: "Projet",
          entity_label: titre,
        },
        session?.access_token
      );
      setStatus("success");
      await purgeCache();
      setTimeout(() => router.push(`/admin/dashboard/projet/${data.id}`), 800);
    }
  };

  const coverPreviewUrl = resolveCoverPreview(miniatureUrl);

  const tabs: {
    id: CreateTab;
    label: string;
    icon: typeof FileText;
  }[] = [
    { id: "essentiel", label: "Essentiel", icon: FileText },
    { id: "recit", label: "Récit & Liens", icon: Link2 },
  ];

  return (
    <div className="flex h-auto w-full flex-col gap-4 lg:h-[calc(100vh-4rem)] lg:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-z-border bg-z-card/80 p-3 backdrop-blur-md sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/admin/dashboard"
            title="Retour aux projets"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-z-border bg-z-bg text-z-muted transition-all hover:border-z-blue hover:text-white"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-sub text-[10px] font-bold uppercase tracking-[0.18em] text-z-muted">
                Nouveau projet
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ${
                  enLigne
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "bg-z-bg text-z-muted"
                }`}
              >
                {enLigne ? "Public" : "Brouillon"}
              </span>
            </div>
            <h1 className="truncate font-display text-base font-bold uppercase tracking-wider text-white sm:text-lg">
              {titre || "Sans titre"}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <nav
            role="tablist"
            aria-label="Sections de création"
            className="inline-flex rounded-lg border border-z-border bg-z-bg p-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all ${
                    isActive
                      ? "bg-z-blue text-white shadow-sm"
                      : "text-z-muted hover:text-white"
                  }`}
                >
                  <Icon size={14} />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <SubmitButton
            status={status}
            onClick={handleSubmit}
            type="button"
            idleText="Créer et continuer"
            loadingText="Création..."
            className="h-9 shrink-0 px-4 text-[10px]"
          />
        </div>
      </header>

      {errorMessage && (
        <div className="shrink-0">
          <Alert type="error">{errorMessage}</Alert>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-hidden">
        {activeTab === "essentiel" && (
          <div className="grid h-full gap-6 rounded-xl border border-z-border bg-z-card/80 p-5 shadow-xl sm:p-6 lg:grid-cols-12">
            <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-blue">
                    Titre du projet *
                  </label>
                  <input
                    required
                    type="text"
                    value={titre}
                    onChange={handleTitreChange}
                    className="w-full rounded-lg border border-z-border bg-z-bg p-3.5 text-base font-medium text-white focus:border-z-blue focus:outline-none"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-muted">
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
                      className="w-full rounded-lg border border-z-border bg-z-bg p-3 text-sm text-z-muted focus:border-z-blue focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                      Catégorie
                    </label>
                    <select
                      value={categorieId}
                      onChange={(e) => setCategorieId(e.target.value)}
                      className="w-full appearance-none rounded-lg border border-z-border bg-z-bg p-3 text-sm text-white focus:border-z-blue focus:outline-none"
                    >
                      <option value="">-- Sans catégorie --</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-z-border pt-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-white">
                    Visibilité initiale
                  </p>
                  <p className="mt-0.5 text-xs text-z-muted">
                    Les détails &amp; médias pourront être ajoutés juste après la création.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEnLigne(!enLigne)}
                  className={`flex w-fit cursor-pointer items-center gap-3 rounded-lg px-4 py-2 text-xs font-bold uppercase tracking-widest transition-colors ${
                    enLigne
                      ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                      : "border border-z-border bg-z-bg text-z-muted"
                  }`}
                >
                  {enLigne ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                  {enLigne ? "Public (En ligne)" : "Brouillon (Masqué)"}
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-z-border pt-5 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <div>
                <p className="mb-2 flex items-center gap-2 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue">
                  <ImageIcon size={14} /> Visuel principal (Couverture)
                </p>
                <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-z-border bg-z-bg">
                  {coverPreviewUrl ? (
                    <img
                      src={coverPreviewUrl}
                      alt={titre || "Couverture"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-z-muted">
                      Aucune couverture
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-muted">
                  URL Google Drive ou lien direct
                </label>
                <input
                  type="url"
                  value={miniatureUrl}
                  onChange={(e) => setMiniatureUrl(e.target.value)}
                  className="w-full rounded-lg border border-z-border bg-z-bg p-3 text-sm text-white placeholder:text-z-muted/30 focus:border-z-blue focus:outline-none"
                  placeholder="https://drive.google.com/uc?id=..."
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "recit" && (
          <div className="grid h-full gap-6 rounded-xl border border-z-border bg-z-card/80 p-5 shadow-xl sm:p-6 lg:grid-cols-12">
            <div className="flex min-h-0 flex-col space-y-5 lg:col-span-7">
              <div className="flex min-h-0 flex-1 flex-col space-y-2">
                <label className="ml-1 text-[10px] font-bold uppercase tracking-widest text-z-blue">
                  Description complète
                </label>
                <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                  <RichTextEditor
                    value={description}
                    onChange={setDescription}
                    minHeight="220px"
                  />
                </div>
              </div>

              <div className="shrink-0">
                <TagInput value={tags} onChange={setTags} />
              </div>
            </div>

            <div className="min-h-0 overflow-y-auto border-t border-z-border pt-5 custom-scrollbar lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
              <h2 className="mb-4 flex items-center gap-2 font-sub text-xs uppercase tracking-[0.2em] text-z-blue">
                <Link2 size={15} /> Réseaux liés au projet
              </h2>
              <DynamicSocialLinks
                links={links}
                setLinks={setLinks}
                activeLinks={activeLinks}
                setActiveLinks={setActiveLinks}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import Hero from '@/components/Hero';
import ProjectCard from '@/components/project/ProjectCard';
import GoogleReviewsSection from '@/components/GoogleReviewsSection';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';
import Link from 'next/link';
import { Projet } from '@/types';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'ZENITH PRODUCTION — Studio Audiovisuel & Design Graphique',
  description:
    'Portfolio officiel de Zenith Production : captation vidéo, montage, post-production, design graphique et stratégie digitale.',
  alternates: {
    canonical: '/',
  },
};

/**
 * Extrait l'identifiant d'une vidéo YouTube à partir de son URL.
 * 
 * @param {string | null | undefined} url - L'URL source.
 * @returns {string | null} L'identifiant alphanumérique de 11 caractères ou null.
 */
function getYoutubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/)([^#&?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? match[2] : null;
}

/**
 * Point d'entrée principal du site (Page d'accueil).
 * Composant serveur récupérant les données des projets récents et les statistiques
 * de l'entreprise pour alimenter le Hero Banner et la grille des réalisations.
 */
export default async function Home() {
  const { data: recentProjects } = await supabase
    .from('projet') 
    .select('id, titre, slug, description, miniature_url, created_at, categorie:categorie_id(id, name, slug, color), sousprojet(youtube_url, drive_url, ordre)')
    .eq('en_ligne', true)
    .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
    .order('created_at', { ascending: false })
    .limit(10);

  const { count: categoriesCount } = await supabase
    .from('categorie')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID);

  const startDate = new Date("2017-09-01");
  const today = new Date();
  
  let yearsOfExperience = today.getFullYear() - startDate.getFullYear();
  const monthDiff = today.getMonth() - startDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < startDate.getDate())) {
    yearsOfExperience--;
  }

  const highlights = recentProjects?.slice(0, 3) || [];

  const marqueeProjects = (recentProjects as unknown as Projet[])?.map(p => {
    let url = p.miniature_url;
    
    if (!url) {
      const premierSousProjet = p.sousprojet?.sort((a, b) => a.ordre - b.ordre)?.[0];
      const youtubeId = getYoutubeId(premierSousProjet?.youtube_url);
      if (youtubeId) url = `https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`;
    }
    
    return url ? { url, slug: p.slug, titre: p.titre } : null;
  }).filter((item): item is {url: string, slug: string, titre: string} => item !== null) || [];

  return (
    <main className="min-h-screen bg-z-bg overflow-x-hidden flex flex-col relative">
      <StudioLightBackdrop variant="home" />

      <Hero 
        categoriesCount={categoriesCount || 0} 
        yearsOfExperience={yearsOfExperience} 
        marqueeProjects={marqueeProjects}
      />

      <section className="max-w-7xl mx-auto px-6 py-16 w-full relative z-10">
        <div className="flex flex-col md:flex-row justify-between items-end mb-16 gap-8">
          <div className="max-w-xl">
            <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.4em] mb-4 block">Sélection</span>
            <h2 className="font-display font-bold text-4xl sm:text-6xl text-z-text uppercase tracking-tighter leading-none">
              Dernières <span className="text-glow">Créations</span>
            </h2>
          </div>
          
          <Link href="/projet" className="group flex items-center gap-4 font-sub text-[11px] font-bold uppercase tracking-[0.2em] text-z-muted hover:text-z-blue transition-all">
            Explorer toute la galerie
            <div className="w-12 h-12 rounded-full border border-z-blue/20 flex items-center justify-center group-hover:bg-z-blue/10 group-hover:border-z-blue transition-all">
              <span className="text-xl">→</span>
            </div>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {(highlights as unknown as Projet[]).map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      </section>

      <div className="relative z-10">
        <GoogleReviewsSection />
      </div>

      <section className="py-32 lg:py-48 bg-transparent text-center px-6 relative overflow-hidden grow flex flex-col justify-center z-10">
        <div className="max-w-5xl mx-auto relative z-10">
          <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.5em] mb-8 block">Collaborons</span>
          <h2 className="font-display font-bold text-z-text uppercase mb-10 tracking-tighter leading-[0.95] flex flex-col items-center gap-4">
            <span className="text-3xl sm:text-5xl leading-none inline-flex flex-wrap items-baseline justify-center gap-x-3 sm:gap-x-4">
              <span>Là où vos</span>
              <span className="font-martyric font-normal tracking-wide">
                message<span className="neon-letter-ignite-white">s</span>
              </span>
            </span>
            <span className="text-glow text-3xl sm:text-6xl leading-none inline-flex flex-wrap items-baseline justify-center gap-x-3 sm:gap-x-4">
              <span>
                pren<span className="neon-letter-flicker">n</span>ent de la
              </span>
              <span className="font-martyric font-normal tracking-wide">hauteur</span>
            </span>
          </h2>
          <Link href="/contact" className="btn-blue px-12 py-5 rounded-xl text-[11px] font-bold uppercase tracking-[0.2em] inline-block hover:scale-105 transition-all shadow-2xl shadow-z-blue/20">
            Prenez votre envol
          </Link>
        </div>
      </section>
    </main>
  );
}

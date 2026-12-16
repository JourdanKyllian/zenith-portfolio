"use client";

import { Eye } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useMemo } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay } from 'swiper/modules';

import 'swiper/css';

interface MarqueeProject {
  url: string;
  slug: string;
  titre: string;
}

interface HeroProps {
  categoriesCount: number;
  yearsOfExperience: number; 
  marqueeProjects?: MarqueeProject[];
}

/**
 * Extrait l'identifiant unique d'une ressource Google Drive à partir d'une URL publique.
 * 
 * @param {string | null | undefined} urlOrId - L'URL source ou l'identifiant brut.
 * @returns {string | null} L'identifiant extrait ou null si la chaîne est invalide.
 */
function getDriveFileId(urlOrId: string | null | undefined): string | null {
  if (!urlOrId) return null;
  if (!urlOrId.includes('/')) return urlOrId;
  const fileDMatch = urlOrId.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) return fileDMatch[1];
  const idParamMatch = urlOrId.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) return idParamMatch[1];
  return null;
}

/**
 * Composant principal de la page d'accueil.
 * Affiche la vidéo de présentation globale en arrière-plan, les métriques dynamiques
 * de l'entreprise, et un carrousel horizontal des créations récentes.
 */
export default function Hero({ categoriesCount, marqueeProjects = [] }: HeroProps) {
  
  const startDate = new Date("2017-09-01");
  const today = new Date();
  let realYears = today.getFullYear() - startDate.getFullYear();
  const m = today.getMonth() - startDate.getMonth();
  
  if (m < 0 || (m === 0 && today.getDate() < startDate.getDate())) {
    realYears--;
  }

  const resolvedProjects = useMemo(() => {
    return marqueeProjects.map(p => {
      let finalUrl = p.url;
      if (finalUrl.startsWith('http') && !finalUrl.includes('drive.google.com')) {
        // Validation basique des liens standards externes
      } else {
        const id = getDriveFileId(finalUrl);
        if (id) finalUrl = `https://drive.google.com/thumbnail?id=${id}&sz=w600`;
      }
      return { ...p, url: finalUrl };
    });
  }, [marqueeProjects]);

  return (
    <section className="relative min-h-screen flex flex-col items-center justify-center text-center px-4 pt-28 pb-8 overflow-hidden">
      
      {/* SHOWREEL VIDEO (fondu doux vers le bas sans coupure opaque) */}
      <div
        className="absolute inset-0 z-0 pointer-events-none"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)',
        }}
      >
        <video
          autoPlay loop muted playsInline
          className="absolute inset-0 w-full h-full object-cover opacity-25 grayscale-40"
        >
          <source src="/showreel.webm" type="video/webm" />
        </video>
        <div className="absolute inset-0 bg-z-bg/35 mix-blend-multiply" />
        <div className="absolute inset-0 bg-radial from-transparent via-z-bg/45 to-transparent" />
      </div>

      <div className="animate-fade-in relative z-10 mb-8">
        <span className="font-sub text-z-blue/90 text-[10px] font-bold uppercase tracking-[0.32em] border-b border-z-blue/30 pb-1.5">
          Disponible 24h/24 — 7J/7
        </span>
      </div>

      <div className="relative z-10">
        <h1 className="animate-fade-up font-display tracking-wide mb-3 flex flex-col items-center gap-2 sm:gap-4">
          <span className="font-martyric text-z-text text-[clamp(3.5rem,9vw,7rem)] leading-none drop-shadow-2xl">
            ZENITH
          </span>
          <span className="font-bold text-glow animate-neon-flicker text-[clamp(1.2rem,4.5vw,2.8rem)] tracking-[0.15em] leading-none">
            PRODUCTION
          </span>
        </h1>
      </div>

      <p className="relative z-10 animate-fade-up font-sub font-semibold tracking-[0.35em] uppercase text-z-muted text-xs sm:text-sm mb-4">
        Studio Créatif &amp; Audiovisuel
      </p>

      <div className="relative z-10 animate-fade-up flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 max-w-2xl mx-auto mb-10 font-body font-light text-sm sm:text-base text-z-text/80">
        {['Graphiste', 'Cadreur', 'Monteur Vidéo & Photo', 'Marketing'].map((role, idx) => (
          <span key={role} className="inline-flex items-center gap-4">
            {idx > 0 && <span aria-hidden="true" className="h-3.5 w-px bg-white/25" />}
            <span>{role}</span>
          </span>
        ))}
      </div>

      <div className="relative z-10 animate-fade-up flex flex-wrap items-center justify-center gap-4">
        <Link href="/projet" className="btn-blue px-6 py-3 rounded-md flex items-center gap-3 text-xs sm:text-sm transition-transform hover:scale-105">
          <Eye size={16} /> Explorer la galerie
        </Link>
        <Link
          href="/contact"
          className="px-6 py-3 rounded-md bg-z-bg border border-white/40 hover:border-white text-white font-sub font-bold uppercase tracking-wider flex items-center justify-center text-xs sm:text-sm shadow-[0_0_18px_rgba(255,255,255,0.12)] hover:shadow-[0_0_24px_rgba(255,255,255,0.22)] transition-all"
        >
          Démarrer un projet
        </Link>
      </div>

      <div className="relative z-10 animate-fade-up w-full max-w-sm sm:max-w-md mt-12 mb-8">
        <div className="flex items-center border border-z-blue/15 rounded-lg overflow-hidden bg-z-card/60 backdrop-blur-md shadow-2xl">
          <div className="flex-1 py-3 border-r border-z-blue/15">
            <div className="font-display font-bold text-2xl sm:text-3xl text-z-text">180<span className="text-z-blue">+</span></div>
            <div className="font-sub text-z-muted text-[8px] sm:text-[9px] tracking-widest uppercase mt-1">Projets</div>
          </div>
          <div className="flex-1 py-3 border-r border-z-blue/15">
            <div className="font-display font-bold text-2xl sm:text-3xl text-z-text">
              <span suppressHydrationWarning>{realYears}</span>
              <span className="text-z-blue">+</span>
            </div>
            <div className="font-sub text-z-muted text-[8px] sm:text-[9px] tracking-widest uppercase mt-1">Années</div>
          </div>
          <div className="flex-1 py-3">
            <div className="font-display font-bold text-2xl sm:text-3xl text-z-text">{categoriesCount}</div>
            <div className="font-sub text-z-muted text-[8px] sm:text-[9px] tracking-widest uppercase mt-1">Univers</div>
          </div>
        </div>
      </div>

      {resolvedProjects.length > 0 && (
        <div className="w-full relative z-10 flex flex-col items-center mt-4">
          <div className="w-full max-w-7xl mask-edges py-4">
            <Swiper
              modules={[Autoplay]}
              spaceBetween={16}
              slidesPerView="auto"
              loop={true}
              speed={800}
              autoplay={{
                delay: 2500,
                disableOnInteraction: false,
                pauseOnMouseEnter: true,
              }}
              breakpoints={{
                640: { spaceBetween: 24 }
              }}
              className="w-full"
            >
              {resolvedProjects.map((p, idx) => (
                <SwiperSlide key={idx} className="w-40! sm:w-56! lg:w-[256px]!">
                  <Link 
                    href={`/projet/${p.slug}`}
                    className="relative block aspect-video w-full rounded-xl overflow-hidden border border-z-blue/10 shadow-xl transition-all duration-300 hover:border-z-blue hover:scale-105 cursor-pointer"
                  >
                    <Image 
                      src={p.url} 
                      alt={`Aperçu du projet ${p.titre}`}
                      fill
                      sizes="(max-width: 1024px) 160px, 256px"
                      className="object-cover filter saturate-50 hover:saturate-100 transition-all duration-300 pointer-events-none" 
                    />
                  </Link>
                </SwiperSlide>
              ))}
            </Swiper>
          </div>
        </div>
      )}
    </section>
  );
}

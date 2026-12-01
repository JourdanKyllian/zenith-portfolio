'use client';

import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Camera } from 'lucide-react';

export interface EquipmentSlide {
  id: string;
  category: string;
  title: string;
  description: string;
  specs: string[];
  image: string;
  alt: string;
}

const DEFAULT_EQUIPMENT: EquipmentSlide[] = [
  {
    id: 'cinema-rig',
    category: 'Image & Optique',
    title: 'Caméras Cinéma 4K/6K & Optiques',
    description:
      'Des boîtiers hybrides et cinéma associés à des focales fixes lumineuses pour obtenir un rendu cinématographique net, même en basse lumière.',
    specs: [
      'Captation 4K / 6K 10-bit',
      'Grand-angle & focales fixes lumineuses',
      'Stabilisation 3 axes & trépieds fluides',
    ],
    image:
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?q=80&w=1200&auto=format&fit=crop',
    alt: 'Caméra et objectif professionnel pour tournage cinéma',
  },
  {
    id: 'audio-lighting',
    category: 'Son & Lumière',
    title: 'Captation Audio & Éclairage Studio',
    description:
      'Un son cristallin et une lumière maîtrisée sur le terrain comme en studio, pour valoriser chaque prise de parole et chaque ambiance.',
    specs: [
      'Micros HF sans fil & canon directionnel',
      'Enregistreur audio multipiste',
      'Panneaux LED RGB & diffuseurs studio',
    ],
    image:
      'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?q=80&w=1200&auto=format&fit=crop',
    alt: 'Équipement audio et studio de production',
  },
  {
    id: 'post-prod',
    category: 'Post-Production & Design',
    title: 'Station de Montage & Étalonnage',
    description:
      'Une chaîne de post-production calibrée dédiée au montage dynamique, à l’étalonnage couleur, au motion design et à la création graphique.',
    specs: [
      'DaVinci Resolve Studio (étalonnage)',
      'Adobe Premiere, After Effects & Photoshop',
      'Monitoring couleur calibré',
    ],
    image:
      'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?q=80&w=1200&auto=format&fit=crop',
    alt: 'Station de montage vidéo et post-production',
  },
];

interface EquipmentCarouselProps {
  items?: EquipmentSlide[];
}

/**
 * Carrousel matériel affichant une photo à la fois avec transition douce
 * et description associée synchronisée sur le côté.
 */
export default function EquipmentCarousel({
  items = DEFAULT_EQUIPMENT,
}: EquipmentCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const total = items.length;
  const activeSlide = items[activeIndex];

  useEffect(() => {
    if (isPaused || total <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 6000);
    return () => clearInterval(timer);
  }, [isPaused, total]);

  function goPrev() {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }

  function goNext() {
    setActiveIndex((prev) => (prev + 1) % total);
  }

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="p-5 sm:p-8 rounded-2xl bg-z-card/60 border border-z-border shadow-2xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Colonne gauche : Carrousel 1 photo à la fois */}
        <div className="lg:col-span-7 relative aspect-16/10 w-full rounded-xl overflow-hidden border border-z-border/80 bg-z-bg group">
          {items.map((slide, idx) => {
            const isActive = idx === activeIndex;
            return (
              <img
                key={slide.id}
                src={slide.image}
                alt={slide.alt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                  isActive
                    ? 'opacity-100 scale-100'
                    : 'opacity-0 scale-105 pointer-events-none'
                }`}
              />
            );
          })}

          <div className="absolute inset-0 bg-linear-to-t from-z-bg/80 via-transparent to-transparent pointer-events-none" />

          {/* Contrôles Précédent / Suivant */}
          {total > 1 && (
            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                {items.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Afficher ${slide.title}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === activeIndex
                        ? 'w-7 bg-z-blue'
                        : 'w-2 bg-white/30 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Équipement précédent"
                  className="w-9 h-9 rounded-lg bg-z-bg/80 backdrop-blur-md border border-z-border flex items-center justify-center text-white hover:border-z-blue hover:text-z-blue transition-colors cursor-pointer"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Équipement suivant"
                  className="w-9 h-9 rounded-lg bg-z-bg/80 backdrop-blur-md border border-z-border flex items-center justify-center text-white hover:border-z-blue hover:text-z-blue transition-colors cursor-pointer"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Colonne droite : Description animée en douceur */}
        <div className="lg:col-span-5 flex flex-col justify-center">
          <div
            key={activeSlide.id}
            className="animate-[fadeInSlide_0.45s_ease-out_forwards]"
          >
            <div className="flex items-center justify-between gap-3 mb-4">
              <span className="inline-flex items-center gap-2 font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue bg-z-blue/10 border border-z-blue/20 px-3 py-1.5 rounded-full">
                <Camera size={12} />
                {activeSlide.category}
              </span>
              <span className="font-sub text-xs font-bold tracking-widest text-z-muted tabular-nums">
                {String(activeIndex + 1).padStart(2, '0')} /{' '}
                {String(total).padStart(2, '0')}
              </span>
            </div>

            <h3 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-wide text-white mb-4">
              {activeSlide.title}
            </h3>

            <p className="font-body text-sm text-z-text/80 leading-relaxed mb-6">
              {activeSlide.description}
            </p>

            <ul className="space-y-2.5 pt-4 border-t border-z-border/60">
              {activeSlide.specs.map((spec) => (
                <li
                  key={spec}
                  className="font-body text-xs text-z-muted flex items-center gap-2.5"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-z-blue shrink-0" />
                  <span>{spec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeInSlide {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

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
 * Carrousel matériel immersif affichant une photo à la fois avec transition
 * rack-focus / fondu directionnel et descriptif chorégraphié sans saut de hauteur.
 */
export default function EquipmentCarousel({
  items = DEFAULT_EQUIPMENT,
}: EquipmentCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [isPaused, setIsPaused] = useState(false);

  const total = items.length;

  useEffect(() => {
    if (isPaused || total <= 1) return;
    const timer = setInterval(() => {
      setDirection('next');
      setActiveIndex((prev) => (prev + 1) % total);
    }, 6500);
    return () => clearInterval(timer);
  }, [isPaused, total]);

  function goTo(index: number) {
    if (index === activeIndex) return;
    setDirection(index > activeIndex ? 'next' : 'prev');
    setActiveIndex(index);
  }

  function goPrev() {
    setDirection('prev');
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }

  function goNext() {
    setDirection('next');
    setActiveIndex((prev) => (prev + 1) % total);
  }

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="p-5 sm:p-8 rounded-2xl bg-z-card/60 border border-z-border shadow-2xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Colonne gauche : Visuel immersif (1 photo à la fois, transition rack-focus) */}
        <div className="lg:col-span-7 relative aspect-16/10 w-full rounded-xl overflow-hidden border border-z-border/80 bg-z-bg">
          {items.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const inactiveShift =
              direction === 'next' ? '-translate-x-3' : 'translate-x-3';

            return (
              <img
                key={slide.id}
                src={slide.image}
                alt={slide.alt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                  isActive
                    ? 'opacity-100 scale-100 translate-x-0 blur-0'
                    : `opacity-0 scale-[1.04] ${inactiveShift} blur-[2px] pointer-events-none`
                }`}
              />
            );
          })}

          <div className="absolute inset-0 bg-linear-to-t from-z-bg/85 via-transparent to-z-bg/20 pointer-events-none" />

          {/* Viseur discret de cadrage */}
          <span className="pointer-events-none absolute top-4 left-4 w-4 h-4 border-t border-l border-white/25" />
          <span className="pointer-events-none absolute top-4 right-4 w-4 h-4 border-t border-r border-white/25" />

          {total > 1 && (
            <div className="absolute inset-x-4 bottom-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                {items.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => goTo(idx)}
                    aria-label={`Afficher ${slide.title}`}
                    className={`h-1 rounded-full transition-all duration-500 ease-out cursor-pointer ${
                      idx === activeIndex
                        ? 'w-8 bg-z-blue shadow-[0_0_8px_rgba(0,123,255,0.6)]'
                        : 'w-2 bg-white/25 hover:bg-white/50'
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

        {/* Colonne droite : Couches superposées en fondu directionnel + mise au point */}
        <div className="lg:col-span-5 grid">
          {items.map((slide, idx) => {
            const isActive = idx === activeIndex;
            const exitShift =
              direction === 'next' ? '-translate-x-4' : 'translate-x-4';

            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                className={`[grid-area:1/1] flex flex-col justify-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isActive
                    ? 'opacity-100 translate-x-0 blur-0 pointer-events-auto'
                    : `opacity-0 ${exitShift} blur-[3px] pointer-events-none select-none`
                }`}
              >
                <div className="flex items-center justify-between gap-3 mb-5">
                  <span className="font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue">
                    {slide.category}
                  </span>
                  <span className="font-sub text-xs font-bold tracking-widest text-z-muted tabular-nums">
                    {String(idx + 1).padStart(2, '0')} — {String(total).padStart(2, '0')}
                  </span>
                </div>

                <h3
                  className={`font-display font-bold text-2xl sm:text-3xl uppercase tracking-wide text-white mb-4 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'translate-y-0 opacity-100 delay-75' : 'translate-y-2 opacity-0'
                  }`}
                >
                  {slide.title}
                </h3>

                <p
                  className={`font-body text-sm text-z-text/80 leading-relaxed mb-6 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'translate-y-0 opacity-100 delay-150' : 'translate-y-2 opacity-0'
                  }`}
                >
                  {slide.description}
                </p>

                <ul
                  className={`space-y-2.5 pt-4 border-t border-z-border/60 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isActive ? 'translate-y-0 opacity-100 delay-200' : 'translate-y-2 opacity-0'
                  }`}
                >
                  {slide.specs.map((spec) => (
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
            );
          })}
        </div>
      </div>
    </div>
  );
}

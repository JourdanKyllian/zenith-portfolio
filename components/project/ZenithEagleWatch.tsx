'use client';

import { useEffect, useRef } from 'react';

/**
 * Vidéo studio en boucle de l'aigle de Zenith Production.
 * Fond noir fondu via mix-blend-lighten + masque radial doux pour une incrustation
 * sans bordure dans l'en-tête de La Galerie.
 */
export default function ZenithEagleWatch() {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      video.pause();
    } else {
      void video.play().catch(() => {
        // Ignore les restrictions éventuelles d'autoplay navigateur
      });
    }
  }, []);

  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-[360px] xl:max-w-[420px] aspect-square select-none pointer-events-none overflow-hidden"
      style={{
        maskImage:
          'radial-gradient(ellipse 70% 72% at 50% 46%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 86%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 70% 72% at 50% 46%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 86%)',
      }}
    >
      <video
        ref={videoRef}
        src="/zenith-eagle.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className="w-full h-full object-cover object-top scale-[1.06] mix-blend-lighten"
      />
    </div>
  );
}

'use client';

import { useEffect, useRef } from 'react';

/**
 * Vidéo studio en boucle de l'aigle de Zenith Production.
 * Conserve le ratio natif de la vidéo (aucun recadrage du bec/plumage),
 * écrase le fond sombre vers le noir pur et le fusionne via mix-blend-lighten
 * directement avec l'éclairage de la galerie.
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
      className="relative w-full max-w-[440px] xl:max-w-[500px] select-none pointer-events-none mix-blend-lighten"
      style={{
        maskImage:
          'radial-gradient(ellipse 78% 78% at 50% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 96%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 78% 78% at 50% 48%, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 96%)',
      }}
    >
      <video
        ref={videoRef}
        src="/zenith-eagle.webm"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className="w-full h-auto block contrast-[1.12] brightness-[0.96]"
      />
    </div>
  );
}

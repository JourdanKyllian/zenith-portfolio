'use client';

import { useEffect, useRef } from 'react';

/**
 * Vidéo studio en boucle de l'aigle de Zenith Production.
 * Le centre reste à 100 % d'opacité pour que la tête reste nette en mouvement,
 * seuls les bords externes s'estompent sur les 4 côtés et le fond noir est
 * rendu transparent par mix-blend-lighten directement sur le fond de la page.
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

  const edgeMask =
    'radial-gradient(ellipse 68% 68% at 50% 48%, black 42%, transparent 90%)';

  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-[440px] xl:max-w-[500px] select-none pointer-events-none mix-blend-lighten"
      style={{
        maskImage: edgeMask,
        WebkitMaskImage: edgeMask,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
        className="w-full h-auto block"
      >
        <source src="/zenith-eagle.mp4" type="video/mp4" />
        <source src="/zenith-eagle.webm" type="video/webm" />
      </video>
    </div>
  );
}

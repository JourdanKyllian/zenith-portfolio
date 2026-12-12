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
    'linear-gradient(to bottom, transparent 0%, black 15%, black 76%, transparent 100%), linear-gradient(to right, transparent 0%, black 18%, black 82%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-[440px] xl:max-w-[500px] select-none pointer-events-none mix-blend-lighten"
      style={{
        maskImage: edgeMask,
        WebkitMaskImage: edgeMask,
        maskComposite: 'intersect',
        WebkitMaskComposite: 'source-in',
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
        className="w-full h-auto block brightness-[0.84] contrast-[1.26]"
      />
    </div>
  );
}

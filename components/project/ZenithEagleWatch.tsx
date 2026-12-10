'use client';

import { useEffect, useRef } from 'react';

/**
 * Portrait animé autonome de l'aigle de Zenith Production.
 * Aucune interaction souris : l'aigle tourne doucement la tête, marque des pauses
 * pour scruter de gauche à droite et cligne naturellement des yeux en boucle fluide.
 */
export default function ZenithEagleWatch() {
  const headRef = useRef<HTMLDivElement>(null);
  const glintLeftRef = useRef<HTMLSpanElement>(null);
  const glintRightRef = useRef<HTMLSpanElement>(null);
  const blinkLeftRef = useRef<HTMLSpanElement>(null);
  const blinkRightRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const startTime = performance.now();
    let rafId = 0;

    // Courbe périodique douce (cycle ~9s) avec légères pauses de regard gauche / centre / droite
    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const cycle = (elapsed % 9.5) / 9.5; // [0, 1]
      const angle = cycle * Math.PI * 2;

      // Mouvement principal gauche <-> droite + légère harmonique pour marquer des pauses naturelles
      const lookX = Math.sin(angle) * 0.85 + Math.sin(angle * 2) * 0.15;
      const lookY = Math.sin(angle * 2 + 0.8) * 0.35;
      const headTilt = Math.sin(angle + 0.4) * 2.2;
      const breath = Math.sin(elapsed * 1.4) * 0.008;

      if (headRef.current) {
        const rotY = lookX * 9.5;
        const rotX = lookY * 4.5;
        const tx = lookX * 5;
        const ty = Math.sin(elapsed * 1.4) * 2.2;
        headRef.current.style.transform = `perspective(950px) rotateY(${rotY.toFixed(
          2
        )}deg) rotateX(${rotX.toFixed(2)}deg) rotateZ(${headTilt.toFixed(
          2
        )}deg) translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
          2
        )}px, 0) scale(${(1.04 + breath).toFixed(4)})`;
      }

      // Déplacement subtil des reflets oculaires dans la direction du regard
      const eyeX = lookX * 2.6;
      const eyeY = -lookY * 1.6;
      if (glintLeftRef.current) {
        glintLeftRef.current.style.transform = `translate3d(${eyeX.toFixed(
          2
        )}px, ${eyeY.toFixed(2)}px, 0)`;
      }
      if (glintRightRef.current) {
        glintRightRef.current.style.transform = `translate3d(${eyeX.toFixed(
          2
        )}px, ${eyeY.toFixed(2)}px, 0)`;
      }

      // Clignement d'yeux naturel rapide toutes les ~5.2 secondes
      const blinkPhase = elapsed % 5.2;
      const isBlinking = blinkPhase > 4.96 && blinkPhase < 5.14;
      const blinkScale = isBlinking
        ? Math.sin(((blinkPhase - 4.96) / 0.18) * Math.PI)
        : 0;

      if (blinkLeftRef.current) {
        blinkLeftRef.current.style.opacity = blinkScale.toFixed(2);
      }
      if (blinkRightRef.current) {
        blinkRightRef.current.style.opacity = blinkScale.toFixed(2);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-[360px] xl:max-w-[420px] aspect-square select-none pointer-events-none overflow-hidden"
      style={{
        maskImage:
          'radial-gradient(ellipse 72% 72% at 50% 46%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 86%)',
        WebkitMaskImage:
          'radial-gradient(ellipse 72% 72% at 50% 46%, rgba(0,0,0,1) 42%, rgba(0,0,0,0) 86%)',
      }}
    >
      <div
        ref={headRef}
        className="relative w-full h-full will-change-transform mix-blend-lighten"
      >
        <img
          src="/zenith-eagle.jpg"
          alt="Aigle Zenith Production"
          decoding="async"
          className="w-full h-full object-cover object-top"
        />

        {/* Reflets dorés vivants sur les yeux */}
        <span
          ref={glintLeftRef}
          className="absolute top-[30.5%] left-[30%] w-2 h-2 rounded-full bg-amber-200/60 blur-[1.5px] mix-blend-screen will-change-transform"
        />
        <span
          ref={glintRightRef}
          className="absolute top-[29.8%] left-[55.5%] w-2.5 h-2.5 rounded-full bg-amber-200/65 blur-[1.5px] mix-blend-screen will-change-transform"
        />

        {/* Micro-clignement naturel des paupières */}
        <span
          ref={blinkLeftRef}
          style={{ opacity: 0 }}
          className="absolute top-[28.5%] left-[27.5%] w-[8%] h-[6.5%] rounded-full bg-[#1a120b] blur-[2px]"
        />
        <span
          ref={blinkRightRef}
          style={{ opacity: 0 }}
          className="absolute top-[27.5%] left-[51%] w-[10.5%] h-[7.5%] rounded-full bg-[#1a120b] blur-[2px]"
        />
      </div>
    </div>
  );
}

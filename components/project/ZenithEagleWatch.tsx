'use client';

import { useEffect, useRef } from 'react';

/**
 * Visuel interactif de l'aigle fétiche de Zenith Production.
 * Suit subtilement le regard/curseur du visiteur (ou balaie lentement l'horizon au repos)
 * tout en se fondant sans bordure dans le fond sombre du studio.
 */
export default function ZenithEagleWatch() {
  const containerRef = useRef<HTMLDivElement>(null);
  const headLayerRef = useRef<HTMLDivElement>(null);
  const glintLeftRef = useRef<HTMLSpanElement>(null);
  const glintRightRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let lastMouseMove = 0;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      // Normalisé [-1, 1] par rapport au centre de la fenêtre
      targetX = (e.clientX / w - 0.5) * 2;
      targetY = (e.clientY / h - 0.5) * 2;
      lastMouseMove = performance.now();
    };

    const tick = (now: number) => {
      // Si la souris est inactive depuis > 2.5s, l'aigle "zieute" doucement de gauche à droite
      if (now - lastMouseMove > 2500) {
        const t = now * 0.00075;
        targetX = Math.sin(t) * 0.55;
        targetY = Math.cos(t * 0.7) * 0.22;
      }

      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;

      if (headLayerRef.current) {
        const rotY = currentX * 9;
        const rotX = -currentY * 6;
        const tx = currentX * 6;
        const ty = currentY * 4;
        headLayerRef.current.style.transform = `perspective(900px) rotateX(${rotX.toFixed(
          2
        )}deg) rotateY(${rotY.toFixed(2)}deg) translate3d(${tx.toFixed(
          2
        )}px, ${ty.toFixed(2)}px, 0) scale(1.03)`;
      }

      // Micro-reflet dans les yeux qui suit le regard
      const eyeShiftX = currentX * 2.5;
      const eyeShiftY = currentY * 1.8;
      if (glintLeftRef.current) {
        glintLeftRef.current.style.transform = `translate3d(${eyeShiftX.toFixed(
          2
        )}px, ${eyeShiftY.toFixed(2)}px, 0)`;
      }
      if (glintRightRef.current) {
        glintRightRef.current.style.transform = `translate3d(${eyeShiftX.toFixed(
          2
        )}px, ${eyeShiftY.toFixed(2)}px, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full max-w-[340px] xl:max-w-[390px] aspect-square select-none pointer-events-none"
    >
      {/* Halo ambiant discret reprenant les teintes studio */}
      <div className="absolute inset-6 rounded-full bg-radial from-z-blue/15 via-amber-500/5 to-transparent blur-2xl" />

      <div
        ref={headLayerRef}
        className="relative w-full h-full will-change-transform [mask-image:radial-gradient(ellipse_at_center,black_46%,transparent_80%)]"
      >
        <img
          src="/zenith-eagle.jpg"
          alt="Aigle Zenith Production"
          decoding="async"
          className="w-full h-full object-cover rounded-full opacity-95"
        />

        {/* Reflets vivants subtils sur les yeux dorés */}
        <span
          ref={glintLeftRef}
          className="absolute top-[30.5%] left-[30%] w-2 h-2 rounded-full bg-amber-200/55 blur-[1.5px] mix-blend-screen will-change-transform"
        />
        <span
          ref={glintRightRef}
          className="absolute top-[29.8%] left-[55.5%] w-2.5 h-2.5 rounded-full bg-amber-200/60 blur-[1.5px] mix-blend-screen will-change-transform"
        />
      </div>
    </div>
  );
}

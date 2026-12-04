interface StudioLightBackdropProps {
  variant?: 'hero' | 'section' | 'warm';
}

const FADE_BOTTOM_MASK =
  'linear-gradient(to bottom, black 0%, black 60%, transparent 100%)';

const FADE_BOTH_MASK =
  'linear-gradient(to bottom, transparent 0%, black 16%, black 80%, transparent 100%)';

/**
 * Éclairage directionnel de studio ("puits de lumière") avec masques verticaux progressifs
 * pour garantir zéro coupure visible entre les sections.
 */
export default function StudioLightBackdrop({
  variant = 'section',
}: StudioLightBackdropProps) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-[1]"
        style={{
          maskImage: FADE_BOTTOM_MASK,
          WebkitMaskImage: FADE_BOTTOM_MASK,
        }}
      >
        {/* Puits de lumière diagonal principal (carte de visite) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(122deg, transparent 22%, rgba(92, 162, 255, 0.08) 36%, rgba(165, 210, 255, 0.18) 45%, rgba(0, 123, 255, 0.11) 54%, transparent 68%)',
          }}
        />
        {/* Faisceau secondaire fin */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(122deg, transparent 41%, rgba(215, 236, 255, 0.10) 45.5%, transparent 50%)',
          }}
        />
        {/* Source lumineuse supérieure */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[340px]"
          style={{
            background:
              'radial-gradient(ellipse at center top, rgba(0, 123, 255, 0.2) 0%, rgba(56, 152, 255, 0.06) 45%, transparent 75%)',
          }}
        />
      </div>
    );
  }

  if (variant === 'warm') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {/* Puits de lumière diagonal bleu en haut (héros) avec fondu progressif vers 0 */}
        <div
          className="absolute inset-x-0 top-0 h-[860px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background:
              'linear-gradient(122deg, transparent 20%, rgba(0, 123, 255, 0.10) 38%, rgba(165, 210, 255, 0.16) 45%, rgba(0, 123, 255, 0.08) 53%, transparent 68%)',
          }}
        />
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[360px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background:
              'radial-gradient(ellipse at center top, rgba(0, 123, 255, 0.18) 0%, rgba(56, 152, 255, 0.06) 48%, transparent 78%)',
          }}
        />
        {/* Lanterne chaleureuse 1 (haut-milieu : galerie / matériel) */}
        <div
          className="absolute inset-x-0 top-[22%] h-[780px]"
          style={{
            maskImage: FADE_BOTH_MASK,
            WebkitMaskImage: FADE_BOTH_MASK,
            background:
              'radial-gradient(ellipse 62% 52% at 76% 48%, rgba(224, 140, 44, 0.16) 0%, rgba(190, 96, 22, 0.08) 46%, transparent 78%)',
          }}
        />
        {/* Lanterne chaleureuse 2 (milieu-bas : histoire / suite de la galerie) */}
        <div
          className="absolute inset-x-0 top-[50%] h-[820px]"
          style={{
            maskImage: FADE_BOTH_MASK,
            WebkitMaskImage: FADE_BOTH_MASK,
            background:
              'radial-gradient(ellipse 60% 52% at 24% 50%, rgba(218, 124, 36, 0.15) 0%, rgba(175, 84, 18, 0.07) 48%, transparent 78%)',
          }}
        />
        {/* Rappel chaud + néon bleu en bas de page */}
        <div
          className="absolute inset-x-0 bottom-0 h-[680px]"
          style={{
            maskImage: FADE_BOTH_MASK,
            WebkitMaskImage: FADE_BOTH_MASK,
            background:
              'radial-gradient(ellipse 65% 58% at 62% 68%, rgba(220, 134, 40, 0.14) 0%, rgba(0, 123, 255, 0.08) 50%, transparent 80%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      style={{
        maskImage: FADE_BOTH_MASK,
        WebkitMaskImage: FADE_BOTH_MASK,
      }}
    >
      {/* Faisceau diagonal doux fondu en haut et en bas */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(124deg, transparent 26%, rgba(0, 123, 255, 0.07) 42%, rgba(130, 190, 255, 0.11) 48%, rgba(214, 138, 42, 0.07) 56%, transparent 72%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[560px]"
        style={{
          background:
            'radial-gradient(ellipse 65% 60% at 50% 80%, rgba(214, 138, 42, 0.12) 0%, rgba(0, 123, 255, 0.07) 45%, transparent 78%)',
        }}
      />
    </div>
  );
}

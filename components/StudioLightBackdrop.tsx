interface StudioLightBackdropProps {
  variant?: 'hero' | 'section' | 'warm';
}

const FADE_BOTTOM_MASK =
  'linear-gradient(to bottom, black 0%, black 58%, transparent 100%)';

const FADE_BOTH_MASK =
  'linear-gradient(to bottom, transparent 0%, black 14%, black 84%, transparent 100%)';

const FILM_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * Éclairage directionnel de studio inspiré de la carte de visite (faisceau rasant diagonal
 * sur noir mat texturé) et de l'ambiance tungstène chaleureuse de la signature mail,
 * sans halos flottants artificiels.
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
        {/* Faisceau rasant diagonal unique (carte de visite) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(118deg, transparent 26%, rgba(46, 125, 225, 0.06) 38%, rgba(140, 196, 255, 0.14) 44.5%, rgba(210, 232, 255, 0.09) 47%, rgba(0, 110, 235, 0.05) 53%, transparent 64%)',
          }}
        />
        {/* Grain mat subtil pour supprimer le banding */}
        <div
          className="absolute inset-0 opacity-[0.035] mix-blend-overlay"
          style={{ backgroundImage: FILM_GRAIN_SVG }}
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
        {/* Faisceau rasant bleu studio en haut de page */}
        <div
          className="absolute inset-x-0 top-0 h-[760px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background:
              'linear-gradient(118deg, transparent 26%, rgba(46, 125, 225, 0.06) 38%, rgba(140, 196, 255, 0.13) 44.5%, rgba(0, 110, 235, 0.05) 53%, transparent 64%)',
          }}
        />

        {/* Lavis tungstène continu (ambiance chaude de fond sans taches/blobs) */}
        <div
          className="absolute inset-0"
          style={{
            maskImage: FADE_BOTH_MASK,
            WebkitMaskImage: FADE_BOTH_MASK,
            background:
              'linear-gradient(180deg, transparent 8%, rgba(38, 22, 9, 0.42) 32%, rgba(48, 26, 10, 0.52) 58%, rgba(28, 16, 8, 0.36) 84%, transparent 100%)',
          }}
        />

        {/* Profondeur centrale tungstène très large et diffuse */}
        <div
          className="absolute inset-x-0 top-[28%] h-[960px]"
          style={{
            maskImage: FADE_BOTH_MASK,
            WebkitMaskImage: FADE_BOTH_MASK,
            background:
              'radial-gradient(ellipse 95% 48% at 50% 50%, rgba(204, 118, 34, 0.10) 0%, rgba(140, 74, 18, 0.04) 55%, transparent 82%)',
          }}
        />

        {/* Grain cinéma mat */}
        <div
          className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
          style={{ backgroundImage: FILM_GRAIN_SVG }}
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
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(120deg, transparent 28%, rgba(46, 125, 225, 0.05) 41%, rgba(140, 196, 255, 0.10) 46.5%, transparent 60%)',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.03] mix-blend-overlay"
        style={{ backgroundImage: FILM_GRAIN_SVG }}
      />
    </div>
  );
}

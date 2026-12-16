interface StudioLightBackdropProps {
  variant?: 'home' | 'hero' | 'section' | 'warm';
}

const FADE_BOTTOM_MASK =
  'linear-gradient(to bottom, black 0%, black 68%, transparent 100%)';

const FADE_TOP_BOTTOM_MASK =
  'linear-gradient(to bottom, transparent 0%, black 12%, black 90%, transparent 100%)';

const SUBTLE_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * Faisceau prismatique de studio inspiré de la carte de visite Zenith :
 * liseré ambre/cuivre subtil à gauche, cœur blanc-glace lumineux au centre,
 * diffusion bleu saphir à droite.
 * Hauteur fixe (920px) partagée sur toutes les pages pour garantir un alignement
 * strict du point blanc entre Accueil, Projets, À propos et Contact.
 */
const BUSINESS_CARD_BEAM_GRADIENT =
  'linear-gradient(122deg, transparent 22%, rgba(214, 122, 42, 0.10) 31%, rgba(242, 166, 86, 0.13) 35%, rgba(190, 224, 255, 0.25) 40%, rgba(255, 255, 255, 0.30) 43.5%, rgba(165, 212, 255, 0.24) 47%, rgba(56, 138, 240, 0.18) 54%, rgba(0, 102, 225, 0.08) 63%, transparent 74%)';

/**
 * Second rayon optique de la carte/Insta partant de la même source en haut à droite
 * et s'ouvrant légèrement vers le bas-droit (lueur ambre/or douce + saphir).
 */
const SECONDARY_FAN_BEAM_GRADIENT =
  'linear-gradient(172deg, transparent 58%, rgba(56, 138, 240, 0.08) 63%, rgba(242, 166, 86, 0.13) 68%, rgba(255, 224, 175, 0.12) 71%, rgba(44, 110, 215, 0.08) 76%, transparent 83%)';

/**
 * Halos optiques de lanternes tungstène hors-focus (cœur filament chaud très doux
 * + diffusion optique progressive sur les bords, sans grain ni taches saturées).
 */
function LanternBokehLayer({ extended = false }: { extended?: boolean }) {
  return (
    <>
      {/* Lanterne gauche supérieure (chaleur douce pour combler le noir latéral) */}
      <div
        className="absolute -left-24 top-[18%] w-[520px] h-[520px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 232, 196, 0.11) 0%, rgba(235, 148, 66, 0.07) 26%, rgba(175, 88, 28, 0.03) 52%, transparent 74%)',
          filter: 'blur(18px)',
        }}
      />
      {/* Lanterne droite supérieure / médiane */}
      <div
        className="absolute -right-24 top-[26%] w-[560px] h-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 228, 188, 0.09) 0%, rgba(224, 138, 58, 0.06) 28%, rgba(44, 110, 210, 0.04) 54%, transparent 76%)',
          filter: 'blur(22px)',
        }}
      />

      {extended && (
        <>
          {/* Lanterne droite milieu de page */}
          <div
            className="absolute -right-16 top-[48%] w-[620px] h-[620px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255, 235, 200, 0.10) 0%, rgba(232, 144, 60, 0.075) 25%, rgba(168, 82, 24, 0.03) 54%, transparent 76%)',
              filter: 'blur(20px)',
            }}
          />
          {/* Lanterne gauche basse */}
          <div
            className="absolute -left-20 top-[68%] w-[640px] h-[640px] rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(255, 230, 192, 0.10) 0%, rgba(228, 138, 56, 0.07) 26%, rgba(160, 78, 22, 0.03) 54%, transparent 76%)',
              filter: 'blur(22px)',
            }}
          />
          {/* Halo saphir + tungstène doux en bas de page */}
          <div
            className="absolute left-1/2 -translate-x-1/2 bottom-[2%] w-[900px] h-[520px] rounded-full"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(242, 162, 78, 0.08) 0%, rgba(36, 112, 220, 0.07) 42%, transparent 74%)',
              filter: 'blur(24px)',
            }}
          />
        </>
      )}
    </>
  );
}

/**
 * Éclairage directionnel de studio inspiré de la carte de visite (puits lumineux
 * prismatique large) associé à une diffusion continue de lanternes chaudes hors-focus,
 * sans grain ni coupures nettes entre les sections.
 */
export default function StudioLightBackdrop({
  variant = 'section',
}: StudioLightBackdropProps) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[920px] overflow-hidden z-[1]"
        style={{
          maskImage: FADE_BOTTOM_MASK,
          WebkitMaskImage: FADE_BOTTOM_MASK,
        }}
      >
        <div
          className="absolute inset-0"
          style={{ background: BUSINESS_CARD_BEAM_GRADIENT }}
        />
        <LanternBokehLayer />
      </div>
    );
  }

  if (variant === 'home') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-[1]"
      >
        {/* Puits lumineux principal en haut (même hauteur 920px que les autres pages) */}
        <div
          className="absolute inset-x-0 top-0 h-[920px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background: BUSINESS_CARD_BEAM_GRADIENT,
          }}
        />

        {/* Second faisceau en éventail depuis la source haute (style carte / Insta) */}
        <div
          className="absolute inset-x-0 top-0 h-[920px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background: SECONDARY_FAN_BEAM_GRADIENT,
          }}
        />

        {/* Prolongement doux du faisceau unique sur la descente de l'accueil */}
        <div
          className="absolute inset-x-0 top-[760px] h-[1400px]"
          style={{
            maskImage: FADE_TOP_BOTTOM_MASK,
            WebkitMaskImage: FADE_TOP_BOTTOM_MASK,
            background:
              'linear-gradient(122deg, transparent 28%, rgba(224, 138, 58, 0.03) 38%, rgba(160, 206, 255, 0.065) 45%, rgba(56, 138, 240, 0.045) 54%, transparent 68%)',
          }}
        />

        {/* Voile chaud continu sur toute la longueur pour éviter le noir plat */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(24, 16, 10, 0.28) 28%, rgba(42, 24, 11, 0.42) 55%, rgba(34, 20, 12, 0.36) 80%, rgba(10, 14, 28, 0.30) 100%)',
          }}
        />

        {/* Lanternes chaudes hors-focus réparties sur la hauteur et les côtés */}
        <LanternBokehLayer extended />

        {/* Grain cinéma très léger pour la texture sans bruit marqué */}
        <div
          className="absolute inset-0 opacity-[0.014] mix-blend-overlay"
          style={{ backgroundImage: SUBTLE_GRAIN_SVG }}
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
        {/* Faisceau unique carte de visite en haut de page (920px) */}
        <div
          className="absolute inset-x-0 top-0 h-[920px]"
          style={{
            maskImage: FADE_BOTTOM_MASK,
            WebkitMaskImage: FADE_BOTTOM_MASK,
            background: BUSINESS_CARD_BEAM_GRADIENT,
          }}
        />

        {/* Lavis tungstène continu sans coupure sur toute la hauteur */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, rgba(38, 22, 9, 0.36) 32%, rgba(48, 26, 10, 0.46) 62%, rgba(24, 15, 10, 0.34) 88%, transparent 100%)',
          }}
        />

        <LanternBokehLayer extended />

        {/* Grain cinéma très léger */}
        <div
          className="absolute inset-0 opacity-[0.014] mix-blend-overlay"
          style={{ backgroundImage: SUBTLE_GRAIN_SVG }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      <div
        className="absolute inset-x-0 top-0 h-[920px]"
        style={{
          maskImage: FADE_BOTTOM_MASK,
          WebkitMaskImage: FADE_BOTTOM_MASK,
          background: BUSINESS_CARD_BEAM_GRADIENT,
        }}
      />
    </div>
  );
}

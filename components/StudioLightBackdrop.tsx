interface StudioLightBackdropProps {
  variant?: 'hero' | 'section' | 'warm';
}

/**
 * Éclairage directionnel de studio ("puits de lumière") inspiré de la carte de visite
 * (faisceau diagonal bleu acier / néon Zenith) et de la signature mail (lueur ambre tungstène).
 */
export default function StudioLightBackdrop({
  variant = 'section',
}: StudioLightBackdropProps) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-[1]"
      >
        {/* Puits de lumière diagonal principal (carte de visite) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(122deg, transparent 22%, rgba(92, 162, 255, 0.10) 36%, rgba(165, 210, 255, 0.22) 45%, rgba(0, 123, 255, 0.14) 54%, transparent 68%)',
          }}
        />
        {/* Faisceau secondaire fin pour le relief optique */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(122deg, transparent 41%, rgba(215, 236, 255, 0.12) 45.5%, transparent 50%)',
          }}
        />
        {/* Source lumineuse supérieure */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[340px]"
          style={{
            background:
              'radial-gradient(ellipse at center top, rgba(0, 123, 255, 0.24) 0%, rgba(56, 152, 255, 0.08) 45%, transparent 75%)',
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
        {/* Puits de lumière diagonal bleu en haut */}
        <div
          className="absolute inset-x-0 top-0 h-[760px]"
          style={{
            background:
              'linear-gradient(122deg, transparent 24%, rgba(0, 123, 255, 0.11) 41%, rgba(150, 200, 255, 0.16) 47%, rgba(0, 123, 255, 0.08) 54%, transparent 68%)',
          }}
        />
        {/* Ambiance tungstène ambrée (signature mail) sur la partie centrale et basse */}
        <div
          className="absolute inset-x-0 top-[36%] h-[780px]"
          style={{
            background:
              'radial-gradient(ellipse 65% 50% at 72% 45%, rgba(214, 138, 42, 0.16) 0%, rgba(180, 98, 24, 0.07) 48%, transparent 78%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[560px]"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 28% 70%, rgba(214, 138, 42, 0.13) 0%, rgba(0, 123, 255, 0.08) 52%, transparent 80%)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-0"
    >
      {/* Faisceau diagonal discret + lueur ambre/bleue équilibrée */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(124deg, transparent 26%, rgba(0, 123, 255, 0.09) 42%, rgba(130, 190, 255, 0.14) 48%, rgba(214, 138, 42, 0.09) 56%, transparent 72%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[520px]"
        style={{
          background:
            'radial-gradient(ellipse 65% 60% at 50% 85%, rgba(214, 138, 42, 0.14) 0%, rgba(0, 123, 255, 0.09) 45%, transparent 78%)',
        }}
      />
    </div>
  );
}

/**
 * Squelette de chargement plein écran reproduisant la structure à onglets
 * de l'éditeur de projet (création et édition) pour une transition instantanée.
 */
export default function ProjectEditorSkeleton({
  tabsCount = 4,
}: {
  tabsCount?: number;
}) {
  return (
    <div className="flex h-auto w-full animate-pulse flex-col gap-4 lg:h-[calc(100vh-4rem)] lg:overflow-hidden">
      {/* Barre supérieure */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-z-border bg-z-card/80 p-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="h-9 w-9 shrink-0 rounded-lg border border-z-border bg-z-bg" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-20 rounded bg-white/10" />
              <div className="h-3.5 w-14 rounded bg-z-bg" />
            </div>
            <div className="h-5 w-48 rounded bg-white/15 sm:w-64" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex gap-1 rounded-lg border border-z-border bg-z-bg p-1">
            {Array.from({ length: tabsCount }).map((_, idx) => (
              <div
                key={idx}
                className={`h-7 rounded-md ${
                  idx === 0 ? "w-24 bg-z-blue/40" : "w-20 bg-white/5"
                }`}
              />
            ))}
          </div>
          <div className="h-9 w-28 rounded-lg bg-z-blue/40" />
        </div>
      </header>

      {/* Contenu 2 colonnes */}
      <div className="grid min-h-0 flex-1 gap-6 rounded-xl border border-z-border bg-z-card/80 p-5 shadow-xl sm:p-6 lg:grid-cols-12">
        {/* Colonne gauche */}
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="h-2.5 w-28 rounded bg-z-blue/30" />
              <div className="h-12 w-full rounded-lg border border-z-border bg-z-bg" />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="h-2.5 w-20 rounded bg-white/10" />
                <div className="h-11 w-full rounded-lg border border-z-border bg-z-bg" />
              </div>
              <div className="space-y-2">
                <div className="h-2.5 w-20 rounded bg-white/10" />
                <div className="h-11 w-full rounded-lg border border-z-border bg-z-bg" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-z-border pt-5">
            <div className="space-y-1.5">
              <div className="h-3 w-44 rounded bg-white/10" />
              <div className="h-2.5 w-64 rounded bg-white/5" />
            </div>
            <div className="h-9 w-28 rounded-lg border border-z-border bg-z-bg" />
          </div>
        </div>

        {/* Colonne droite : Aperçu couverture */}
        <div className="flex flex-col justify-between gap-4 border-t border-z-border pt-5 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <div className="space-y-2.5">
            <div className="h-2.5 w-44 rounded bg-z-blue/30" />
            <div className="aspect-[16/10] w-full rounded-lg border border-z-border bg-z-bg" />
          </div>

          <div className="space-y-2">
            <div className="h-2.5 w-40 rounded bg-white/10" />
            <div className="h-11 w-full rounded-lg border border-z-border bg-z-bg" />
          </div>
        </div>
      </div>
    </div>
  );
}

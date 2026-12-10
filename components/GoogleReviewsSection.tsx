import { Star, Quote, MessageSquareHeart } from 'lucide-react';
import { getGoogleReviews } from '@/lib/googleReviews';

const DEFAULT_GOOGLE_REVIEW_LINK = 'https://g.page/r/CVeLgrtv_yDKEBM/review';

/**
 * Section "Ils parlent de nous" affichant la note globale Google,
 * le nombre total d'avis, 3 avis positifs récupérés via l'API Google Places
 * et un appel à l'action pour laisser un avis.
 */
export default async function GoogleReviewsSection() {
  const { rating, totalReviews, reviews } = await getGoogleReviews();
  const formattedRating = rating.toFixed(1);
  const reviewLink =
    process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL ||
    (process.env.GOOGLE_PLACE_ID
      ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(process.env.GOOGLE_PLACE_ID)}`
      : DEFAULT_GOOGLE_REVIEW_LINK);

  return (
    <section className="max-w-7xl mx-auto px-6 py-20 w-full">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
        <div className="max-w-xl">
          <span className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.4em] mb-4 block">
            Ils parlent de nous
          </span>
          <h2 className="font-display font-bold text-4xl sm:text-6xl text-z-text uppercase tracking-tighter leading-none">
            Avis <span className="text-glow">Google</span>
          </h2>
        </div>

        {/* Badge récapitulatif note globale */}
        <div className="inline-flex items-center gap-5 px-6 py-4 rounded-2xl bg-z-card border border-z-border shadow-xl self-start lg:self-auto">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display font-bold text-3xl text-white">{formattedRating}</span>
              <span className="font-sub text-xs text-z-muted">/ 5</span>
            </div>
            <p className="font-sub text-[10px] uppercase tracking-widest text-z-muted mt-0.5">
              {totalReviews} avis Google
            </p>
          </div>
          <div className="h-10 w-px bg-z-border" />
          <div className="flex items-center gap-1" aria-label={`Note de ${formattedRating} sur 5 étoiles`}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                size={18}
                className={
                  i < Math.round(rating)
                    ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_8px_rgba(251,191,36,0.35)]'
                    : 'text-z-muted/30'
                }
              />
            ))}
          </div>
        </div>
      </div>

      {/* Grille des 3 avis positifs (affichée dès que les vrais avis Google sont chargés) */}
      {reviews.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
          {reviews.map((review) => (
            <article
              key={review.id}
              className="p-7 rounded-2xl bg-z-card border border-z-border hover:border-z-blue/30 transition-all duration-300 flex flex-col justify-between relative overflow-hidden"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: review.rating }).map((_, idx) => (
                      <Star key={idx} size={14} className="text-amber-400 fill-amber-400" />
                    ))}
                  </div>
                  <Quote size={18} className="text-z-blue/30" />
                </div>

                <p className="font-body text-sm text-z-text/85 leading-relaxed mb-6 line-clamp-5">
                  &ldquo;{review.comment}&rdquo;
                </p>
              </div>

              <div className="pt-4 border-t border-z-border/70 flex items-center justify-between gap-3">
                <div>
                  <p className="font-display font-semibold text-sm uppercase tracking-wide text-white">
                    {review.author}
                  </p>
                  <p className="font-body text-[11px] text-z-muted">Client vérifié</p>
                </div>
                <span className="font-sub text-[9px] uppercase tracking-widest text-z-blue bg-z-blue/10 px-2.5 py-1 rounded-full shrink-0">
                  {review.relativeTime}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Bandeau CTA compact et marquant pour laisser un avis Google */}
      <div className="max-w-3xl mx-auto p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-z-card via-[#0E1626] to-z-card border border-z-blue/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-z-blue/15 border border-z-blue/30 flex items-center justify-center text-z-blue shrink-0">
            <MessageSquareHeart size={20} />
          </div>
          <div>
            <h3 className="font-display font-bold text-base sm:text-lg uppercase tracking-wide text-white">
              Votre projet vous a plu ?
            </h3>
            <p className="font-body text-xs sm:text-sm text-z-muted mt-0.5">
              Partagez votre expérience en 30 secondes sur Google.
            </p>
          </div>
        </div>

        <a
          href={reviewLink}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-blue px-6 py-3.5 rounded-xl text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 shrink-0 shadow-lg hover:scale-[1.03] transition-transform"
        >
          <Star size={14} className="fill-current" />
          Laisser votre avis
        </a>
      </div>
    </section>
  );
}

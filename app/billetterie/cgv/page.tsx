import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Scale, ShieldCheck, Ticket } from 'lucide-react';

export const metadata: Metadata = {
  title: 'CGV, CGU & Mentions Légales Billetterie | ZENITH PRODUCTION',
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Page dédiée aux Conditions Générales de Vente (CGV), CGU et Mentions Légales
 * propres au module de billetterie Zenith Production.
 */
export default function BilletterieCgvPage() {
  return (
    <main className="min-h-screen bg-z-bg text-z-text pt-32 pb-20 px-6">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-96 bg-z-blue/5 blur-[120px] pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10 bg-z-card border border-z-border p-8 sm:p-12 rounded-2xl shadow-2xl">
        <Link
          href="/billetterie"
          className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors mb-8"
        >
          <ArrowLeft size={14} /> Retour à la billetterie
        </Link>

        <div className="flex items-center gap-4 text-z-blue mb-10 border-b border-z-blue/10 pb-8">
          <Scale size={30} />
          <h1 className="font-display font-bold text-2xl sm:text-4xl uppercase tracking-wide text-z-text">
            CGV, CGU &amp; Mentions Légales — Billetterie
          </h1>
        </div>

        <div className="space-y-10 font-body text-sm sm:text-base text-z-text/80 leading-relaxed">
          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Ticket size={18} className="text-z-blue" />
              1. Conditions Générales de Vente (CGV)
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li>
                <strong className="text-z-text">Tarifs &amp; Paiement :</strong> Les prix des billets sont indiqués en euros TTC. Le règlement s&apos;effectue en ligne par carte bancaire, Apple Pay ou Google Pay via l&apos;infrastructure sécurisée <strong className="text-white">Stripe</strong>.
              </li>
              <li>
                <strong className="text-z-text">Plafond d&apos;achat :</strong> Afin de garantir l&apos;accès au plus grand nombre et de prévenir la spéculation, l&apos;achat est limité à <strong className="text-white">5 billets maximum par commande et par adresse e-mail</strong>.
              </li>
              <li>
                <strong className="text-z-text">Absence de droit de rétractation — Billets non remboursables :</strong> Conformément à l&apos;article <strong className="text-white">L221-28, 12° du Code de la consommation</strong>, la vente de billets pour des événements culturels ou projections datés n&apos;est pas soumise au délai de rétractation de 14 jours. Toute commande validée est ferme et définitive : les billets ne sont <strong className="text-white">ni échangeables, ni remboursables</strong>, sauf en cas d&apos;annulation ou de report de l&apos;événement du fait de l&apos;organisateur.
              </li>
              <li>
                <strong className="text-z-text">Cession &amp; Revente :</strong> En cas d&apos;empêchement, l&apos;acheteur peut céder son billet (code unique) à un tiers à titre gratuit ou au prix facial d&apos;achat. Toute revente à un prix supérieur ou à titre commercial sans autorisation est strictement interdite (art. 313-6-2 du Code pénal).
              </li>
              <li>
                <strong className="text-z-text">Accès &amp; Contrôle :</strong> Chaque billet comporte un code unique (<code className="text-z-blue">ZP-...</code>) envoyé par e-mail après confirmation du paiement. Un code ne peut être validé qu&apos;une seule fois à l&apos;entrée.
              </li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <span className="text-z-blue">2.</span> Mentions Légales propres à la Billetterie
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li><strong className="text-z-text">Organisateur &amp; Éditeur :</strong> Gabin Husson — Zenith Production (Micro-entreprise) — SIRET : 99056877600019</li>
              <li><strong className="text-z-text">Adresse :</strong> 2A, RUELLE DU PETIT VOUET, 51510 FAGNIÈRES, France</li>
              <li><strong className="text-z-text">Contact billetterie :</strong> zenithprod.contact@gmail.com — +33 7 85 54 88 35</li>
              <li><strong className="text-z-text">Hébergement :</strong> Vercel Inc., 950 Tower Lane, Suite 2200, Foster City, CA 94404, États-Unis.</li>
              <li><strong className="text-z-text">Prestataires techniques :</strong> Paiements traités par <strong className="text-white">Stripe</strong> (aucune donnée bancaire stockée sur nos serveurs) ; envoi des billets par <strong className="text-white">Resend</strong>.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <ShieldCheck size={18} className="text-emerald-400" />
              3. Données personnelles (RGPD) &amp; CGU
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li>
                <strong className="text-z-text">Données collectées :</strong> Nom, adresse e-mail et quantité de places afin d&apos;émettre le billet et de contrôler l&apos;accès le jour de l&apos;événement.
              </li>
              <li>
                <strong className="text-z-text">Purge automatique à J+1 :</strong> Les données de commande stockées dans la base opérationnelle de la billetterie sont <strong className="text-white">automatiquement supprimées dès le lendemain (24h après la fin de l&apos;événement)</strong>. Seul Stripe conserve les justificatifs de paiement conformément aux obligations comptables légales.
              </li>
              <li>
                <strong className="text-z-text">CGU — Usage loyal :</strong> L&apos;utilisation de scripts automatisés, bots de réservation abusive ou tentatives de blocage de stock est strictement interdite et bloquée par nos protections cryptographiques. Droit applicable : droit français.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

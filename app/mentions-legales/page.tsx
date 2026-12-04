import { Metadata } from 'next';
import { Scale, ShieldCheck, EyeOff } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Mentions Légales & CGU | ZENITH PRODUCTION',
  description: 'Conformité, mentions légales, conditions générales d’utilisation et politique de confidentialité de Zenith Production.',
};

/**
 * Page statique de présentation des informations juridiques (RSC).
 * Centralise les obligations légales d'édition de l'identité d'entreprise (EI)
 * et expose de manière transparente la politique de traitement des données (RGPD).
 */
export default function MentionsLegalesPage() {
  return (
    <main className="min-h-screen bg-z-bg text-z-text pt-32 pb-20 px-6">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-96 bg-z-blue/5 blur-[120px] pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10 bg-z-card border border-z-border p-8 sm:p-12 rounded-2xl shadow-2xl">
        <div className="flex items-center gap-4 text-z-blue mb-10 border-b border-z-blue/10 pb-8">
          <Scale size={32} />
          <h1 className="font-display font-bold text-2xl sm:text-4xl uppercase tracking-wide text-z-text">
            Mentions Légales &amp; CGU
          </h1>
        </div>

        <div className="space-y-10 font-body text-sm sm:text-base text-z-text/80 leading-relaxed">
          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <span className="text-z-blue">1.</span> Édition du site
            </h2>
            <p>
              En vertu de l'article 6 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l'économie numérique, il est précisé aux utilisateurs du site l'identité des différents intervenants dans le cadre de sa réalisation et de son suivi :
            </p>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li><strong className="text-z-text">Propriétaire & Éditeur :</strong> Gabin Husson — Zenith Production</li>
              <li><strong className="text-z-text">Statut juridique :</strong> Entreprise Individuelle (Micro-entreprise) — SIRET : 99056877600019</li>
              <li><strong className="text-z-text">Siège social :</strong> 2A, RUELLE DU PETIT VOUET, 51510 FAGNIERES, France</li>
              <li><strong className="text-z-text">Contact :</strong> zenithprod.contact@gmail.com — +33 7 85 54 88 35</li>
              <li><strong className="text-z-text">Directeur de la publication :</strong> Gabin Husson</li>
              <li><strong className="text-z-text">Conception & Développement Web :</strong> Kyllian Jourdan</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <span className="text-z-blue">2.</span> Hébergement
            </h2>
            <p>
              Le site est hébergé par la société <strong className="text-white">Vercel Inc.</strong>, situé au 950 Tower Lane, Suite 2200, Foster City, CA 94404, États-Unis. Réseau de diffusion de contenu sécurisé et respectueux des infrastructures européennes. Contact technique : https://vercel.com.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <ShieldCheck size={20} className="text-emerald-400" />
              3. Protection des Données Personnelles (RGPD)
            </h2>
            <p>
              Zenith Production s'engage à ce que la collecte et le traitement de vos données, effectués à partir de notre formulaire de contact, soient conformes au règlement général sur la protection des données (RGPD) et à la loi Informatique et Libertés.
            </p>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li><strong className="text-z-text">Données collectées :</strong> Nom, adresse e-mail, contenu du message, ainsi que l&apos;adresse IP publique de l&apos;expéditeur lors de la soumission du formulaire de contact. Dans le cadre du mini-jeu interactif (« Zenith Run »), seuls l&apos;identifiant Instagram (<code className="text-z-blue">@pseudo</code>) volontairement saisi par le visiteur et son meilleur score de distance sont enregistrés pour le classement et, le cas échéant, le tirage au sort du jeu-concours (vérification de l&apos;abonnement et du commentaire sur Instagram).</li>
              <li><strong className="text-z-text">Finalité &amp; Base légale :</strong> Les données d&apos;identité et de message sont traitées à des fins de gestion de la relation commerciale (devis, collaborations). L&apos;adresse IP publique est collectée sur la base légale de l&apos;intérêt légitime de l&apos;éditeur (Article 6, paragraphe 1, point f du RGPD) afin d&apos;assurer la sécurité informatique de l&apos;infrastructure, la traçabilité des transactions cryptographiques et la prévention des abus automatisés (attaques par déni de service, spams répétés). Les scores du mini-jeu reposent sur la participation volontaire de l&apos;utilisateur. Aucune donnée n&apos;est cédée ou revendue à des tiers.</li>
              <li><strong className="text-z-text">Sous-traitant technique :</strong> Les e-mails de notification et accusés de réception sont propulsés de manière chiffrée via l&apos;infrastructure cloud applicative de la société <strong className="text-white">Resend</strong>.</li>
              <li><strong className="text-z-text">Durée de conservation :</strong> Les données relatives aux demandes de projets sont stockées pendant une durée maximale de 3 ans après le dernier échange commercial. Les métadonnées de sécurité techniques (adresses IP de connexions stockées en base de données applicative) font l&apos;objet d&apos;une purge logicielle automatisée glissante sous un délai strict de 7 jours. Les scores du mini-jeu sont archivés le 23 décembre à 23h59 pour le tirage au sort, et le classement est réinitialisé chaque année le 31 janvier à 00h00 (heure de Paris).</li>
              <li><strong className="text-z-text">Vos droits :</strong> Le responsable du traitement des données est <strong className="text-z-text">Gabin Husson (Zenith Production)</strong>. Vous disposez d&apos;un droit d&apos;accès, de rectification, de limitation et de suppression de vos données. Pour exercer ce droit, contactez-le directement par e-mail : <span className="text-z-blue">zenithprod.contact@gmail.com</span>.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <EyeOff size={20} className="text-z-blue" />
              4. Politique relative aux Cookies
            </h2>
            <p>
              Ce site n'utilise <strong className="text-white">aucun cookie tiers publicitaire, marketing ou de ciblage comportemental</strong>. Aucun bandeau d'acceptation intrusive n'est requis à l'écran car notre architecture protège nativement la vie privée de l'internaute dès son initialisation.
            </p>
            <p>
              Seul un composant de télémétrie et de mesure de performance d&apos;audience anonymisé (<strong className="text-white">Vercel Analytics &amp; Speed Insights</strong>) est actif pour optimiser l&apos;affichage des médias. Les signatures d&apos;adresses IP associées y sont immédiatement hashées et chiffrées au niveau du réseau périphérique, respectant scrupuleusement les critères d&apos;exemption de consentement formulés par la CNIL.
            </p>
            <p>
              Les mémorisations strictement fonctionnelles de navigation (conservation de la page courante dans la galerie ou du pseudonyme saisi dans le mini-jeu) utilisent uniquement le stockage temporaire de session du navigateur (<code className="text-z-blue">sessionStorage</code>), automatiquement effacé à la fermeture de l&apos;onglet et sans dépôt de cookie.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <span className="text-z-blue">5.</span> Propriété intellectuelle
            </h2>
            <p>
              L&apos;ensemble des contenus présents sur ce site (créations graphiques, montages vidéo, maquettes photographiques, logos, compositions textuelles, animations d&apos;ondes sonores et arborescences de code source) est protégé au titre du droit d&apos;auteur et de la propriété intellectuelle. Toute reproduction numérique, distribution systémique ou modification sans l&apos;accord écrit préalable de Gabin Husson est strictement interdite et constitue un délit de contrefaçon.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <span className="text-z-blue">6.</span> Conditions Générales d&apos;Utilisation (CGU)
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-z-muted">
              <li><strong className="text-z-text">Accès au service :</strong> Le site est accessible gratuitement à tout utilisateur disposant d&apos;un accès internet. Zenith Production se réserve le droit d&apos;interrompre ou de modifier tout ou partie du site sans préavis pour des opérations de maintenance ou d&apos;évolution.</li>
              <li><strong className="text-z-text">Usage loyal :</strong> L&apos;utilisateur s&apos;engage à utiliser le formulaire de contact et le mini-jeu interactif de manière loyale, sans envoi de sollicitations automatisées (spam), sans usurpation d&apos;identité ni altération des scores du classement. Tout pseudonyme inapproprié ou score manifestement frauduleux pourra être supprimé sans préavis.</li>
              <li><strong className="text-z-text">Billetterie événementielle :</strong> Lorsqu&apos;une billetterie est active, ses conditions spécifiques (notamment l&apos;absence de droit de rétractation et le caractère non remboursable des billets selon l&apos;art. L221-28, 12° du Code de la consommation) ainsi que ses mentions légales dédiées sont consultables directement sur la page CGV de la billetterie.</li>
              <li><strong className="text-z-text">Responsabilité &amp; Droit applicable :</strong> Les informations présentées sur le portfolio sont fournies à titre indicatif. Les présentes conditions sont régies par le droit français.</li>
            </ul>
          </section>

        </div>
      </div>
    </main>
  );
}

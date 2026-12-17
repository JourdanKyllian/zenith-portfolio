import type { Metadata, Viewport } from "next";
import { Rajdhani, Roboto, Montserrat } from "next/font/google";
import "./globals.css";
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from "@vercel/speed-insights/react";
import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";
import { fetchCvData } from "@/app/actions/getCv";
import { supabase } from "@/lib/supabase";
import { AVAILABLE_SOCIALS } from "@/config/socials";
import { hasActiveTicketing } from "@/lib/ticketing";
import { getPublicSponsors } from "@/app/actions/sponsors";
import TicketingFloatingBanner from "@/components/TicketingFloatingBanner";
import PwaRegister from "@/components/PwaRegister";

export const revalidate = 3600; 

const rajdhani = Rajdhani({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-rajdhani" });
const roboto = Roboto({ subsets: ["latin"], weight: ["300", "400", "500", "700"], variable: "--font-roboto" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-montserrat" });

export const metadata: Metadata = {
  metadataBase: new URL('https://zenithproduction.fr'),
  title: {
    default: "ZENITH PRODUCTION — Studio Audiovisuel & Design Graphique",
    template: "%s",
  },
  description: "Zenith Production : studio de production audiovisuelle, cadrage, montage vidéo, post-production et design graphique.",
  applicationName: "ZENITH PRODUCTION",
  appleWebApp: { capable: true, title: "ZENITH PRODUCTION", statusBarStyle: "black-translucent" },
  openGraph: {
    title: "ZENITH PRODUCTION — Studio Audiovisuel & Graphique",
    description: "Découvrez les réalisations de Zenith Production : clips, captations, montage vidéo, post-production et identité visuelle.",
    siteName: "ZENITH PRODUCTION",
    locale: "fr_FR",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#090D16",
  viewportFit: "cover",
};

/**
 * Layout principal (Root Layout) encapsulant l'ensemble de l'application.
 * Configure le contexte global : polices personnalisées, métadonnées SEO dynamiques,
 * navigation partagée (Navbar/Footer) et outils d'analyse de performance Vercel.
 *
 * @param {Object} props - Propriétés d'encapsulation React.
 * @param {React.ReactNode} props.children - Les vues enfants injectées par le routeur.
 */
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode; }>) {
  const queryFields = AVAILABLE_SOCIALS.map(net => `${net.id}_url`).join(', ');

  const [cvData, { data: paramData }, showTicketing, sponsors] = await Promise.all([
    fetchCvData(),
    supabase
      .from('parametres')
      .select(queryFields)
      .eq('user_id', process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID)
      .single(),
    hasActiveTicketing(),
    getPublicSponsors(),
  ]);

  const socials = AVAILABLE_SOCIALS.reduce((acc, net) => {
    acc[net.id] = (paramData as unknown as Record<string, string>)?.[`${net.id}_url`] || "";
    return acc;
  }, {} as Record<string, string>);

  const validSocials = Object.values(socials).filter(url => url && url.trim() !== "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    "name": "Zenith Production",
    "image": "https://zenithproduction.fr/zenith-logo.webp",
    "url": "https://zenithproduction.fr",
    "address": { "@type": "PostalAddress", "streetAddress": "2A, RUELLE DU PETIT VOUET", "addressLocality": "Fagnières", "postalCode": "51510", "addressCountry": "FR" },
    "founder": { "@type": "Person", "name": "Gabin Husson", "jobTitle": "Graphiste, Cadreur, Monteur Vidéo & Photo" },
    "sameAs": validSocials
  };

  return (
    <html lang="fr" data-scroll-behavior="smooth">
      <head>
        <link
          rel="preload"
          href="/fonts/Martyric.ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
          fetchPriority="high"
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body className={`${rajdhani.variable} ${roboto.variable} ${montserrat.variable} antialiased flex flex-col min-h-screen`}>
        <Navbar cvUrl={cvData.cvUrl} previewUrl={cvData.previewUrl} showTicketing={showTicketing} />
        <main className="grow">{children}</main>
        <Footer socials={socials} showTicketing={showTicketing} sponsors={sponsors} />
        <TicketingFloatingBanner showTicketing={showTicketing} />
        <PwaRegister />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

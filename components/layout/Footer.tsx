"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import SocialLinks from '@/components/SocialLinks';

interface FooterProps {
  socials: Record<string, string | null | undefined>;
}

/**
 * Composant de pied de page global de l'application.
 * Masqué automatiquement sur les routes d'administration.
 *
 * @param {Record<string, string | null | undefined>} socials - Dictionnaire des liens sociaux actifs à afficher.
 */
export default function Footer({ socials }: FooterProps) {
  const pathname = usePathname();
  const currentYear = new Date().getFullYear();

  if (pathname?.startsWith('/admin')) return null;

  return (
    <footer className="w-full bg-z-night border-t border-z-silver/10 pt-16 pb-8 px-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-10">
        <div className="flex flex-col items-center md:items-start gap-1">
          <Link href="/" className="group">
            <span className="font-martyric text-6xl text-white group-hover:text-z-blue transition-colors duration-300 drop-shadow-lg">
              ZENITH
            </span>
          </Link>
        </div>

        <SocialLinks variant="footer" links={socials} />
      </div>

      <div className="max-w-7xl mx-auto mt-16 pt-6 border-t border-z-silver/10 flex flex-col md:flex-row items-center justify-between gap-4 font-sub text-[10px] font-bold uppercase tracking-widest text-z-muted">
        <p>
          <Link href="/admin/login" className="hover:text-white transition-colors cursor-default outline-none">
            © 2025-{currentYear} ZENITH PRODUCTION - TOUS DROITS RÉSERVÉS
          </Link>
        </p>

        <p className="text-center flex flex-wrap justify-center items-center gap-x-2 gap-y-1">
          <span>Joignable au</span>
          <a href="tel:+33785548835" className="hover:text-z-blue transition-colors">
            +33 7 85 54 88 35
          </a>
          <span aria-hidden="true">-</span>
          <a href="mailto:zenithprod.contact@gmail.com" className="hover:text-z-blue transition-colors">
            zenithprod.contact@gmail.com
          </a>
        </p>
        
        <div className="flex flex-wrap justify-center items-center gap-6">
          <Link href="/contact" className="hover:text-z-blue transition-colors">
            Nous contacter
          </Link>
          <Link href="/mentions-legales" className="hover:text-z-blue transition-colors">
            Mentions légales
          </Link>
        </div>
      </div>
    </footer>
  );
}

"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Phone, Mail, Globe, ExternalLink } from 'lucide-react';
import SocialLinks from '@/components/SocialLinks';
import { AVAILABLE_SOCIALS } from '@/config/socials';
import type { SponsorItem } from '@/app/actions/sponsors';

interface FooterProps {
  socials: Record<string, string | null | undefined>;
  showTicketing?: boolean;
  sponsors?: SponsorItem[];
}

function resolveSponsorLogo(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || !trimmed.includes('drive.google.com')) {
    return trimmed;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=w600`;
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=w600`;
  return trimmed;
}

/**
 * Composant de pied de page global de l'application.
 * Masqué automatiquement sur les routes d'administration.
 */
export default function Footer({
  socials,
  showTicketing = false,
  sponsors = [],
}: FooterProps) {
  const pathname = usePathname();
  const currentYear = new Date().getFullYear();
  const [openSponsorId, setOpenSponsorId] = useState<number | null>(null);
  const sponsorsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openSponsorId === null) return;
    const handleOutside = (e: MouseEvent) => {
      if (sponsorsRef.current && !sponsorsRef.current.contains(e.target as Node)) {
        setOpenSponsorId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSponsorId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openSponsorId]);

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

        {/* Logos partenaires / sponsors au centre avec menu déroulant au clic */}
        {sponsors.length > 0 && (
          <div
            ref={sponsorsRef}
            className="flex flex-col items-center gap-3 max-w-xl"
          >
            <span className="font-sub text-[9px] font-bold uppercase tracking-[0.28em] text-z-muted/70">
              Partenaires &amp; Sponsors
            </span>
            <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-7">
              {sponsors.map((sponsor) => {
                const isOpen = openSponsorId === sponsor.id;
                const activeLinks = Object.entries(sponsor.links || {}).filter(([, url]) =>
                  Boolean(url?.trim())
                );
                return (
                  <div key={sponsor.id} className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenSponsorId((prev) => (prev === sponsor.id ? null : sponsor.id))
                      }
                      aria-expanded={isOpen}
                      title={sponsor.name}
                      className={`p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center ${
                        isOpen
                          ? 'border-z-blue/50 bg-z-blue/10 opacity-100 scale-105'
                          : 'border-transparent hover:border-white/15 hover:bg-white/[0.04] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={resolveSponsorLogo(sponsor.logo_url)}
                        alt={sponsor.name}
                        className="h-8 sm:h-10 w-auto max-w-[120px] object-contain"
                      />
                    </button>

                    {isOpen && (
                      <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2.5 z-50 w-56 rounded-xl bg-z-card border border-z-blue/40 shadow-2xl overflow-hidden animate-fade-in">
                        <div className="px-3.5 py-2.5 border-b border-z-border bg-white/[0.03]">
                          <p className="text-[9px] font-sub font-bold uppercase tracking-[0.2em] text-z-blue">
                            Partenaire
                          </p>
                          <p className="font-display font-bold text-sm uppercase tracking-wide text-white truncate">
                            {sponsor.name}
                          </p>
                        </div>

                        {activeLinks.length > 0 ? (
                          <div className="p-1.5 space-y-0.5 max-h-56 overflow-y-auto custom-scrollbar">
                            {activeLinks.map(([key, url]) => {
                              const socialMeta = AVAILABLE_SOCIALS.find((s) => s.id === key);
                              const IconComp = socialMeta?.icon;
                              const label =
                                key === 'website' ? 'Site web' : socialMeta?.label || key;
                              return (
                                <a
                                  key={key}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => setOpenSponsorId(null)}
                                  className="w-full px-2.5 py-2 rounded-lg text-xs text-z-text/90 hover:text-white hover:bg-z-blue/15 flex items-center justify-between gap-2 transition-colors"
                                >
                                  <span className="inline-flex items-center gap-2 truncate">
                                    {IconComp ? (
                                      <IconComp size={13} className="text-z-blue shrink-0" />
                                    ) : (
                                      <Globe size={13} className="text-z-blue shrink-0" />
                                    )}
                                    <span className="truncate">{label}</span>
                                  </span>
                                  <ExternalLink size={11} className="text-z-muted shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="px-3.5 py-2.5 text-[11px] text-z-muted">
                            Aucun lien renseigné.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col items-center md:items-end gap-4">
          <SocialLinks variant="footer" links={socials} />

          <div className="flex flex-col items-center md:items-end gap-2 text-center md:text-right">
            <a
              href="tel:+33785548835"
              className="inline-flex items-center gap-2.5 font-display text-lg sm:text-xl font-bold tracking-wider text-white hover:text-z-blue transition-colors tabular-nums py-0.5"
            >
              <Phone size={17} className="text-z-blue shrink-0" />
              <span>+33 7 85 54 88 35</span>
            </a>
            <a
              href="mailto:zenithprod.contact@gmail.com"
              className="inline-flex items-center gap-2 font-body text-xs sm:text-sm font-medium text-z-text/80 hover:text-z-blue transition-colors py-0.5"
            >
              <Mail size={14} className="text-z-blue/80 shrink-0" />
              <span>zenithprod.contact@gmail.com</span>
            </a>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto mt-16 pt-6 border-t border-z-silver/10 flex flex-col md:flex-row items-center justify-between gap-4 font-sub text-[10px] font-bold uppercase tracking-widest text-z-muted">
        <p>
          <Link href="/admin/login" className="hover:text-white transition-colors cursor-default outline-none">
            © 2025-{currentYear} ZENITH PRODUCTION - TOUS DROITS RÉSERVÉS
          </Link>
        </p>
        
        <div className="flex flex-wrap justify-center items-center gap-6">
          {showTicketing && (
            <Link
              href="/billetterie"
              className="text-z-blue hover:text-white transition-colors"
            >
              Billetterie
            </Link>
          )}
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

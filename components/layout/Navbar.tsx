"use client";

import { useState, useEffect } from 'react';
import { Menu, X, FileText, Phone, Mail } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import CvModal from '@/components/layout/CvModal';
import StudioLightBackdrop from '@/components/StudioLightBackdrop';

interface NavbarProps {
  cvUrl: string | null;
  previewUrl: string | null;
  showTicketing?: boolean;
}

/**
 * Interrupteur d'affichage du bouton CV dans la barre de navigation.
 * La modale PDF (`CvModal`) reste conservée et opérationnelle pour de futurs projets.
 */
const SHOW_CV_BUTTON: boolean = false;

/**
 * Composant de navigation principal (Header).
 * Intègre la gestion du menu mobile et la modale du Curriculum Vitae.
 *
 * @param {string | null} cvUrl - Lien de téléchargement direct du PDF du CV.
 * @param {string | null} previewUrl - Lien de prévisualisation Google Drive du CV.
 */
export default function Navbar({ cvUrl, previewUrl, showTicketing = false }: NavbarProps) {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isCvOpen, setIsCvOpen] = useState(false);

  useEffect(() => {
    if (isOpen || isCvOpen) {
      document.body.classList.add('overflow-hidden');
    } else {
      document.body.classList.remove('overflow-hidden');
    }

    return () => {
      document.body.classList.remove('overflow-hidden');
    };
  }, [isOpen, isCvOpen]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && isOpen) setIsOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isOpen]);

  const navLinks = [
    { name: 'Accueil', href: '/' },
    { name: 'Projets', href: '/projet' },
    { name: 'À Propos', href: '/about' },
    { name: 'Contact', href: '/contact' },
  ];

  /* Masque la barre de navigation sur les interfaces d'administration */
  if (pathname?.startsWith('/admin')) return null;

  return (
    <>
      <header className={`fixed top-0 left-0 right-0 z-999 transition-all duration-500 ${
        scrolled ? 'bg-z-bg/95 backdrop-blur-md border-b border-z-blue/20 py-1' : 'py-4'
      }`}>
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-16 relative">
          <Link href="/" className="group flex flex-col items-start z-1001 select-none" onClick={() => setIsOpen(false)}>
            <span className="font-martyric text-3xl text-white group-hover:text-z-blue transition-colors duration-300 drop-shadow-lg leading-none">
              ZENITH
            </span>
            <span className="block font-sub text-[10px] font-semibold tracking-[0.3em] uppercase text-white/80 leading-none mt-1">
              PRODUCTION
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-10 md:absolute md:left-1/2 md:-translate-x-1/2">
            {navLinks.map((link) => {
              /* Résolution de la route active pour l'état visuel du lien */
              const isActive = link.href === '/' ? pathname === '/' : pathname?.startsWith(link.href);
              
              return (
                <Link 
                  key={link.name} 
                  href={link.href} 
                  className={`font-sub text-[13px] font-bold uppercase tracking-[0.15em] py-2 transition-colors ${
                    isActive ? 'text-z-blue' : 'text-z-text/60 hover:text-z-blue'
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}
            {showTicketing && (
              <Link
                href="/billetterie"
                className={`font-sub text-[13px] font-bold uppercase tracking-[0.15em] py-2 transition-colors ${
                  pathname?.startsWith('/billetterie')
                    ? 'text-z-blue'
                    : 'text-z-text/60 hover:text-z-blue'
                }`}
              >
                Billetterie
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-6 z-1001">
            {SHOW_CV_BUTTON && (
              <button 
                onClick={() => setIsCvOpen(true)}
                className="btn-blue hidden md:flex px-6 py-3 rounded-md items-center gap-2 text-xs font-bold tracking-wider cursor-pointer"
              >
                <FileText size={14} fill="currentColor" />
                MON CV
              </button>
            )}
            
            <button 
              className="md:hidden p-2 text-z-text hover:text-z-blue transition-colors cursor-pointer" 
              onClick={() => setIsOpen(!isOpen)}
              aria-expanded={isOpen}
              aria-controls="mobile-menu"
              aria-label={isOpen ? "Fermer le menu de navigation" : "Ouvrir le menu de navigation"}
            >
              {isOpen ? <X size={32} /> : <Menu size={32} />}
            </button>
          </div>
        </div>

        <nav
          id="mobile-menu"
          aria-hidden={!isOpen}
          className={`fixed inset-0 w-full h-dvh bg-[#06070b]/96 backdrop-blur-2xl z-1000 transition-all duration-500 ease-in-out md:hidden overflow-y-auto ${
            isOpen ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0 pointer-events-none'
          }`}
        >
          {/* Faisceau diagonal studio sobre (carte de visite) sans blobs artificiels */}
          <StudioLightBackdrop variant="hero" />

          <div className="relative z-10 flex flex-col min-h-full pt-24 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-3 mb-5">
              <p className="font-sub text-z-blue text-[10px] font-bold uppercase tracking-[0.4em]">
                Navigation
              </p>
              <span className="h-px flex-1 bg-gradient-to-r from-z-blue/35 to-transparent" />
            </div>

            <div className="flex flex-col divide-y divide-white/[0.06]">
              {navLinks.map((link, idx) => {
                const isActive = link.href === '/' ? pathname === '/' : pathname?.startsWith(link.href);

                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className={`group flex items-center justify-between py-3.5 transition-all duration-300 active:scale-[0.98] ${
                      isActive
                        ? 'text-white pl-2'
                        : 'text-z-text/75 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <span
                        className={`font-sub text-[10px] font-bold tracking-[0.2em] tabular-nums ${
                          isActive ? 'text-z-blue' : 'text-z-muted/50 group-hover:text-z-blue'
                        }`}
                      >
                        0{idx + 1}
                      </span>
                      <span
                        className={`font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight leading-none ${
                          isActive ? 'text-glow text-white' : ''
                        }`}
                      >
                        {link.name}
                      </span>
                    </div>

                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full bg-z-blue shadow-[0_0_10px_rgba(0,123,255,0.9)] shrink-0"
                      />
                    )}
                  </Link>
                );
              })}

              {showTicketing && (
                <Link
                  href="/billetterie"
                  onClick={() => setIsOpen(false)}
                  className={`group flex items-center justify-between py-3.5 transition-all duration-300 active:scale-[0.98] ${
                    pathname?.startsWith('/billetterie')
                      ? 'text-white pl-2'
                      : 'text-z-text/75 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={`font-sub text-[10px] font-bold tracking-[0.2em] tabular-nums ${
                        pathname?.startsWith('/billetterie')
                          ? 'text-z-blue'
                          : 'text-z-muted/50 group-hover:text-z-blue'
                      }`}
                    >
                      0{navLinks.length + 1}
                    </span>
                    <span
                      className={`font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight leading-none ${
                        pathname?.startsWith('/billetterie') ? 'text-glow text-white' : ''
                      }`}
                    >
                      Billetterie
                    </span>
                  </div>

                  {pathname?.startsWith('/billetterie') && (
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-z-blue shadow-[0_0_10px_rgba(0,123,255,0.9)] shrink-0"
                    />
                  )}
                </Link>
              )}
            </div>

            {SHOW_CV_BUTTON && (
              <div className="mt-5">
                <button
                  onClick={() => { setIsOpen(false); setIsCvOpen(true); }}
                  className="btn-blue w-full p-3.5 rounded-xl flex items-center justify-center gap-3 font-bold uppercase tracking-widest text-xs cursor-pointer"
                >
                  <FileText size={16} fill="currentColor" />
                  Visualiser mon CV
                </button>
              </div>
            )}

            {/* Informations de contact directes */}
            <div className="mt-auto pt-5 border-t border-white/10 space-y-3">
              <p className="font-sub text-[9px] font-bold uppercase tracking-[0.35em] text-z-muted/70">
                Contact direct
              </p>
              <div className="flex flex-col gap-2">
                <a
                  href="tel:+33785548835"
                  onClick={() => setIsOpen(false)}
                  className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-wider text-white hover:text-z-blue transition-colors tabular-nums w-fit py-0.5"
                >
                  <Phone size={15} className="text-z-blue shrink-0" />
                  <span>+33 7 85 54 88 35</span>
                </a>
                <a
                  href="mailto:zenithprod.contact@gmail.com"
                  onClick={() => setIsOpen(false)}
                  className="inline-flex items-center gap-2.5 font-body text-xs text-z-text/80 hover:text-z-blue transition-colors break-all w-fit py-0.5"
                >
                  <Mail size={14} className="text-z-blue/80 shrink-0" />
                  <span>zenithprod.contact@gmail.com</span>
                </a>
              </div>

              <div className="pt-2 flex items-center justify-between text-[10px] font-sub uppercase tracking-[0.25em] text-z-muted/60">
                <span>Zenith Production</span>
                <span className="text-z-blue/80">Marne • Studio</span>
              </div>
            </div>
          </div>
        </nav>
      </header>

      <CvModal 
        isOpen={isCvOpen} 
        onClose={() => setIsCvOpen(false)} 
        cvUrl={cvUrl} 
        previewUrl={previewUrl} 
      />
    </>
  );
}

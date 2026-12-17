"use client";

import { useEffect, useState, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import {
  LogOut,
  FolderKanban,
  Tags,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Ticket,
  Trophy,
  Briefcase,
  Users,
  ArrowUp,
  Flame,
  Droplets,
  Sprout,
  ChevronDown,
  ChevronUp,
  UserCircle,
  RefreshCw,
  Kanban,
  History,
  Calculator,
  Layers,
  Gift,
  FileText,
  Handshake,
} from 'lucide-react';
import Link from 'next/link';
import AdminProfileSelector, {
  type AdminProfile,
  ACTIVE_PROFILE_STORAGE_KEY,
  PROFILES_STORAGE_KEY,
  REMEMBER_PROFILE_STORAGE_KEY,
  loadTeamProfiles,
  loadActiveProfile,
  resolveProfilePhotoUrl,
} from '@/components/admin/AdminProfileSelector';
import { getAdminTeamProfiles, saveAdminTeamProfile } from '@/app/actions/teamProfiles';

/**
 * Layout de sécurisation global englobant toutes les routes d'administration.
 * Vérifie activement la validité de la session d'authentification Supabase.
 * Fournit l'interface de navigation adaptative (Sidebar Desktop / Bottom Bar Mobile).
 *
 * @param {React.ReactNode} children - Les pages imbriquées dans le module protégé.
 */
export default function AdminProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [profiles, setProfiles] = useState<AdminProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<AdminProfile | null>(null);
  const [showProfileSwitcher, setShowProfileSwitcher] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [openMobileMenu, setOpenMobileMenu] = useState<string | null>(null);
  const [openDesktopAccount, setOpenDesktopAccount] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    Portfolio: true,
    Activité: false,
    Autre: true,
  });
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const verifierHabilitation = async () => {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/admin/login');
        return;
      }

      if (session.user.id !== process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID) {
        console.warn("Intrusion bloquée : Tentative d'accès inter-tenant.");
        await supabase.auth.signOut();
        router.push('/admin/login');
        return;
      }

      const loaded = loadTeamProfiles();
      setProfiles(loaded);
      setActiveProfile(loadActiveProfile(loaded));
      setConnectedEmail(session.user.email ?? null);
      setProfileReady(true);
      setIsAuthorized(true);

      // Synchronise les profils Supabase en arrière-plan sans bloquer l'affichage de la page
      void getAdminTeamProfiles(session.access_token).then((remote) => {
        if (remote.missingTable) return;
        for (const localProfile of loaded) {
          const remoteEntry = remote.profiles[localProfile.id];
          if (localProfile.photoUrl && !remoteEntry?.photoUrl) {
            void saveAdminTeamProfile(localProfile, session.access_token);
          }
        }
        if (Object.keys(remote.profiles).length > 0) {
          const synced = loaded.map((p) => {
            const r = remote.profiles[p.id];
            return r
              ? {
                  ...p,
                  firstName: r.firstName || p.firstName,
                  photoUrl: r.photoUrl || p.photoUrl,
                }
              : p;
          });
          window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(synced));
          setProfiles(synced);
          setActiveProfile((prev) =>
            prev ? synced.find((p) => p.id === prev.id) ?? prev : loadActiveProfile(synced)
          );
        }
      });
    };

    verifierHabilitation();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        void fetch('/api/admin/session', { method: 'DELETE' });
        router.push('/admin/login');
        return;
      }
      if (
        (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') &&
        session?.access_token &&
        session.user.id === process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID
      ) {
        void fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: session.access_token }),
        });
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    for (const p of profiles) {
      const url = resolveProfilePhotoUrl(p.photoUrl);
      if (url) {
        const img = new window.Image();
        img.src = url;
      }
    }
  }, [profiles]);

  const handleSelectProfile = (profile: AdminProfile, rememberOnDevice: boolean) => {
    window.localStorage.setItem(REMEMBER_PROFILE_STORAGE_KEY, rememberOnDevice ? 'true' : 'false');
    if (rememberOnDevice) {
      window.localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, profile.id);
    } else {
      window.localStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY);
    }
    setActiveProfile(profile);
    setShowProfileSwitcher(false);
  };

  const handleLogout = async () => {
    window.localStorage.setItem('zenith_remember_device', 'false');
    await fetch('/api/admin/session', { method: 'DELETE' });
    await supabase.auth.signOut();
    router.push('/admin/login');
  };

  const navGroups = [
    {
      label: 'Portfolio',
      icon: FolderKanban,
      items: [
        { href: '/admin/dashboard', icon: FolderKanban, label: 'Projets' },
        { href: '/admin/categories', icon: Tags, label: 'Catégories' },
        { href: '/admin/sponsors', icon: Handshake, label: 'Sponsors' },
        { href: '/admin/configuration', icon: Settings, label: 'Configuration' },
      ],
    },
    {
      label: 'Activité',
      icon: Briefcase,
      items: [
        { href: '/admin/billetterie', icon: Ticket, label: 'Billetterie' },
        { href: '/admin/activite', icon: Briefcase, label: 'Comptabilité' },
        { href: '/admin/prestations', icon: Calculator, label: 'Prestations' },
        { href: '/admin/cartes-cadeaux', icon: Gift, label: 'Cartes cadeaux' },
        { href: '/admin/clients', icon: Users, label: 'Client' },
        { href: '/admin/taches', icon: Kanban, label: 'Liste de tâches' },
        { href: '/admin/moodboards', icon: FileText, label: 'Comptes-rendus' },
      ],
    },
    {
      label: 'Autre',
      icon: Layers,
      items: [
        { href: '/admin/zenith-run', icon: Trophy, label: 'Zenith Run' },
        ...(activeProfile?.id === 'grass'
          ? [{ href: '/admin/logs', icon: History, label: 'Logs' }]
          : []),
      ],
    },
  ];

  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-z-bg flex items-center justify-center">
        <span className="font-sub text-[10px] text-z-blue uppercase tracking-widest animate-pulse">
          Vérification des accréditations...
        </span>
      </div>
    );
  }

  if (pathname === '/admin/billetterie/apercu') {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-z-bg text-z-text flex flex-col md:flex-row overflow-hidden">
      
      <aside className={`hidden md:flex h-screen sticky top-0 bg-z-card border-r border-z-border flex-col z-20 shadow-2xl transition-all duration-300 ${
        isSidebarCollapsed ? 'w-20 p-4 items-center' : 'w-64 p-6'
      }`}>
        <div className={`mb-10 w-full flex ${isSidebarCollapsed ? 'justify-center mt-2' : 'justify-between items-center'}`}>
          {!isSidebarCollapsed ? (
            <div>
              <Link href="/" className="font-martyric text-3xl text-white hover:text-z-blue transition-colors">ZENITH</Link>
              <p className="font-sub text-[9px] uppercase tracking-widest text-z-muted mt-1">Administration</p>
            </div>
          ) : (
            <Link href="/" className="font-martyric text-3xl text-white hover:text-z-blue transition-colors">Z</Link>
          )}
        </div>

        <nav className="flex-1 space-y-4 w-full overflow-y-auto custom-scrollbar pr-0.5">
          {navGroups.map((group, groupIdx) => {
            const isGroupCollapsed = Boolean(collapsedGroups[group.label]);
            return (
              <div key={group.label} className="space-y-1.5">
                {!isSidebarCollapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    className="w-full px-3 py-1 flex items-center justify-between font-sub text-[10px] font-bold uppercase tracking-[0.22em] text-z-muted/75 hover:text-white transition-colors cursor-pointer"
                  >
                    <span>{group.label}</span>
                    {isGroupCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                  </button>
                ) : (
                  groupIdx > 0 && <div className="h-px w-6 mx-auto bg-z-border my-2" />
                )}

                {(!isGroupCollapsed || isSidebarCollapsed) && (
                  <div className="space-y-1">
                    {group.items.map((link) => {
                      const isActive = pathname === link.href || pathname?.startsWith(`${link.href}/`);
                      const Icon = link.icon;

                      return (
                        <Link
                          key={link.href}
                          href={link.href}
                          title={isSidebarCollapsed ? link.label : undefined}
                          className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-2.5'} rounded-lg text-xs font-bold uppercase tracking-widest transition-colors ${
                            isActive
                              ? 'bg-z-blue/10 text-z-blue border border-z-blue/20 cursor-default'
                              : 'text-z-muted hover:text-white hover:bg-white/5 border border-transparent'
                          }`}
                        >
                          <Icon size={isSidebarCollapsed ? 20 : 16} />
                          {!isSidebarCollapsed && <span>{link.label}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2 w-full relative">
          {openDesktopAccount && (
            <div className="absolute bottom-full left-0 right-0 mb-2 rounded-xl bg-[#0D1322] border border-z-border shadow-2xl p-1.5 space-y-1 z-30">
              <button
                type="button"
                onClick={() => {
                  setOpenDesktopAccount(false);
                  setShowProfileSwitcher(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-z-text hover:bg-z-blue/15 hover:text-z-blue transition-colors cursor-pointer"
              >
                <RefreshCw size={14} />
                {!isSidebarCollapsed && <span>Changer de profil</span>}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut size={14} />
                {!isSidebarCollapsed && <span>Déconnexion</span>}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setOpenDesktopAccount((prev) => !prev)}
            title={activeProfile ? `Compte · ${activeProfile.firstName}` : 'Compte'}
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between gap-2.5 px-3 py-2.5'} rounded-xl bg-z-bg/80 border border-z-border hover:border-z-blue/40 transition-colors cursor-pointer`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full overflow-hidden border border-white/20 bg-z-card shrink-0 flex items-center justify-center">
                {activeProfile && resolveProfilePhotoUrl(activeProfile.photoUrl) ? (
                  <img
                    src={resolveProfilePhotoUrl(activeProfile.photoUrl)!}
                    alt={activeProfile.firstName}
                    className="w-full h-full object-cover"
                  />
                ) : activeProfile?.id === 'fire' ? (
                  <Flame size={14} className="text-orange-400" />
                ) : activeProfile?.id === 'water' ? (
                  <Droplets size={14} className="text-cyan-400" />
                ) : activeProfile?.id === 'grass' ? (
                  <Sprout size={14} className="text-emerald-400" />
                ) : (
                  <UserCircle size={16} className="text-z-muted" />
                )}
              </div>
              {!isSidebarCollapsed && (
                <div className="min-w-0 text-left">
                  <p className="text-xs font-bold text-white truncate">
                    {activeProfile ? activeProfile.firstName : 'Compte'}
                  </p>
                  <p className="text-[9px] uppercase tracking-wider text-z-muted truncate">
                    {activeProfile ? `${activeProfile.starterLabel} · Compte` : 'Profil & Session'}
                  </p>
                </div>
              )}
            </div>
            {!isSidebarCollapsed && (
              <ChevronUp
                size={14}
                className={`text-z-muted transition-transform ${openDesktopAccount ? 'rotate-180' : ''}`}
              />
            )}
          </button>

          <button 
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            title={isSidebarCollapsed ? "Déplier le menu" : "Réduire le menu"}
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-4 py-2.5'} text-z-muted hover:text-white hover:bg-white/5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors cursor-pointer border border-transparent`}
          >
            {isSidebarCollapsed ? <PanelLeftOpen size={20} /> : <><PanelLeftClose size={16} /> <span>Réduire</span></>}
          </button>
        </div>
      </aside>

      <header className="md:hidden flex items-center justify-between px-4 py-3.5 bg-z-card/90 backdrop-blur-md border-b border-z-border sticky top-0 z-40">
        <Link href="/" className="font-martyric text-2xl text-white">ZENITH</Link>
        <div className="flex items-center gap-2">
          {activeProfile && (
            <button
              type="button"
              onClick={() => setShowProfileSwitcher(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-z-bg border border-z-border text-[11px] font-bold text-white cursor-pointer"
              title="Changer de profil"
            >
              {activeProfile.id === 'fire' ? (
                <Flame size={12} className="text-orange-400" />
              ) : activeProfile.id === 'water' ? (
                <Droplets size={12} className="text-cyan-400" />
              ) : (
                <Sprout size={12} className="text-emerald-400" />
              )}
              <span className="max-w-[90px] truncate">{activeProfile.firstName}</span>
            </button>
          )}
          <span className="font-sub text-[9px] uppercase tracking-widest text-z-blue bg-z-blue/10 px-2 py-1 rounded">Admin</span>
        </div>
      </header>

      <main
        ref={mainRef}
        onScroll={(e) => setShowScrollTop(e.currentTarget.scrollTop > 220)}
        className="flex-1 p-4 md:p-6 lg:p-8 pb-28 md:pb-8 relative h-screen overflow-y-auto custom-scrollbar bg-[#140d07]"
      >
        {/* Fond chaleureux façon lanternes (signature mail) sans modifier les boutons */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 82% 15%, rgba(224, 134, 42, 0.22) 0%, rgba(168, 82, 18, 0.10) 45%, transparent 75%), radial-gradient(ellipse 60% 55% at 18% 85%, rgba(204, 108, 30, 0.18) 0%, rgba(130, 62, 14, 0.08) 48%, transparent 78%), linear-gradient(180deg, #160e07 0%, #1d1208 55%, #120b05 100%)',
          }}
        />
        <div className="relative z-10">{children}</div>

        {showScrollTop && (
          <button
            type="button"
            onClick={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Remonter en haut"
            title="Remonter en haut"
            className="fixed bottom-24 md:bottom-6 right-5 z-40 w-10 h-10 rounded-full bg-z-card/90 backdrop-blur-md border border-z-blue/40 text-z-blue hover:bg-z-blue hover:text-white shadow-xl flex items-center justify-center transition-all cursor-pointer"
          >
            <ArrowUp size={16} />
          </button>
        )}
      </main>

      {openMobileMenu && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setOpenMobileMenu(null)}
          aria-hidden="true"
        />
      )}

      {openMobileMenu && (
        <div
          role="menu"
          className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom)+4.6rem)] left-3 right-3 z-50 rounded-2xl bg-[#0D1322]/95 backdrop-blur-xl border border-z-border shadow-[0_20px_60px_rgba(0,0,0,0.85)] p-2 space-y-1"
        >
          <p className="px-3 py-1.5 font-sub text-[10px] font-bold uppercase tracking-[0.25em] text-z-blue border-b border-z-border/70">
            {openMobileMenu}
          </p>

          {openMobileMenu === 'Compte' ? (
            <div className="pt-1 space-y-1">
              {activeProfile && (
                <div className="px-3 py-2 rounded-xl bg-white/[0.03] flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-z-bg shrink-0 flex items-center justify-center">
                    {resolveProfilePhotoUrl(activeProfile.photoUrl) ? (
                      <img
                        src={resolveProfilePhotoUrl(activeProfile.photoUrl)!}
                        alt={activeProfile.firstName}
                        className="w-full h-full object-cover"
                      />
                    ) : activeProfile.id === 'fire' ? (
                      <Flame size={15} className="text-orange-400" />
                    ) : activeProfile.id === 'water' ? (
                      <Droplets size={15} className="text-cyan-400" />
                    ) : (
                      <Sprout size={15} className="text-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{activeProfile.firstName}</p>
                    <p className="text-[10px] text-z-muted">{activeProfile.starterLabel} · {activeProfile.elementLabel}</p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpenMobileMenu(null);
                  setShowProfileSwitcher(true);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-z-text hover:bg-z-blue/15 hover:text-z-blue transition-colors cursor-pointer"
              >
                <RefreshCw size={16} />
                <span>Changer de profil</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMobileMenu(null);
                  handleLogout();
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut size={16} />
                <span>Déconnexion</span>
              </button>
            </div>
          ) : (
            <div className="pt-1 space-y-1">
              {navGroups
                .find((g) => g.label === openMobileMenu)
                ?.items.map((link) => {
                  const isActive = pathname === link.href || pathname?.startsWith(`${link.href}/`);
                  const Icon = link.icon;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setOpenMobileMenu(null)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors ${
                        isActive
                          ? 'bg-z-blue/15 text-z-blue border border-z-blue/25'
                          : 'text-z-text hover:bg-white/5'
                      }`}
                    >
                      <Icon size={16} />
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
            </div>
          )}
        </div>
      )}

      <nav
        aria-label="Navigation administration mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-z-card/95 backdrop-blur-xl border-t border-z-border z-50"
      >
        <div className="flex items-center justify-around overflow-x-auto no-scrollbar touch-pan-x px-2 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          {navGroups.map((group) => {
            const GroupIcon = group.icon;
            const hasActiveChild = group.items.some(
              (item) => pathname === item.href || pathname?.startsWith(`${item.href}/`)
            );
            const isOpen = openMobileMenu === group.label;
            return (
              <button
                key={group.label}
                type="button"
                onClick={() => setOpenMobileMenu((prev) => (prev === group.label ? null : group.label))}
                className={`shrink-0 min-w-[78px] flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
                  isOpen || hasActiveChild ? 'text-z-blue' : 'text-z-muted hover:text-white'
                }`}
              >
                <div className={`relative p-1.5 rounded-xl transition-all ${isOpen || hasActiveChild ? 'bg-z-blue/15' : ''}`}>
                  <GroupIcon size={20} />
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-0.5">
                  {group.label}
                  <ChevronUp size={10} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setOpenMobileMenu((prev) => (prev === 'Compte' ? null : 'Compte'))}
            className={`shrink-0 min-w-[78px] flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl transition-colors cursor-pointer ${
              openMobileMenu === 'Compte' ? 'text-z-blue' : 'text-z-muted hover:text-white'
            }`}
          >
            <div className={`relative p-1.5 rounded-xl transition-all ${openMobileMenu === 'Compte' ? 'bg-z-blue/15' : ''}`}>
              <UserCircle size={20} />
            </div>
            <span className="text-[9px] font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center gap-0.5">
              Compte
              <ChevronUp size={10} className={`transition-transform ${openMobileMenu === 'Compte' ? 'rotate-180' : ''}`} />
            </span>
          </button>
        </div>
      </nav>

      {profileReady && (!activeProfile || showProfileSwitcher) && (
        <AdminProfileSelector
          profiles={profiles}
          connectedEmail={connectedEmail}
          onSelect={handleSelectProfile}
          onUpdateProfiles={(updated) => {
            setProfiles(updated);
            if (activeProfile) {
              const refreshed = updated.find((p) => p.id === activeProfile.id) ?? null;
              setActiveProfile(refreshed);
            }
          }}
        />
      )}
    </div>
  );
}

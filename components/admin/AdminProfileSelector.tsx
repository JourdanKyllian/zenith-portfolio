'use client';

import { useState } from 'react';
import { Flame, Droplets, Sprout, Edit3, Check, X, Sparkles, ShieldCheck } from 'lucide-react';

export type StarterTheme = 'fire' | 'water' | 'grass';

export interface AdminProfile {
  id: StarterTheme;
  firstName: string;
  photoUrl: string;
  starterLabel: string;
  elementLabel: string;
}

export const DEFAULT_ADMIN_PROFILES: AdminProfile[] = [
  {
    id: 'fire',
    firstName: 'Morgan',
    photoUrl: '',
    starterLabel: 'Salamèche',
    elementLabel: 'Feu',
  },
  {
    id: 'water',
    firstName: 'Axel',
    photoUrl: '',
    starterLabel: 'Carapuce',
    elementLabel: 'Eau',
  },
  {
    id: 'grass',
    firstName: 'Gabin',
    photoUrl: '',
    starterLabel: 'Bulbizarre',
    elementLabel: 'Plante',
  },
];

export const PROFILES_STORAGE_KEY = 'zenith_team_profiles_v1';
export const ACTIVE_PROFILE_STORAGE_KEY = 'zenith_active_profile_v1';
export const REMEMBER_PROFILE_STORAGE_KEY = 'zenith_remember_profile_v1';

/**
 * Résout une URL Google Drive ou lien direct d'avatar vers une image affichable.
 */
export function resolveProfilePhotoUrl(urlOrId: string | null | undefined): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http') && !trimmed.includes('drive.google.com')) {
    return trimmed;
  }
  if (!trimmed.includes('/')) {
    return `https://drive.google.com/thumbnail?id=${trimmed}&sz=w800`;
  }
  const fileDMatch = trimmed.match(/\/d\/([a-zA-Z0-9-_]+)/);
  if (fileDMatch) {
    return `https://drive.google.com/thumbnail?id=${fileDMatch[1]}&sz=w800`;
  }
  const idParamMatch = trimmed.match(/id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch) {
    return `https://drive.google.com/thumbnail?id=${idParamMatch[1]}&sz=w800`;
  }
  return null;
}

export function loadTeamProfiles(): AdminProfile[] {
  if (typeof window === 'undefined') return DEFAULT_ADMIN_PROFILES;
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_PROFILES;
    const parsed = JSON.parse(raw) as Partial<AdminProfile>[];
    return DEFAULT_ADMIN_PROFILES.map((def) => {
      const found = parsed.find((p) => p.id === def.id);
      return found
        ? {
            ...def,
            firstName: (found.firstName || def.firstName).trim(),
            photoUrl: found.photoUrl ?? '',
          }
        : def;
    });
  } catch {
    return DEFAULT_ADMIN_PROFILES;
  }
}

export function loadActiveProfile(profiles: AdminProfile[]): AdminProfile | null {
  if (typeof window === 'undefined') return null;
  const remember = window.localStorage.getItem(REMEMBER_PROFILE_STORAGE_KEY);
  if (remember === 'false') return null;
  const id = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) as StarterTheme | null;
  if (!id) return null;
  return profiles.find((p) => p.id === id) ?? null;
}

/**
 * Retourne le prénom du profil actif (Morgan, Axel, Gabin...) sur cet appareil.
 */
export function getActiveActorName(): string {
  if (typeof window === 'undefined') return 'Équipe';
  const id = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) as StarterTheme | null;
  if (!id) return 'Équipe';
  const profiles = loadTeamProfiles();
  return profiles.find((p) => p.id === id)?.firstName || 'Équipe';
}

interface AdminProfileSelectorProps {
  profiles: AdminProfile[];
  connectedEmail?: string | null;
  onSelect: (profile: AdminProfile, rememberOnDevice: boolean) => void;
  onUpdateProfiles: (updated: AdminProfile[]) => void;
}

const STARTER_STYLES: Record<
  StarterTheme,
  {
    borderGradient: string;
    glow: string;
    badgeBg: string;
    textColor: string;
    bgRadial: string;
    particleColor: string;
  }
> = {
  fire: {
    borderGradient: 'from-orange-500 via-amber-400 to-red-600',
    glow: 'hover:shadow-[0_0_40px_rgba(249,115,22,0.45)]',
    badgeBg: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
    textColor: 'text-orange-400',
    bgRadial: 'radial-gradient(circle at 50% 85%, rgba(249,115,22,0.32), rgba(11,16,27,0.96) 72%)',
    particleColor: 'bg-orange-400',
  },
  water: {
    borderGradient: 'from-cyan-400 via-sky-500 to-blue-600',
    glow: 'hover:shadow-[0_0_40px_rgba(6,182,212,0.45)]',
    badgeBg: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300',
    textColor: 'text-cyan-400',
    bgRadial: 'radial-gradient(circle at 50% 85%, rgba(6,182,212,0.32), rgba(11,16,27,0.96) 72%)',
    particleColor: 'bg-cyan-300',
  },
  grass: {
    borderGradient: 'from-emerald-400 via-green-500 to-lime-500',
    glow: 'hover:shadow-[0_0_40px_rgba(16,185,129,0.45)]',
    badgeBg: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
    textColor: 'text-emerald-400',
    bgRadial: 'radial-gradient(circle at 50% 85%, rgba(16,185,129,0.32), rgba(11,16,27,0.96) 72%)',
    particleColor: 'bg-emerald-400',
  },
};

function StarterIcon({ theme, size = 16 }: { theme: StarterTheme; size?: number }) {
  if (theme === 'fire') return <Flame size={size} />;
  if (theme === 'water') return <Droplets size={size} />;
  return <Sprout size={size} />;
}

/**
 * Écran d'accueil style PlayStation / Starter Pokémon pour identifier
 * quel membre de l'équipe prend les commandes sur cet appareil.
 */
export default function AdminProfileSelector({
  profiles,
  connectedEmail,
  onSelect,
  onUpdateProfiles,
}: AdminProfileSelectorProps) {
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [editingId, setEditingId] = useState<StarterTheme | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');

  function startEdit(e: React.MouseEvent, profile: AdminProfile) {
    e.stopPropagation();
    setEditingId(profile.id);
    setDraftName(profile.firstName);
    setDraftPhoto(profile.photoUrl);
  }

  function saveEdit(e: React.MouseEvent, id: StarterTheme) {
    e.stopPropagation();
    const next = profiles.map((p) =>
      p.id === id
        ? {
            ...p,
            firstName: draftName.trim() || p.firstName,
            photoUrl: draftPhoto.trim(),
          }
        : p
    );
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
    onUpdateProfiles(next);
    setEditingId(null);
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#070A12]/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-4xl space-y-7 my-auto">
        <div className="text-center space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-z-blue/15 border border-z-blue/30 text-[10px] font-sub uppercase tracking-[0.25em] text-z-blue">
              <Sparkles size={12} /> Sélection du profil · Équipe Zenith
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-sub uppercase tracking-[0.18em] text-emerald-300">
              <ShieldCheck size={12} />
              Session déjà connectée{connectedEmail ? ` · ${connectedEmail}` : ''}
            </div>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-4xl uppercase tracking-tight text-white">
            Qui est aux commandes ?
          </h1>
          <p className="text-xs sm:text-sm text-z-muted">
            Choisissez votre carte Starter pour accéder au studio sans retaper le mot de passe.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {profiles.map((profile) => {
            const style = STARTER_STYLES[profile.id];
            const avatar = resolveProfilePhotoUrl(profile.photoUrl);
            const isEditing = editingId === profile.id;

            return (
              <div
                key={profile.id}
                onClick={() => {
                  if (!isEditing) onSelect(profile, rememberOnDevice);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelect(profile, rememberOnDevice);
                  }
                }}
                className={`group relative rounded-2xl p-[2px] bg-gradient-to-br ${style.borderGradient} ${style.glow} transition-all duration-300 hover:-translate-y-1.5 cursor-pointer focus:outline-none`}
              >
                <div
                  className="relative rounded-[14px] overflow-hidden p-5 flex flex-col items-center text-center min-h-[290px] justify-between"
                  style={{ background: style.bgRadial }}
                >
                  {/* Effets animés Feu / Eau / Plante */}
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                    {profile.id === 'fire' && (
                      <>
                        <span className={`absolute bottom-6 left-1/4 w-2 h-2 rounded-full ${style.particleColor} animate-ember`} />
                        <span className={`absolute bottom-8 left-1/2 w-1.5 h-1.5 rounded-full bg-amber-300 animate-ember [animation-delay:0.7s]`} />
                        <span className={`absolute bottom-5 right-1/4 w-2.5 h-2.5 rounded-full bg-red-400 animate-ember [animation-delay:1.4s]`} />
                      </>
                    )}
                    {profile.id === 'water' && (
                      <>
                        <span className={`absolute bottom-8 left-6 w-2.5 h-2.5 rounded-full ${style.particleColor} animate-waterjet`} />
                        <span className={`absolute bottom-12 left-1/3 w-2 h-2 rounded-full bg-sky-300 animate-waterjet [animation-delay:0.6s]`} />
                        <span className={`absolute bottom-6 right-1/3 w-3 h-3 rounded-full bg-cyan-400/70 animate-waterjet [animation-delay:1.2s]`} />
                      </>
                    )}
                    {profile.id === 'grass' && (
                      <>
                        <span className={`absolute top-10 left-5 w-3 h-1.5 rounded-full ${style.particleColor} animate-vine`} />
                        <span className={`absolute bottom-14 right-6 w-3.5 h-1.5 rounded-full bg-lime-400 animate-vine [animation-delay:0.8s]`} />
                        <span className={`absolute bottom-8 left-1/3 w-2.5 h-1.5 rounded-full bg-emerald-300 animate-vine [animation-delay:1.5s]`} />
                      </>
                    )}
                  </div>

                  {/* En-tête badge Starter + bouton éditer */}
                  <div className="w-full flex items-center justify-between relative z-10">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wider ${style.badgeBg}`}
                    >
                      <StarterIcon theme={profile.id} size={12} />
                      {profile.starterLabel} · {profile.elementLabel}
                    </span>

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={(e) => startEdit(e, profile)}
                        title="Personnaliser prénom et photo"
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-z-muted hover:text-white cursor-pointer transition-colors"
                      >
                        <Edit3 size={13} />
                      </button>
                    )}
                  </div>

                  {/* Avatar ou Formulaire d'édition rapide */}
                  {isEditing ? (
                    <div
                      className="w-full space-y-2.5 my-3 relative z-10 text-left"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div>
                        <label className="text-[9px] uppercase font-bold tracking-widest text-z-muted">
                          Prénom
                        </label>
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="Votre prénom"
                          className="w-full mt-1 bg-z-bg/90 border border-z-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-z-blue focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] uppercase font-bold tracking-widest text-z-muted">
                          Photo (Lien Google Drive)
                        </label>
                        <input
                          type="text"
                          value={draftPhoto}
                          onChange={(e) => setDraftPhoto(e.target.value)}
                          placeholder="https://drive.google.com/file/d/..."
                          className="w-full mt-1 bg-z-bg/90 border border-z-border rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-z-blue focus:outline-none"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(null);
                          }}
                          className="p-1.5 rounded-lg bg-white/5 text-z-muted hover:text-white cursor-pointer"
                          aria-label="Annuler"
                        >
                          <X size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => saveEdit(e, profile.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-z-blue text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={13} /> OK
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="relative my-4 z-10">
                        <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-white/25 bg-[#090D16] flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                          {avatar ? (
                            <img
                              src={avatar}
                              alt={profile.firstName}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className={`${style.textColor} opacity-90`}>
                              <StarterIcon theme={profile.id} size={40} />
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="relative z-10 space-y-1">
                        <p className="font-display font-bold text-xl text-white tracking-wide">
                          {profile.firstName}
                        </p>
                        <p className="text-[10px] font-sub uppercase tracking-[0.2em] text-z-muted group-hover:text-white transition-colors">
                          Entrer sur ce profil →
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-center">
          <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-z-card/80 border border-z-border cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberOnDevice}
              onChange={(e) => setRememberOnDevice(e.target.checked)}
              className="w-4 h-4 rounded border-z-border bg-z-bg accent-z-blue cursor-pointer"
            />
            <span className="text-xs text-z-muted">
              Mémoriser mon profil sur cet appareil (ne plus demander à chaque ouverture)
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}

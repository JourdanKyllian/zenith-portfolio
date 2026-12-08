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

interface StarterStyle {
  borderGradient: string;
  glow: string;
  badgeBg: string;
  textColor: string;
  bgRadial: string;
}

const STARTER_STYLES: Record<StarterTheme, StarterStyle> = {
  fire: {
    borderGradient: 'from-yellow-300 via-orange-500 to-red-600',
    glow: 'shadow-[0_0_60px_rgba(249,115,22,0.5)] hover:shadow-[0_0_90px_rgba(249,115,22,0.75)]',
    badgeBg: 'bg-orange-500/30 border-orange-300/60 text-orange-100',
    textColor: 'text-orange-300',
    bgRadial: 'radial-gradient(circle at 50% 80%, rgba(249,115,22,0.55), rgba(20,8,6,0.97) 70%)',
  },
  water: {
    borderGradient: 'from-cyan-200 via-sky-500 to-blue-700',
    glow: 'shadow-[0_0_60px_rgba(6,182,212,0.45)] hover:shadow-[0_0_90px_rgba(6,182,212,0.7)]',
    badgeBg: 'bg-cyan-500/30 border-cyan-200/60 text-cyan-50',
    textColor: 'text-cyan-300',
    bgRadial: 'radial-gradient(circle at 50% 80%, rgba(6,182,212,0.5), rgba(5,12,24,0.97) 70%)',
  },
  grass: {
    borderGradient: 'from-lime-300 via-emerald-500 to-green-700',
    glow: 'shadow-[0_0_60px_rgba(16,185,129,0.45)] hover:shadow-[0_0_90px_rgba(16,185,129,0.7)]',
    badgeBg: 'bg-emerald-500/30 border-emerald-200/60 text-emerald-50',
    textColor: 'text-emerald-300',
    bgRadial: 'radial-gradient(circle at 50% 80%, rgba(16,185,129,0.5), rgba(5,16,10,0.97) 70%)',
  },
};

function StarterIcon({ theme, size = 16 }: { theme: StarterTheme; size?: number }) {
  if (theme === 'fire') return <Flame size={size} />;
  if (theme === 'water') return <Droplets size={size} />;
  return <Sprout size={size} />;
}

/**
 * Langue de flamme SVG multi-couches (halo rouge, langue orange, cœur jaune-blanc).
 */
function FlameTongue({
  height,
  delay,
  duration,
}: {
  height: number;
  delay: number;
  duration: number;
}) {
  return (
    <svg
      viewBox="0 0 40 80"
      width={height * 0.5}
      height={height}
      preserveAspectRatio="none"
      className="animate-flame drop-shadow-[0_0_10px_rgba(249,115,22,0.9)]"
      style={{
        transformOrigin: '50% 100%',
        animationDelay: `${delay}s`,
        animationDuration: `${duration}s`,
      }}
      aria-hidden="true"
    >
      <path
        d="M20 0 C26 18 40 30 36 52 C34 68 26 80 20 80 C12 80 4 68 4 52 C0 32 14 22 20 0 Z"
        fill="#dc2626"
        opacity="0.9"
      />
      <path
        d="M20 14 C25 28 33 38 30 54 C28 66 24 76 20 76 C15 76 10 66 9 54 C7 40 16 32 20 14 Z"
        fill="#f97316"
      />
      <path
        d="M20 34 C23 44 27 50 25 60 C24 68 22 74 20 74 C17 74 15 68 15 60 C14 50 18 44 20 34 Z"
        fill="#fef08a"
      />
    </svg>
  );
}

function FireEffects() {
  const topFlames = Array.from({ length: 9 }, (_, i) => i);
  const sideFlames = Array.from({ length: 4 }, (_, i) => i);
  const embers = [
    { left: '12%', delay: 0, size: 6 },
    { left: '28%', delay: 0.6, size: 4 },
    { left: '44%', delay: 1.2, size: 7 },
    { left: '60%', delay: 0.3, size: 5 },
    { left: '76%', delay: 0.9, size: 6 },
    { left: '90%', delay: 1.5, size: 4 },
  ];

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        {topFlames.map((i) => (
          <div
            key={`top-${i}`}
            className="absolute"
            style={{
              left: `calc(${(i / 8) * 100}% - 20px)`,
              bottom: 'calc(100% - 18px)',
            }}
          >
            <FlameTongue
              height={64 + (i % 3) * 22}
              delay={(i * 0.17) % 1.1}
              duration={0.9 + (i % 4) * 0.18}
            />
          </div>
        ))}
        {sideFlames.map((j) => (
          <div key={`left-${j}`}>
            <div
              className="absolute"
              style={{
                left: -34,
                top: `${12 + j * 22}%`,
                transform: 'rotate(-90deg)',
              }}
            >
              <FlameTongue height={52 + (j % 2) * 16} delay={j * 0.23} duration={1.1} />
            </div>
            <div
              className="absolute"
              style={{
                right: -34,
                top: `${18 + j * 21}%`,
                transform: 'rotate(90deg)',
              }}
            >
              <FlameTongue height={52 + ((j + 1) % 2) * 16} delay={0.4 + j * 0.19} duration={1.05} />
            </div>
          </div>
        ))}
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-visible">
        {embers.map((e, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-gradient-to-t from-red-500 to-yellow-200 animate-ember shadow-[0_0_8px_rgba(253,224,71,0.9)]"
            style={{
              left: e.left,
              bottom: '8%',
              width: e.size,
              height: e.size,
              animationDelay: `${e.delay}s`,
              animationDuration: `${2 + (idx % 3) * 0.5}s`,
            }}
          />
        ))}
      </div>
    </>
  );
}

function WaterEffects() {
  const bubbles = [
    { left: '-3%', top: '70%', delay: 0, size: 8 },
    { left: '-3%', top: '35%', delay: 0.8, size: 6 },
    { left: '101%', top: '60%', delay: 0.4, size: 9 },
    { left: '101%', top: '25%', delay: 1.3, size: 6 },
    { left: '30%', top: '-3%', delay: 0.6, size: 7 },
    { left: '70%', top: '101%', delay: 1.1, size: 7 },
  ];

  return (
    <>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute z-0 overflow-visible"
        style={{
          left: -12,
          top: -12,
          width: 'calc(100% + 24px)',
          height: 'calc(100% + 24px)',
        }}
      >
        <defs>
          <linearGradient id="zp-water-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a5f3fc" />
            <stop offset="45%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </linearGradient>
        </defs>
        {/* Corps du tube translucide */}
        <rect
          x="1.5"
          y="1.5"
          width="97"
          height="97"
          rx="7"
          ry="5.2"
          fill="none"
          stroke="url(#zp-water-grad)"
          strokeWidth="14"
          strokeOpacity="0.55"
          vectorEffect="non-scaling-stroke"
        />
        {/* Paroi interne sombre pour l'effet de profondeur */}
        <rect
          x="1.5"
          y="1.5"
          width="97"
          height="97"
          rx="7"
          ry="5.2"
          fill="none"
          stroke="#082f49"
          strokeWidth="14"
          strokeOpacity="0.25"
          vectorEffect="non-scaling-stroke"
        />
        {/* Courant principal */}
        <rect
          x="1.5"
          y="1.5"
          width="97"
          height="97"
          rx="7"
          ry="5.2"
          fill="none"
          stroke="#67e8f9"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray="60 40"
          strokeOpacity="0.8"
          vectorEffect="non-scaling-stroke"
          className="animate-flow"
        />
        {/* Reflets spéculaires blancs */}
        <rect
          x="1.5"
          y="1.5"
          width="97"
          height="97"
          rx="7"
          ry="5.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="14 36"
          strokeOpacity="0.9"
          vectorEffect="non-scaling-stroke"
          className="animate-flow"
          style={{ animationDuration: '2.2s' }}
        />
        {/* Courant secondaire inverse */}
        <rect
          x="1.5"
          y="1.5"
          width="97"
          height="97"
          rx="7"
          ry="5.2"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray="8 42"
          strokeOpacity="0.8"
          vectorEffect="non-scaling-stroke"
          className="animate-flow-rev"
        />
      </svg>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-visible">
        {bubbles.map((b, idx) => (
          <span
            key={idx}
            className="absolute rounded-full border border-white/70 bg-white/30 animate-bubble"
            style={{
              left: b.left,
              top: b.top,
              width: b.size,
              height: b.size,
              animationDelay: `${b.delay}s`,
              animationDuration: `${2.4 + (idx % 3) * 0.5}s`,
            }}
          />
        ))}
      </div>
    </>
  );
}

function VineSide({ mirrored }: { mirrored?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-[-6%] z-0 h-[112%] w-14"
      style={{
        [mirrored ? 'right' : 'left']: -34,
        transform: mirrored ? 'scaleX(-1)' : undefined,
      }}
    >
      <svg
        viewBox="0 0 48 400"
        preserveAspectRatio="none"
        className="animate-sway h-full w-full overflow-visible"
        style={{ transformOrigin: '50% 100%' }}
      >
        <path
          d="M30 400 C8 350 44 310 24 260 C6 215 42 175 22 130 C8 90 38 55 26 0"
          fill="none"
          stroke="#166534"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M30 400 C8 350 44 310 24 260 C6 215 42 175 22 130 C8 90 38 55 26 0"
          fill="none"
          stroke="#4ade80"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.85"
        />
        {[
          { x: 24, y: 330, r: -30, d: 0 },
          { x: 28, y: 262, r: 35, d: 0.4 },
          { x: 18, y: 200, r: -35, d: 0.8 },
          { x: 24, y: 130, r: 30, d: 0.2 },
          { x: 22, y: 70, r: -30, d: 0.6 },
        ].map((leaf, idx) => (
          <ellipse
            key={idx}
            cx={leaf.x + (leaf.r > 0 ? 9 : -9)}
            cy={leaf.y}
            rx="10"
            ry="4.5"
            fill={idx % 2 === 0 ? '#22c55e' : '#84cc16'}
            stroke="#14532d"
            strokeWidth="0.8"
            className="animate-leaf"
            style={{
              transformBox: 'fill-box',
              transformOrigin: leaf.r > 0 ? '0% 50%' : '100% 50%',
              animationDelay: `${leaf.d}s`,
              rotate: `${leaf.r}deg`,
            }}
          />
        ))}
      </svg>
    </div>
  );
}

function GrassEffects() {
  const spores = [
    { left: '8%', top: '78%', delay: 0, size: 5 },
    { left: '92%', top: '64%', delay: 0.7, size: 6 },
    { left: '18%', top: '30%', delay: 1.3, size: 4 },
    { left: '84%', top: '18%', delay: 0.4, size: 5 },
    { left: '50%', top: '92%', delay: 1.0, size: 4 },
  ];

  return (
    <>
      <VineSide />
      <VineSide mirrored />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 z-0 w-full"
        style={{ top: -30, height: 44 }}
      >
        <svg
          viewBox="0 0 400 48"
          preserveAspectRatio="none"
          className="animate-sway h-full w-full overflow-visible"
          style={{ transformOrigin: '50% 100%' }}
        >
          <path
            d="M0 32 C40 6 70 52 110 28 S180 4 220 30 S300 52 340 26 S390 10 400 24"
            fill="none"
            stroke="#166534"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M0 32 C40 6 70 52 110 28 S180 4 220 30 S300 52 340 26 S390 10 400 24"
            fill="none"
            stroke="#86efac"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.85"
          />
          {[50, 130, 210, 290, 360].map((x, idx) => (
            <ellipse
              key={x}
              cx={x}
              cy={idx % 2 === 0 ? 10 : 42}
              rx="14"
              ry="5"
              fill={idx % 2 === 0 ? '#22c55e' : '#a3e635'}
              stroke="#14532d"
              strokeWidth="0.8"
              className="animate-leaf"
              style={{
                transformBox: 'fill-box',
                transformOrigin: '50% 50%',
                animationDelay: `${idx * 0.35}s`,
              }}
            />
          ))}
        </svg>
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-visible">
        {spores.map((s, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-lime-300 animate-vine shadow-[0_0_10px_rgba(190,242,100,0.95)]"
            style={{
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
            }}
          />
        ))}
      </div>
    </>
  );
}

function ElementEffects({ theme }: { theme: StarterTheme }) {
  if (theme === 'fire') return <FireEffects />;
  if (theme === 'water') return <WaterEffects />;
  return <GrassEffects />;
}

/**
 * Écran d'accueil style PlayStation / Starter Pokémon pour identifier
 * quel membre de l'équipe prend les commandes sur cet appareil.
 * Cartes grand format avec photo plein cadre et effets élémentaires animés.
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
      <div className="w-full max-w-6xl space-y-10 my-auto py-10">
        <div className="text-center space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-z-blue/15 border border-z-blue/30 text-[10px] font-sub uppercase tracking-[0.25em] text-z-blue">
              <Sparkles size={12} /> Sélection du profil · Équipe Zenith
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-sub uppercase tracking-[0.18em] text-emerald-300">
              <ShieldCheck size={12} />
              Session déjà connectée{connectedEmail ? ` · ${connectedEmail}` : ''}
            </div>
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-5xl uppercase tracking-tight text-white">
            Qui est aux commandes ?
          </h1>
          <p className="text-xs sm:text-sm text-z-muted">
            Choisissez votre carte Starter pour accéder au studio sans retaper le mot de passe.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-12 sm:gap-8 lg:gap-14 px-8 sm:px-6 pt-14 pb-6">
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
                aria-label={`Entrer sur le profil ${profile.firstName} (${profile.starterLabel})`}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelect(profile, rememberOnDevice);
                  }
                }}
                className="group relative aspect-[3/4] min-h-[380px] w-full max-w-sm mx-auto transition-transform duration-300 hover:-translate-y-2 hover:scale-[1.02] focus-visible:-translate-y-2 cursor-pointer focus:outline-none"
              >
                <ElementEffects theme={profile.id} />

                <div
                  className={`relative z-10 h-full w-full rounded-2xl p-[3px] bg-gradient-to-br ${style.borderGradient} ${style.glow} transition-shadow duration-300 group-focus-visible:ring-4 group-focus-visible:ring-white/70`}
                >
                  <div
                    className="relative h-full w-full rounded-[14px] overflow-hidden bg-[#070A12]"
                    style={{ background: avatar ? undefined : style.bgRadial }}
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={profile.firstName}
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                        <span className={`${style.textColor} opacity-90 drop-shadow-[0_0_24px_currentColor]`}>
                          <StarterIcon theme={profile.id} size={110} />
                        </span>
                        <span className="font-martyric text-8xl text-white/15 leading-none select-none">
                          {profile.firstName.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/40 to-transparent" />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/95 via-black/65 to-transparent" />

                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider ${style.badgeBg}`}
                      >
                        <StarterIcon theme={profile.id} size={12} />
                        {profile.starterLabel} · {profile.elementLabel}
                      </span>

                      {!isEditing && (
                        <button
                          type="button"
                          onClick={(e) => startEdit(e, profile)}
                          title="Personnaliser prénom et photo"
                          aria-label={`Personnaliser le profil ${profile.firstName}`}
                          className="p-2 rounded-lg bg-black/45 backdrop-blur-sm hover:bg-white/25 text-white/80 hover:text-white cursor-pointer transition-colors"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="absolute bottom-4 inset-x-4 space-y-1 text-center">
                        <p className="font-display font-bold text-3xl text-white tracking-wide drop-shadow-lg">
                          {profile.firstName}
                        </p>
                        <p className="text-[10px] font-sub uppercase tracking-[0.2em] text-white/70 group-hover:text-white transition-colors">
                          Entrer sur ce profil →
                        </p>
                      </div>
                    )}

                    {isEditing && (
                      <div
                        className="absolute inset-0 bg-black/85 backdrop-blur-sm p-4 flex flex-col justify-center gap-3 text-left"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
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
                            className="w-full mt-1 bg-z-bg/90 border border-z-border rounded-lg px-2.5 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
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
                            className="w-full mt-1 bg-z-bg/90 border border-z-border rounded-lg px-2.5 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(null);
                            }}
                            className="p-2 rounded-lg bg-white/10 text-z-muted hover:text-white cursor-pointer"
                            aria-label="Annuler"
                          >
                            <X size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => saveEdit(e, profile.id)}
                            className="px-3 py-2 rounded-lg bg-z-blue text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check size={13} /> OK
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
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

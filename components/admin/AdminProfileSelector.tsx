'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { saveAdminTeamProfile } from '@/app/actions/teamProfiles';
import {
  Flame,
  Droplets,
  Sprout,
  Edit3,
  Check,
  X,
  ShieldCheck,
  ImagePlus,
  ArrowRight,
} from 'lucide-react';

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

export const PROFILES_STORAGE_KEY = 'zenith_team_profiles_v2';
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
    window.localStorage.removeItem('zenith_team_profiles_v1');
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

interface StarterTokens {
  borderClass: string;
  hoverBorderClass: string;
  ringClass: string;
  badgeClass: string;
  accentText: string;
  emptyBackdrop: string;
  ambientGlow: string;
}

const STARTER_TOKENS: Record<StarterTheme, StarterTokens> = {
  fire: {
    borderClass: 'border-orange-400/40',
    hoverBorderClass: 'group-hover:border-orange-300/75',
    ringClass: 'group-focus-visible:ring-orange-400/75',
    badgeClass: 'bg-orange-950/75 border-orange-400/45 text-orange-100',
    accentText: 'text-orange-300',
    emptyBackdrop:
      'radial-gradient(ellipse 90% 70% at 50% 82%, rgba(249, 115, 22, 0.38), rgba(24, 14, 14, 0.94) 72%)',
    ambientGlow: 'shadow-[0_24px_56px_rgba(0,0,0,0.65),0_0_40px_rgba(249,115,22,0.24)]',
  },
  water: {
    borderClass: 'border-cyan-400/40',
    hoverBorderClass: 'group-hover:border-cyan-300/75',
    ringClass: 'group-focus-visible:ring-cyan-400/75',
    badgeClass: 'bg-sky-950/75 border-cyan-400/45 text-cyan-50',
    accentText: 'text-cyan-300',
    emptyBackdrop:
      'radial-gradient(ellipse 90% 70% at 50% 82%, rgba(14, 165, 233, 0.36), rgba(11, 20, 34, 0.94) 72%)',
    ambientGlow: 'shadow-[0_24px_56px_rgba(0,0,0,0.65),0_0_40px_rgba(14,165,233,0.24)]',
  },
  grass: {
    borderClass: 'border-emerald-400/40',
    hoverBorderClass: 'group-hover:border-emerald-300/75',
    ringClass: 'group-focus-visible:ring-emerald-400/75',
    badgeClass: 'bg-emerald-950/75 border-emerald-400/45 text-emerald-50',
    accentText: 'text-emerald-300',
    emptyBackdrop:
      'radial-gradient(ellipse 90% 70% at 50% 82%, rgba(16, 185, 129, 0.36), rgba(11, 24, 18, 0.94) 72%)',
    ambientGlow: 'shadow-[0_24px_56px_rgba(0,0,0,0.65),0_0_40px_rgba(16,185,129,0.24)]',
  },
};

function StarterIcon({ theme, size = 14 }: { theme: StarterTheme; size?: number }) {
  if (theme === 'fire') return <Flame size={size} />;
  if (theme === 'water') return <Droplets size={size} />;
  return <Sprout size={size} />;
}

/**
 * Calcule un point (x, y) sur le périmètre d'un rectangle arrondi pour u ∈ [0, 1].
 */
function pointOnRoundedRect(
  u: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): { px: number; py: number } {
  const rad = Math.min(r, w / 2, h / 2);
  const topLen = w - 2 * rad;
  const sideLen = h - 2 * rad;
  const arcLen = (Math.PI * rad) / 2;
  const total = 2 * topLen + 2 * sideLen + 4 * arcLen;
  let d = (((u % 1) + 1) % 1) * total;

  if (d < topLen) return { px: x + rad + d, py: y };
  d -= topLen;
  if (d < arcLen) {
    const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return { px: x + w - rad + Math.cos(a) * rad, py: y + rad + Math.sin(a) * rad };
  }
  d -= arcLen;
  if (d < sideLen) return { px: x + w, py: y + rad + d };
  d -= sideLen;
  if (d < arcLen) {
    const a = (d / arcLen) * (Math.PI / 2);
    return { px: x + w - rad + Math.cos(a) * rad, py: y + h - rad + Math.sin(a) * rad };
  }
  d -= arcLen;
  if (d < topLen) return { px: x + w - rad - d, py: y + h };
  d -= topLen;
  if (d < arcLen) {
    const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
    return { px: x + rad + Math.cos(a) * rad, py: y + h - rad + Math.sin(a) * rad };
  }
  d -= arcLen;
  if (d < sideLen) return { px: x, py: y + h - rad - d };
  d -= sideLen;
  const a = Math.PI + (d / arcLen) * (Math.PI / 2);
  return { px: x + rad + Math.cos(a) * rad, py: y + rad + Math.sin(a) * rad };
}

interface FireParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  phase: number;
  isSpark: boolean;
}

interface BubbleParticle {
  x: number;
  y: number;
  vy: number;
  radius: number;
  phase: number;
  side: -1 | 1;
}

interface SporeParticle {
  x: number;
  y: number;
  vy: number;
  radius: number;
  phase: number;
  isGold: boolean;
}

interface LeafParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  phase: number;
  life: number;
  maxLife: number;
  isLime: boolean;
}

/**
 * Canvas 2D léger (~35-45 particules max, DPR plafonné à 1.5, 60 fps)
 * dessinant des effets organiques autour de la carte sans aucune forme clipart.
 */
function ElementCanvas({
  theme,
  paused,
  hovered,
}: {
  theme: StarterTheme;
  paused: boolean;
  hovered: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hoveredRef = useRef(hovered);

  useEffect(() => {
    hoveredRef.current = hovered;
  }, [hovered]);

  useEffect(() => {
    if (paused) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const pad = 20;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Initialisation des particules selon l'élément
    const fireParticles: FireParticle[] = [];
    const spawnFire = (p: FireParticle, randomStart: boolean) => {
      const cardW = Math.max(40, width - pad * 2);
      const cardH = Math.max(40, height - pad * 2);
      const zone = Math.random();
      p.isSpark = Math.random() < 0.24;
      if (zone < 0.56) {
        // Bord supérieur
        p.x = pad + 14 + Math.random() * Math.max(10, cardW - 28);
        p.y = pad + 4 + (randomStart ? -Math.random() * 16 : 0);
      } else if (zone < 0.78) {
        // Bord gauche
        p.x = pad + 2;
        p.y = pad + 24 + Math.random() * Math.max(10, cardH * 0.72);
      } else {
        // Bord droit
        p.x = width - pad - 2;
        p.y = pad + 24 + Math.random() * Math.max(10, cardH * 0.72);
      }
      p.vx = (Math.random() - 0.5) * (p.isSpark ? 0.5 : 0.25);
      p.vy = -(p.isSpark ? 0.8 + Math.random() * 1.1 : 0.45 + Math.random() * 0.75);
      p.radius = p.isSpark ? 1.2 + Math.random() * 1.4 : 8 + Math.random() * 12;
      p.maxLife = p.isSpark ? 45 + Math.random() * 35 : 32 + Math.random() * 28;
      p.life = randomStart ? Math.random() * p.maxLife : 0;
      p.phase = Math.random() * Math.PI * 2;
    };

    if (theme === 'fire') {
      for (let i = 0; i < 40; i++) {
        const p: FireParticle = {
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: 8,
          life: 0,
          maxLife: 40,
          phase: 0,
          isSpark: false,
        };
        spawnFire(p, true);
        fireParticles.push(p);
      }
    }

    const bubbles: BubbleParticle[] = [];
    if (theme === 'water') {
      for (let i = 0; i < 14; i++) {
        const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
        bubbles.push({
          x: 0,
          y: pad + Math.random() * Math.max(40, height - pad * 2),
          vy: -(0.35 + Math.random() * 0.45),
          radius: 1.8 + Math.random() * 2.6,
          phase: Math.random() * Math.PI * 2,
          side,
        });
      }
    }

    const spores: SporeParticle[] = [];
    const leaves: LeafParticle[] = [];

    const spawnLeaf = (leaf: LeafParticle, randomStart: boolean) => {
      const cardW = Math.max(40, width - pad * 2);
      const cardH = Math.max(40, height - pad * 2);
      const edge = Math.random();
      if (edge < 0.4) {
        leaf.x = pad - 4 + Math.random() * 14;
        leaf.y = pad + Math.random() * cardH;
        leaf.vx = -(0.12 + Math.random() * 0.24);
      } else if (edge < 0.8) {
        leaf.x = width - pad + 4 - Math.random() * 14;
        leaf.y = pad + Math.random() * cardH;
        leaf.vx = 0.12 + Math.random() * 0.24;
      } else {
        leaf.x = pad + Math.random() * cardW;
        leaf.y = pad + 4;
        leaf.vx = (Math.random() - 0.5) * 0.35;
      }
      leaf.vy = -(0.28 + Math.random() * 0.42);
      leaf.size = 6.5 + Math.random() * 4.5;
      leaf.angle = Math.random() * Math.PI * 2;
      leaf.spin = (Math.random() - 0.5) * 0.035;
      leaf.phase = Math.random() * Math.PI * 2;
      leaf.maxLife = 110 + Math.random() * 80;
      leaf.life = randomStart ? Math.random() * leaf.maxLife : 0;
      leaf.isLime = Math.random() < 0.4;
    };

    if (theme === 'grass') {
      for (let i = 0; i < 20; i++) {
        spores.push({
          x: Math.random() * Math.max(100, width),
          y: Math.random() * Math.max(100, height),
          vy: -(0.2 + Math.random() * 0.34),
          radius: 1.5 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          isGold: i % 4 === 0,
        });
      }
      for (let i = 0; i < 12; i++) {
        const leaf: LeafParticle = {
          x: 0,
          y: 0,
          vx: 0,
          vy: -0.3,
          size: 8,
          angle: 0,
          spin: 0.02,
          phase: 0,
          life: 0,
          maxLife: 140,
          isLime: false,
        };
        spawnLeaf(leaf, true);
        leaves.push(leaf);
      }
    }

    const drawCornerVine = (
      startX: number,
      startY: number,
      dirX: number,
      dirY: number,
      length: number,
      t: number,
      seed: number
    ) => {
      const sway = Math.sin(t * 1.45 + seed) * 7.5;
      const sway2 = Math.cos(t * 1.15 + seed * 1.35) * 8.5;
      const cp1x = startX + dirX * (length * 0.34) + sway;
      const cp1y = startY + dirY * (length * 0.28) - sway2 * 0.55;
      const cp2x = startX + dirX * (length * 0.68) - sway2;
      const cp2y = startY + dirY * (length * 0.72) + sway * 0.7;
      const endX = startX + dirX * length + sway * 0.95;
      const endY = startY + dirY * length + sway2 * 0.75;

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.78)');
      grad.addColorStop(0.55, 'rgba(52, 211, 153, 0.56)');
      grad.addColorStop(1, 'rgba(134, 239, 172, 0.0)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      // Vrille secondaire fine qui ondule depuis le milieu de la tige
      const midX = 0.125 * startX + 0.375 * cp1x + 0.375 * cp2x + 0.125 * endX;
      const midY = 0.125 * startY + 0.375 * cp1y + 0.375 * cp2y + 0.125 * endY;
      const curlX = midX - dirY * 18 + sway2 * 0.6;
      const curlY = midY + dirX * 18 + sway * 0.5;
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(midX, midY);
      ctx.quadraticCurveTo(
        (midX + curlX) * 0.5 + sway * 0.4,
        (midY + curlY) * 0.5 - sway2 * 0.4,
        curlX,
        curlY
      );
      ctx.stroke();

      // Feuilles organiques animées le long de la tige
      const stops = [0.28, 0.54, 0.78];
      for (let idx = 0; idx < stops.length; idx++) {
        const s = stops[idx];
        const inv = 1 - s;
        const bx =
          inv * inv * inv * startX +
          3 * inv * inv * s * cp1x +
          3 * inv * s * s * cp2x +
          s * s * s * endX;
        const by =
          inv * inv * inv * startY +
          3 * inv * inv * s * cp1y +
          3 * inv * s * s * cp2y +
          s * s * s * endY;
        const sideSign = idx % 2 === 0 ? 1 : -1;
        const leafAngle =
          Math.atan2(dirY, dirX) +
          sideSign * 0.68 +
          Math.sin(t * 2.1 + seed + idx * 1.9) * 0.22;
        const leafLen = idx === 2 ? 9 : 11.5;

        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(leafAngle);
        ctx.fillStyle =
          idx % 2 === 0 ? 'rgba(52, 211, 153, 0.68)' : 'rgba(163, 230, 53, 0.54)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(leafLen * 0.5, -3.8, leafLen, 0);
        ctx.quadraticCurveTo(leafLen * 0.5, 3.8, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (document.hidden || width === 0 || height === 0) return;

      const t = now * 0.001;
      const boost = hoveredRef.current ? 1.25 : 1;
      ctx.clearRect(0, 0, width, height);

      const cardX = pad;
      const cardY = pad;
      const cardW = Math.max(40, width - pad * 2);
      const cardH = Math.max(40, height - pad * 2);

      if (theme === 'fire') {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of fireParticles) {
          p.life += boost;
          if (p.life >= p.maxLife) {
            spawnFire(p, false);
            continue;
          }
          const progress = p.life / p.maxLife;
          p.x += p.vx + Math.sin(t * 4.5 + p.phase) * (p.isSpark ? 0.25 : 0.38);
          p.y += p.vy * boost;

          const alpha = (1 - progress) * (p.isSpark ? 0.96 : 0.52) * (hoveredRef.current ? 1.18 : 0.95);
          const r = p.radius * (p.isSpark ? 1 - progress * 0.4 : 1 - progress * 0.55);
          if (r <= 0.3) continue;

          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          if (p.isSpark) {
            grad.addColorStop(0, `rgba(255, 248, 200, ${alpha})`);
            grad.addColorStop(0.5, `rgba(251, 146, 60, ${alpha * 0.7})`);
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          } else if (progress < 0.35) {
            grad.addColorStop(0, `rgba(254, 240, 138, ${alpha})`);
            grad.addColorStop(0.45, `rgba(249, 115, 22, ${alpha * 0.65})`);
            grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          } else {
            grad.addColorStop(0, `rgba(249, 115, 22, ${alpha * 0.85})`);
            grad.addColorStop(0.55, `rgba(185, 28, 28, ${alpha * 0.45})`);
            grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (theme === 'water') {
        ctx.globalCompositeOperation = 'lighter';
        // Deux flux aquatiques fluides qui orbitent en continu autour du périmètre
        const streams = [0, 0.5];
        for (const offset of streams) {
          const head = (t * (0.14 * boost) + offset) % 1;
          const trailSteps = 26;
          for (let i = 0; i < trailSteps; i++) {
            const ratio = i / trailSteps;
            const u = head - ratio * 0.24;
            const { px, py } = pointOnRoundedRect(u, cardX, cardY, cardW, cardH, 16);
            const wave = Math.sin(t * 4.2 + ratio * 9 + offset * 6) * 2.2;
            const radius = (1 - ratio) * (hoveredRef.current ? 9.2 : 7.4) + 1.5;
            const alpha = (1 - ratio) * (1 - ratio) * 0.52;

            const grad = ctx.createRadialGradient(px + wave, py, 0, px + wave, py, radius);
            grad.addColorStop(0, `rgba(224, 242, 254, ${alpha * 1.15})`);
            grad.addColorStop(0.4, `rgba(56, 189, 248, ${alpha * 0.8})`);
            grad.addColorStop(1, 'rgba(3, 105, 161, 0)');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px + wave, py, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Micro-bulles discrètes le long des bords latéraux
        ctx.globalCompositeOperation = 'source-over';
        for (const b of bubbles) {
          b.y += b.vy * boost;
          if (b.y < cardY - 6) {
            b.y = cardY + cardH + 4;
          }
          const baseX = b.side === -1 ? cardX - 4 : cardX + cardW + 4;
          const bx = baseX + Math.sin(t * 2 + b.phase) * 3.5;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.62)';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(bx, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Lianes souples et vivantes aux coins et sur les flancs
        drawCornerVine(cardX + 4, cardY + 18, -0.22, 1, 82, t, 0.3);
        drawCornerVine(cardX + 18, cardY + 4, 1, -0.2, 84, t, 1.4);
        drawCornerVine(cardX + cardW - 4, cardY + 26, 0.24, 1, 72, t, 2.1);
        drawCornerVine(cardX + cardW - 4, cardY + cardH - 18, 0.22, -1, 82, t, 2.9);
        drawCornerVine(cardX + cardW - 18, cardY + cardH - 4, -1, 0.2, 84, t, 3.9);
        drawCornerVine(cardX + 4, cardY + cardH - 28, -0.24, -1, 72, t, 4.7);

        // Feuilles organiques portées par le vent
        ctx.globalCompositeOperation = 'source-over';
        for (const leaf of leaves) {
          leaf.life += boost;
          if (leaf.life >= leaf.maxLife || leaf.y < -12 || leaf.x < -16 || leaf.x > width + 16) {
            spawnLeaf(leaf, false);
            continue;
          }
          const progress = leaf.life / leaf.maxLife;
          const fade = progress < 0.18 ? progress / 0.18 : 1 - (progress - 0.18) / 0.82;
          leaf.x += leaf.vx + Math.sin(t * 1.9 + leaf.phase) * 0.45;
          leaf.y += leaf.vy * boost;
          leaf.angle += leaf.spin * boost;

          ctx.save();
          ctx.translate(leaf.x, leaf.y);
          ctx.rotate(leaf.angle);
          ctx.fillStyle = leaf.isLime
            ? `rgba(163, 230, 53, ${fade * 0.62})`
            : `rgba(52, 211, 153, ${fade * 0.68})`;
          ctx.beginPath();
          ctx.moveTo(-leaf.size * 0.5, 0);
          ctx.quadraticCurveTo(0, -leaf.size * 0.42, leaf.size * 0.55, 0);
          ctx.quadraticCurveTo(0, leaf.size * 0.42, -leaf.size * 0.5, 0);
          ctx.fill();

          ctx.strokeStyle = `rgba(220, 252, 231, ${fade * 0.4})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(-leaf.size * 0.4, 0);
          ctx.lineTo(leaf.size * 0.42, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Spores émeraude et dorées qui flottent autour du cadre
        ctx.globalCompositeOperation = 'lighter';
        for (const s of spores) {
          s.y += s.vy * boost;
          if (s.y < 4) {
            s.y = height - 6;
            s.x = Math.random() * width;
          }
          const sx = s.x + Math.sin(t * 1.2 + s.phase) * 6.5;
          const pulse = 0.5 + 0.5 * Math.sin(t * 2.4 + s.phase);
          const r = s.radius * 2.5;
          const grad = ctx.createRadialGradient(sx, s.y, 0, sx, s.y, r);
          if (s.isGold) {
            grad.addColorStop(0, `rgba(254, 243, 199, ${pulse * 0.9})`);
            grad.addColorStop(0.5, `rgba(251, 191, 36, ${pulse * 0.45})`);
            grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
          } else {
            grad.addColorStop(0, `rgba(167, 243, 208, ${pulse * 0.92})`);
            grad.addColorStop(0.5, `rgba(16, 185, 129, ${pulse * 0.48})`);
            grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(sx, s.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [theme, paused]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-4 sm:-inset-5 z-0 h-[calc(100%+2rem)] w-[calc(100%+2rem)] sm:h-[calc(100%+2.5rem)] sm:w-[calc(100%+2.5rem)]"
    />
  );
}

/**
 * Écran d'accueil style PlayStation / Starter Pokémon pour identifier
 * quel membre de l'équipe prend les commandes sur cet appareil.
 * Cartes portrait grand format avec photo plein cadre et effets organiques Canvas 60 fps.
 */
export default function AdminProfileSelector({
  profiles,
  connectedEmail,
  onSelect,
  onUpdateProfiles,
}: AdminProfileSelectorProps) {
  const [rememberOnDevice, setRememberOnDevice] = useState(true);
  const [editingId, setEditingId] = useState<StarterTheme | null>(null);
  const [hoveredId, setHoveredId] = useState<StarterTheme | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  function startEdit(e: React.MouseEvent, profile: AdminProfile) {
    e.stopPropagation();
    setSaveError(null);
    setEditingId(profile.id);
    setDraftName(profile.firstName);
    setDraftPhoto(profile.photoUrl);
  }

  async function saveEdit(e: React.MouseEvent, id: StarterTheme) {
    e.stopPropagation();
    if (isSavingProfile) return;
    setIsSavingProfile(true);
    setSaveError(null);

    let updatedProfile: AdminProfile | null = null;
    const next = profiles.map((p) => {
      if (p.id !== id) return p;
      updatedProfile = {
        ...p,
        firstName: draftName.trim() || p.firstName,
        photoUrl: draftPhoto.trim(),
      };
      return updatedProfile;
    });

    if (updatedProfile) {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await saveAdminTeamProfile(updatedProfile, session?.access_token);
      if (!res.success) {
        setSaveError(res.error || 'Erreur de sauvegarde Supabase.');
        setIsSavingProfile(false);
        return;
      }
    }

    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
    onUpdateProfiles(next);
    setEditingId(null);
    setIsSavingProfile(false);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sélection du profil administrateur"
      className="fixed inset-0 z-50 bg-[#05070D]/95 backdrop-blur-md flex flex-col items-center overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6 sm:py-10"
    >
      <div className="w-full max-w-5xl my-auto space-y-8 sm:space-y-10">
        {/* En-tête sobre et structuré */}
        <header className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-400/25 text-[11px] font-sub tracking-wide text-emerald-300">
            <ShieldCheck size={13} className="shrink-0" />
            <span className="truncate max-w-[260px] sm:max-w-none">
              Session déjà connectée{connectedEmail ? ` · ${connectedEmail}` : ''}
            </span>
          </div>

          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl uppercase tracking-tight text-white leading-[1.1]">
            Qui est aux commandes ?
          </h1>
          <p className="text-xs sm:text-sm text-z-muted max-w-md mx-auto">
            Sélectionnez votre profil pour ouvrir le studio Zenith Production.
          </p>
        </header>

        {/* Grille responsive des 3 cartes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 px-2 sm:px-4">
          {profiles.map((profile) => {
            const tokens = STARTER_TOKENS[profile.id];
            const avatar = resolveProfilePhotoUrl(profile.photoUrl);
            const isEditing = editingId === profile.id;
            const isHovered = hoveredId === profile.id;

            return (
              <div
                key={profile.id}
                onClick={() => {
                  if (!isEditing) onSelect(profile, rememberOnDevice);
                }}
                onMouseEnter={() => setHoveredId(profile.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === profile.id ? null : prev))}
                role="button"
                tabIndex={0}
                aria-label={`Entrer sur le profil ${profile.firstName} (${profile.starterLabel})`}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelect(profile, rememberOnDevice);
                  }
                }}
                className="group relative h-[280px] sm:h-[320px] md:h-auto md:aspect-[3/4] w-full max-w-sm mx-auto cursor-pointer focus:outline-none transition-transform duration-300 hover:-translate-y-1.5"
              >
                <ElementCanvas
                  theme={profile.id}
                  paused={isEditing}
                  hovered={isHovered}
                />

                <div
                  className={`relative z-10 h-full w-full rounded-2xl overflow-hidden border bg-[#090D16] transition-colors duration-300 ${tokens.borderClass} ${tokens.hoverBorderClass} ${tokens.ambientGlow} group-focus-visible:ring-2 ${tokens.ringClass}`}
                  style={{ background: avatar ? undefined : tokens.emptyBackdrop }}
                >
                  {/* Photo plein cadre ou fond studio + bouton ajout photo */}
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={profile.firstName}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-8">
                      <span
                        aria-hidden="true"
                        className="font-martyric text-7xl sm:text-8xl text-white/[0.08] leading-none select-none mb-3"
                      >
                        {profile.firstName.charAt(0).toUpperCase()}
                      </span>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={(e) => startEdit(e, profile)}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-medium text-white/90 hover:text-white transition-colors cursor-pointer backdrop-blur-sm"
                        >
                          <ImagePlus size={14} className={tokens.accentText} />
                          <span>+ Ajouter ma photo (Drive)</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Dégradés de lisibilité haut / bas uniquement */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/95 via-black/60 to-transparent" />

                  {/* Barre supérieure : badge Starter discret + bouton d'édition */}
                  <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md font-sub text-[10px] font-semibold uppercase tracking-[0.16em] ${tokens.badgeClass}`}
                    >
                      <StarterIcon theme={profile.id} size={11} />
                      <span>
                        {profile.starterLabel} · {profile.elementLabel}
                      </span>
                    </span>

                    {!isEditing && (
                      <button
                        type="button"
                        onClick={(e) => startEdit(e, profile)}
                        title="Modifier le prénom ou la photo"
                        aria-label={`Modifier le profil ${profile.firstName}`}
                        className="p-2 rounded-lg bg-black/50 backdrop-blur-md border border-white/10 text-white/75 hover:text-white hover:bg-black/75 transition-colors cursor-pointer"
                      >
                        <Edit3 size={14} />
                      </button>
                    )}
                  </div>

                  {/* Pied de carte : Prénom + action */}
                  {!isEditing && (
                    <div className="absolute bottom-4 inset-x-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-2xl sm:text-3xl text-white tracking-tight leading-none truncate">
                          {profile.firstName}
                        </p>
                        <p className="mt-1.5 font-sub text-[10px] uppercase tracking-[0.2em] text-white/65 group-hover:text-white/95 transition-colors">
                          Ouvrir le studio
                        </p>
                      </div>
                      <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white/80 group-hover:bg-white/20 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0">
                        <ArrowRight size={14} />
                      </span>
                    </div>
                  )}

                  {/* Édition inline prénom + lien Google Drive */}
                  {isEditing && (
                    <div
                      className="absolute inset-0 bg-[#070A12]/92 backdrop-blur-md p-5 flex flex-col justify-center gap-3.5 text-left z-20"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <p className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue">
                        Personnaliser le profil
                      </p>

                      <div className="space-y-1">
                        <label
                          htmlFor={`profile-name-${profile.id}`}
                          className="text-[10px] uppercase font-bold tracking-widest text-z-muted"
                        >
                          Prénom
                        </label>
                        <input
                          id={`profile-name-${profile.id}`}
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="Votre prénom"
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`profile-photo-${profile.id}`}
                          className="text-[10px] uppercase font-bold tracking-widest text-z-muted"
                        >
                          Photo (Lien Google Drive)
                        </label>
                        <input
                          id={`profile-photo-${profile.id}`}
                          type="text"
                          value={draftPhoto}
                          onChange={(e) => setDraftPhoto(e.target.value)}
                          placeholder="https://drive.google.com/file/d/..."
                          className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2 text-xs text-white focus:border-z-blue focus:outline-none"
                        />
                      </div>

                      {saveError && (
                        <p className="text-[11px] text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-2.5 py-1.5">
                          {saveError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(null);
                          }}
                          className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-z-muted hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <X size={13} /> Annuler
                        </button>
                        <button
                          type="button"
                          disabled={isSavingProfile}
                          onClick={(e) => saveEdit(e, profile.id)}
                          className="px-3.5 py-2 rounded-lg bg-z-blue hover:bg-z-blue/90 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Check size={13} /> {isSavingProfile ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Option de mémorisation sur l'appareil */}
        <footer className="flex justify-center pt-1">
          <label className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 hover:border-white/20 cursor-pointer select-none transition-colors">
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
        </footer>
      </div>
    </div>
  );
}

'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Trophy,
  RotateCcw,
  Play,
  ArrowUp,
  ArrowDown,
  Award,
  Sparkles,
} from 'lucide-react';
import {
  startGameRun,
  submitGameScore,
  validateGamePseudoServer,
  type LeaderboardEntry,
  type SubmitScoreResult,
} from '@/app/actions/gameLeaderboard';
import { validateInstaPseudo } from '@/lib/pseudoModeration';

interface ZenithRunnerGameProps {
  initialLeaderboard: LeaderboardEntry[];
  season: string;
  initialContestArchived: boolean;
  initialEndsAt: string | null;
  initialEditionLabel: string;
}

function formatParisResetDate(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const date = new Date(ms);
  const dayMonth = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'short',
  }).format(date);
  const timeParts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hh = timeParts.find((p) => p.type === 'hour')?.value ?? '23';
  const mm = timeParts.find((p) => p.type === 'minute')?.value ?? '59';
  return `${dayMonth} à ${hh}h${mm}`;
}

function LeaderboardBlock({
  entries,
  editionLabel,
  isContestArchived,
  endsAtLabel,
  maxItems = 3,
}: {
  entries: LeaderboardEntry[];
  editionLabel: string;
  isContestArchived: boolean;
  endsAtLabel: string | null;
  maxItems?: number;
}) {
  const visibleEntries = entries.slice(0, maxItems);

  return (
    <>
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <span className="inline-flex items-center gap-1.5 font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue truncate">
          <Trophy size={13} className="shrink-0" /> Top {maxItems} • {editionLabel}
        </span>
        {isContestArchived ? (
          <span className="font-sub text-[10px] font-bold uppercase tracking-wider text-amber-400 shrink-0">
            Archivé
          </span>
        ) : endsAtLabel ? (
          <span className="font-body text-[10px] text-z-muted shrink-0">
            Reset le {endsAtLabel}
          </span>
        ) : null}
      </div>

      {visibleEntries.length > 0 ? (
        <ol className="space-y-1.5">
          {visibleEntries.map((entry, idx) => (
            <li
              key={`${entry.pseudo}-${idx}`}
              className="flex items-center justify-between text-xs font-body bg-z-bg/60 px-2.5 py-1.5 rounded-lg border border-z-border/60"
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className={`font-sub font-bold text-[10px] w-5 shrink-0 ${
                    idx === 0
                      ? 'text-amber-400'
                      : idx === 1
                      ? 'text-slate-300'
                      : idx === 2
                      ? 'text-amber-600'
                      : 'text-z-muted'
                  }`}
                >
                  #{idx + 1}
                </span>
                <span className="text-white font-medium truncate">
                  {entry.pseudo}
                </span>
              </span>
              <span className="font-sub font-bold text-z-blue tabular-nums shrink-0 ml-2">
                {entry.score} m
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs font-body text-z-muted py-3 text-center">
          Aucun score enregistré cette saison. Soyez le premier !
        </p>
      )}
    </>
  );
}

type GamePhase = 'pseudo' | 'playing' | 'gameover';
type ObstacleKind = 'tripod' | 'pelicase' | 'rig' | 'drone';

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  passed: boolean;
}

const CANVAS_W = 840;
const CANVAS_H = 300;
const GROUND_Y = 248;
const GRAVITY = 0.72;
const JUMP_FORCE = -13.2;
const PLAYER_X = 76;
const STAND_W = 42;
const STAND_H = 54;
const DUCK_W = 52;
const DUCK_H = 32;
const PSEUDO_STORAGE_KEY = 'zenith_runner_pseudo';

/**
 * Mini-jeu Easter Egg "Zenith Run" inspiré du T-Rex Chrome,
 * revisité en pixel art autour d'un vidéaste et de matériel audiovisuel.
 */
export default function ZenithRunnerGame({
  initialLeaderboard,
  season,
  initialContestArchived,
  initialEndsAt,
  initialEditionLabel,
}: ZenithRunnerGameProps) {
  const [phase, setPhase] = useState<GamePhase>('pseudo');
  const [contestArchived, setContestArchived] = useState(initialContestArchived);
  const [endsAt, setEndsAt] = useState<string | null>(initialEndsAt);
  const [editionLabel, setEditionLabel] = useState(initialEditionLabel);
  const endsAtLabel = formatParisResetDate(endsAt);
  const [pseudo, setPseudo] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return sessionStorage.getItem(PSEUDO_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [pseudoError, setPseudoError] = useState<string | null>(null);
  const [isCheckingPseudo, setIsCheckingPseudo] = useState(false);

  const trimmedHandle = pseudo.trim().replace(/^@+/, '');
  const liveValidation =
    trimmedHandle.length > 0 ? validateInstaPseudo(trimmedHandle) : null;
  const liveError =
    pseudoError ||
    (liveValidation &&
    !liveValidation.valid &&
    (trimmedHandle.length >= 2 || /[^a-zA-Z0-9._]/.test(trimmedHandle))
      ? liveValidation.error ?? 'Identifiant invalide.'
      : null);
  const isPseudoInvalid = Boolean(liveError) || trimmedHandle.length < 2;
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(initialLeaderboard);
  const [distance, setDistance] = useState(0);
  const [personalBest, setPersonalBest] = useState(0);
  const [gameResult, setGameResult] = useState<SubmitScoreResult | null>(null);
  const [isSavingScore, setIsSavingScore] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<GamePhase>('pseudo');
  const pseudoRef = useRef(pseudo);
  const gameOverAtRef = useRef(0);
  const runTokenPromiseRef = useRef<Promise<string | null> | null>(null);

  const gameStateRef = useRef({
    playerY: GROUND_Y - STAND_H,
    vy: 0,
    isJumping: false,
    isDucking: false,
    speed: 6.4,
    distancePx: 0,
    frame: 0,
    nextSpawnIn: 45,
    obstacles: [] as Obstacle[],
    groundOffset: 0,
    stars: Array.from({ length: 24 }, (_, i) => ({
      x: (i * 97) % CANVAS_W,
      y: 22 + ((i * 53) % 130),
      size: i % 3 === 0 ? 3 : 2,
      speed: 0.25 + (i % 4) * 0.15,
    })),
  });

  const resetAndStart = useCallback((playerPseudo: string) => {
    const s = gameStateRef.current;
    s.playerY = GROUND_Y - STAND_H;
    s.vy = 0;
    s.isJumping = false;
    s.isDucking = false;
    s.speed = 6.4;
    s.distancePx = 0;
    s.frame = 0;
    s.nextSpawnIn = 40;
    s.obstacles = [];
    s.groundOffset = 0;

    pseudoRef.current = playerPseudo;
    phaseRef.current = 'playing';
    runTokenPromiseRef.current = startGameRun(playerPseudo);
    setDistance(0);
    setGameResult(null);
    setPhase('playing');
  }, []);

  const triggerJump = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const s = gameStateRef.current;
    if (!s.isJumping) {
      s.isJumping = true;
      s.isDucking = false;
      s.vy = JUMP_FORCE;
    }
  }, []);

  const setDuck = useCallback((ducking: boolean) => {
    if (phaseRef.current !== 'playing') return;
    const s = gameStateRef.current;
    s.isDucking = ducking;
    if (ducking && s.isJumping && s.vy < 6) {
      s.vy = 6; // Chute rapide en plein saut
    }
  }, []);

  const handleGameOver = useCallback(async (finalMeters: number) => {
    phaseRef.current = 'gameover';
    gameOverAtRef.current = performance.now();
    setPhase('gameover');
    setDistance(finalMeters);
    setIsSavingScore(true);

    const runToken = runTokenPromiseRef.current
      ? await runTokenPromiseRef.current
      : null;
    runTokenPromiseRef.current = null;

    const res = await submitGameScore(pseudoRef.current, finalMeters, runToken);
    setLeaderboard(res.top10);
    setPersonalBest(res.personalBest);
    setContestArchived(res.isContestArchived);
    setEndsAt(res.endsAt);
    setEditionLabel(res.editionLabel);
    setGameResult(res);
    setIsSavingScore(false);
  }, []);

  // Contrôles clavier (Espace / Flèche Haut / W pour sauter, Flèche Bas / S pour se baisser)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (phaseRef.current === 'pseudo') return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (phaseRef.current === 'gameover') {
          if (performance.now() - gameOverAtRef.current >= 500) {
            resetAndStart(pseudoRef.current);
          }
        } else {
          triggerJump();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        setDuck(true);
      } else if (e.code === 'Enter' && phaseRef.current === 'gameover') {
        e.preventDefault();
        if (performance.now() - gameOverAtRef.current >= 500) {
          resetAndStart(pseudoRef.current);
        }
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        setDuck(false);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [resetAndStart, setDuck, triggerJump]);

  // Boucle de jeu 60fps
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const elapsedMs = now - lastTime;
      if (elapsedMs <= 0) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dtScale = Math.min(elapsedMs / 16.6667, 2.2);
      lastTime = now;

      const s = gameStateRef.current;

      if (phaseRef.current === 'playing') {
        s.frame += 1;
        s.speed = Math.min(13.8, 6.4 + (s.distancePx / 1600) * 0.45);
        const move = s.speed * dtScale;
        s.distancePx += move;
        s.groundOffset = (s.groundOffset + move) % 32;

        const currentMeters = Math.floor(s.distancePx / 14);
        if (s.frame % 3 === 0) {
          setDistance(currentMeters);
        }

        // Physique du joueur
        const activeH = s.isDucking && !s.isJumping ? DUCK_H : STAND_H;
        const activeW = s.isDucking && !s.isJumping ? DUCK_W : STAND_W;

        if (s.isJumping) {
          s.vy += GRAVITY * dtScale;
          s.playerY += s.vy * dtScale;
          if (s.playerY >= GROUND_Y - activeH) {
            s.playerY = GROUND_Y - activeH;
            s.vy = 0;
            s.isJumping = false;
          }
        } else {
          s.playerY = GROUND_Y - activeH;
        }

        // Étoiles parallax
        for (const star of s.stars) {
          star.x -= star.speed * dtScale;
          if (star.x < 0) star.x = CANVAS_W;
        }

        // Génération d'obstacles
        s.nextSpawnIn -= dtScale;
        if (s.nextSpawnIn <= 0) {
          const canSpawnDrone = currentMeters >= 60;
          const roll = Math.random();
          let obs: Obstacle;

          if (canSpawnDrone && roll < 0.3) {
            const droneHeights = [GROUND_Y - 34, GROUND_Y - 62, GROUND_Y - 88];
            const droneY = droneHeights[Math.floor(Math.random() * droneHeights.length)];
            obs = { kind: 'drone', x: CANVAS_W + 20, y: droneY, w: 46, h: 24, passed: false };
          } else if (roll < 0.56) {
            obs = { kind: 'tripod', x: CANVAS_W + 20, y: GROUND_Y - 48, w: 30, h: 48, passed: false };
          } else if (roll < 0.8) {
            obs = { kind: 'pelicase', x: CANVAS_W + 20, y: GROUND_Y - 36, w: 44, h: 36, passed: false };
          } else {
            obs = { kind: 'rig', x: CANVAS_W + 20, y: GROUND_Y - 52, w: 50, h: 52, passed: false };
          }

          s.obstacles.push(obs);
          const minGap = Math.max(36, 72 - s.speed * 2.5);
          s.nextSpawnIn = minGap + Math.random() * 38;
        }

        // Déplacement & collision
        const pBox = {
          x: PLAYER_X + 7,
          y: s.playerY + 5,
          w: activeW - 14,
          h: activeH - 10,
        };

        for (let i = s.obstacles.length - 1; i >= 0; i--) {
          const o = s.obstacles[i];
          o.x -= move;

          const oBox = {
            x: o.x + 4,
            y: o.y + 4,
            w: o.w - 8,
            h: o.h - 8,
          };

          const hit =
            pBox.x < oBox.x + oBox.w &&
            pBox.x + pBox.w > oBox.x &&
            pBox.y < oBox.y + oBox.h &&
            pBox.y + pBox.h > oBox.y;

          if (hit) {
            void handleGameOver(currentMeters);
            break;
          }

          if (o.x + o.w < -40) {
            s.obstacles.splice(i, 1);
          }
        }
      }

      drawScene(ctx, s);
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [handleGameOver]);

  async function handleStartSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isCheckingPseudo) return;

    const localValidation = validateInstaPseudo(pseudo);
    if (!localValidation.valid) {
      setPseudoError(localValidation.error || 'Identifiant Instagram invalide.');
      return;
    }

    setIsCheckingPseudo(true);
    setPseudoError(null);

    const serverValidation = await validateGamePseudoServer(localValidation.pseudo);
    setIsCheckingPseudo(false);

    if (!serverValidation.valid) {
      setPseudoError(serverValidation.error || 'Ce pseudonyme n’est pas autorisé.');
      return;
    }

    setPseudo(serverValidation.pseudo);
    try {
      sessionStorage.setItem(PSEUDO_STORAGE_KEY, serverValidation.pseudo);
    } catch {
      // Ignore
    }
    resetAndStart(serverValidation.pseudo);
  }

  return (
    <div className="min-h-screen bg-z-bg text-z-text pt-28 pb-16 px-4 sm:px-6 flex flex-col items-center">
      <div className="w-full max-w-5xl space-y-6">
        {/* Barre supérieure : Retour, Score courant & Top 3 en haut à droite */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
          <div className="md:col-span-4 p-4 rounded-2xl bg-z-card border border-z-border flex flex-col justify-between gap-3">
            <Link
              href="/about"
              className="inline-flex items-center gap-2 text-[11px] font-sub font-bold uppercase tracking-widest text-z-blue hover:text-white transition-colors self-start"
            >
              <ArrowLeft size={14} /> Retour à À propos
            </Link>
            <div>
              <p className="font-sub text-[10px] uppercase tracking-[0.25em] text-z-muted">
                Zenith Run · Saison {season}
              </p>
              <p suppressHydrationWarning className="font-display font-bold text-xl uppercase text-white mt-0.5">
                {pseudo || 'Vidéaste'}
              </p>
            </div>
          </div>

          <div className="md:col-span-4 p-4 rounded-2xl bg-z-card border border-z-blue/25 flex flex-col items-center justify-center text-center">
            <span className="font-sub text-[10px] uppercase tracking-[0.3em] text-z-blue font-bold">
              Distance parcourue
            </span>
            <p className="font-display font-bold text-4xl sm:text-5xl text-white tabular-nums mt-1">
              {distance} <span className="text-z-blue text-2xl">m</span>
            </p>
          </div>

          {/* Top 3 en haut à droite */}
          <div className="md:col-span-4 p-4 rounded-2xl bg-z-card border border-z-border">
            <LeaderboardBlock
              entries={leaderboard}
              editionLabel={editionLabel}
              isContestArchived={contestArchived}
              endsAtLabel={endsAtLabel}
              maxItems={3}
            />
          </div>
        </div>

        {/* Zone de jeu Canvas */}
        <div className="relative rounded-2xl border border-z-blue/25 bg-[#080810] overflow-hidden shadow-2xl select-none">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={(e) => {
              if (phase === 'playing') {
                e.preventDefault();
                triggerJump();
              }
            }}
            className="w-full h-[200px] sm:h-auto object-contain block cursor-pointer touch-none select-none"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>

        {/* Modale de saisie du pseudonyme avant la partie (plein écran sur mobile & desktop) */}
        {phase === 'pseudo' && (
          <div className="fixed inset-0 bg-z-bg/85 backdrop-blur-md flex items-center justify-center p-4 z-1000 overflow-y-auto">
            <form
              onSubmit={handleStartSubmit}
              className="w-full max-w-md md:max-w-3xl p-6 sm:p-8 rounded-2xl bg-z-card border border-z-blue/30 shadow-2xl my-auto grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
            >
              <div className="md:col-span-7 space-y-5">
                <div className="text-center md:text-left space-y-2">
                  <span className="font-sub text-[10px] font-bold uppercase tracking-[0.35em] text-z-blue block">
                    Easter Egg Studio
                  </span>
                  <h1 className="font-display font-bold text-3xl uppercase tracking-wide text-white">
                    Zenith <span className="text-glow">Run</span>
                  </h1>
                  <p className="font-body text-xs text-z-muted leading-relaxed">
                    Évitez les trépieds, caméras et drones FPV. Entrez votre <strong className="text-white">@ Instagram</strong> pour participer.
                  </p>

                  {contestArchived ? (
                    <div className="mt-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-left space-y-1">
                      <p className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
                        Concours clôturé &amp; archivé{endsAtLabel ? ` (${endsAtLabel})` : ''}
                      </p>
                      <p className="font-body text-[11px] text-z-text/80 leading-relaxed">
                        Le classement est figé pour le tirage au sort. Vous pouvez toujours jouer librement pour le fun, mais les nouveaux scores ne sont plus enregistrés.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2 p-3 rounded-xl bg-z-blue/10 border border-z-blue/25 text-left space-y-1">
                      <p className="font-sub text-[10px] font-bold uppercase tracking-[0.2em] text-z-blue">
                        {endsAtLabel ? `Reset / Clôture le ${endsAtLabel}` : editionLabel}
                      </p>
                      <p className="font-body text-[11px] text-z-text/80 leading-relaxed">
                        Seuls les joueurs ayant renseigné leur <strong className="text-white">@ Instagram exact</strong>, suivi la page de <strong className="text-white">Zenith Production</strong> et laissé un commentaire avec ce même compte{endsAtLabel ? ` avant le ${endsAtLabel}` : ''} pourront participer au tirage au sort.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="runner-pseudo"
                    className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-1 block"
                  >
                    Pseudo Instagram
                  </label>
                  <div
                    className={`flex items-center bg-z-bg border rounded-lg px-3 py-2.5 transition-colors gap-2 ${
                      liveError
                        ? 'border-red-500/80 focus-within:border-red-500'
                        : liveValidation?.valid
                        ? 'border-emerald-500/50 focus-within:border-z-blue'
                        : 'border-z-border focus-within:border-z-blue'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-md border text-white text-xs font-bold shrink-0 transition-colors ${
                        liveError
                          ? 'bg-red-500/20 border-red-500/60 text-red-300'
                          : 'bg-z-blue/20 border-z-blue/50'
                      }`}
                    >
                      @
                    </span>
                    <input
                      id="runner-pseudo"
                      type="text"
                      required
                      maxLength={31}
                      value={pseudo.replace(/^@+/, '')}
                      onChange={(e) => {
                        setPseudo(e.target.value.replace(/^@+/, ''));
                        if (pseudoError) setPseudoError(null);
                      }}
                      placeholder="Ex : alex_fpv"
                      autoFocus
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full bg-transparent text-sm text-white placeholder:text-z-muted/40 focus:outline-none"
                    />
                  </div>
                  {liveError ? (
                    <p className="text-xs text-red-400 font-body">{liveError}</p>
                  ) : (
                    <p className="text-[11px] text-z-muted/70 font-body ml-1">
                      Lettres, chiffres, points (.) et underscores (_) uniquement.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isCheckingPseudo || isPseudoInvalid}
                  className="btn-blue w-full py-3.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play size={15} fill="currentColor" />{' '}
                  {isCheckingPseudo ? 'Vérification...' : 'Lancer la partie'}
                </button>
              </div>

              <div className="md:col-span-5 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-white/10 md:pl-6 max-h-96 overflow-y-auto custom-scrollbar">
                <LeaderboardBlock
                  entries={leaderboard}
                  editionLabel={editionLabel}
                  isContestArchived={contestArchived}
                  endsAtLabel={endsAtLabel}
                  maxItems={10}
                />
              </div>
            </form>
          </div>
        )}

        {/* Modale de fin de partie (plein écran sur mobile & desktop) */}
        {phase === 'gameover' && (
          <div className="fixed inset-0 bg-z-bg/85 backdrop-blur-md flex items-center justify-center p-4 z-1000 overflow-y-auto">
            <div className="w-full max-w-md p-6 sm:p-8 rounded-2xl bg-z-card border border-z-blue/30 shadow-2xl space-y-5 text-center my-auto">
              {(gameResult?.isNewPersonalBest || gameResult?.isTop3) && (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-z-blue/15 border border-z-blue/40 text-z-blue text-[10px] font-sub font-bold uppercase tracking-[0.2em] animate-bounce">
                  {gameResult.isTop3 ? (
                    <>
                      <Award size={14} /> Entrée dans le Top 3 !
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} /> Nouveau record personnel !
                    </>
                  )}
                </div>
              )}

              <div>
                <h2 className="font-display font-bold text-3xl uppercase tracking-wide text-white">
                  Tournage interrompu
                </h2>
                <p className="font-body text-xs text-z-muted mt-1">
                  {isSavingScore
                    ? 'Enregistrement du score...'
                    : contestArchived
                    ? `Partie libre — concours archivé${endsAtLabel ? ` depuis le ${endsAtLabel}` : ''}`
                    : `${editionLabel} (${season})`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-z-bg border border-z-border">
                  <p className="font-sub text-[9px] uppercase tracking-widest text-z-muted">
                    Distance
                  </p>
                  <p className="font-display font-bold text-xl text-white mt-1 tabular-nums">
                    {distance} m
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-z-bg border border-z-border">
                  <p className="font-sub text-[9px] uppercase tracking-widest text-z-muted">
                    Record
                  </p>
                  <p className="font-display font-bold text-xl text-z-blue mt-1 tabular-nums">
                    {personalBest || distance} m
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-z-bg border border-z-border">
                  <p className="font-sub text-[9px] uppercase tracking-widest text-z-muted">
                    Position
                  </p>
                  <p className="font-display font-bold text-xl text-white mt-1 tabular-nums">
                    {gameResult?.rank ? `#${gameResult.rank}` : '—'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (performance.now() - gameOverAtRef.current >= 450) {
                      resetAndStart(pseudoRef.current);
                    }
                  }}
                  className="btn-blue flex-1 py-3.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em] cursor-pointer"
                >
                  <RotateCcw size={14} /> Rejouer
                </button>
                <Link
                  href="/about"
                  className="btn-outline flex-1 py-3.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.2em]"
                >
                  Revenir sur le site
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Commandes tactiles (mobile & tablette) + Légende clavier */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-body text-xs text-z-muted text-center sm:text-left">
            Clavier : <strong className="text-white">Espace / ↑</strong> pour sauter ·{' '}
            <strong className="text-white">↓</strong> pour se baisser
          </p>

          <div className="flex items-center gap-3 w-full sm:w-auto select-none">
            <button
              type="button"
              onPointerDown={() => setDuck(true)}
              onPointerUp={() => setDuck(false)}
              onPointerLeave={() => setDuck(false)}
              onPointerCancel={() => setDuck(false)}
              className="flex-1 sm:flex-initial px-6 py-4 rounded-xl bg-z-card border border-z-border active:border-z-blue active:bg-z-blue/15 text-xs font-sub font-bold uppercase tracking-widest text-white flex items-center justify-center gap-2 touch-none cursor-pointer"
            >
              <ArrowDown size={16} className="text-z-blue" /> Se baisser
            </button>
            <button
              type="button"
              onPointerDown={triggerJump}
              className="flex-1 sm:flex-initial px-6 py-4 rounded-xl bg-z-blue/15 border border-z-blue/40 active:bg-z-blue text-xs font-sub font-bold uppercase tracking-widest text-white flex items-center justify-center gap-2 touch-none cursor-pointer"
            >
              <ArrowUp size={16} /> Sauter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Rendu pixel-art complet de la scène (fond, sol, vidéaste Z, matériel & drones FPV).
 */
function drawScene(
  ctx: CanvasRenderingContext2D,
  s: {
    playerY: number;
    isJumping: boolean;
    isDucking: boolean;
    frame: number;
    obstacles: Obstacle[];
    groundOffset: number;
    stars: Array<{ x: number; y: number; size: number; speed: number }>;
  }
) {
  // Fond studio sombre
  ctx.fillStyle = '#080810';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Étoiles pixelisées
  for (const star of s.stars) {
    ctx.fillStyle = star.size === 3 ? 'rgba(0,123,255,0.45)' : 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.floor(star.x), Math.floor(star.y), star.size, star.size);
  }

  // Ligne de sol Zenith Blue + repères défilants
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(0, GROUND_Y, CANVAS_W, 2);

  ctx.fillStyle = 'rgba(0, 123, 255, 0.25)';
  for (let x = -s.groundOffset; x < CANVAS_W; x += 32) {
    ctx.fillRect(Math.floor(x), GROUND_Y + 8, 12, 2);
    ctx.fillRect(Math.floor(x + 18), GROUND_Y + 16, 6, 2);
  }

  // Obstacles
  for (const o of s.obstacles) {
    if (o.kind === 'tripod') drawTripodCamera(ctx, o.x, o.y);
    else if (o.kind === 'pelicase') drawPelicase(ctx, o.x, o.y);
    else if (o.kind === 'rig') drawStudioRig(ctx, o.x, o.y);
    else drawFpvDrone(ctx, o.x, o.y, s.frame);
  }

  // Vidéaste (avec logo Z dans le dos)
  drawVideographer(
    ctx,
    PLAYER_X,
    s.playerY,
    s.isDucking && !s.isJumping,
    s.isJumping,
    s.frame
  );
}

function drawVideographer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ducking: boolean,
  jumping: boolean,
  frame: number
) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  const step = Math.floor(frame / 6) % 2;

  if (ducking) {
    // Corps penché en avant (52x32)
    ctx.fillStyle = '#1E2436'; // Veste
    ctx.fillRect(px + 6, py + 8, 28, 14);
    // Logo Z bleu dans le dos
    ctx.fillStyle = '#007BFF';
    ctx.fillRect(px + 9, py + 11, 8, 2);
    ctx.fillRect(px + 13, py + 13, 2, 2);
    ctx.fillRect(px + 11, py + 15, 2, 2);
    ctx.fillRect(px + 9, py + 17, 8, 2);
    // Tête + casquette
    ctx.fillStyle = '#F3D2B3';
    ctx.fillRect(px + 32, py + 4, 10, 10);
    ctx.fillStyle = '#007BFF';
    ctx.fillRect(px + 31, py + 2, 13, 3);
    // Caméra tenue devant
    ctx.fillStyle = '#2B3248';
    ctx.fillRect(px + 38, py + 12, 12, 8);
    ctx.fillStyle = '#007BFF';
    ctx.fillRect(px + 48, py + 14, 4, 4);
    // Jambes
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(px + 10 + (step ? 2 : 0), py + 22, 6, 10);
    ctx.fillRect(px + 22 - (step ? 2 : 0), py + 22, 6, 10);
    return;
  }

  // Tête + casquette
  ctx.fillStyle = '#F3D2B3';
  ctx.fillRect(px + 14, py + 4, 12, 12);
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 12, py + 1, 16, 4);

  // Veste du vidéaste
  ctx.fillStyle = '#1E2436';
  ctx.fillRect(px + 6, py + 16, 22, 22);

  // Logo "Z" Zenith Blue dans le dos
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 9, py + 20, 8, 2);
  ctx.fillRect(px + 13, py + 22, 2, 2);
  ctx.fillRect(px + 11, py + 24, 2, 2);
  ctx.fillRect(px + 9, py + 26, 8, 2);

  // Caméra portée à l'épaule / devant
  ctx.fillStyle = '#2B3248';
  ctx.fillRect(px + 24, py + 15, 14, 10);
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 38, py + 17, 4, 6); // Objectif
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(px + 26, py + 17, 2, 2); // Voyant REC

  // Jambes animées
  ctx.fillStyle = '#94A3B8';
  if (jumping) {
    ctx.fillRect(px + 9, py + 38, 6, 12);
    ctx.fillRect(px + 20, py + 36, 6, 12);
  } else if (step === 0) {
    ctx.fillRect(px + 9, py + 38, 6, 16);
    ctx.fillRect(px + 20, py + 38, 6, 12);
  } else {
    ctx.fillRect(px + 9, py + 38, 6, 12);
    ctx.fillRect(px + 20, py + 38, 6, 16);
  }
}

function drawTripodCamera(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  // Caméra sur rotule
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(px + 6, py, 18, 12);
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 2, py + 3, 4, 6); // Objectif
  // Tête de trépied
  ctx.fillStyle = '#475569';
  ctx.fillRect(px + 11, py + 12, 8, 6);
  // Pieds du trépied
  ctx.fillStyle = '#64748B';
  ctx.fillRect(px + 13, py + 18, 4, 30);
  ctx.fillRect(px + 6, py + 24, 4, 24);
  ctx.fillRect(px + 20, py + 24, 4, 24);
}

function drawPelicase(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  // Moniteur posé dessus
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(px + 10, py, 24, 14);
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 13, py + 3, 18, 8);
  // Valise Pelicase
  ctx.fillStyle = '#334155';
  ctx.fillRect(px + 2, py + 14, 40, 22);
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 8, py + 16, 4, 4);
  ctx.fillRect(px + 32, py + 16, 4, 4);
}

function drawStudioRig(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  // Projecteur LED
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(px + 2, py + 4, 16, 16);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(px + 5, py + 7, 10, 10);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(px + 8, py + 20, 4, 32);
  // Caméra à côté
  drawTripodCamera(ctx, px + 22, py + 4);
}

function drawFpvDrone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number
) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  const spin = Math.floor(frame / 2) % 2;

  // Hélices animées
  ctx.fillStyle = '#94A3B8';
  if (spin === 0) {
    ctx.fillRect(px, py + 2, 16, 3);
    ctx.fillRect(px + 30, py + 2, 16, 3);
  } else {
    ctx.fillRect(px + 4, py + 2, 8, 3);
    ctx.fillRect(px + 34, py + 2, 8, 3);
  }
  // Moteurs
  ctx.fillStyle = '#475569';
  ctx.fillRect(px + 6, py + 5, 4, 5);
  ctx.fillRect(px + 36, py + 5, 4, 5);
  // Châssis FPV
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(px + 6, py + 10, 34, 8);
  // Caméra HD embarquée + LED Zenith
  ctx.fillStyle = '#007BFF';
  ctx.fillRect(px + 14, py + 18, 12, 6);
  ctx.fillStyle = frame % 16 < 8 ? '#EF4444' : '#38BDF8';
  ctx.fillRect(px + 28, py + 12, 4, 4);
}

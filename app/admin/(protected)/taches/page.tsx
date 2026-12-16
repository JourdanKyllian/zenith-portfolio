'use client';

import { useEffect, useState, useCallback } from 'react';
import {
  Kanban,
  Plus,
  Flame,
  Droplets,
  Sprout,
  Users,
  Clock,
  Trash2,
  X,
  Loader2,
  GripVertical,
  ArrowRight,
  ArrowLeft,
  History,
  ChevronDown,
  FileText,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import Toast from '@/components/ui/Toast';
import ConfirmModal from '@/components/ui/ConfirmModal';
import RichTextEditor from '@/components/admin/RichTextEditor';
import {
  ACTIVE_PROFILE_STORAGE_KEY,
  loadTeamProfiles,
  type StarterTheme,
} from '@/components/admin/AdminProfileSelector';
import {
  upsertAdminTask,
  moveAdminTask,
  deleteAdminTask,
  purgeExpiredDoneTasks,
  type AdminTask,
  type TaskAssignee,
  type TaskStatus,
} from '@/app/actions/tasks';

const TASK_COLUMNS =
  'id, title, description_html, status, assignee, created_by, history, done_at, created_at, updated_at';

function formatDoneCountdown(doneAt: string | null | undefined): string | null {
  if (!doneAt) return null;
  const elapsed = Date.now() - new Date(doneAt).getTime();
  if (Number.isNaN(elapsed)) return null;
  const remainingMs = 4 * 24 * 60 * 60 * 1000 - elapsed;
  if (remainingMs <= 0) return 'Suppression imminente';
  if (remainingMs < 24 * 60 * 60 * 1000) {
    const hours = Math.max(1, Math.ceil(remainingMs / (60 * 60 * 1000)));
    return `Suppr. dans ${hours}h`;
  }
  const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
  return `Suppr. dans ${days}j`;
}

const COLUMNS: { id: TaskStatus; title: string; subtitle: string; accent: string }[] = [
  { id: 'todo', title: 'À faire', subtitle: 'Boîte d’idées & missions ouvertes', accent: 'border-z-blue/40 text-z-blue' },
  { id: 'in_progress', title: 'En cours', subtitle: 'Production active', accent: 'border-amber-400/40 text-amber-400' },
  { id: 'done', title: 'Fait', subtitle: 'Archives terminées', accent: 'border-emerald-400/40 text-emerald-400' },
];

const ASSIGNEES: {
  id: TaskAssignee;
  theme: StarterTheme | 'team';
  badgeClass: string;
}[] = [
  { id: 'Morgan', theme: 'fire', badgeClass: 'bg-orange-500/15 border-orange-400/40 text-orange-300' },
  { id: 'Axel', theme: 'water', badgeClass: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300' },
  { id: 'Gabin', theme: 'grass', badgeClass: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300' },
  { id: 'Équipe', theme: 'team', badgeClass: 'bg-white/10 border-white/20 text-z-text' },
];

function AssigneeIcon({ assignee, size = 12 }: { assignee: TaskAssignee; size?: number }) {
  if (assignee === 'Morgan') return <Flame size={size} />;
  if (assignee === 'Axel') return <Droplets size={size} />;
  if (assignee === 'Gabin') return <Sprout size={size} />;
  return <Users size={size} />;
}

function getAssigneeStyle(assignee: TaskAssignee): string {
  return ASSIGNEES.find((a) => a.id === assignee)?.badgeClass ?? 'bg-white/10 border-white/20 text-z-text';
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Supprime les balises potentiellement dangereuses d'un fragment HTML riche.
 */
function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Gestionnaire de tâches collaboratif style Trello avec 3 colonnes
 * (À faire, En cours, Fait), filtrage par profil (Morgan, Axel, Gabin),
 * glisser-déposer, description en texte riche et historique horodaté.
 */
export default function AdminTasksPage() {
  const [tasks, setTasks] = useState<AdminTask[]>([]);
  const [missingTable, setMissingTable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeActor, setActiveActor] = useState<string>('Équipe');
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState<AdminTask | null>(null);
  const [title, setTitle] = useState('');
  const [descriptionHtml, setDescriptionHtml] = useState('');
  const [isModalDescOpen, setIsModalDescOpen] = useState(false);
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [assignee, setAssignee] = useState<TaskAssignee>('Morgan');
  const [isSaving, setIsSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminTask | null>(null);
  const [expandedDescIds, setExpandedDescIds] = useState<Record<number, boolean>>({});

  function toggleDescription(taskId: number, e: React.MouseEvent) {
    e.stopPropagation();
    setExpandedDescIds((prev) => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  }

  const refreshTasks = useCallback(async () => {
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    if (!supabase || !userId) return;
    const { data, error } = await supabase
      .from('tasks')
      .select(TASK_COLUMNS)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      const isMissing =
        error.code === '42P01' || error.message.toLowerCase().includes('tasks');
      setMissingTable(isMissing);
    } else {
      setTasks((data as AdminTask[] | null) || []);
      setMissingTable(false);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    const userId = process.env.NEXT_PUBLIC_PORTFOLIO_USER_ID;
    const profiles = loadTeamProfiles();
    const savedId = window.localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    const currentProfile = profiles.find((p) => p.id === savedId);

    if (!supabase || !userId) return;

    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      await purgeExpiredDoneTasks(session?.access_token);
      if (!active) return;

      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (!active) return;
      if (currentProfile) {
        setActiveActor(currentProfile.firstName);
      }
      if (error) {
        const isMissing =
          error.code === '42P01' || error.message.toLowerCase().includes('tasks');
        setMissingTable(isMissing);
      } else {
        setTasks((data as AdminTask[] | null) || []);
        setMissingTable(false);
      }
      setIsLoading(false);
    })();

    return () => {
      active = false;
    };
  }, []);

  function openNewTaskModal(defaultStatus: TaskStatus = 'todo') {
    setEditingTask(null);
    setTitle('');
    setDescriptionHtml('');
    setIsModalDescOpen(false);
    setStatus(defaultStatus);
    const defaultAssignee: TaskAssignee =
      activeActor === 'Morgan' || activeActor === 'Axel' || activeActor === 'Gabin'
        ? activeActor
        : 'Morgan';
    setAssignee(defaultAssignee);
    setShowModal(true);
  }

  function openEditTaskModal(task: AdminTask) {
    setEditingTask(task);
    setTitle(task.title);
    setDescriptionHtml(task.description_html || '');
    setIsModalDescOpen(false);
    setStatus(task.status);
    setAssignee(task.assignee);
    setShowModal(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    setFeedback(null);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await upsertAdminTask(
      {
        id: editingTask?.id,
        title,
        description_html: sanitizeRichHtml(descriptionHtml),
        status,
        assignee,
        actor: activeActor,
      },
      session?.access_token
    );

    if (res.success) {
      setShowModal(false);
      setFeedback({
        text: editingTask ? 'Tâche mise à jour.' : 'Tâche ajoutée au tableau.',
        type: 'success',
      });
      await refreshTasks();
    } else {
      setFeedback({ text: res.error || 'Erreur lors de la sauvegarde.', type: 'error' });
    }
    setIsSaving(false);
  }

  async function handleMoveTask(taskId: number, targetStatus: TaskStatus) {
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === targetStatus) return;

    const now = new Date().toISOString();
    const statusLabel = COLUMNS.find((c) => c.id === targetStatus)?.title ?? targetStatus;
    const prevLabel = COLUMNS.find((c) => c.id === task.status)?.title ?? task.status;

    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              status: targetStatus,
              done_at: targetStatus === 'done' ? now : null,
              updated_at: now,
              history: [
                {
                  actor: activeActor,
                  action: `a déplacé de « ${prevLabel} » vers « ${statusLabel} »`,
                  timestamp: now,
                },
                ...(t.history || []),
              ],
            }
          : t
      )
    );

    const { data: { session } } = await supabase.auth.getSession();
    const res = await moveAdminTask(taskId, targetStatus, activeActor, session?.access_token);
    if (!res.success) {
      setFeedback({ text: res.error || 'Déplacement impossible.', type: 'error' });
      await refreshTasks();
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setShowModal(false);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await deleteAdminTask(target.id, session?.access_token);
    if (res.success) {
      setTasks((prev) => prev.filter((t) => t.id !== target.id));
      setFeedback({ text: `Tâche « ${target.title} » supprimée.`, type: 'success' });
    } else {
      setFeedback({ text: res.error || 'Suppression impossible.', type: 'error' });
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-2 sm:p-4 space-y-5">
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-z-border pb-4">
        <div>
          <span className="font-sub text-[10px] font-bold uppercase tracking-[0.3em] text-z-blue">
            Organisation &amp; Suivi d&apos;équipe
          </span>
          <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-tight text-white mt-0.5 flex items-center gap-3">
            <Kanban className="text-z-blue" size={26} />
            Gestionnaire de Tâches
          </h1>
          <p className="text-xs text-z-muted mt-0.5">
            Glissez-déposez vos tâches entre <strong>À faire</strong>, <strong>En cours</strong> et <strong>Fait</strong> · Actif : <span className="text-white font-semibold">{activeActor}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={missingTable}
          onClick={() => openNewTaskModal('todo')}
          className="btn-blue px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-1.5 self-start lg:self-auto cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Plus size={15} /> Nouvelle Tâche
        </button>
      </header>

      {feedback && (
        <Toast
          type={feedback.type}
          message={feedback.text}
          onClose={() => setFeedback(null)}
        />
      )}

      {missingTable && (
        <div className="p-5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <p className="font-sub text-xs font-bold uppercase tracking-wider text-amber-400">
            Table tasks manquante dans Supabase
          </p>
          <p className="text-xs text-z-text/80">
            Exécutez le script SQL de création de <code className="text-white">tasks</code> dans Supabase SQL Editor pour activer le tableau de taches.
          </p>
        </div>
      )}

      {/* 3 Colonnes Kanban (À faire / En cours / Fait) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((col, colIdx) => {
          const colTasks = tasks.filter((t) => t.status === col.id);
          const isDropTarget = dragOverCol === col.id;

          return (
            <section
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverCol(col.id);
              }}
              onDragLeave={() => setDragOverCol((prev) => (prev === col.id ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverCol(null);
                if (draggedTaskId !== null) {
                  void handleMoveTask(draggedTaskId, col.id);
                  setDraggedTaskId(null);
                }
              }}
              className={`rounded-2xl bg-z-card/90 border transition-all flex flex-col lg:h-[calc(100vh-17.5rem)] min-h-[340px] ${
                isDropTarget
                  ? 'border-z-blue ring-2 ring-z-blue/30 bg-z-blue/[0.04]'
                  : 'border-z-border'
              }`}
            >
              {/* En-tête colonne */}
              <div className={`px-4 py-3.5 border-b border-z-border flex items-center justify-between gap-2`}>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className={`font-display font-bold text-base uppercase tracking-wider ${col.accent.split(' ')[1]}`}>
                      {col.title}
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-white/5 border border-z-border text-[10px] font-mono text-z-muted tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>
                  <p className="text-[10px] text-z-muted mt-0.5">{col.subtitle}</p>
                </div>

                {col.id === 'todo' && (
                  <button
                    type="button"
                    disabled={missingTable}
                    onClick={() => openNewTaskModal('todo')}
                    title="Ajouter une tâche dans À faire"
                    className="p-2 rounded-lg bg-z-blue/15 border border-z-blue/30 text-z-blue hover:bg-z-blue hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Plus size={14} />
                  </button>
                )}
              </div>

              {/* Liste des cartes */}
              <div className="p-3 space-y-2.5 overflow-y-auto custom-scrollbar flex-1">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-z-bg border border-z-border animate-pulse space-y-2"
                    >
                      <div className="h-4 w-3/4 bg-white/10 rounded" />
                      <div className="h-3 w-1/2 bg-white/5 rounded" />
                    </div>
                  ))
                ) : colTasks.length === 0 ? (
                  <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center p-4 border border-dashed border-z-border/70 rounded-xl text-z-muted/60 text-xs">
                    Déposez une tâche ici
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const lastHistory = task.history?.[0];
                    return (
                      <article
                        key={task.id}
                        draggable
                        onDragStart={() => setDraggedTaskId(task.id)}
                        onDragEnd={() => {
                          setDraggedTaskId(null);
                          setDragOverCol(null);
                        }}
                        onClick={() => openEditTaskModal(task)}
                        className={`group p-3.5 rounded-xl bg-[#0A0F1A] border border-z-border hover:border-z-blue/50 transition-all cursor-grab active:cursor-grabbing space-y-2.5 shadow ${
                          draggedTaskId === task.id ? 'opacity-40 scale-[0.98]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <GripVertical size={13} className="text-z-muted/50 shrink-0" />
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider ${getAssigneeStyle(
                                task.assignee
                              )}`}
                            >
                              <AssigneeIcon assignee={task.assignee} size={11} />
                              {task.assignee}
                            </span>
                          </div>

                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {colIdx > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleMoveTask(task.id, COLUMNS[colIdx - 1].id)}
                                title={`Déplacer vers ${COLUMNS[colIdx - 1].title}`}
                                className="p-1 rounded bg-white/5 hover:bg-white/10 text-z-muted hover:text-white cursor-pointer"
                              >
                                <ArrowLeft size={12} />
                              </button>
                            )}
                            {colIdx < COLUMNS.length - 1 && (
                              <button
                                type="button"
                                onClick={() => void handleMoveTask(task.id, COLUMNS[colIdx + 1].id)}
                                title={`Déplacer vers ${COLUMNS[colIdx + 1].title}`}
                                className="p-1 rounded bg-white/5 hover:bg-white/10 text-z-muted hover:text-white cursor-pointer"
                              >
                                <ArrowRight size={12} />
                              </button>
                            )}
                          </div>
                        </div>

                        <h3 className="font-bold text-sm text-white leading-snug group-hover:text-z-blue transition-colors">
                          {task.title}
                        </h3>

                        {task.description_html &&
                          task.description_html.replace(/<[^>]*>/g, '').trim().length > 0 && (
                            <div
                              className="rounded-lg border border-z-border/60 bg-white/[0.02] overflow-hidden"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(e) => toggleDescription(task.id, e)}
                                aria-expanded={Boolean(expandedDescIds[task.id])}
                                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-medium text-z-muted hover:text-white hover:bg-white/[0.03] transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <FileText size={11} className="text-z-blue shrink-0" />
                                  Description
                                </span>
                                <ChevronDown
                                  size={13}
                                  className={`shrink-0 transition-transform duration-200 ${
                                    expandedDescIds[task.id] ? 'rotate-180 text-z-blue' : ''
                                  }`}
                                />
                              </button>

                              {expandedDescIds[task.id] && (
                                <div
                                  className="px-2.5 pb-2.5 pt-1.5 border-t border-z-border/50 text-xs text-z-muted/90 leading-relaxed max-h-48 overflow-y-auto [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4"
                                  dangerouslySetInnerHTML={{
                                    __html: sanitizeRichHtml(task.description_html),
                                  }}
                                />
                              )}
                            </div>
                          )}

                        <div className="pt-2 border-t border-z-border/60 flex items-center justify-between gap-2 text-[10px] text-z-muted/75">
                          <span className="truncate flex items-center gap-1">
                            <Clock size={10} className="shrink-0" />
                            {lastHistory ? `${lastHistory.actor} · ${formatDateTime(lastHistory.timestamp)}` : formatDateTime(task.updated_at)}
                          </span>
                          {task.status === 'done' && task.done_at && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300/90 font-mono text-[9px]">
                              {formatDoneCountdown(task.done_at)}
                            </span>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* MODALE CRÉATION / ÉDITION / HISTORIQUE */}
      {showModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Détails de la tâche"
        >
          <form
            onSubmit={handleSaveTask}
            className="w-full max-w-2xl max-h-[92dvh] sm:max-h-[90dvh] rounded-2xl bg-z-card border border-z-blue/35 shadow-2xl overflow-hidden flex flex-col my-auto"
          >
            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-z-border flex items-center justify-between bg-white/[0.02]">
              <h2 className="font-sub text-xs font-bold uppercase tracking-[0.2em] text-z-blue">
                {editingTask ? 'Modifier la tâche' : 'Nouvelle tâche'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-z-muted hover:text-white hover:bg-white/5 cursor-pointer"
                aria-label="Fermer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar overscroll-contain">
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                  Titre général *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Montage teaser Châlons Bowling"
                  className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2.5 text-sm font-semibold text-white focus:border-z-blue focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                    Attribuée à
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ASSIGNEES.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setAssignee(a.id)}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                          assignee === a.id
                            ? `${a.badgeClass} shadow`
                            : 'bg-z-bg border-z-border text-z-muted hover:text-white'
                        }`}
                      >
                        <AssigneeIcon assignee={a.id} size={13} />
                        {a.id}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase font-bold tracking-widest text-z-muted ml-0.5">
                    Colonne
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full bg-z-bg border border-z-border rounded-lg px-3 py-2.5 text-sm text-white focus:border-z-blue focus:outline-none"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-z-border bg-z-bg/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsModalDescOpen((prev) => !prev)}
                  aria-expanded={isModalDescOpen}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[10px] uppercase font-bold tracking-widest text-z-muted">
                    <FileText size={13} className="text-z-blue shrink-0" />
                    Description (Texte riche)
                    {descriptionHtml.replace(/<[^>]*>/g, '').trim().length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-z-blue/15 text-z-blue font-mono text-[9px] normal-case tracking-normal">
                        Renseignée
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`text-z-muted shrink-0 transition-transform duration-200 ${
                      isModalDescOpen ? 'rotate-180 text-z-blue' : ''
                    }`}
                  />
                </button>
                {isModalDescOpen && (
                  <div className="p-3 border-t border-z-border">
                    <RichTextEditor value={descriptionHtml} onChange={setDescriptionHtml} />
                  </div>
                )}
              </div>

              {editingTask && editingTask.history && editingTask.history.length > 0 && (
                <div className="pt-2 border-t border-z-border space-y-2">
                  <p className="text-[10px] uppercase font-bold tracking-widest text-z-muted flex items-center gap-1.5">
                    <History size={12} className="text-z-blue" />
                    Historique des actions
                  </p>
                  <ul className="space-y-1.5 max-h-36 overflow-y-auto custom-scrollbar pr-1">
                    {editingTask.history.map((entry, idx) => (
                      <li
                        key={idx}
                        className="text-[11px] text-z-muted bg-z-bg/80 border border-z-border/60 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          <strong className="text-white">{entry.actor}</strong> {entry.action}
                        </span>
                        <span className="font-mono text-[10px] text-z-muted/75 tabular-nums">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-z-border bg-white/[0.02] flex items-center justify-between gap-3">
              {editingTask ? (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(editingTask)}
                  className="px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={13} /> Supprimer
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg bg-white/5 text-xs font-bold uppercase tracking-widest text-z-muted hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-blue px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isSaving && <Loader2 size={14} className="animate-spin" />}
                  {editingTask ? 'Enregistrer' : 'Créer la tâche'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={
          deleteTarget
            ? `Supprimer la tâche « ${deleteTarget.title} » ?`
            : 'Supprimer cette tâche ?'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

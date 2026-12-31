/** Session label, status-tone and relative-time formatting shared by several features. */
import type { Translate } from '../host';
import type { SessionStatusLike } from '../core/snapshot';

export type Tone = 'attention' | 'running' | 'done' | 'idle';

export interface StatusInfo {
  tone: Tone;
  labelKey: string;
  rank: number;
}

export function workspaceLabel(title: string | undefined, t: Translate): string {
  if (!title || title === 'default-workspace') return t('workspace.default');
  return title;
}

export function sessionTitleOf(summary: { title?: string } | null | undefined, t: Translate): string {
  const title = summary && typeof summary.title === 'string' ? summary.title.trim() : '';
  return title || t('session.untitled');
}

export function statusInfo(status: SessionStatusLike | null | undefined, summary: { title?: string; running?: boolean } | null | undefined): StatusInfo {
  const kind = status && status.pendingInteraction ? status.pendingInteraction.kind : undefined;
  if (kind === 'approval') return { tone: 'attention', labelKey: 'status.approval', rank: 4 };
  if (kind === 'plan-review') return { tone: 'attention', labelKey: 'status.plan', rank: 4 };
  if (kind === 'question') return { tone: 'attention', labelKey: 'status.question', rank: 4 };
  const running = status ? status.running : undefined;
  if (running === undefined ? summary && summary.running : running) return { tone: 'running', labelKey: 'status.running', rank: 3 };
  if (status && status.completionUnread) return { tone: 'done', labelKey: 'status.done', rank: 2 };
  return { tone: 'idle', labelKey: 'status.idle', rank: 1 };
}

export function relTime(updatedAt: number | undefined, t: Translate): string {
  if (!updatedAt) return '—';
  const diff = Math.max(0, Date.now() - updatedAt);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return t('time.now');
  if (minutes < 60) return t('time.min', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hour', { n: hours });
  const days = Math.floor(hours / 24);
  /* Past a year, "1635 days" stops telling anyone anything useful. */
  if (days < 365) return t('time.day', { n: days });
  return t('time.year', { n: Math.floor(days / 365) });
}

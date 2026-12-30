/**
 * Module-level flags shared across components (shortcut gating, chat jumps, header drags).
 *
 * These are hot-reload deduplication tokens, not ordinary app state: a client-plugin hot
 * reload can leave listeners from the previous instance alive alongside the new one, so a
 * physical key press or header click may reach both. Marking the event / setting a short
 * timestamp window lets only the first listener act. See LESSONS.md §快捷键 and §原生侧栏、
 * 看板与 HUD 状态 before changing any of these; do not convert them into React state.
 */

export const shortcutState = { suppressed: false };

export const chatJumpState = {
  loading: false,
  lastTarget: null as Element | null,
  lastAt: 0
};

let suppressHeaderClickUntil = 0;

export function suppressHeaderClicks(ms: number): void {
  suppressHeaderClickUntil = Date.now() + ms;
}

export function headerClickBlocked(): boolean {
  return Date.now() < suppressHeaderClickUntil;
}

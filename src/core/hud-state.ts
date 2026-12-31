/**
 * Canonical global presentation state of the floating session list.
 *
 * The HUD is one surface shared by every session. Its collapsed choice and position live in
 * localStorage and are read/written only through this module: session switches and
 * sidebar/board dock-restore both call readHudPresentation() rather than caching a snapshot,
 * so a stale snapshot can never bring back a state left by a different session.
 */
import { HUD_COLLAPSE_KEY, HUD_POS_KEY, HUD_STARTS_KEY } from '../constants';
import { loadJson, saveJson } from './json';

export interface HudPoint {
  x: number;
  y: number;
}

/** `null` means the user has not chosen yet; callers then fall back to `config.hud.defaultCollapsed`. */
export function readHudCollapsed(): boolean | null {
  try {
    const saved = window.localStorage.getItem(HUD_COLLAPSE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch (error) {
    /* ignore */
  }
  return null;
}

export function writeHudCollapsed(next: boolean): void {
  try {
    window.localStorage.setItem(HUD_COLLAPSE_KEY, next ? '1' : '0');
  } catch (error) {
    /* ignore */
  }
}

export function clearHudCollapsed(): void {
  try {
    window.localStorage.removeItem(HUD_COLLAPSE_KEY);
  } catch (error) {
    /* ignore */
  }
}

export function readHudPosition(): HudPoint | null {
  const value = loadJson<HudPoint | null>(HUD_POS_KEY, null);
  return value && typeof value.x === 'number' ? value : null;
}

export function writeHudPosition(point: HudPoint): void {
  saveJson(HUD_POS_KEY, point);
}

/** "Restore defaults" clears every HUD-owned key; the caller dispatches `pbx-hud-reset`. */
export function clearHudState(): void {
  try {
    window.localStorage.removeItem(HUD_COLLAPSE_KEY);
    window.localStorage.removeItem(HUD_POS_KEY);
    window.localStorage.removeItem(HUD_STARTS_KEY);
  } catch (error) {
    /* ignore */
  }
}

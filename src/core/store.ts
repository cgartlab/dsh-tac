/** The plugin's tiny observable store: a shallow snapshot plus subscribe/set/toggle. */
import type { UiStore } from '../types';
import { logEvent } from './log';

export function createUiStore<T extends object>(initial: T): UiStore<T> {
  let snapshot: T = initial;
  const listeners = new Set<() => void>();
  const emit = (): void => {
    for (const listener of listeners) {
      try {
        listener();
      } catch (error) {
        /* One subscriber throwing must not stop the others from updating, but it must not vanish
           either: a component whose subscription throws renders stale state, and without this
           line the log shows nothing while the UI silently stops following the store. */
        logEvent('warn', 'store', 'listener threw', {
          message: String((error && (error as Error).message) || error).slice(0, 200)
        });
      }
    }
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (patch: Partial<T>) => {
      snapshot = Object.assign({}, snapshot, patch);
      emit();
    },
    toggle: (key: keyof T & string) => {
      snapshot = Object.assign({}, snapshot, { [key]: !(snapshot as Record<string, unknown>)[key] } as Partial<T>);
      emit();
    }
  };
}

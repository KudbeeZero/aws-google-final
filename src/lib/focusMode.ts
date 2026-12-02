// Focus mode: while a learner is mid-moment (first question, Daily Run), ambient pop-ups such as the
// agent bubbles stay quiet. Reference-counted so overlapping callers do not clear each other.
import { useSyncExternalStore } from "react";

let holders = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** Enter focus mode; call the returned function to leave it. */
export function enterFocusMode(): () => void {
  holders++;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders = Math.max(0, holders - 1);
    emit();
  };
}

export function useFocusMode(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => holders > 0,
    () => false
  );
}

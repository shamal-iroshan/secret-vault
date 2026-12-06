let clearTimer: ReturnType<typeof setTimeout> | undefined;
let pendingClear = false;

async function clearNow() {
  pendingClear = false;
  try {
    await navigator.clipboard.writeText("");
  } catch {
    // Clipboard writes need document focus; retry the next time we get it.
    pendingClear = true;
    window.addEventListener("focus", () => void clearNow(), { once: true });
  }
}

/**
 * Copies text and schedules the clipboard to be wiped after `clearAfterSeconds`
 * (0 = never). Only one clear is pending at a time.
 */
export async function copyToClipboard(text: string, clearAfterSeconds: number) {
  await navigator.clipboard.writeText(text);
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = undefined;
  pendingClear = false;

  if (clearAfterSeconds > 0) {
    pendingClear = true;
    clearTimer = setTimeout(() => void clearNow(), clearAfterSeconds * 1000);
  }
}

/** Called on lock: wipe immediately if something we copied is still pending. */
export function flushClipboard() {
  if (!pendingClear) return;
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = undefined;
  void clearNow();
}

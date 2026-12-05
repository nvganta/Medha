/** Per-tab, text-only recovery of unsaved draft edits. Never stores photos or data URLs. */
export type RecoveredDraft = { title: string; pages: { id: string; text: string }[]; baseUpdatedAt: string };

const key = (id: string) => `medha:draft:${id}`;

export function recoveryAvailable(): boolean {
  try {
    const k = "medha:probe";
    window.sessionStorage.setItem(k, "1");
    window.sessionStorage.removeItem(k);
    return true;
  } catch { return false; }
}

export function readRecovery(id: string): RecoveredDraft | null {
  try {
    const raw = window.sessionStorage.getItem(key(id));
    if (!raw) return null;
    const v = JSON.parse(raw) as RecoveredDraft;
    if (typeof v?.title !== "string" || !Array.isArray(v.pages) || typeof v.baseUpdatedAt !== "string") return null;
    return { title: v.title, baseUpdatedAt: v.baseUpdatedAt, pages: v.pages.filter((p) => typeof p?.id === "string" && typeof p?.text === "string").map((p) => ({ id: p.id, text: p.text })) };
  } catch { return null; }
}

export function writeRecovery(id: string, d: RecoveredDraft): boolean {
  try {
    const clean: RecoveredDraft = { title: d.title, baseUpdatedAt: d.baseUpdatedAt, pages: d.pages.map((p) => ({ id: p.id, text: p.text })) };
    window.sessionStorage.setItem(key(id), JSON.stringify(clean));
    return true;
  } catch { return false; }
}

export function clearRecovery(id: string) {
  try { window.sessionStorage.removeItem(key(id)); } catch { /* unavailable */ }
}

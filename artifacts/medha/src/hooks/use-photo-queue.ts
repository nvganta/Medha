import { useEffect, useMemo, useState } from "react";
import { MAX_PAGES_TOTAL, PhotoError, preparePhoto, type PreparedPhoto } from "@/lib/photos";

/** Transient, in-memory queue of prepared photos. Photos are dropped only once
 *  their exact UUID appears as a stored page id on the server. */
export function usePhotoQueue(storedIds: string[], localPageCount: number) {
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [preparing, setPreparing] = useState(false);
  const stored = useMemo(() => new Set(storedIds), [storedIds.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setPhotos((p) => (p.some((x) => stored.has(x.id)) ? p.filter((x) => !stored.has(x.id)) : p));
  }, [stored]);

  const room = MAX_PAGES_TOTAL - localPageCount - photos.length;

  const add = async (list: FileList | null): Promise<string[]> => {
    if (!list || list.length === 0) return [];
    const files = Array.from(list);
    const allowed = Math.max(0, room);
    if (allowed === 0) return [`A reading holds at most ${MAX_PAGES_TOTAL} pages.`];
    setPreparing(true);
    const ok: PreparedPhoto[] = []; const errs: string[] = [];
    for (const f of files.slice(0, allowed)) {
      try { ok.push(await preparePhoto(f)); }
      catch (e) { errs.push(e instanceof PhotoError ? e.message : `"${f.name}" could not be prepared.`); }
    }
    if (files.length > allowed) errs.push(`Only ${allowed} more ${allowed === 1 ? "page fits" : "pages fit"} in this reading (max ${MAX_PAGES_TOTAL}).`);
    setPhotos((p) => [...p, ...ok]);
    setPreparing(false);
    return errs;
  };

  const move = (i: number, dir: -1 | 1) => setPhotos((p) => moveItem(p, i, dir));
  const remove = (id: string) => setPhotos((p) => p.filter((x) => x.id !== id));
  const clear = () => setPhotos([]);
  return { photos, preparing, room, add, move, remove, clear, isStored: (id: string) => stored.has(id) };
}

export function moveItem<T>(arr: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir; if (j < 0 || j >= arr.length) return arr;
  const next = arr.slice(); [next[i], next[j]] = [next[j], next[i]]; return next;
}

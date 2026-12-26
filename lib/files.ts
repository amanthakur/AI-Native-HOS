import { useEffect, useSyncExternalStore } from "react";

// The files people add. The record holds a name and a few facts; the file itself lies here, in this browser's own database, so that
// it survives a reload and the next person who signs in on this computer can open it. A hospital would use private storage on a
// server instead, with links that expire. Nothing here checks who asks: only show a file whose record the person may see.

export type Stored = { url: string; type: "pdf" | "image" | "video" };
/** 50 MB. A phone films about half a minute in that. */
export const MAX_FILE = 50 * 1024 * 1024;
export const FILE_TYPES = "application/pdf,.pdf,image/*,video/*";

/** Undefined for anything the app does not take. SVG is left out, because it can carry scripts. */
export function fileType(f: Pick<File, "type" | "name">): Stored["type"] | undefined {
  if (f.type === "application/pdf" || (!f.type && /\.pdf$/i.test(f.name))) return "pdf";
  if (f.type.startsWith("image/") && f.type !== "image/svg+xml") return "image";
  return f.type.startsWith("video/") ? "video" : undefined;
}

const STORE = "files";
let opening: Promise<IDBDatabase> | undefined;
const database = () => (opening ??= new Promise<IDBDatabase>((done, fail) => {
  const ask = indexedDB.open("hospital-os-demo-files", 1);
  ask.onupgradeneeded = () => ask.result.createObjectStore(STORE);
  ask.onsuccess = () => done(ask.result);
  ask.onerror = () => { opening = undefined; fail(ask.error); };
}));
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  return new Promise((done, fail) => {
    const work = db.transaction(STORE, mode);
    const ask = act(work.objectStore(STORE));
    work.oncomplete = () => done(ask.result);
    work.onerror = work.onabort = () => fail(work.error);
  });
}

/** Null: looked for, and not here. */
const open = new Map<string, Stored | null>();
const watchers = new Set<() => void>();
function set(id: string, blob: Blob | undefined, name = "") {
  const old = open.get(id);
  if (old) URL.revokeObjectURL(old.url);
  const type = blob && fileType({ type: blob.type, name });
  open.set(id, blob && type ? { url: URL.createObjectURL(blob), type } : null);
  watchers.forEach((w) => w());
}

export async function keepFile(id: string, file: Blob) {
  try {
    await run("readwrite", (s) => s.put(file, id));
  } catch {
    throw new Error("This browser has no room for the file, or does not let the app keep files. Try a smaller file, or a window that is not private.");
  }
  set(id, file);
}
/** Gives the file back, so that a removal can be undone. */
export async function dropFile(id: string): Promise<Blob | undefined> {
  const file = await run<Blob | undefined>("readonly", (s) => s.get(id)).catch(() => undefined);
  await run("readwrite", (s) => s.delete(id)).catch(() => undefined);
  set(id, undefined);
  return file;
}
export async function dropAllFiles() {
  if (typeof indexedDB === "undefined") return;
  await run("readwrite", (s) => s.clear()).catch(() => undefined);
  for (const id of [...open.keys()]) set(id, undefined);
}

/** Undefined while it looks, null when the file is not in this browser. */
export function useStoredFile(id: string | undefined): Stored | null | undefined {
  const file = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => (id ? open.get(id) : null), () => undefined);
  useEffect(() => {
    if (id && !open.has(id)) void run<Blob | undefined>("readonly", (s) => s.get(id)).catch(() => undefined).then((b) => { if (!open.has(id)) set(id, b); });
  }, [id]);
  return file;
}

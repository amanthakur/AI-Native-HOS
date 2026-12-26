import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { dropAllFiles } from "@/lib/files";
import { createDataset, type Dataset } from "@/lib/mock-data";

// The records on screen. Pages read from here through hooks; only lib/api writes to it.
// In mock mode it is saved in this browser. With a real API it is a cache of what the server sent.

type Db = Dataset & { ready: boolean };
const empty = { seededOn: "", ready: false } as unknown as Db;

/** A new number starts everyone on fresh sample data. The old copy is removed, so it does not fill the browser's storage. */
export const STORAGE_KEY = "hospital-os-demo-v3";

export const useDb = create<Db>()(
  persist(() => empty, {
    name: STORAGE_KEY,
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
    partialize: (s) => ({ ...s, ready: false }),
  }),
);

/** Loads the saved demo, or makes a new one the first time. */
export async function openDemo() {
  try {
    localStorage.removeItem("hospital-os-demo-v2");
    await useDb.persist.rehydrate();
  } catch {
    /* Saved data can't be read, or storage is blocked: start again. */
  }
  if (!useDb.getState().seededOn) resetDemo();
  else useDb.setState({ ready: true });
}

/** Puts every record back to the sample data, with dates placed around today. */
export function resetDemo() {
  void dropAllFiles();
  useDb.setState({ ...createDataset(), ready: true });
}

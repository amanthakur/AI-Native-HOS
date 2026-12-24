import type { Collections, CollectionName, Settings } from "@/types";
import type { Dataset } from "@/lib/mock-data";

/** Everything the app needs from a backend. Mock and REST both implement it. */
export interface Transport {
  load(): Promise<Partial<Dataset>>;
  create<K extends CollectionName>(name: K, input: Omit<Collections[K], "id">): Promise<Collections[K]>;
  update<K extends CollectionName>(name: K, id: string, patch: Partial<Collections[K]>): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
  saveSettings(settings: Settings): Promise<void>;
}

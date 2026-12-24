import type { Collections, CollectionName } from "@/types";
import { useDb } from "@/store/db";
import { nextId } from "./ids";
import type { Transport } from "./transport";

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Stands in for a server: gives new records an ID after a short, realistic wait. */
export const mockTransport: Transport = {
  load: async () => ({}),
  async create<K extends CollectionName>(name: K, input: Omit<Collections[K], "id">) {
    await wait(280);
    return { ...input, id: nextId(name, useDb.getState()[name] as { id: string }[]) } as Collections[K];
  },
  update: async () => wait(120),
  remove: async () => wait(120),
  saveSettings: async () => wait(280),
};

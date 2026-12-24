import type { Collections, CollectionName, Settings } from "@/types";
import { openDemo, useDb } from "@/store/db";
import { toISO } from "@/lib/utils/dates";
import { mockTransport } from "./mock";
import { COLLECTIONS, restTransport } from "./rest";

// The only way records change. Pages call api.patients.create(…); this file talks to the transport
// and keeps the store in step. Setting NEXT_PUBLIC_API_MODE=rest swaps the backend, not the pages.

export const isMock = process.env.NEXT_PUBLIC_API_MODE !== "rest";
const transport = isMock ? mockTransport : restTransport;

type Client<T> = {
  create(input: Omit<T, "id">): Promise<T>;
  /** Shows the change at once, and puts the old record back if the server refuses it. */
  update(id: string, patch: Partial<T>): Promise<void>;
  remove(id: string): Promise<void>;
};

const read = <K extends CollectionName>(name: K) => useDb.getState()[name] as Collections[K][];
const write = <K extends CollectionName>(name: K, list: Collections[K][]) => useDb.setState({ [name]: list });

function client<K extends CollectionName>(name: K): Client<Collections[K]> {
  return {
    async create(input) {
      const saved = await transport.create(name, input);
      write(name, [saved, ...read(name)]);
      return saved;
    },
    async update(id, patch) {
      const before = read(name).find((x) => x.id === id);
      if (!before) return;
      write(name, read(name).map((x) => (x.id === id ? { ...x, ...patch } : x)));
      try {
        await transport.update(name, id, patch);
      } catch (error) {
        write(name, read(name).map((x) => (x.id === id ? before : x)));
        throw error;
      }
    },
    async remove(id) {
      const before = read(name);
      write(name, before.filter((x) => x.id !== id));
      try {
        await transport.remove(name, id);
      } catch (error) {
        write(name, before);
        throw error;
      }
    },
  };
}

export const api = Object.fromEntries(COLLECTIONS.map((c) => [c, client(c)])) as { [K in CollectionName]: Client<Collections[K]> };

export async function saveSettings<K extends keyof Settings>(section: K, value: Settings[K]) {
  const settings = { ...useDb.getState().settings, [section]: value };
  await transport.saveSettings(settings);
  useDb.setState({ settings });
}

/** Fills the store when the app opens. */
export async function loadAll() {
  if (isMock) return openDemo();
  const data = await transport.load();
  useDb.setState({ ...data, seededOn: toISO(new Date()), ready: true });
}

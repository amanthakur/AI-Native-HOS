import type { Dataset } from "@/lib/mock-data";
import { busyTimes, visible } from "@/lib/permissions/scope";
import { toISO } from "@/lib/utils/dates";
import type { Session } from "@/store/session";
import type { Appointment, Collections, CollectionName } from "@/types";

// Everything the assistant can know. It reads through the same limits as the screens, so it can never
// say more than the person could look up themselves.

export type AssistantContext = {
  session: Session;
  now: Date;
  today: string;
  can: Session["can"];
  settings: Dataset["settings"][string] | undefined;
  platform: Dataset["platformSettings"];
  /** A list this person may see, at the branch chosen in the top bar. */
  list: <K extends CollectionName>(name: K) => Collections[K][];
  find: <K extends CollectionName>(name: K, id: string | undefined) => Collections[K] | undefined;
  /** Every booking, without names the person may not see. For free slots. */
  busy: () => Appointment[];
};

export function makeContext(session: Session, db: Dataset, now = new Date()): AssistantContext {
  const cache = new Map<CollectionName, unknown[]>();
  const all = <K extends CollectionName>(name: K) => {
    if (!cache.has(name)) cache.set(name, visible(name, db[name] as Collections[K][], session, db));
    return cache.get(name) as Collections[K][];
  };
  const here = (x: object) => session.branchId === "all" || !("branchId" in x) || !x.branchId || x.branchId === session.branchId;
  return {
    session, now, today: toISO(now), can: session.can, settings: db.settings[session.hospitalId], platform: db.platformSettings,
    list: (name) => (name === "patients" || name === "branches" ? all(name) : all(name).filter(here)),
    find: (name, id) => (id ? all(name).find((x) => x.id === id) : undefined),
    busy: () => busyTimes(session, db),
  };
}

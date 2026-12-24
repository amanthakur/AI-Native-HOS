"use client";

import { useCallback, useMemo } from "react";
import { makeContext } from "@/lib/assistant/context";
import { useAssistant } from "@/store/assistant";
import { useDb } from "@/store/db";
import { useGo, useSession } from "./use-session";

/** Hands a message to the assistant and opens its panel. */
export function useAsk() {
  const ask = useAssistant((s) => s.ask);
  const go = useGo();
  return useCallback((text: string) => void ask(text).then((r) => r?.go && go(r.go.screen, r.go.params)), [ask, go]);
}

/** What the assistant can see right now, for briefings and hints. */
export function useAssistantContext() {
  const session = useSession();
  const db = useDb();
  return useMemo(() => (session && db.ready ? makeContext(session, db) : null), [session, db]);
}

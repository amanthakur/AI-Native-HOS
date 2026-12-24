"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "neev";
import { currentRoute } from "@/components/layout/crumbs";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { insight } from "@/lib/assistant/briefing";
import { useAssistant } from "@/store/assistant";
import { AssistantMark } from "./panel";

const closed = new Set<string>();

/** One line from the assistant under a page's title, when it has something useful to say there. */
export function PageHint() {
  const c = useAssistantContext();
  const ask = useAsk();
  const screen = currentRoute(usePathname())?.screen;
  const open = useAssistant((s) => s.open);
  const [, refresh] = useState(0);
  const hint = c && screen && !closed.has(screen) && !open ? insight(screen, c) : undefined;
  if (!hint) return null;
  return (
    <aside className="hint" aria-label="From the assistant">
      <AssistantMark size={24} />
      <p>{hint.text}</p>
      <Button size="sm" onClick={() => ask(hint.ask)}>{hint.label}</Button>
      <Button size="icon-sm" variant="ghost" icon="close" aria-label="Hide this suggestion" onClick={() => { closed.add(screen!); refresh((n) => n + 1); }} />
    </aside>
  );
}

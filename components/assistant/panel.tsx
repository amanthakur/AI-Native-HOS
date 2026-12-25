"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { expand } from "neev/icons";
import { Button, Drawer, Icon, useMediaQuery, type IconSource } from "neev";
import { currentRoute } from "@/components/layout/crumbs";
import { useAsk, useAssistantContext, useOnAskPage } from "@/hooks/use-assistant";
import { useGo } from "@/hooks/use-session";
import { suggestions } from "@/lib/assistant/answer";
import { insight } from "@/lib/assistant/briefing";
import { useAssistant, useTurns } from "@/store/assistant";
import { Composer } from "./composer";
import { AssistantMark } from "./mark";
import { Thread } from "./thread";

/** Beside the page on a wide screen, over it on a small one. The page stays usable next to it. */
export function AssistantDock() {
  const { open, setOpen, reset } = useAssistant();
  const full = useOnAskPage();
  // Another person, or another hospital, starts with an empty conversation.
  useEffect(() => reset, [reset]);
  const wide = useMediaQuery("(min-width: 1200px)");
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); if (full) document.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus(); else setOpen(!useAssistant.getState().open); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setOpen, full]);
  if (!open || full) return null;
  if (!wide) return <Drawer open onOpenChange={setOpen} title="Assistant"><div className="dock dock--sheet"><Panel /></div></Drawer>;
  return (
    <aside className="dock" aria-label="Assistant">
      <Header onClose={() => setOpen(false)} />
      <Panel />
    </aside>
  );
}

function Header({ onClose }: { onClose: () => void }) {
  const turns = useTurns();
  const start = useAssistant((s) => s.start);
  const go = useGo();
  return (
    <header className="dock__head">
      <AssistantMark size={26} busy={turns.at(-1)?.done === false} />
      <h2>Assistant</h2>
      {turns.length > 0 && <Button size="sm" variant="ghost" icon="plus" onClick={start}>New</Button>}
      <Button size="icon-sm" variant="ghost" icon={expand} aria-label="Open the full chat" onClick={() => go("ask")} />
      <Button size="icon-sm" variant="ghost" icon="close" aria-label="Close the assistant" onClick={onClose} />
    </header>
  );
}

const ICONS: [RegExp, IconSource][] = [[/order|stock|expire/i, "box"], [/confirm|visit|free|book|leave|waiting/i, "calendar"], [/overdue|refund|came in|revenue|pay/i, "rupee"], [/chat|person/i, "chat"], [/approv|agent/i, "spark"], [/task|follow|vital/i, "check-circle"]];
const iconFor = (s: string) => ICONS.find(([r]) => r.test(s))?.[1] ?? "search";

function Panel() {
  const ask = useAsk();
  const turns = useTurns();
  const c = useAssistantContext();
  const route = currentRoute(usePathname());
  if (!c) return null;
  const here = route && insight(route.screen, c);
  const ideas = [...new Set([...(here ? [here.ask] : []), ...suggestions(c)])].slice(0, 5);
  return (
    <>
      {turns.length ? <Thread /> : (
        <div className="dock__empty">
          <div className="grid gap-2">
            <h3>What do you need done?</h3>
            <p>I read what your role may see, and prepare the work. You approve before anything changes.</p>
          </div>
          {here && <p className="dock__here"><Icon name="eye" />You are on {route.title}. {here.text}</p>}
          <ul>{ideas.map((s) => <li key={s}><button type="button" className="idea" onClick={() => ask(s)}><Icon name={iconFor(s)} />{s}<Icon name="arrow-right" /></button></li>)}</ul>
        </div>
      )}
      <div className="dock__foot">
        <Composer compact autoFocus={turns.length === 0} />
      </div>
    </>
  );
}

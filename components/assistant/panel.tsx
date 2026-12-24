"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { AskComposer, Button, Drawer, Icon, useMediaQuery, type IconSource } from "neev";
import { currentRoute } from "@/components/layout/crumbs";
import { useAsk, useAssistantContext } from "@/hooks/use-assistant";
import { suggestions } from "@/lib/assistant/answer";
import { insight } from "@/lib/assistant/briefing";
import { useAssistant } from "@/store/assistant";
import { Thread } from "./thread";

/** The assistant's mark: the corridor cross with a pulse. It moves only while the assistant reads. */
export function AssistantMark({ size = 28, busy }: { size?: number; busy?: boolean }) {
  return (
    <svg className="mark" data-busy={busy ? "" : undefined} width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="9" />
      <path d="M4.5 14.5h5l2.2-6 4 11.5 2.4-7 1.2 1.5h4.2" />
    </svg>
  );
}

/** Beside the page on a wide screen, over it on a small one. The page stays usable next to it. */
export function AssistantDock() {
  const { open, setOpen, clear } = useAssistant();
  // Another person, or another hospital, starts with an empty conversation.
  useEffect(() => () => { clear(); setOpen(false); }, [clear, setOpen]);
  const wide = useMediaQuery("(min-width: 1200px)");
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setOpen(!useAssistant.getState().open); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setOpen]);
  if (!open) return null;
  if (!wide) return <Drawer open onOpenChange={setOpen} title="Assistant"><div className="dock dock--sheet"><Panel /></div></Drawer>;
  return (
    <aside className="dock" aria-label="Assistant">
      <Header onClose={() => setOpen(false)} />
      <Panel />
    </aside>
  );
}

function Header({ onClose }: { onClose: () => void }) {
  const turns = useAssistant((s) => s.turns);
  const clear = useAssistant((s) => s.clear);
  return (
    <header className="dock__head">
      <AssistantMark size={26} busy={turns.at(-1)?.done === false} />
      <h2>Assistant</h2>
      {turns.length > 0 && <Button size="sm" variant="ghost" icon="plus" onClick={clear}>New</Button>}
      <Button size="icon-sm" variant="ghost" icon="close" aria-label="Close the assistant" onClick={onClose} />
    </header>
  );
}

const ICONS: [RegExp, IconSource][] = [[/order|stock|expire/i, "box"], [/confirm|visit|free|book|leave|waiting/i, "calendar"], [/overdue|refund|came in|revenue|pay/i, "rupee"], [/chat|person/i, "chat"], [/approv|agent/i, "spark"], [/task|follow|vital/i, "check-circle"]];
const iconFor = (s: string) => ICONS.find(([r]) => r.test(s))?.[1] ?? "search";

function Panel() {
  const ask = useAsk();
  const turns = useAssistant((s) => s.turns);
  const c = useAssistantContext();
  const route = currentRoute(usePathname());
  if (!c) return null;
  const busy = turns.at(-1)?.done === false;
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
        <AskComposer onSend={(t) => ask(t)} busy={busy} compact label="Message to the assistant" placeholder={c.session.base === "patient" ? "Ask about your visits or bills" : "Ask, or say what to do"} autoFocus={turns.length === 0} disclaimer="A demo that follows rules. No AI model is connected, and it gives no medical advice." />
      </div>
    </>
  );
}

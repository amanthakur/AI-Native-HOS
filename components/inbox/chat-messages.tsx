"use client";

import { Fragment, useEffect, useRef } from "react";
import { Icon } from "neev";
import { checkDouble } from "neev/icons";
import { dayLabel } from "@/lib/assistant/inbox";
import { fmtClock } from "@/lib/utils/format";
import type { Conversation, DeliveryStatus, Message } from "@/types";

const TICK: Record<DeliveryStatus, string> = { sent: "Sent (demo)", delivered: "Delivered (demo)", read: "Read (demo)" };
const same = (a: Message | undefined, b: Message) => !!a && a.from === b.from && a.author === b.author && dayLabel(a.at) === dayLabel(b.at);

/** The messages of one chat. A run from one person is signed once and timed once. AI replies are tinted, staff replies are dark. */
export function ChatMessages({ conversation: c, typing, live }: { conversation: Conversation; typing?: boolean; live?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const count = c.messages.length;
  useEffect(() => {
    if (live && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count, typing, c.id, live]);
  return (
    <div className="chat__body" ref={box} role="log" aria-label={`Conversation with ${c.name}`} aria-live={live ? "polite" : "off"} tabIndex={0}>
      {c.messages.map((m, i) => {
        const [before, after] = [c.messages[i - 1], c.messages[i + 1]];
        return (
          <Fragment key={m.id}>
            {(!before || dayLabel(before.at) !== dayLabel(m.at)) && <p className="chat__day">{dayLabel(m.at)}</p>}
            <Bubble message={m} first={!same(before, m)} last={!after || !same(m, after)} />
          </Fragment>
        );
      })}
      {typing && <div className="bubble" data-from="ai"><span className="bubble__by"><Icon name="spark" /> AI Receptionist</span><span className="typing" role="status" aria-label="AI Receptionist is replying"><i /><i /><i /></span></div>}
    </div>
  );
}

function Bubble({ message: m, first, last }: { message: Message; first: boolean; last: boolean }) {
  if (m.from === "system") return <p className="chat__event">{m.text}</p>;
  const by = m.from === "ai" ? "AI Receptionist" : m.from === "human" ? `${m.author}, front desk` : m.from === "note" ? `Note by ${m.author}. Only your team sees it` : undefined;
  return (
    <div className="bubble-row" data-from={m.from} data-last={last ? "" : undefined}>
      {by && first && <span className="bubble__by">{m.from !== "human" && <Icon name={m.from === "ai" ? "spark" : "lock"} />}{by}</span>}
      <div className="bubble" data-from={m.from}><p>{m.text}</p></div>
      {last && (
        <span className="bubble__foot">
          <time dateTime={m.at}>{fmtClock(m.at)}</time>
          {m.status && <Icon name={m.status === "sent" ? "check" : checkDouble} label={TICK[m.status]} className={m.status === "read" ? "text-accent" : ""} />}
        </span>
      )}
    </div>
  );
}

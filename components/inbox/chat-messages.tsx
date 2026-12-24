"use client";

import { useEffect, useRef } from "react";
import { Icon } from "neev";
import { checkDouble } from "neev/icons";
import { fmtStamp } from "@/lib/utils/format";
import type { Conversation, DeliveryStatus, Message } from "@/types";

const TICK: Record<DeliveryStatus, string> = { sent: "Sent (demo)", delivered: "Delivered (demo)", read: "Read (demo)" };

/** The messages of one chat. AI replies are tinted and signed; staff replies are dark and carry a name. */
export function ChatMessages({ conversation: c, typing, live }: { conversation: Conversation; typing?: boolean; live?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const count = c.messages.length;
  useEffect(() => {
    if (live && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count, typing, c.id, live]);
  return (
    <div className="chat__body" ref={box} role="log" aria-label={`Conversation with ${c.name}`} aria-live={live ? "polite" : "off"} tabIndex={0}>
      {c.messages.map((m) => <Bubble key={m.id} message={m} />)}
      {typing && <div className="bubble" data-from="ai"><span className="bubble__by"><Icon name="spark" /> AI Receptionist</span><span className="typing" role="status" aria-label="AI Receptionist is replying"><i /><i /><i /></span></div>}
    </div>
  );
}

function Bubble({ message: m }: { message: Message }) {
  if (m.from === "system") return <p className="chat__event">{m.text}</p>;
  const by = m.from === "ai" ? "AI Receptionist" : m.from === "human" ? `${m.author}, front desk` : m.from === "note" ? `Internal note by ${m.author}` : undefined;
  return (
    <div className="bubble" data-from={m.from}>
      {by && <span className="bubble__by">{m.from !== "human" && <Icon name={m.from === "ai" ? "spark" : "lock"} />}{by}</span>}
      <p>{m.text}</p>
      <span className="bubble__foot">
        <time dateTime={m.at}>{fmtStamp(m.at)}</time>
        {m.status && <Icon name={m.status === "sent" ? "check" : checkDouble} label={TICK[m.status]} className={m.status === "read" ? "text-[var(--nv-info)]" : ""} style={m.from === "human" ? { color: "inherit" } : undefined} />}
      </span>
    </div>
  );
}

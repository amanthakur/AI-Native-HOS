import type { ScreenLink } from "@/lib/routes/registry";
import type { ISODate } from "@/types";

export type Tone = "neutral" | "good" | "warn" | "bad";
export type Row = { id: string; title: string; detail?: string; value?: string; tone?: Tone; to?: ScreenLink; /** Opens the booking. */ visitId?: string; /** A person, drawn with their initials. */ face?: boolean; /** How full it is, from 0 to 1, drawn as a small gauge. */ level?: number };

/** Something the assistant has prepared. Nothing happens until a person presses the button. */
export type Proposal = {
  id: string;
  title: string;
  description?: string;
  facts: [label: string, value: string][];
  approveLabel: string;
  /** Drawn as calendar leaves, so the day can be checked at a glance. */
  when?: { date: ISODate; time?: string; from?: { date: ISODate; time?: string } };
  irreversible?: boolean;
  /** Words the person can change before they approve: a note, a reply. `run` gets them back. */
  draft?: { label: string; text: string };
  /** Does it, through the same checked data layer as every button. Returns what to say afterwards. */
  run: (draft?: string) => Promise<string>;
  undo?: () => Promise<unknown>;
};

export type Block =
  | { kind: "rows"; rows: Row[]; more?: { label: string; to: ScreenLink } }
  | { kind: "figures"; items: { label: string; value: string; note?: string }[] }
  | { kind: "tiles"; items: { label: string; value: string; tone?: Tone; wide?: boolean }[] }
  | { kind: "bars"; title: string; unit: string; money?: boolean; items: { label: string; value: number }[] }
  | { kind: "slots"; doctorId: string; name: string; date: ISODate; times: string[] }
  | { kind: "proposal"; proposal: Proposal };

/** A record or a page of writing that opens beside the chat. The record is read again each time it is drawn, so it is never old. */
export type View = { kind: "patient"; id: string } | { kind: "day"; date: ISODate; doctorId?: string } | { kind: "document"; title: string; markdown: string };

export type Memory = {
  /** What was chosen so far, when a booking takes more than one message. */
  patientId?: string; doctorId?: string; departmentId?: string; date?: ISODate;
  /** The patient this chat is about. "Her", "his" and questions without a name mean this one. */
  about?: string;
  /** Picked with “@” for this message, so no name is needed in the words. */
  picked?: boolean;
  /** A question the assistant asked. The next message is the answer to it. */
  pending?: { skill: string; text: string };
};

export type Reply = {
  /** Markdown, kept to bold and short lines. */
  text: string;
  /** What it looked at, said plainly: "Read 22 appointments". */
  read: string[];
  blocks?: Block[];
  next?: string[];
  /** What to offer once the person has approved. */
  then?: string[];
  memory?: Memory;
  /** Sets who the chat is about. */
  about?: string;
  /** Opens beside the chat. */
  view?: View;
  /** Takes the person to a page. */
  go?: ScreenLink;
};

import type { ScreenLink } from "@/lib/routes/registry";
import type { ISODate } from "@/types";

export type Tone = "neutral" | "good" | "warn" | "bad";
export type Row = { id: string; title: string; detail?: string; value?: string; tone?: Tone; to?: ScreenLink; /** Opens the booking. */ visitId?: string };

/** Something the assistant has prepared. Nothing happens until a person presses the button. */
export type Proposal = {
  id: string;
  title: string;
  description?: string;
  facts: [label: string, value: string][];
  approveLabel: string;
  irreversible?: boolean;
  /** Does it, through the same checked data layer as every button. Returns what to say afterwards. */
  run: () => Promise<string>;
  undo?: () => Promise<unknown>;
};

export type Block =
  | { kind: "rows"; rows: Row[]; more?: { label: string; to: ScreenLink } }
  | { kind: "figures"; items: { label: string; value: string; note?: string }[] }
  | { kind: "bars"; title: string; unit: string; money?: boolean; items: { label: string; value: number }[] }
  | { kind: "slots"; doctorId: string; name: string; date: ISODate; times: string[] }
  | { kind: "proposal"; proposal: Proposal };

/** What was chosen so far, when a booking takes more than one message. */
export type Memory = { patientId?: string; doctorId?: string; departmentId?: string; date?: ISODate };

export type Reply = {
  /** Markdown, kept to bold and short lines. */
  text: string;
  /** What it looked at, said plainly: "Read 22 appointments". */
  read: string[];
  blocks?: Block[];
  next?: string[];
  memory?: Memory;
  /** Takes the person to a page. */
  go?: ScreenLink;
};

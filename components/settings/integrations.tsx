"use client";

import { useState } from "react";
import { Button, Dialog, DialogContent, DialogFooter, Icon, SectionMessage, Tile, toast, useConfirm, type IconSource } from "neev";
import { useGo } from "@/hooks/use-session";
import { isKind, kindOf } from "@/lib/utils/kind";
import { flask } from "neev/icons";
import { Section } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status";
import { useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import type { Integration } from "@/types";

const ICONS: Record<string, IconSource> = { "INT-1": "chat", "INT-2": "phone", "INT-3": "mail", "INT-4": "credit", "INT-5": "doc", "INT-6": flask, "INT-7": "chart" };

export function IntegrationSettings() {
  const go = useGo();
  const list = useList("integrations");
  const [connecting, setConnecting] = useState<Integration | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const act = async (i: Integration) => {
    if (isKind(i.id, "INT-1")) return go("settings", { section: "whatsapp" });
    if (i.status !== "Connected") return setConnecting(i);
    if (await confirm({ title: `Disconnect ${i.name}?`, description: "Agents and workflows that use it will stop working.", confirmLabel: "Disconnect", tone: "danger" })) { await api.integrations.update(i.id, { status: "Not connected" }); toast(`${i.name} is disconnected`); }
  };
  return (
    <>
      <SectionMessage tone="info" title="These connections are simulated">Turning one on changes its state here. No outside service is contacted.</SectionMessage>
      {(["Messaging", "Payments", "Clinical", "Finance"] as const).map((c) => (
        <Section key={c} title={c}>
          <ul className="rows">
            {list.filter((i) => i.category === c).map((i) => (
              <li key={i.id} className="flex-wrap">
                <Tile border background="none"><Icon name={ICONS[kindOf(i.id)] ?? "plug"} /></Tile>
                <span className="grid min-w-44 flex-1"><span className="font-medium">{i.name}</span><small className="quiet">{i.description}</small></span>
                <StatusBadge status={i.status} />
                <Button size="sm" onClick={() => void act(i)}>{i.status === "Connected" ? "Disconnect" : i.status === "Configuration required" ? "Finish setup" : "Connect"}</Button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <Dialog open={!!connecting} onOpenChange={(o) => !o && setConnecting(null)}>
        {connecting && (
          <DialogContent size="sm" title={`Connect ${connecting.name}`} description="In the real product, this step asks for the provider’s account details on the server. The demo skips it.">
            <DialogFooter><Button variant="ghost" onClick={() => setConnecting(null)}>Cancel</Button><Button variant="primary" onClick={async () => { const i = connecting; setConnecting(null); await api.integrations.update(i.id, { status: "Connected" }); toast.success(`${i.name} is connected`, { description: "In the demo only." }); }}>Connect in demo</Button></DialogFooter>
          </DialogContent>
        )}
      </Dialog>
      {confirmDialog}
    </>
  );
}

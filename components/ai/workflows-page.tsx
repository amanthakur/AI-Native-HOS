"use client";

import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { AgentProgress, Button, Dialog, DialogContent, EmptyState, Icon, RelativeTime, Switch, toast, useConfirm, useStepRunner } from "neev";
import { useCan } from "@/hooks/use-session";
import { AreaField, FormDialog, FormGrid, SelectField, TextField, toOptions } from "@/components/ui/form";
import { Page } from "@/components/ui/layout";
import { RowMenu } from "@/components/ui/toolbar";
import { useList, useLookup } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { plural } from "@/lib/utils/format";
import { workflowSchema } from "@/lib/validations";
import type { Workflow } from "@/types";

const TRIGGERS = ["A patient asks for an appointment", "24 hours before an appointment", "An appointment is cancelled", "A visit is completed", "Stock falls below the reorder level", "An invoice is overdue", "Leave is added for a doctor"];

export function WorkflowsPage() {
  const manage = useCan()("ai.manage_workflows");
  const workflows = useList("workflows");
  const agent = useLookup("agents");
  const [editing, setEditing] = useState<Workflow | "new" | null>(null);
  const [testing, setTesting] = useState<Workflow | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const remove = async (w: Workflow) => {
    if (await confirm({ title: `Delete “${w.name}”?`, description: "Its run count goes with it.", confirmLabel: "Delete workflow", tone: "danger" })) { await api.workflows.remove(w.id); toast(`Deleted ${w.name}`); }
  };
  return (
    <Page title="Automation Workflows" description="What starts each one, what it does, and which agent does it." actions={manage && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>New workflow</Button>}>
      {workflows.length ? (
        <ul className="m-0 grid list-none gap-4 p-0 xl:grid-cols-2">
          {workflows.map((w) => (
            <li key={w.id}>
              <article className="panel grid h-full content-between gap-4">
                <div className="grid gap-3">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1"><h2 className="m-0 text-base font-medium">{w.name}</h2><p className="m-0 text-ink-2">{w.description}</p></div>
                    <Switch disabled={!manage} aria-label={`${w.name} on or off`} checked={w.enabled} onCheckedChange={(enabled) => { void api.workflows.update(w.id, { enabled }); toast(`${w.name} is ${enabled ? "on" : "off"}`); }} />
                    <RowMenu label={`Actions for ${w.name}`} actions={[{ label: "Edit", allow: manage, icon: "edit", onSelect: () => setEditing(w) }, "-", { label: "Delete", allow: manage, icon: "trash", danger: true, onSelect: () => remove(w) }]} />
                  </div>
                  <ol className="m-0 grid list-none gap-1.5 p-0">
                    <li className="flex items-center gap-2 font-medium"><Icon name="zap" className="text-accent" />{w.trigger}</li>
                    {w.steps.map((s, i) => <li key={i} className="flex gap-2 text-ink-2"><span className="num w-[1.25em] shrink-0 text-center text-ink-3">{i + 1}</span>{s}</li>)}
                  </ol>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="quiet">{agent(w.agentId)?.name}. {plural(w.runs, "run")}{w.lastRunAt && <>, last <RelativeTime date={w.lastRunAt} locale="en-IN" /></>}</span>
                  <Button size="sm" icon="play" onClick={() => setTesting(w)}>Test run</Button>
                </div>
              </article>
            </li>
          ))}
        </ul>
      ) : <div className="panel"><EmptyState icon="zap" title="No workflows yet" action={manage && <Button variant="primary" onClick={() => setEditing("new")}>New workflow</Button>} /></div>}
      {editing && <WorkflowForm workflow={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      <Dialog open={!!testing} onOpenChange={(o) => !o && setTesting(null)}>{testing && <DialogContent title={`Test: ${testing.name}`} description="A dry run. It changes no records and sends nothing."><TestRun workflow={testing} /></DialogContent>}</Dialog>
      {confirmDialog}
    </Page>
  );
}

function TestRun({ workflow: w }: { workflow: Workflow }) {
  const run = useStepRunner(w.steps, { stepDuration: 900, autoStart: true });
  return <AgentProgress title={run.done ? "The test finished without problems" : w.trigger} steps={run.steps} startedAt={run.startedAt} actions={run.done ? <Button size="sm" onClick={run.start}>Run again</Button> : undefined} />;
}

function WorkflowForm({ workflow: w, onClose }: { workflow?: Workflow; onClose: () => void }) {
  const agents = useList("agents");
  return (
    <FormDialog
      open onClose={onClose} title={w ? `Edit ${w.name}` : "New workflow"} schema={workflowSchema} submitLabel={w ? "Save changes" : "Create workflow"}
      defaults={{ name: w?.name ?? "", description: w?.description ?? "", trigger: w?.trigger ?? "", agentId: w?.agentId ?? "", steps: (w?.steps ?? [""]).map((text) => ({ text })) }}
      onSubmit={async (v) => {
        const values = { ...v, steps: v.steps.map((s) => s.text) };
        if (w) await api.workflows.update(w.id, values);
        else await api.workflows.create({ ...values, enabled: false, runs: 0 });
        toast.success(w ? "Changes saved" : `Created ${v.name}`, { description: w ? undefined : "It is off. Test it, then turn it on." });
      }}
    >
      <FormGrid>
        <TextField name="name" label="Name" />
        <SelectField name="agentId" label="Agent" placeholder="Choose" options={toOptions(agents)} />
        <SelectField name="trigger" label="Starts when" placeholder="Choose" options={TRIGGERS} wide />
        <AreaField name="description" label="Short description" wide />
      </FormGrid>
      <Steps />
    </FormDialog>
  );
}

function Steps() {
  const { control } = useFormContext<{ steps: { text: string }[] }>();
  const { fields, append, remove } = useFieldArray({ control, name: "steps" });
  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="nv-sr-only">Steps</legend>
      {fields.map((f, i) => <div key={f.id} className="flex items-start gap-2"><div className="flex-1"><TextField name={`steps.${i}.text`} label={`Step ${i + 1}`} /></div><Button className="mt-6" size="icon" variant="ghost" icon="trash" aria-label={`Remove step ${i + 1}`} disabled={fields.length === 1} onClick={() => remove(i)} /></div>)}
      <div><Button size="sm" icon="plus" onClick={() => append({ text: "" })}>Add step</Button></div>
    </fieldset>
  );
}

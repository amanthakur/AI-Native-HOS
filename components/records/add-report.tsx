"use client";

import { useController, useFormContext } from "react-hook-form";
import { ChipGroup, FileUploader, SectionMessage, toast } from "neev";
import { AreaField, DateField, FormDialog, FormGrid, TextField } from "@/components/ui/form";
import { fileType, FILE_TYPES, MAX_FILE } from "@/lib/files";
import { REPORT_KINDS } from "@/lib/report-kinds";
import { addReports } from "@/lib/services/records";
import { today } from "@/lib/utils/dates";
import { plural } from "@/lib/utils/format";
import { reportSchema } from "@/lib/validations";

/** Choose files, say what they are, done. Everything after the first two answers can be left empty. */
export function AddReport({ patientId, own, files = [], onClose }: { patientId: string; own: boolean; files?: File[]; onClose: () => void }) {
  return (
    <FormDialog
      open onClose={onClose} title="Add a report" size="lg" problemTitle="This was not added"
      description={own ? "From any lab or hospital. Your doctors here can open it before your visit." : "From any lab or hospital."}
      schema={reportSchema} submitLabel={own ? "Add to my records" : "Add to the record"}
      defaults={{ files, kind: "Blood or urine test", lab: "", testedOn: "", note: "" }}
      onSubmit={async (v) => {
        const added = await addReports(patientId, v);
        toast.success(`${plural(added.length, "file")} added`, { description: own ? "Your doctor will see it marked as new." : undefined });
      }}
    >
      <Files />
      <Kind />
      <FormGrid>
        <TextField name="lab" label="Lab or hospital (optional)" placeholder="Name on the report" />
        <DateField name="testedOn" label="Date of the test (optional)" max={today()} />
      </FormGrid>
      <AreaField name="note" label={own ? "Note for the doctor (optional)" : "Note (optional)"} description={own ? "For something urgent, call the hospital. Notes here are not watched all day." : undefined} />
      <SectionMessage tone="info" title="Demo: use sample files only">Files stay in this browser. Anyone who uses this browser could open them, so please do not add real medical reports.</SectionMessage>
    </FormDialog>
  );
}

function Files() {
  const { field, fieldState } = useController({ name: "files", control: useFormContext().control });
  const list = field.value as File[];
  const add = (more: File[]) => {
    const good = more.filter(fileType);
    if (good.length < more.length) toast.error("Some files were left out", { description: "Use PDFs, photos or videos." });
    if (good.length) field.onChange([...list, ...good].slice(0, 10));
  };
  return (
    <div className="grid gap-1.5">
      <FileUploader
        label="Report files" accept={FILE_TYPES} maxSize={MAX_FILE} multiple hint="PDF, photo or video, up to 50 MB each"
        files={list.map((f, i) => ({ id: String(i), name: f.name, size: f.size, status: "done" as const }))}
        onAdd={add} onRemove={(id) => field.onChange(list.filter((_, i) => String(i) !== id))}
      />
      {fieldState.error && <p className="m-0 text-sm text-danger" role="alert">{fieldState.error.message}</p>}
    </div>
  );
}

function Kind() {
  const { field } = useController({ name: "kind", control: useFormContext().control });
  return (
    <div className="grid gap-1.5">
      <span className="font-medium" aria-hidden="true">What is it?</span>
      <ChipGroup label="What is it?" options={REPORT_KINDS.map((k) => ({ value: k, label: k }))} multiple={false} value={[field.value as string]} onValueChange={([v]) => v && field.onChange(v)} />
    </div>
  );
}

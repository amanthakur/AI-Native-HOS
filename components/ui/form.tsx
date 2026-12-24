"use client";

import { useEffect, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useController, useForm, useFormContext, type DefaultValues, type FieldValues, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import { Button, ChipGroup, Combobox, ConfirmationDialog, DatePicker, Dialog, DialogContent, Field, Input, SectionMessage, Select, Switch, Textarea, TimePicker, TokenInput, type ComboboxOption } from "neev";
import type { Option } from "./toolbar";

// React Hook Form and Zod behind Neev's fields. A form is a schema, defaults and a few of these.

type Schema = z.ZodType<FieldValues, FieldValues>;

type FormProps<S extends Schema> = {
  schema: S;
  defaults: z.input<S>;
  /** Save here. Throw an Error to keep the form open and show its message. */
  onSubmit: (values: z.output<S>) => Promise<unknown> | void;
  submitLabel: string;
  /** "secondary" when the page has another main action. */
  submitVariant?: "primary" | "secondary";
  onCancel?: () => void;
  children: ReactNode | ((form: UseFormReturn<z.input<S>, unknown, z.output<S>>) => ReactNode);
  onDirty?: (dirty: boolean) => void;
  /** Clears "unsaved" after a save, for forms that stay on the page. */
  stays?: boolean;
  /** The heading over an error from onSubmit. */
  problemTitle?: string;
};

export function SchemaForm<S extends Schema>({ schema, defaults, onSubmit, submitLabel, submitVariant = "primary", onCancel, children, onDirty, stays, problemTitle = "This was not saved" }: FormProps<S>) {
  const form = useForm<z.input<S>, unknown, z.output<S>>({ resolver: zodResolver(schema), defaultValues: defaults as DefaultValues<z.input<S>> });
  const [problem, setProblem] = useState<string>();
  const { isSubmitting, isDirty } = form.formState;

  useEffect(() => onDirty?.(isDirty), [isDirty, onDirty]);

  const save = form.handleSubmit(async (values) => {
    setProblem(undefined);
    try {
      await onSubmit(values);
      if (stays) form.reset(form.getValues());
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong. Try again.");
    }
  });

  return (
    <FormProvider {...form}>
      <form className="form" noValidate onSubmit={save}>
        {problem && <SectionMessage tone="danger" title={problemTitle}>{problem}</SectionMessage>}
        {typeof children === "function" ? children(form) : children}
        <div className="form__actions">
          {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
          <Button type="submit" variant={submitVariant} loading={isSubmitting} disabled={stays && !isDirty}>{submitLabel}</Button>
        </div>
      </form>
    </FormProvider>
  );
}

/** A SchemaForm in a dialog. It asks before throwing away what someone typed. */
export function FormDialog<S extends Schema>({ open, onClose, title, description, size = "lg", ...form }: Omit<FormProps<S>, "onCancel" | "onDirty" | "stays"> & { open: boolean; onClose: () => void; title: string; description?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const finish = () => {
    setDirty(false);
    setAsking(false);
    onClose();
  };
  const leave = () => (dirty ? setAsking(true) : finish());
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && leave()}>
        {open && (
          <DialogContent title={title} description={description} size={size}>
            <SchemaForm {...form} onCancel={leave} onDirty={setDirty} onSubmit={async (v) => { await form.onSubmit(v); finish(); }} />
          </DialogContent>
        )}
      </Dialog>
      <ConfirmationDialog open={asking} title="Discard what you typed?" description="Nothing in this form has been saved yet." confirmLabel="Discard" cancelLabel="Keep editing" onClose={(yes) => (yes ? finish() : setAsking(false))} />
    </>
  );
}

export const FormGrid = ({ children }: { children: ReactNode }) => <div className="form__grid">{children}</div>;

/* ---------- Fields ---------- */

type Base = { name: string; label: string; description?: ReactNode; wide?: boolean };

function useField(name: string) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control });
  return { field, error: fieldState.error?.message ?? (fieldState.error as { root?: { message?: string } } | undefined)?.root?.message };
}

function Row({ label, description, wide, error, children }: Omit<Base, "name"> & { error?: string; children: Parameters<typeof Field>[0]["children"] }) {
  return <Field label={label} description={description} error={error} className={wide ? "wide" : undefined}>{children}</Field>;
}

export function TextField({ name, type, placeholder, autoComplete, disabled, ...rest }: Base & { type?: string; placeholder?: string; autoComplete?: string; disabled?: boolean }) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><Input {...field} value={field.value ?? ""} type={type} placeholder={placeholder} autoComplete={autoComplete} disabled={disabled} /></Row>;
}

export function AreaField({ name, rows = 2, ...rest }: Base & { rows?: number }) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><Textarea {...field} value={field.value ?? ""} rows={rows} /></Row>;
}

export function NumberInput({ name, disabled, step, ...rest }: Base & { disabled?: boolean; step?: string }) {
  const { field, error } = useField(name);
  return (
    <Row {...rest} error={error}>
      <Input {...field} type="number" step={step} inputMode={step ? "decimal" : "numeric"} disabled={disabled} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
    </Row>
  );
}

/** A 10-digit Indian mobile number. Saves it as "+91 90000 40001". */
export function PhoneField({ name, disabled, ...rest }: Base & { disabled?: boolean }) {
  const { field, error } = useField(name);
  const digits = String(field.value ?? "").replace(/^\+91/, "").replace(/\D/g, "");
  const change = (text: string) => {
    const d = text.replace(/^\s*(?:\+91|0)/, "").replace(/\D/g, "").slice(0, 10);
    field.onChange(d ? `+91 ${d.slice(0, 5)}${d.length > 5 ? ` ${d.slice(5)}` : ""}` : "");
  };
  return (
    <Row {...rest} error={error}>
      <PhoneInput value={digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits} onChange={change} onBlur={field.onBlur} disabled={disabled} />
    </Row>
  );
}
function PhoneInput({ onChange, ...props }: { value: string; onChange: (v: string) => void; onBlur: () => void; disabled?: boolean }) {
  return (
    <span className="flex w-full">
      <span className="grid shrink-0 place-items-center rounded-l-md border border-r-0 border-[var(--nv-field-line)] bg-sunken px-2.5 text-ink-2" aria-hidden="true">+91</span>
      <Input {...props} type="tel" inputMode="numeric" autoComplete="tel-national" className="w-full min-w-0 flex-1 rounded-l-none" onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}

export function SelectField({ name, options, placeholder, onPick, disabled, ...rest }: Base & { options: readonly Option[]; placeholder?: string; onPick?: (v: string) => void; disabled?: boolean }) {
  const { field, error } = useField(name);
  return (
    <Row {...rest} error={error}>
      <Select {...field} value={field.value ?? ""} disabled={disabled} onChange={(e) => { field.onChange(e.target.value); onPick?.(e.target.value); }}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </Select>
    </Row>
  );
}

export function PickerField({ name, options, placeholder, onPick, ...rest }: Base & { options: ComboboxOption[]; placeholder?: string; onPick?: (v: string | null) => void }) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><Combobox options={options} placeholder={placeholder} clearable value={field.value || null} onChange={(v: string | null) => { field.onChange(v ?? ""); onPick?.(v); }} /></Row>;
}

export function DateField({ name, min, max, isDisabled, onPick, ...rest }: Base & { min?: string; max?: string; isDisabled?: (d: string) => boolean; onPick?: () => void }) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><DatePicker locale="en-IN" weekStartsOn={1} value={field.value || null} min={min} max={max} isDisabled={isDisabled} onChange={(v) => { field.onChange(v ?? ""); onPick?.(); }} /></Row>;
}

export function TimeField({ name, ...rest }: Base) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><TimePicker locale="en-IN" value={field.value || null} onChange={(v) => field.onChange(v ?? "")} /></Row>;
}

export function SwitchField({ name, ...rest }: Base) {
  const { field, error } = useField(name);
  return <Row {...rest} error={error}><Switch checked={!!field.value} onCheckedChange={(v) => { field.onChange(v); }} /></Row>;
}

/** Several choices as chips, like working days. */
export function ChipsField({ name, options, label, wide, description }: Base & { options: readonly { value: string; label: string }[] }) {
  const { field, error } = useField(name);
  return (
    <div className={`grid gap-1.5 ${wide ? "wide" : ""}`}>
      <span className="font-medium" aria-hidden="true">{label}</span>
      <ChipGroup label={label} multiple options={[...options]} value={field.value ?? []} onValueChange={(v) => field.onChange([...v].sort())} />
      {description && <p className="quiet m-0">{description}</p>}
      {error && <p className="m-0 text-sm text-danger" role="alert">{error}</p>}
    </div>
  );
}

/** A list of short texts, like allergies. Enter or a comma adds one. */
export function TagsField({ name, placeholder, ...rest }: Base & { placeholder?: string }) {
  const { field, error } = useField(name);
  const list = (field.value ?? []) as string[];
  return (
    <Row {...rest} error={error}>
      <TokenInput
        placeholder={placeholder}
        tokens={list.map((t) => ({ id: t, label: t }))}
        onAdd={(t) => (list.includes(t) ? false : field.onChange([...list, t]))}
        onRemove={(id) => field.onChange(list.filter((t) => t !== id))}
      />
    </Row>
  );
}

export const toOptions = <T extends { id: string; name: string }>(list: T[]): Option[] => list.map((x) => ({ value: x.id, label: x.name }));

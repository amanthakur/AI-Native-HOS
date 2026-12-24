"use client";

import { toast } from "neev";
import { useSession } from "@/hooks/use-session";
import { DateField, FormDialog, FormGrid, NumberInput, SelectField, TextField, toOptions } from "@/components/ui/form";
import { useList } from "@/hooks/use-data";
import { api } from "@/lib/api";
import { today } from "@/lib/utils/dates";
import { productSchema } from "@/lib/validations";
import type { Product } from "@/types";

const MEDICINES = ["Tablet", "Capsule", "Syrup", "Injection", "Inhaler", "IV fluid", "Sachet"];
const SUPPLIES = ["Consumable", "Device", "Equipment"];

export function ProductForm({ product: p, onClose }: { product?: Product; onClose: () => void }) {
  const suppliers = useList("suppliers");
  const scope = useSession()?.scope;
  return (
    <FormDialog
      open onClose={onClose} title={p ? `Edit ${p.name}` : "Add a product"} schema={productSchema} submitLabel={p ? "Save changes" : "Add product"}
      defaults={{ name: p?.name ?? "", sku: p?.sku ?? "", category: p?.category ?? "", batch: p?.batch ?? "", manufacturer: p?.manufacturer ?? "", supplierId: p?.supplierId ?? "", purchasePrice: p?.purchasePrice as number, sellingPrice: p?.sellingPrice as number, quantity: p?.quantity as number, reorderLevel: p?.reorderLevel as number, expiry: p?.expiry ?? "" }}
      onSubmit={async (v) => {
        if (p) await api.products.update(p.id, v);
        else await api.products.create(v);
        toast.success(p ? "Changes saved" : `Added ${v.name}`);
      }}
    >
      <FormGrid>
        <TextField name="name" label="Medicine or product name" wide />
        <TextField name="sku" label="SKU" />
        <SelectField name="category" label="Category" placeholder="Choose" options={scope === "medicines" ? MEDICINES : scope === "supplies" ? SUPPLIES : [...MEDICINES, ...SUPPLIES]} />
        <TextField name="batch" label="Batch number" />
        <TextField name="manufacturer" label="Manufacturer" />
        <SelectField name="supplierId" label="Supplier" placeholder="Choose" options={toOptions(suppliers)} />
        <DateField name="expiry" label="Expiry date" min={p ? undefined : today()} />
        <NumberInput name="purchasePrice" label="Purchase price, in ₹" />
        <NumberInput name="sellingPrice" label="Selling price, in ₹" />
        <NumberInput name="quantity" label="Available quantity" disabled={!!p} description={p ? "Change this with “Add or remove stock”, so the history stays complete." : undefined} />
        <NumberInput name="reorderLevel" label="Reorder level" />
      </FormGrid>
    </FormDialog>
  );
}

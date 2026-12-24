"use client";

import { useState } from "react";
import { Button } from "neev";
import { DepartmentsTable } from "@/components/doctors/departments-page";
import type { Department } from "@/types";

export function DepartmentSettings() {
  const [editing, setEditing] = useState<Department | "new" | null>(null);
  return (
    <div className="grid gap-4">
      <div className="flex justify-end"><Button icon="plus" onClick={() => setEditing("new")}>Add department</Button></div>
      <DepartmentsTable editing={editing} setEditing={setEditing} />
    </div>
  );
}

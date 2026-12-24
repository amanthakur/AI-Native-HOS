/** Turns rows into a CSV file and downloads it. The first row's keys are the headings. */
export function downloadCsv(name: string, rows: Record<string, string | number | undefined>[]) {
  if (!rows.length) return;
  const heads = Object.keys(rows[0]);
  const body = rows.map((r) => heads.map((h) => csvCell(r[h])).join(","));
  const url = URL.createObjectURL(new Blob(["\ufeff" + [heads.map(csvCell).join(","), ...body].join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Quotes a value, and stops spreadsheets from running text that starts like a formula. */
export function csvCell(v: string | number | undefined) {
  let s = String(v ?? "");
  if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

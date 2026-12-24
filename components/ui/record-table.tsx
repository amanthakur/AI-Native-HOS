"use client";

import { useMemo, type ReactNode } from "react";
import { createPaginatedRowModel, createSortedRowModel, rowPaginationFeature, rowSortingFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table";
import { Button, EmptyState, Icon, Select, Table } from "neev";

const features = tableFeatures({ rowSortingFeature, rowPaginationFeature, sortedRowModel: createSortedRowModel(), paginatedRowModel: createPaginatedRowModel() });

export type Col<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** The value to sort by. Leave it out for a column that does not sort. */
  sort?: (row: T) => string | number;
  align?: "end";
  /** Leaves the column out on small screens ("sm": phones, "lg": below 1280px). */
  hide?: "sm" | "lg";
  /** Reads the header to screen readers only, for a column of buttons. */
  quiet?: boolean;
};

type Props<T> = {
  /** Names the table: "Appointments". */
  label: string;
  rows: T[];
  rowId: (row: T) => string;
  columns: Col<T>[];
  /** Opens a record. The first column becomes a button for the keyboard, and the row follows the pointer. */
  onOpen?: (row: T) => void;
  initialSort?: { id: string; desc?: boolean };
  pageSize?: number;
  empty?: ReactNode;
};

/** A table that sorts and pages (TanStack Table) and looks like Neev. Filtering happens above it. */
export function RecordTable<T extends object>({ label, rows, rowId, columns, onOpen, initialSort, pageSize = 10, empty }: Props<T>) {
  const defs = useMemo<ColumnDef<typeof features, T>[]>(
    () => columns.map((c) => ({ id: c.id, accessorFn: (row: T) => c.sort?.(row) ?? "", enableSorting: !!c.sort, sortFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)) })),
    [columns],
  );
  const table = useTable({
    features, data: rows, columns: defs, getRowId: rowId, sortDescFirst: false,
    initialState: { pagination: { pageIndex: 0, pageSize }, sorting: initialSort ? [{ id: initialSort.id, desc: !!initialSort.desc }] : [] },
  });
  const { pageIndex, pageSize: size } = table.state.pagination;
  const pages = Math.max(1, table.getPageCount());
  const from = rows.length ? pageIndex * size + 1 : 0;
  const sorted = table.state.sorting[0];

  if (!rows.length) return <div className="panel">{empty ?? <EmptyState icon="search" title="No matches" description="Change the search or the filters to see more." />}</div>;

  return (
    <div className="records">
      <div className="nv-data-table__frame">
        <Table label={label}>
          <thead>
            <tr>
              {columns.map((c) => {
                const dir = sorted?.id === c.id ? (sorted.desc ? "descending" : "ascending") : undefined;
                return (
                  <th key={c.id} scope="col" data-align={c.align} data-hide={c.hide} aria-sort={c.sort ? dir ?? "none" : undefined}>
                    {c.sort ? (
                      <button type="button" className="nv-data-table__sort" onClick={() => table.getColumn(c.id)?.toggleSorting()}>
                        {c.header}
                        <Icon name={dir === "ascending" ? "arrow-up" : dir === "descending" ? "arrow-down" : "chevrons-up-down"} data-active={dir ? "" : undefined} />
                      </button>
                    ) : c.quiet ? <span className="nv-sr-only">{c.header}</span> : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {table.getRowModel().rows.map((r) => (
              <tr
                key={r.id}
                data-link={onOpen ? "" : undefined}
                onClick={onOpen && ((e) => {
                  // Buttons, menus and links in the row keep their own job.
                  if (!(e.target as HTMLElement).closest("button, a, input, select, label, [role=menu]")) onOpen(r.original);
                })}
              >
                {columns.map((c, i) => (
                  <td key={c.id} data-align={c.align} data-hide={c.hide}>
                    {i === 0 && onOpen ? <button type="button" className="records__open" onClick={() => onOpen(r.original)}>{c.cell(r.original)}</button> : c.cell(r.original)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <div className="nv-data-table__footer">
        <p className="nv-data-table__count" aria-live="polite">{from}–{Math.min(rows.length, from + size - 1)} of {rows.length}</p>
        {(rows.length > pageSize || size !== pageSize) && (
          <div className="nv-data-table__pager">
            <Select size="sm" aria-label="Rows on each page" value={String(size)} onChange={(e) => table.setPageSize(Number(e.target.value))}>
              {[pageSize, 25, 50].map((n) => <option key={n} value={n}>{n} per page</option>)}
            </Select>
            <Button size="icon-sm" icon="chevron-left" aria-label="Previous page" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} />
            <span className="nv-data-table__page">Page {pageIndex + 1} of {pages}</span>
            <Button size="icon-sm" icon="chevron-right" aria-label="Next page" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} />
          </div>
        )}
      </div>
    </div>
  );
}

const compare = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "en-IN", { numeric: true }));

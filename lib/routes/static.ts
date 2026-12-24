import type { Area } from "@/lib/permissions/roles";
import { findRoute, routesOf } from "./registry";

// Next.js builds one static page for each address, so the catch-all pages list theirs here.

export const paramsFor = (area: Area) => [{ path: [] as string[] }, ...routesOf(area).map((r) => ({ path: r.path.split("/") }))];
export const titleFor = (area: Area, path: string[] = []) => findRoute(area, path.join("/"))?.title ?? "Hospital OS";

import { AREAS, areaOf, routesOf } from "@/lib/routes/registry";

const split = (pathname: string) => ({ area: areaOf(pathname), path: pathname.split("/").filter(Boolean).slice(1).join("/") });

/** The route of an address. With `inSidebar`, the nearest link above it. */
export function currentRoute(pathname: string, inSidebar = false) {
  const { area, path } = split(pathname);
  if (!area || !AREAS[area]) return undefined;
  return routesOf(area).filter((r) => (inSidebar ? r.icon && (path === r.path || path.startsWith(`${r.path}/`)) : r.path === path)).sort((a, b) => b.path.length - a.path.length)[0];
}

export function crumbsFor(pathname: string): { label: string; href?: string }[] {
  const { area } = split(pathname);
  const parent = currentRoute(pathname, true);
  const here = currentRoute(pathname);
  if (!area || !parent) return [];
  const group = AREAS[area].find((g) => g.routes.includes(parent))!;
  const link = { label: parent.title, href: `/${area}/${parent.path}` };
  return here && here !== parent ? [link, { label: here.title }] : [{ label: group.title }, link];
}

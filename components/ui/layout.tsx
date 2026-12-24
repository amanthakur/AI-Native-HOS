"use client";

import type { CSSProperties, ReactNode } from "react";
import { Avatar, Icon, PageHeader, Skeleton, Tooltip, type IconSource } from "neev";
import { PageHint } from "@/components/assistant/hint";

/** The heading and content of one page. */
export function Page({ title, description, actions, narrow, children }: { title: string; description?: ReactNode; actions?: ReactNode; narrow?: boolean; children: ReactNode }) {
  return (
    <div className={narrow ? "page page--narrow" : "page"}>
      <PageHeader title={title} description={description} actions={actions} />
      <PageHint />
      {children}
    </div>
  );
}

/** A heading and its content, straight on the page. */
export function Section({ title, description, action, className, children }: { title: string; description?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={className ? `sec ${className}` : "sec"} aria-label={title}>
      <header className="sec__head">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export type Kpi = { /** The last days, oldest first, as a small line. */ trend?: number[]; label: string; value: ReactNode; note?: ReactNode; tone?: "good" | "bad"; hint?: string; icon?: IconSource };

/** The shape of a figure over time. The number and its note say the same in words. */
function Spark({ points }: { points: number[] }) {
  const [low, high] = [Math.min(...points), Math.max(...points)];
  const at = points.map((v, i) => `${((i / (points.length - 1)) * 96 + 2).toFixed(1)},${(26 - ((v - low) / (high - low || 1)) * 22).toFixed(1)}`);
  return <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={at.join(" ")} vectorEffect="non-scaling-stroke" /></svg>;
}

/** Key figures, a card for each. */
export function Kpis({ items, columns = 4, label = "Key figures" }: { items: Kpi[]; columns?: number; label?: string }) {
  return (
    <section className="kpis" aria-label={label} style={{ "--cols": columns } as CSSProperties}>
      {items.map((k) => (
        <div key={k.label}>
          <div className="kpi__label">
            {k.icon && <Icon name={k.icon} />}
            {k.label}
            {k.hint && (
              <Tooltip content={k.hint}>
                <button type="button" className="records__open text-ink-3" aria-label={`About ${k.label.toLowerCase()}`}>
                  <Icon name="info" />
                </button>
              </Tooltip>
            )}
          </div>
          <div className="kpi__value">{k.value}</div>
          {k.trend && <Spark points={k.trend} />}
          {k.note && <div className="kpi__note" data-tone={k.tone}>{k.note}</div>}
        </div>
      ))}
    </section>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`panel ${className}`}>{children}</div>;
}

export function Person({ name, detail, square }: { name: string; detail?: ReactNode; square?: boolean }) {
  return (
    <span className="person">
      <Avatar name={name.replace("Dr. ", "")} size="sm" decorative appearance={square ? "square" : "circle"} />
      <span>
        <strong>{name}</strong>
        {detail && <small>{detail}</small>}
      </span>
    </span>
  );
}

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || <span className="quiet">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Keys({ items }: { items: [label: string, color: string][] }) {
  return (
    <ul className="keys" aria-hidden="true">
      {items.map(([label, color]) => (
        <li key={label}><i style={{ "--c": color } as CSSProperties} />{label}</li>
      ))}
    </ul>
  );
}

/** The shape of a page while its data loads. */
export function PageSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-52 w-full" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

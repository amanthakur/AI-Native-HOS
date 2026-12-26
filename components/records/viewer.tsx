"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, Icon } from "neev";
import { columns, equalizer, playCircle } from "neev/icons";
import { comparable, filmOf, type RecordFile } from "@/lib/records";
import { useStoredFile, type Stored } from "@/lib/files";
import { fmtDate } from "@/lib/utils/format";
import { Paper, sample, type Who } from "./paper";

const STEPS = [0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 3];
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

type Props = { files: RecordFile[]; id: string; patient: Who; onSelect: (id: string) => void; onClose: () => void };

/** The light box: one file over the whole window. Pages stay white, films lie on black, and the arrow keys walk through the file. */
export function RecordViewer({ files, id, patient, onSelect, onClose }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const at = Math.max(0, files.findIndex((f) => f.id === id));
  const f = files[at];
  const film = filmOf(f);
  const byHand = !!f?.document && !f.document.sample;
  const added = useStoredFile(byHand ? f.id : undefined);
  const [side, setSide] = useState<"film" | "page">("film");
  const picture = (film && side === "film") || added?.type === "image";

  useEffect(() => {
    const d = box.current;
    if (d && !d.open) d.showModal();
    const page = document.documentElement;
    page.style.overflow = "hidden";
    return () => { page.style.overflow = ""; };
  }, []);
  const go = useCallback((by: number) => { const next = files[at + by]; if (next) onSelect(next.id); }, [at, files, onSelect]);
  useEffect(() => { box.current?.querySelector(".viewer__list [aria-current]")?.scrollIntoView({ block: "nearest" }); }, [id]);
  if (!f) return null;

  return createPortal(
    <dialog
      ref={box} className="viewer" aria-label={`${f.title}, ${patient.name}`} onClose={onClose}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).matches("input, video")) return;
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      {/* Only while a file is open: other pages of the app print with the margins of the printer. */}
      <style>{"@page { size: A4; margin: 0; }"}</style>
      <header className="viewer__bar">
        <Button variant="ghost" size="icon" icon="close" aria-label="Close" onClick={() => box.current?.close()} />
        <div className="viewer__title" aria-live="polite"><strong>{f.title}</strong><span><i>{patient.name}, </i>{fmtDate(f.date)}{f.document?.lab && `, ${f.document.lab}`}</span></div>
        {film && <div className="viewer__sides" role="group" aria-label="Show"><button type="button" aria-pressed={side === "film"} onClick={() => setSide("film")}>Picture</button><button type="button" aria-pressed={side === "page"} onClick={() => setSide("page")}>Report</button></div>}
        {added && <Button className="viewer__print" variant="ghost" icon="download" aria-label="Download" href={added.url} download={downloadName(f, added)}><span>Download</span></Button>}
        {!byHand && <Button className="viewer__print" variant="ghost" icon="printer" aria-label="Print or save as PDF" onClick={() => window.print()}><span>Print or save PDF</span></Button>}
      </header>
      {f.document?.note && <p className="viewer__note"><strong>{f.document.from === "patient" ? `Note from ${patient.name}` : "Note"}</strong> {f.document.note}</p>}
      {files.length > 1 && (
        <nav className="viewer__list" aria-label="Files">
          <ul>{files.map((x) => <li key={x.id}><button type="button" aria-current={x.id === f.id ? "true" : undefined} onClick={() => onSelect(x.id)}><Thumb file={x} patient={patient} small /><span>{x.title}<small>{fmtDate(x.date)}</small></span></button></li>)}</ul>
        </nav>
      )}
      <div className="viewer__stage" data-film={picture || added?.type === "video" ? "" : undefined}>
        {film && side === "film" ? <Films key={f.id} files={files} file={f} />
          : added?.type === "pdf" ? <iframe className="viewer__pdf" src={added.url} title={f.title} />
          : added?.type === "video" ? <Clip key={f.id} src={added.url} title={f.title} />
          : byHand && added === undefined ? null
          : added ? <Films key={f.id} files={[]} file={f} src={added.url} />
          : <Pages key={f.id}><Paper file={f} patient={patient} /></Pages>}
        {files.length > 1 && <>
          <button type="button" className="viewer__go" data-to="back" disabled={at === 0} aria-label="Previous file" onClick={() => go(-1)}><Icon name="chevron-left" /></button>
          <button type="button" className="viewer__go" data-to="on" disabled={at === files.length - 1} aria-label="Next file" onClick={() => go(1)}><Icon name="chevron-right" /></button>
        </>}
      </div>
      {/* A film on screen still prints as its report, which holds the picture. */}
      {picture && !added && <div className="viewer__paper" aria-hidden="true"><Paper file={f} patient={patient} /></div>}
    </dialog>,
    document.body,
  );
}

const downloadName = (f: RecordFile, s: Stored) => `${f.title.replace(/[^\w -]/g, "")} ${f.date}${s.type === "pdf" ? ".pdf" : ""}`;

/** Some phones film in a format that other browsers can't play. Then the file can still be downloaded. */
function Clip({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="viewer__sorry">This browser can’t play this video. Download it to watch it.</p>;
  return <video className="viewer__video" src={src} controls playsInline preload="metadata" aria-label={title} onError={() => setFailed(true)} />;
}

/** Paper at its real size, or as wide as the window allows. */
function Pages({ children }: { children: ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState<number>();
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setFit(clamp((el.clientWidth - (el.clientWidth < 700 ? 16 : 128)) / 794, 0.3, 1.25)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const now = zoom ?? fit;
  const step = (by: 1 | -1) => setZoom(by > 0 ? STEPS.find((s) => s > now + 0.01) ?? 3 : [...STEPS].reverse().find((s) => s < now - 0.01) ?? 0.5);
  return (
    <>
      <div ref={room} className="viewer__room" tabIndex={0} role="region" aria-label="Page"><div className="viewer__page" style={{ zoom: now }}>{children}</div></div>
      <Zoom now={now} fitted={zoom === undefined} onStep={step} onFit={() => setZoom(undefined)} low={0.5} high={3}><button type="button" aria-pressed={zoom === 1} onClick={() => setZoom(1)}>Full size</button></Zoom>
    </>
  );
}

function Zoom({ now, fitted, onStep, onFit, low, high, children }: { now: number; fitted: boolean; onStep: (by: 1 | -1) => void; onFit: () => void; low: number; high: number; children?: ReactNode }) {
  return (
    <div className="viewer__tools" role="toolbar" aria-label="Size and picture">
      <button type="button" aria-label="Zoom out" disabled={now <= low + 0.001} onClick={() => onStep(-1)}><Icon name="minus" /></button>
      <span className="num" aria-live="polite">{Math.round(now * 100)}%</span>
      <button type="button" aria-label="Zoom in" disabled={now >= high - 0.001} onClick={() => onStep(1)}><Icon name="plus" /></button>
      <button type="button" aria-pressed={fitted} onClick={onFit}>Fit</button>
      {children}
    </div>
  );
}

type Look = { z: number; x: number; y: number };
const REST: Look = { z: 1, x: 0, y: 0 };

/** One film, or two beside each other that move together. */
function Films({ files, file, src }: { files: RecordFile[]; file: RecordFile; src?: string }) {
  const others = comparable(files, file);
  const [look, setLook] = useState(REST);
  const [invert, setInvert] = useState(false);
  const [light, setLight] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [tuning, setTuning] = useState(false);
  const [beside, setBeside] = useState<RecordFile>();
  const step = (by: 1 | -1) => setLook((l) => { const z = clamp(by > 0 ? l.z * 1.35 : l.z / 1.35, 1, 8); return z === 1 ? REST : { z, x: (l.x * z) / l.z, y: (l.y * z) / l.z }; });
  const style = { "--z": look.z, "--x": `${look.x}px`, "--y": `${look.y}px`, filter: `brightness(${light}%) contrast(${contrast}%)${invert ? " invert(1)" : ""}` } as CSSProperties;
  const changed = invert || light !== 100 || contrast !== 100;
  return (
    <>
      <div className="viewer__films" data-two={beside ? "" : undefined}>
        {[file, beside].map((f) => f && <Film key={f.id} file={f} src={src ?? sample(filmOf(f)!.src)} style={style} look={look} onLook={setLook} label={beside ? fmtDate(f.date) : undefined} />)}
      </div>
      {tuning && (
        <div className="viewer__tune" role="group" aria-label="Light and contrast">
          <label>Brightness<input type="range" min={40} max={220} value={light} onChange={(e) => setLight(Number(e.target.value))} /></label>
          <label>Contrast<input type="range" min={50} max={250} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} /></label>
          <button type="button" aria-pressed={invert} onClick={() => setInvert(!invert)}>Black on white</button>
          <button type="button" disabled={!changed} onClick={() => { setInvert(false); setLight(100); setContrast(100); }}>Reset</button>
        </div>
      )}
      <Zoom now={look.z} fitted={look.z === 1} onStep={step} onFit={() => setLook(REST)} low={1} high={8}>
        <button type="button" aria-label="Light" aria-expanded={tuning} onClick={() => setTuning(!tuning)}><Icon name={equalizer} /><span>Light</span></button>
        {others.length > 0 && <button type="button" aria-label="Compare" aria-pressed={!!beside} onClick={() => setBeside(beside ? undefined : others[0])}><Icon name={columns} /><span>Compare</span></button>}
      </Zoom>
    </>
  );
}

function Film({ file, src, style, look, onLook, label }: { file: RecordFile; src: string; style: CSSProperties; look: Look; onLook: (l: Look) => void; label?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const now = useRef(look);
  useEffect(() => { now.current = look; }, [look]);

  // Zooms towards a point, and keeps the film from being pushed out of sight.
  const zoomAt = useCallback((z: number, px: number, py: number) => {
    const l = now.current;
    const r = el.current!.getBoundingClientRect();
    const [cx, cy] = [px - r.left - r.width / 2, py - r.top - r.height / 2];
    const k = clamp(z, 1, 8);
    const [mx, my] = [((k - 1) * r.width) / 2, ((k - 1) * r.height) / 2];
    now.current = { z: k, x: clamp(cx - ((cx - l.x) * k) / l.z, -mx, mx), y: clamp(cy - ((cy - l.y) * k) / l.z, -my, my) };
    onLook(now.current);
  }, [onLook]);
  // React listens to the wheel without the right to stop the page from scrolling, so this one is added by hand.
  useEffect(() => {
    const d = el.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(now.current.z * Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); };
    d.addEventListener("wheel", wheel, { passive: false });
    return () => d.removeEventListener("wheel", wheel);
  }, [zoomAt]);

  const move = (e: PointerEvent) => {
    const all = fingers.current;
    const was = all.get(e.pointerId);
    if (!was) return;
    const before = [...all.values()];
    all.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = [...all.values()];
    if (after.length === 2) {
      const wide = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
      zoomAt((now.current.z * wide(after)) / wide(before), (after[0].x + after[1].x) / 2, (after[0].y + after[1].y) / 2);
    } else if (now.current.z > 1) {
      const r = el.current!.getBoundingClientRect();
      const l = now.current;
      const [mx, my] = [((l.z - 1) * r.width) / 2, ((l.z - 1) * r.height) / 2];
      now.current = { z: l.z, x: clamp(l.x + e.clientX - was.x, -mx, mx), y: clamp(l.y + e.clientY - was.y, -my, my) };
      onLook(now.current);
    }
  };
  const lift = (e: PointerEvent) => void fingers.current.delete(e.pointerId);
  const film = filmOf(file);
  return (
    <figure>
      <div
        ref={el} className="viewer__film" data-near={look.z > 1 ? "" : undefined}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}
        onDoubleClick={(e) => (look.z > 1 ? onLook(REST) : zoomAt(2.5, e.clientX, e.clientY))}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image server */}
        <img src={src} style={style} draggable={false} alt={film ? `Drawn sample of a ${film.part.toLowerCase()} X-ray` : file.title} />
      </div>
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}

/** A small picture of the page or film itself, so people find a file by how it looks. */
export function Thumb({ file, patient, small }: { file: RecordFile; patient: Who; small?: boolean }) {
  const film = filmOf(file);
  const byHand = !!file.document && !file.document.sample;
  const added = useStoredFile(byHand ? file.id : undefined);
  if (byHand && added?.type !== "image") return (
    <span className="thumb" data-small={small ? "" : undefined} data-film={added?.type === "video" && !small ? "" : undefined} aria-hidden="true">
      {added?.type === "video" && !small && <video src={`${added.url}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} />}
      <span className="thumb__type"><Icon name={file.document!.kind === "Video" ? playCircle : "doc"} />{!small && file.document!.kind}</span>
    </span>
  );
  return (
    <span className="thumb" data-small={small ? "" : undefined} data-film={film || added ? "" : undefined} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image server */}
      {film || added ? <img src={film ? sample(film.src) : added!.url} alt="" loading="lazy" /> : small ? <Icon name={file.kind === "bill" ? "rupee" : file.kind === "prescription" ? "edit" : "doc"} /> : <span className="thumb__page"><Paper file={file} patient={patient} /></span>}
    </span>
  );
}

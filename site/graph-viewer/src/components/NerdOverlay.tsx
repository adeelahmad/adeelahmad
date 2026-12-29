import React, { useCallback, useEffect, useRef, useState } from "react";
import { Copy, Minus, Plus, RotateCcw, X } from "lucide-react";
import { n, secs } from "./nerdStatsData";

interface NerdOverlayProps {
  namespaceId: string;
  /** Sections of [label, value] rows, worked out by the page from the graph in view. */
  stats: () => [string, [string, string][]][];
  graph: { nodes: number; edges: number; documents: number };
  onClose: () => void;
}

interface Box { x: number; y: number; w: number; h: number; opacity: number; font: number }
const BOX_KEY = "kg_nerd_overlay_box";
const MIN_W = 260, MIN_H = 120, MARGIN = 8;
const DEFAULT_BOX = (cw: number): Box => ({ x: Math.max(MARGIN, cw - 400 - 12), y: 56, w: 400, h: 360, opacity: 0.6, font: 11 });

const loadBox = (cw: number): Box => {
  try { const v = JSON.parse(localStorage.getItem(BOX_KEY) || ""); if (v && typeof v.w === "number") return { ...DEFAULT_BOX(cw), ...v }; } catch { /* defaults */ }
  return DEFAULT_BOX(cw);
};
const clampBox = (b: Box, cw: number, ch: number): Box => {
  const w = Math.min(Math.max(MIN_W, b.w), Math.max(MIN_W, cw - 2 * MARGIN));
  const h = Math.min(Math.max(MIN_H, b.h), Math.max(MIN_H, ch - 2 * MARGIN));
  return { ...b, w, h, x: Math.min(Math.max(MARGIN, b.x), Math.max(MARGIN, cw - w - MARGIN)), y: Math.min(Math.max(MARGIN, b.y), Math.max(MARGIN, ch - h - MARGIN)) };
};

const mb = (b: number) => `${(b / 1048576).toFixed(0)} MB`;

/** Page frame rate from requestAnimationFrame, refreshed once a second. */
function useFps(): number | null {
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    let frames = 0, last = performance.now(), raf = 0;
    const loop = (t: number) => { frames++; if (t - last >= 1000) { setFps(Math.round((frames * 1000) / (t - last))); frames = 0; last = t; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return fps;
}

/**
 * "Stats for nerds" over the graph canvas, YouTube style: translucent, draggable by its title bar, resizable from the
 * corner, with opacity and text size controls. Shows every number the server and the page expose. Layout is remembered.
 */
export default function NerdOverlay({ namespaceId, stats, graph, onClose }: NerdOverlayProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>(() => loadBox(typeof window === "undefined" ? 1200 : window.innerWidth));
  const [copied, setCopied] = useState(false);
  const [, setNow] = useState(0);
  const fps = useFps();
  const startedAt = useRef(performance.timeOrigin);

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { try { localStorage.setItem(BOX_KEY, JSON.stringify(box)); } catch { /* not remembered */ } }, [box]);

  // Keep the box inside the canvas when the canvas changes size (sidebar toggle, full view, window resize).
  const parentSize = useCallback(() => { const p = ref.current?.parentElement; return p ? [p.clientWidth, p.clientHeight] : [window.innerWidth, window.innerHeight]; }, []);
  useEffect(() => {
    const p = ref.current?.parentElement; if (!p) return;
    const ro = new ResizeObserver(() => { const [cw, ch] = parentSize(); setBox(b => clampBox(b, cw, ch)); });
    ro.observe(p);
    return () => ro.disconnect();
  }, [parentSize]);

  // Drag (title bar) and resize (corner) share one pointer-capture pattern.
  const gesture = (kind: "move" | "resize") => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget as HTMLElement; el.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, start = box;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy; const [cw, ch] = parentSize();
      setBox(kind === "move" ? clampBox({ ...start, x: start.x + dx, y: start.y + dy }, cw, ch) : clampBox({ ...start, w: start.w + dx, h: start.h + dy }, cw, ch));
    };
    const onUp = () => { el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onUp); };
    el.addEventListener("pointermove", onMove); el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onUp);
  };

  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  const sections: [string, [string, string][]][] = [];
  const sec = (title: string, rows: [string, string][]) => { sections.push([title, rows]); };
  // The app shows its model server and import queue here; this page has neither, so it shows the graph itself.
  for (const [title, rows] of stats()) sec(title, rows);

  sec("This page", [
    ["Graph", `${n(graph.nodes)} nodes · ${n(graph.edges)} edges · ${n(graph.documents)} documents`],
    ["Frames", fps === null ? "—" : `${fps} fps`],
    ["Heap", mem ? `${mb(mem.usedJSHeapSize)} / ${mb(mem.jsHeapSizeLimit)}` : "not exposed"],
    ["Viewport", `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`],
    ["Page up", secs(performance.now())],
    ["Namespace", namespaceId],
  ]);

  const copy = () => {
    const text = sections.map(([title, rows]) => `## ${title}\n` + rows.map(([k, v]) => `${k}: ${v}`).join("\n")).join("\n\n");
    navigator.clipboard?.writeText(`Stats for nerds · ${new Date().toISOString()}\n\n${text}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); }).catch(() => undefined);
  };
  const reset = () => { const [cw, ch] = parentSize(); setBox(clampBox(DEFAULT_BOX(cw), cw, ch)); };
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div ref={ref} role="dialog" aria-label="Stats for nerds"
      className="absolute z-20 flex flex-col rounded-md text-white shadow-lg backdrop-blur-[2px] select-text overflow-hidden"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, background: `rgba(0,0,0,${box.opacity})`, fontSize: box.font, lineHeight: 1.35, textShadow: "0 0 2px rgba(0,0,0,.9)" }}
      onClick={stop} onContextMenu={stop} onWheel={stop} onDoubleClick={stop}>
      <div className="flex items-center gap-1.5 px-2 py-1 bg-white/10 cursor-move shrink-0 font-mono" onPointerDown={gesture("move")} onDoubleClick={reset} title="Drag to move · double-click to reset layout">
        <span className="font-bold tracking-wide uppercase text-[0.9em] text-white/80 mr-auto">stats for nerds</span>
        <input type="range" min={0.15} max={0.95} step={0.05} value={box.opacity} onChange={e => setBox(b => ({ ...b, opacity: Number(e.target.value) }))}
          onPointerDown={stop} className="w-16 h-1 accent-white/80 cursor-pointer" title={`Opacity ${Math.round(box.opacity * 100)}%`} aria-label="Opacity" />
        <button type="button" onPointerDown={stop} onClick={() => setBox(b => ({ ...b, font: Math.max(8, b.font - 1) }))} className="p-0.5 text-white/70 hover:text-white cursor-pointer" title="Smaller text" aria-label="Smaller text"><Minus size={11} /></button>
        <button type="button" onPointerDown={stop} onClick={() => setBox(b => ({ ...b, font: Math.min(18, b.font + 1) }))} className="p-0.5 text-white/70 hover:text-white cursor-pointer" title="Larger text" aria-label="Larger text"><Plus size={11} /></button>
        <button type="button" onPointerDown={stop} onClick={copy} className="p-0.5 text-white/70 hover:text-white cursor-pointer" title={copied ? "Copied" : "Copy all stats as text"} aria-label="Copy stats"><Copy size={11} className={copied ? "text-emerald-300" : ""} /></button>
        <button type="button" onPointerDown={stop} onClick={reset} className="p-0.5 text-white/70 hover:text-white cursor-pointer" title="Reset size and position" aria-label="Reset layout"><RotateCcw size={11} /></button>
        <button type="button" onPointerDown={stop} onClick={onClose} className="p-0.5 text-white/70 hover:text-white cursor-pointer" title="Hide (right-click the canvas to show again)" aria-label="Hide stats for nerds"><X size={12} /></button>
      </div>
      <div className="flex-1 overflow-auto px-2 py-1.5 font-mono space-y-2">
        {sections.map(([title, rows]) => (
          <section key={title}>
            <h3 className="text-white/55 uppercase tracking-wider text-[0.85em] mb-0.5">{title}</h3>
            {rows.map(([k, v], i) => (
              <div key={`${k}-${i}`} className="flex gap-2 leading-snug">
                <span className="w-[6.5em] shrink-0 text-white/60 truncate" title={k}>{k}</span>
                <span className="min-w-0 break-words" title={v}>{v}</span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div onPointerDown={gesture("resize")} className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize" title="Drag to resize" aria-label="Resize"
        style={{ background: "linear-gradient(135deg, transparent 50%, rgba(255,255,255,.45) 50%, rgba(255,255,255,.45) 60%, transparent 60%, transparent 75%, rgba(255,255,255,.45) 75%, rgba(255,255,255,.45) 85%, transparent 85%)" }} />
    </div>
  );
}

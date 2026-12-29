import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { LinkLike, Walk, bfsQueue, endId, pathTo } from "../graphLayout";
import { ModeSwitch, WalkMode, keysApply } from "./GraphExplorePanel";

interface Evidence { quote: string; document_title: string }

interface GraphWalkPanelProps {
  namespaceId: string;
  walk: Walk;
  step: number;
  onStep: (step: number) => void;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
  speedMs: number;
  onSpeed: (ms: number) => void;
  follow: boolean;
  onFollow: (follow: boolean) => void;
  nameOf: (id: string) => string;
  typeOf: (id: string) => string;
  onClose: () => void;
  mode: WalkMode;
  onMode: (m: WalkMode) => void;
}

const SPEEDS = [{ ms: 2500, label: "Slow" }, { ms: 1200, label: "Normal" }, { ms: 500, label: "Fast" }, { ms: 150, label: "Fastest" }];
const QUEUE_SHOWN = 8;


export default function GraphWalkPanel({
  namespaceId, walk, step, onStep, playing, onPlaying, speedMs, onSpeed, follow, onFollow, nameOf, typeOf, onClose, mode, onMode,
}: GraphWalkPanelProps) {
  const last = walk.steps.length - 1;
  const k = Math.min(step, last);
  const cur = walk.steps[k];
  const link = cur.link as (LinkLike & { description?: string }) | null;
  const [evidence, setEvidence] = useState<Evidence | null | "none" | "error">(null);
  const cache = useRef(new Map<string, Evidence | "none">());
  // Fast autoplay waits briefly before fetching, so skipped steps do not each make a request.
  const fetchDelay = useRef(0);
  fetchDelay.current = playing && speedMs < 500 ? 300 : 0;

  // Autoplay advances one step per tick and stops at the end.
  useEffect(() => {
    if (!playing) return;
    if (k >= last) { onPlaying(false); return; }
    const t = setTimeout(() => onStep(k + 1), speedMs);
    return () => clearTimeout(t);
  }, [playing, k, last, speedMs, onStep, onPlaying]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keysApply(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") { e.preventDefault(); onPlaying(false); onStep(Math.min(last, k + 1)); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); onPlaying(false); onStep(Math.max(0, k - 1)); }
      // A focused button or checkbox already handles Space itself.
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) { e.preventDefault(); onPlaying(!playing); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [k, last, playing, onStep, onPlaying]);

  // The evidence sentence for the hop that reached this node; fetched once per link.
  useEffect(() => {
    if (!link) { setEvidence(null); return; }
    const hit = cache.current.get(link.id);
    if (hit) { setEvidence(hit); return; }
    setEvidence(null);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/namespaces/${namespaceId}/edges/${encodeURIComponent(link.id)}/evidence`, { signal: ctrl.signal })
        .then(r => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then(data => {
          if (ctrl.signal.aborted) return;
          if (!data.success) throw new Error(data.error || "evidence failed");
          const row = Array.isArray(data.data) ? data.data.find((x: { quote?: string }) => x.quote) : null;
          const ev: Evidence | "none" = row?.quote ? { quote: String(row.quote), document_title: String(row.document_title ?? "") } : "none";
          cache.current.set(link.id, ev);
          setEvidence(ev);
        })
        .catch(() => { if (!ctrl.signal.aborted) setEvidence("error"); });
    }, fetchDelay.current);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [link, namespaceId]);

  const queue = walk.kind === "bfs" ? bfsQueue(walk, k) : [];
  const path = walk.kind === "dfs" ? pathTo(walk, cur.id) : [];
  const backtracked = walk.kind === "dfs" && k > 0 && cur.parent !== walk.steps[k - 1].id;
  const forward = link && cur.parent ? endId(link.source) === cur.parent : true;
  const go = (n: number) => { onPlaying(false); onStep(Math.max(0, Math.min(last, n))); };
  const iconBtn = "p-1 rounded hover:bg-gray-100 disabled:opacity-30";

  return (
    <div className="absolute z-20 bottom-3 left-1/2 -translate-x-1/2 w-[min(560px,calc(100%-24px))] bg-white/97 border border-gray-200 rounded-xl shadow-lg text-xs text-gray-700"
      onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-1 px-2 pt-2">
        <ModeSwitch mode={mode} onMode={onMode} />
        <span className="font-bold text-gray-800 mx-1">{walk.kind.toUpperCase()}</span>
        <button className={iconBtn} onClick={() => go(0)} disabled={k === 0} title="First step"><SkipBack size={14} /></button>
        <button className={iconBtn} onClick={() => go(k - 1)} disabled={k === 0} title="Previous step (left arrow)"><ChevronLeft size={14} /></button>
        <button className={`${iconBtn} !p-1.5 bg-indigo-600 text-white hover:!bg-indigo-700`} onClick={() => onPlaying(!playing)} disabled={k >= last && !playing}
          title={playing ? "Pause (space)" : "Play (space)"}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button className={iconBtn} onClick={() => go(k + 1)} disabled={k >= last} title="Next step (right arrow)"><ChevronRight size={14} /></button>
        <button className={iconBtn} onClick={() => go(last)} disabled={k >= last} title="Last step"><SkipForward size={14} /></button>
        <span className="tabular-nums text-gray-500 ml-1">Step {k + 1} of {last + 1}</span>
        <select value={speedMs} onChange={e => onSpeed(Number(e.target.value))} className="ml-auto border border-gray-200 rounded px-1 py-0.5" title="Autoplay speed">
          {SPEEDS.map(s => <option key={s.ms} value={s.ms}>{s.label}</option>)}
        </select>
        <label className="flex items-center gap-1 ml-1" title="Keep the current node in the middle of the view">
          <input type="checkbox" checked={follow} onChange={e => onFollow(e.target.checked)} /> Follow
        </label>
        <button className={iconBtn} onClick={onClose} title="Close"><X size={14} /></button>
      </div>
      <input type="range" min={0} max={last} value={k} onChange={e => go(Number(e.target.value))}
        className="w-[calc(100%-16px)] mx-2 accent-indigo-600" aria-label="Walk step" />
      <div className="px-3 pb-2 space-y-1">
        <div>
          <span className="text-gray-500">{k === 0 ? "Start at" : "Visit"} </span>
          <span className="font-bold text-indigo-700">{nameOf(cur.id)}</span>
          <span className="text-gray-400"> ({typeOf(cur.id)}) · depth {cur.depth}</span>
          {backtracked && cur.parent && <span className="ml-1 text-amber-700">· backtracked to {nameOf(cur.parent)}</span>}
        </div>
        {link && cur.parent && (
          <div className="text-gray-600">
            {forward
              ? <>{nameOf(cur.parent)} <span className="font-semibold text-gray-800">→ {link.relationship_type} →</span> {nameOf(cur.id)}</>
              : <>{nameOf(cur.id)} <span className="font-semibold text-gray-800">→ {link.relationship_type} →</span> {nameOf(cur.parent)}</>}
            {link.description && <span className="text-gray-400"> · {link.description.slice(0, 160)}</span>}
          </div>
        )}
        {link && (
          <div className="border-l-2 border-indigo-200 pl-2 text-gray-600 italic">
            {evidence === null ? <span className="text-gray-400 not-italic">Loading evidence…</span>
              : evidence === "none" ? <span className="text-gray-400 not-italic">No stored evidence sentence for this link.</span>
              : evidence === "error" ? <span className="text-red-500 not-italic">Could not load the evidence for this link.</span>
              : <>“{evidence.quote.length > 260 ? `${evidence.quote.slice(0, 260)}…` : evidence.quote}” <span className="not-italic text-gray-400">· {evidence.document_title}</span></>}
          </div>
        )}
        {walk.kind === "bfs" ? (
          <div className="text-gray-500">
            <span className="font-semibold text-amber-700">Queue ({queue.length})</span>{queue.length ? ": " : " is empty"}
            {queue.slice(0, QUEUE_SHOWN).map(s => nameOf(s.id)).join(", ")}
            {queue.length > QUEUE_SHOWN && ` +${queue.length - QUEUE_SHOWN} more`}
          </div>
        ) : (
          <div className="text-gray-500 truncate" title={path.map(s => nameOf(s.id)).join(" › ")}>
            <span className="font-semibold text-indigo-700">Path</span>: {path.map(s => nameOf(s.id)).join(" › ")}
          </div>
        )}
      </div>
    </div>
  );
}

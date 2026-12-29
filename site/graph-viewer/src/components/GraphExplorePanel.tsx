import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, X } from "lucide-react";
import { LinkLike, NextStep, endId } from "../graphLayout";

export type WalkMode = "explore" | "tour";

interface Evidence { quote: string; document_title: string }
type EvidenceState = Evidence | "none" | "error";

/** Stored evidence per link id. Found or missing evidence is kept; a failed fetch is retried on the next load. */
function useEdgeEvidence(namespaceId: string) {
  const cache = useRef(new Map<string, EvidenceState>());
  const pending = useRef(new Set<string>());
  const generation = useRef(0);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { generation.current++; cache.current = new Map(); pending.current = new Set(); }, [namespaceId]);
  const load = useCallback((id: string) => {
    const known = cache.current.get(id);
    if ((known && known !== "error") || pending.current.has(id)) return;
    const gen = generation.current;
    pending.current.add(id);
    fetch(`/api/namespaces/${namespaceId}/edges/${encodeURIComponent(id)}/evidence`)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then(data => {
        if (!data.success) throw new Error(data.error || "evidence failed");
        const row = Array.isArray(data.data) ? data.data.find((x: { quote?: string }) => x.quote) : null;
        return row ? { quote: String(row.quote), document_title: String(row.document_title ?? "") } : "none" as const;
      })
      .catch(() => "error" as const)
      .then(ev => {
        if (gen !== generation.current) return;
        cache.current.set(id, ev);
        pending.current.delete(id);
        bump();
      });
  }, [namespaceId]);
  return { load, get: (id: string) => cache.current.get(id) };
}

export function ModeSwitch({ mode, onMode }: { mode: WalkMode; onMode: (m: WalkMode) => void }) {
  return (
    <div className="flex rounded border border-gray-200 overflow-hidden text-xs" role="group" aria-label="Walk mode">
      {(["explore", "tour"] as const).map(m => (
        <button key={m} onClick={() => onMode(m)} title={m === "explore" ? "Choose each next step yourself" : "Play an automatic tour from here"}
          className={`px-2 py-0.5 ${mode === m ? "bg-indigo-600 text-white" : "hover:bg-gray-100"}`}>
          {m === "explore" ? "Explore" : "Auto tour"}
        </button>
      ))}
    </div>
  );
}

interface GraphExplorePanelProps<L extends LinkLike> {
  namespaceId: string;
  /** Every linked entity is already on the trail. */
  allOnTrail: boolean;
  trail: string[];
  onTrail: (trail: string[]) => void;
  choices: NextStep<L>[];
  more: NextStep<L>[];
  nameOf: (id: string) => string;
  typeOf: (id: string) => string;
  linksOf: (id: string) => number;
  docsOf: (id: string) => number | undefined;
  follow: boolean;
  onFollow: (follow: boolean) => void;
  mode: WalkMode;
  onMode: (m: WalkMode) => void;
  onClose: () => void;
}

// Keys act only when focus is on the page or the graph, never while typing or choosing in a form control.
export const keysApply = (t: EventTarget | null) => {
  if (t === document.body) return true;
  if (!(t instanceof HTMLElement) || !t.closest("[data-graph-canvas]") || t.isContentEditable) return false;
  if (t instanceof HTMLInputElement) return ["checkbox", "radio", "button"].includes(t.type);
  return !["TEXTAREA", "SELECT"].includes(t.tagName);
};

export default function GraphExplorePanel<L extends LinkLike & { relationship_type: string }>({
  namespaceId, allOnTrail, trail, onTrail, choices, more, nameOf, typeOf, linksOf, docsOf, follow, onFollow, mode, onMode, onClose,
}: GraphExplorePanelProps<L>) {
  const current = trail[trail.length - 1];
  const [moreOpen, setMoreOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const evidence = useEdgeEvidence(namespaceId);
  const go = (id: string) => onTrail([...trail, id]);

  // Each new entity starts with its list at the top and "More" closed, however the step was taken.
  useEffect(() => { setMoreOpen(false); listRef.current?.scrollTo({ top: 0 }); }, [current]);
  const back = () => trail.length > 1 && onTrail(trail.slice(0, -1));

  useEffect(() => { for (const c of choices) for (const l of c.links) evidence.load(l.id); }, [choices, evidence.load]);

  // Left arrow goes back; 1-7 pick a next step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keysApply(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft" && trail.length > 1) { e.preventDefault(); onTrail(trail.slice(0, -1)); }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) { e.preventDefault(); onTrail([...trail, choices[n - 1].id]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [trail, choices, onTrail]);

  const relation = (s: NextStep<L>) => {
    const l = s.links[0];
    const out = endId(l.source) === current;
    const extra = s.links.length > 1 ? ` +${s.links.length - 1} more` : "";
    return (
      <span title={s.links.map(x => x.relationship_type).join(", ")}>
        {out ? nameOf(current) : nameOf(s.id)} <span className="font-semibold text-gray-800">→ {l.relationship_type} →</span> {out ? nameOf(s.id) : nameOf(current)}
        {extra && <span className="text-gray-400">{extra}</span>}
      </span>
    );
  };

  // The shown relation's own evidence first; otherwise another link's, labelled with that link's relation.
  const evidenceLine = (s: NextStep<L>) => {
    const states = s.links.map(l => evidence.get(l.id));
    const at = states.findIndex(x => typeof x === "object" && x !== null);
    if (at >= 0) {
      const hit = states[at] as Evidence;
      return <>
        {at > 0 && <span className="not-italic text-gray-500">for {s.links[at].relationship_type}: </span>}
        “{hit.quote.length > 220 ? `${hit.quote.slice(0, 220)}…` : hit.quote}” <span className="not-italic text-gray-400">· {hit.document_title}</span>
      </>;
    }
    if (states.some(x => x === undefined)) return <span className="not-italic text-gray-400">Loading evidence…</span>;
    if (states.every(x => x === "error")) return <span className="not-italic text-red-500">Could not load the evidence.</span>;
    return <span className="not-italic text-gray-400">No stored evidence sentence for this link.</span>;
  };

  const docs = docsOf(current);
  return (
    <div className="absolute z-20 right-3 top-24 bottom-12 w-[min(400px,calc(100%-24px))] flex flex-col bg-white/97 border border-gray-200 rounded-xl shadow-lg text-xs text-gray-700"
      onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-2 px-2 pt-2">
        <ModeSwitch mode={mode} onMode={onMode} />
        <button className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 flex items-center gap-0.5" onClick={back} disabled={trail.length < 2} title="Back (left arrow)">
          <ArrowLeft size={14} /> Back
        </button>
        <label className="flex items-center gap-1 ml-auto" title="Keep the current entity in the middle of the view">
          <input type="checkbox" checked={follow} onChange={e => onFollow(e.target.checked)} /> Follow
        </label>
        <button className="p-1 rounded hover:bg-gray-100" onClick={onClose} title="Close"><X size={14} /></button>
      </div>
      <div className="px-3 pt-1 flex flex-wrap items-center gap-0.5 text-gray-500" aria-label="Trail">
        {trail.map((id, i) => (
          <React.Fragment key={`${id}-${i}`}>
            {i > 0 && <ChevronRight size={12} className="text-gray-300" />}
            <button onClick={() => onTrail(trail.slice(0, i + 1))} disabled={i === trail.length - 1}
              className={`px-1 rounded ${i === trail.length - 1 ? "font-bold text-indigo-700" : "hover:bg-indigo-50 hover:text-indigo-700"}`}>
              {nameOf(id)}
            </button>
          </React.Fragment>
        ))}
      </div>
      <div className="px-3 pb-1 text-gray-500">
        <span className="font-bold text-gray-800">{nameOf(current)}</span> ({typeOf(current)}) · links to {linksOf(current)} in view
        {docs !== undefined && <> · in {docs} document{docs === 1 ? "" : "s"}</>}
      </div>
      <div ref={listRef} className="overflow-y-auto min-h-0 px-2 pb-2 space-y-1">
        {choices.length === 0 && more.length === 0 && (
          <p className="px-1 py-2 text-gray-400">
            {allOnTrail
              ? "Every entity linked to this one is already on your trail. Use Back or a trail entry to go elsewhere."
              : "No linked entities in this view. Lowering \"Seen in N+ documents\" shows more links."}
          </p>
        )}
        {choices.map((s, i) => (
          <button key={s.id} onClick={() => go(s.id)}
            className="w-full text-left rounded-lg border border-gray-200 px-2 py-1.5 hover:border-indigo-300 hover:bg-indigo-50/50 space-y-0.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] text-gray-400 tabular-nums">{i + 1}</span>
              <span className="font-semibold text-gray-900">{nameOf(s.id)}</span>
              <span className="text-gray-400">({typeOf(s.id)})</span>
              <span className="ml-auto text-gray-400 tabular-nums whitespace-nowrap">
                {s.shared} shared doc{s.shared === 1 ? "" : "s"}{s.weight > 1 ? ` · ${s.weight} links` : ""}
              </span>
            </div>
            <div className="text-gray-600">{relation(s)}</div>
            <div className="italic text-gray-600">{evidenceLine(s)}</div>
          </button>
        ))}
        {more.length > 0 && (
          <div>
            <button onClick={() => setMoreOpen(o => !o)} className="flex items-center gap-1 px-1 py-1 font-semibold text-gray-600 hover:text-indigo-700">
              {moreOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} More ({more.length})
            </button>
            {moreOpen && (
              <div className="space-y-0.5">
                {more.map(s => (
                  <button key={s.id} onClick={() => go(s.id)} className="w-full flex items-baseline gap-1.5 text-left px-2 py-1 rounded hover:bg-indigo-50">
                    <span className="font-medium text-gray-800 truncate">{nameOf(s.id)}</span>
                    {s.hub && <span className="text-[10px] px-1 rounded bg-gray-100 text-gray-500" title="Links to many entities">links to {s.neighbours}</span>}
                    <span className="text-gray-500 truncate flex-1">{s.links[0].relationship_type}</span>
                    <span className="text-gray-400 tabular-nums whitespace-nowrap">{s.shared} shared</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

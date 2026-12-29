import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, Route, X } from "lucide-react";

// Find the way from one entity to another: pick a start and an end (type a name, click a node on the graph, or
// right-click it), then read the route hop by hop with the reason for each link.

type Hop = { from: string; to: string; rel: string; description?: string; edgeId?: string };
type Evidence = { quote: string; document_title: string } | "none" | "error" | null;

interface Props {
  namespaceId: string;
  from: string | null;
  to: string | null;
  onFrom: (id: string | null) => void;
  onTo: (id: string | null) => void;
  hops: Hop[] | null;
  candidates: { id: string; name: string; type: string }[];
  nameOf: (id: string) => string;
  typeOf: (id: string) => string;
  onFocus: (id: string) => void;
  onClose: () => void;
}

function Picker({ label, value, onPick, candidates, nameOf }: {
  label: string; value: string | null; onPick: (id: string | null) => void;
  candidates: Props["candidates"]; nameOf: (id: string) => string;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { setQ(value ? nameOf(value) : ""); }, [value, nameOf]);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || (value && nameOf(value).toLowerCase() === t)) return [];
    return candidates.filter(c => c.name.toLowerCase().includes(t)).slice(0, 8);
  }, [q, candidates, value, nameOf]);
  return (
    <div className="relative">
      <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">{label}</label>
      <div className="flex items-center gap-1">
        <input value={q} placeholder="Type a name, or click a node" aria-label={label}
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={e => { setQ(e.target.value); setOpen(true); if (!e.target.value) onPick(null); }}
          className="flex-1 min-w-0 border border-gray-200 rounded-md px-2 py-1 text-xs focus:outline-none focus:border-indigo-400" />
        {value && <button className="p-1 rounded hover:bg-gray-100" onClick={() => onPick(null)} aria-label={`Clear ${label}`}><X size={12} /></button>}
      </div>
      {open && hits.length > 0 && (
        <ul className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          {hits.map(c => (
            <li key={c.id}>
              <button className="block w-full text-left px-2 py-1 hover:bg-indigo-50 truncate" onMouseDown={e => { e.preventDefault(); onPick(c.id); setOpen(false); }}>
                {c.name} <span className="text-gray-400">({c.type})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HopEvidence({ namespaceId, edgeId }: { namespaceId: string; edgeId?: string }) {
  const [ev, setEv] = useState<Evidence>(null);
  useEffect(() => {
    if (!edgeId) { setEv("none"); return; }
    const ctrl = new AbortController();
    setEv(null);
    fetch(`/api/namespaces/${namespaceId}/edges/${encodeURIComponent(edgeId)}/evidence`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(d => {
        const e = Array.isArray(d?.data) ? d.data.find((x: { quote?: string }) => x.quote) : null;
        setEv(e?.quote ? { quote: e.quote, document_title: e.document_title ?? "" } : "none");
      })
      .catch(() => { if (!ctrl.signal.aborted) setEv("error"); });
    return () => ctrl.abort();
  }, [namespaceId, edgeId]);
  if (ev === null) return <div className="text-gray-400">Loading the quote…</div>;
  if (ev === "error") return <div className="text-red-500">Could not load the quote for this link.</div>;
  if (ev === "none") return <div className="text-gray-400">No quote: this link comes from how the site is organised.</div>;
  return (
    <div className="border-l-2 border-indigo-200 pl-2 italic text-gray-600">
      “{ev.quote.length > 220 ? `${ev.quote.slice(0, 220)}…` : ev.quote}” <span className="not-italic text-gray-400">· {ev.document_title}</span>
    </div>
  );
}

export default function GraphPathPanel({ namespaceId, from, to, onFrom, onTo, hops, candidates, nameOf, typeOf, onFocus, onClose }: Props) {
  return (
    <div className="flex flex-col min-h-0 h-full bg-white text-xs text-gray-700">
      <div className="flex items-center gap-2 px-3 pt-2 whitespace-nowrap">
        <Route size={14} className="text-indigo-600" />
        <span className="font-bold text-gray-800">Path between two things</span>
        <button className="ml-auto p-1 rounded hover:bg-gray-100" onClick={onClose} aria-label="Close path"><X size={14} /></button>
      </div>
      <div className="px-3 pt-2 space-y-2">
        <Picker label="Start" value={from} onPick={onFrom} candidates={candidates} nameOf={nameOf} />
        <Picker label="End" value={to} onPick={onTo} candidates={candidates} nameOf={nameOf} />
        {from && to && from !== to && (
          <button className="text-indigo-600 hover:underline" onClick={() => { onFrom(to); onTo(from); }}>Swap start and end</button>
        )}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1.5">
        {!from || !to ? (
          <p className="text-gray-500">Pick a start and an end. Type a name, click a node on the graph (the start first, then the end), or right-click a node.</p>
        ) : from === to ? (
          <p className="text-gray-500">The start and the end are the same thing.</p>
        ) : !hops ? (
          <p className="text-amber-700">There is no path between {nameOf(from)} and {nameOf(to)} in this view.</p>
        ) : (
          <>
            <p className="text-gray-500">{hops.length} step{hops.length === 1 ? "" : "s"}, the shortest way.</p>
            <button className="font-bold text-indigo-700 hover:underline text-left" onClick={() => onFocus(from)}>
              {nameOf(from)} <span className="font-normal text-gray-400">({typeOf(from)})</span>
            </button>
            {hops.map((h, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-start gap-1 text-gray-600 pl-1">
                  <ArrowDown size={12} className="mt-0.5 text-indigo-400 shrink-0" />
                  <div className="space-y-1 min-w-0">
                    <div><span className="font-semibold text-gray-800">{h.rel.replace(/_/g, " ").toLowerCase()}</span>{h.description && <span className="text-gray-500"> · {h.description}</span>}</div>
                    <HopEvidence namespaceId={namespaceId} edgeId={h.edgeId} />
                  </div>
                </div>
                <button className="font-bold text-indigo-700 hover:underline text-left" onClick={() => onFocus(h.to)}>
                  {nameOf(h.to)} <span className="font-normal text-gray-400">({typeOf(h.to)})</span>
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

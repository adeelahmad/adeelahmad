import React, { useState } from "react";
import { ChevronDown, ChevronUp, Minimize2, Maximize2 } from "lucide-react";
import { Clustering, LOOSE_ENDS } from "../graphLayout";

interface GraphClusterPanelProps {
  clustering: Clustering;
  active: number | null;
  onPick: (id: number | null) => void;
  colorOf: (id: number) => string;
  collapsed: Set<number>;
  /** Fold (true) or open (false) one cluster, or every cluster when id is null. */
  onFold: (id: number | null, fold: boolean) => void;
}

export default function GraphClusterPanel({ clustering, active, onPick, colorOf, collapsed, onFold }: GraphClusterPanelProps) {
  const [open, setOpen] = useState(true);
  const picked = clustering.clusters.find(c => c.id === active);
  const topics = clustering.clusters.filter(c => c.id !== LOOSE_ENDS).length;
  return (
    <div className="flex flex-col min-h-0 h-full bg-white text-xs"
      onClick={e => e.stopPropagation()}>
      <button className="flex items-center justify-between px-2 py-1.5 font-bold text-gray-700" onClick={() => setOpen(o => !o)}>
        <span>Clusters ({topics})</span>
        {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>
      {open && (
        <div className="overflow-y-auto px-2 pb-2 space-y-1 min-h-0">
          <p className="text-[10px] text-gray-500">
            Grouped by how things link, named after their best-linked members. Each starts as one bubble: click a bubble,
            or a name here, to open it.
          </p>
          <div className="flex gap-1.5">
            <button className="flex items-center gap-1 px-2 py-1 rounded border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 whitespace-nowrap"
              onClick={() => onFold(null, false)}><Maximize2 size={11} /> Open all</button>
            <button className="flex items-center gap-1 px-2 py-1 rounded border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 whitespace-nowrap"
              onClick={() => onFold(null, true)}><Minimize2 size={11} /> Fold all</button>
          </div>
          {clustering.clusters.map(c => (
            <div key={c.id} className={`flex items-center gap-1 rounded hover:bg-indigo-50 ${c.id === active ? "bg-indigo-50 ring-1 ring-indigo-200" : ""}`}>
              <button onClick={() => onPick(c.id === active ? null : c.id)} className="flex-1 min-w-0 flex items-center gap-1.5 text-left px-1.5 py-1">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorOf(c.id) }} />
                <span className="flex-1 truncate" title={c.name}>{c.name}</span>
                <span className="text-gray-400 tabular-nums">{c.members.length}</span>
              </button>
              <button className="px-1.5 py-1 text-gray-500 hover:text-indigo-700" onClick={() => onFold(c.id, !collapsed.has(c.id))}
                aria-label={collapsed.has(c.id) ? `Open ${c.name}` : `Fold ${c.name}`} title={collapsed.has(c.id) ? "Open this cluster" : "Fold into one bubble"}>
                {collapsed.has(c.id) ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
              </button>
            </div>
          ))}
          {picked && (
            <div className="border-t border-gray-100 pt-1.5 space-y-1">
              <div><span className="font-semibold text-gray-600">Top entities: </span>{picked.top.join(", ") || "none"}</div>

            </div>
          )}
        </div>
      )}
    </div>
  );
}

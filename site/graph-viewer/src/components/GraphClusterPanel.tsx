import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Clustering, LOOSE_ENDS } from "../graphLayout";

interface GraphClusterPanelProps {
  clustering: Clustering;
  active: number | null;
  onPick: (id: number | null) => void;
  colorOf: (id: number) => string;
}

export default function GraphClusterPanel({ clustering, active, onPick, colorOf }: GraphClusterPanelProps) {
  const [open, setOpen] = useState(true);
  const picked = clustering.clusters.find(c => c.id === active);
  const topics = clustering.clusters.filter(c => c.id !== LOOSE_ENDS).length;
  return (
    <div className="absolute z-10 right-3 bottom-12 w-72 max-h-[55%] flex flex-col bg-white/95 border border-gray-200 rounded-lg shadow-sm text-xs"
      onClick={e => e.stopPropagation()}>
      <button className="flex items-center justify-between px-2 py-1.5 font-bold text-gray-700" onClick={() => setOpen(o => !o)}>
        <span>Clusters ({topics})</span>
        {open ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>
      {open && (
        <div className="overflow-y-auto px-2 pb-2 space-y-1 min-h-0">
          <p className="text-[10px] text-gray-400">
            Grouped by links drawn in this view. Named after the top non-person entities. Small groups join the cluster they
            share the most documents with, otherwise Loose ends.
          </p>
          {clustering.clusters.map(c => (
            <button key={c.id} onClick={() => onPick(c.id === active ? null : c.id)}
              className={`w-full flex items-center gap-1.5 text-left px-1.5 py-1 rounded hover:bg-indigo-50 ${c.id === active ? "bg-indigo-50 ring-1 ring-indigo-200" : ""}`}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: colorOf(c.id) }} />
              <span className="flex-1 truncate" title={c.name}>{c.name}</span>
              <span className="text-gray-400 tabular-nums">{c.members.length}</span>
            </button>
          ))}
          {picked && (
            <div className="border-t border-gray-100 pt-1.5 space-y-1">
              <div><span className="font-semibold text-gray-600">Top entities: </span>{picked.top.join(", ") || "none"}</div>
              <div><span className="font-semibold text-gray-600">People ({picked.people.length}): </span>
                {picked.people.slice(0, 30).join(", ") || "none"}{picked.people.length > 30 && ` +${picked.people.length - 30} more`}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

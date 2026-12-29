import React, { useEffect, useState } from "react";
import { Download, GitMerge, Pencil, RefreshCw, X } from "lucide-react";

export const ALL_NAMESPACES = "__all__";

/** A selected node, or a cluster selected as a unit (its central node stands in for rename and merge). */
export type SelectionUnit =
  | { kind: "node"; id: string }
  | { kind: "cluster"; key: string; name: string; members: string[]; rep: string };

export interface SelNode { id: string; name: string; type: string; namespace_id: string }

interface SelectionActionsProps {
  units: SelectionUnit[];
  nodeOf: (id: string) => SelNode | undefined;
  /** Screen position of a node inside the canvas, for the inline rename box. */
  screenPos: (id: string) => { x: number; y: number } | null;
  onChanged: () => void;
  onClear: () => void;
}

const STRUCTURAL = ["Document", "Source Type", "Connector Instance"];
export const repOf = (u: SelectionUnit) => (u.kind === "node" ? u.id : u.rep);
export const membersOf = (u: SelectionUnit) => (u.kind === "node" ? [u.id] : u.members);

const groupByNamespace = (nodes: SelNode[]) => {
  const out = new Map<string, string[]>();
  for (const n of nodes) (out.get(n.namespace_id) ?? out.set(n.namespace_id, []).get(n.namespace_id)!).push(n.id);
  return out;
};

export default function SelectionActions({ units, nodeOf, screenPos, onChanged, onClear }: SelectionActionsProps) {
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);
  useEffect(() => setRenaming(null), [units]);

  const reps = units.map(repOf).map(nodeOf).filter((n): n is SelNode => !!n);
  const members = [...new Set(units.flatMap(membersOf))].map(nodeOf).filter((n): n is SelNode => !!n);
  const clusters = units.filter(u => u.kind === "cluster").length;

  const mergeBlock = (() => {
    if (reps.length < 2) return "Select two or more nodes or clusters to merge";
    if (reps.some(n => STRUCTURAL.includes(n.type))) return "Documents and source nodes cannot be merged";
    if (new Set(reps.map(n => n.namespace_id)).size > 1) return "Merging across namespaces is not supported yet";
    const types = [...new Set(reps.map(n => n.type))];
    if (types.length > 1) return `All must have the same type (selected: ${types.join(", ")})`;
    return null;
  })();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (err: any) { setToast(err.message || String(err)); } finally { setBusy(false); }
  };

  const rename = (id: string, name: string) => run(async () => {
    const n = nodeOf(id);
    if (!n || !name.trim() || name.trim() === n.name) { setRenaming(null); return; }
    const res = await fetch(`/api/namespaces/${encodeURIComponent(n.namespace_id)}/nodes/${encodeURIComponent(id)}/rename`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim() }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Rename failed");
    setRenaming(null);
    setToast(`Renamed "${n.name}" to "${name.trim()}" in this browser; the old name is kept as an alias`);
    onChanged();
  });

  // The app's Reprocess re-runs extraction; this site has none, so the button is left out.
  const _reprocess = () => run(async () => {
    const jobs: string[] = [];
    for (const [ns, ids] of groupByNamespace(members)) {
      const res = await fetch(`/api/namespaces/${encodeURIComponent(ns)}/reprocess`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ node_ids: ids }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 404 && !data?.error) { setToast("Reprocess unavailable"); return; }
      if (!data?.success) throw new Error(data?.error || `Reprocess failed (HTTP ${res.status})`);
      jobs.push(String(data.job_id));
    }
    setToast(`Reprocess queued: job ${jobs.join(", ")}`);
  });

  const exportZip = () => run(async () => {
    const res = await fetch("/api/export-selection", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodes: members.map(n => ({ namespace_id: n.namespace_id, id: n.id })) }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `Export failed (HTTP ${res.status})`);
    const blob = await res.blob();
    const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "kg-export.zip";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    setToast(`Exported ${members.length} entities`);
  });

  const merge = () => run(async () => {
    if (mergeBlock) return;
    if (!confirm(`Merge ${reps.length} ${reps[0].type} nodes (${reps.map(n => n.name).join(", ")}) into one? Edges and evidence move to the kept node; the other names become aliases. This changes only your copy in this browser.`)) return;
    const res = await fetch(`/api/namespaces/${encodeURIComponent(reps[0].namespace_id)}/merge-nodes`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ node_ids: reps.map(n => n.id) }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || "Merge failed");
    setToast(`Merged into "${data.data.name}" (${data.data.merged.length} merged)`);
    onClear();
    onChanged();
  });

  const renameTarget = reps.length === 1 ? reps[0] : null;
  const renamePos = renaming ? screenPos(renaming.id) : null;
  const btn = "flex items-center gap-1 px-2 py-1 rounded-md hover:bg-indigo-50 disabled:opacity-40 disabled:hover:bg-transparent";

  return (
    <>
      {units.length > 0 && (
        <div data-selection-toolbar className="absolute z-30 bottom-14 left-1/2 -translate-x-1/2 flex items-center gap-1 whitespace-nowrap bg-white border border-gray-200 rounded-lg shadow-lg text-xs font-semibold text-gray-700 px-2 py-1"
          onClick={e => e.stopPropagation()}>
          <span className="px-1 text-gray-500 font-normal tabular-nums">
            {units.length} selected{clusters ? ` (${clusters} cluster${clusters > 1 ? "s" : ""}, ${members.length} entities)` : ""}
          </span>
          <button className={btn} disabled={busy || !renameTarget || STRUCTURAL.includes(renameTarget.type)}
            title={renameTarget ? (units[0].kind === "cluster" ? `Clusters have no stored name: renames the central node "${renameTarget.name}"` : "Rename") : "Select one node or cluster to rename"}
            onClick={() => renameTarget && setRenaming({ id: renameTarget.id, value: renameTarget.name })}>
            <Pencil size={12} /> Rename
          </button>
          <button className={btn} disabled={busy} onClick={exportZip} title="Download a zip: nodes, edges, documents, evidence, notes and a manifest">
            <Download size={12} /> Export
          </button>
          <span title={mergeBlock ?? "Merge into one node"}>
            <button className={btn} disabled={busy || !!mergeBlock} onClick={merge}><GitMerge size={12} /> Merge</button>
          </span>
          <button className={btn} onClick={onClear} title="Clear selection"><X size={12} /></button>
        </div>
      )}
      {renaming && (
        <form className="absolute z-30" style={renamePos ? { left: renamePos.x + 8, top: renamePos.y - 14 } : { left: "50%", top: 60 }}
          onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); void rename(renaming.id, renaming.value); }}>
          <input autoFocus aria-label="New name" value={renaming.value} disabled={busy}
            onChange={e => setRenaming({ ...renaming, value: e.target.value })}
            onKeyDown={e => { if (e.key === "Escape") setRenaming(null); }}
            onBlur={() => { if (!busy) setRenaming(null); }}
            className="border border-indigo-400 rounded px-1.5 py-0.5 text-xs shadow-lg outline-none w-56 bg-white" />
        </form>
      )}
      {toast && (
        <div role="status" className="absolute z-30 top-14 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs rounded-lg px-3 py-1.5 shadow-lg max-w-[80%]">
          {toast}
        </div>
      )}
    </>
  );
}

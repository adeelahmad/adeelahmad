import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Undo2, X } from "lucide-react";

interface Pair {
  a_id: string; a_name: string; a_type: string; b_id: string; b_name: string; b_type: string;
  rules: string[]; tier: "A" | "B" | "C"; similarity: number | null; contained: boolean; type_match: string;
  shared_neighbours: number; shared_docs: number; possible_matches: number | null; group_id: string | null; people: boolean;
}
type Section = "people" | "other";
interface Data {
  computed_at: string | null; decided: { same: number; different: number }; pairs: Pair[];
  counts: { people: boolean; tier: Pair["tier"]; items: number }[]; page: number; pages: number; importing: boolean;
}
type Item = (
  | { kind: "pair"; pair: Pair }
  | { kind: "group"; short: { id: string; name: string; type: string }; possible: number; pairs: Pair[] }
) & { key: string; tier: Pair["tier"]; people: boolean };
type Decision = "same" | "different";

interface DuplicatesPanelProps {
  namespaceId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

const RULE_TITLES: Record<string, string> = {
  B1: "Same name without spaces and punctuation",
  B2: "Same uncommon first word",
  B3: "Same uncommon last word",
  B4: "One name is the other's initials",
  B5: "Same first 4 letters and similar spelling",
  B6: "Same first 3 letters and similar spelling",
  B7: "Same last 4 letters and similar spelling",
  B8: "Same name or alias (any script, case and Unicode form ignored)",
  D1: "Same DBpedia item",
};
const TIER_TITLES: Record<string, string> = {
  A: "Same name, written differently, or the same DBpedia item",
  B: "Very similar, or the only longer name that fits, and they share a document or a linked entity",
  C: "Similar spelling (0.93+, or 0.88+ for two people), or an uncommon short name that fits several longer names",
};
const tierClass = (t: string) => (t === "A" ? "bg-emerald-100 text-emerald-800" : t === "B" ? "bg-sky-100 text-sky-800" : "bg-gray-100 text-gray-600");

// Tier C pairs from one short name with several possible matches form one group; everything else is one row.
// A group with any person in it goes to People as a whole, so it is never split across the two sections.
function toItems(pairs: Pair[]): Item[] {
  const items: Item[] = [];
  const groups = new Map<string, Extract<Item, { kind: "group" }>>();
  for (const p of pairs) {
    if (p.tier !== "C" || !p.group_id) { items.push({ kind: "pair", key: `${p.a_id}|${p.b_id}`, tier: p.tier, people: p.people, pair: p }); continue; }
    let g = groups.get(p.group_id);
    if (!g) {
      const short = p.a_id === p.group_id ? { id: p.a_id, name: p.a_name, type: p.a_type } : { id: p.b_id, name: p.b_name, type: p.b_type };
      g = { kind: "group", key: `group|${p.group_id}`, tier: "C", people: false, short, possible: p.possible_matches ?? 0, pairs: [] };
      groups.set(p.group_id, g);
      items.push(g);
    }
    g.pairs.push(p);
    g.people ||= p.people;
  }
  return items;
}

export default function DuplicatesPanel({ namespaceId, onSelect, onClose }: DuplicatesPanelProps) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [computing, setComputing] = useState(false);
  const [section, setSection] = useState<Section>("other");
  const [page, setPage] = useState(1);
  const [last, setLast] = useState<Pair | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/namespaces/${namespaceId}/duplicates?section=${section}&page=${page}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not load possible duplicates");
      setData(json.data);
      setError("");
    } catch (err: any) {
      setError(err.message);
    }
  }, [namespaceId, section, page]);

  const compute = useCallback(async () => {
    setComputing(true);
    try {
      const res = await fetch(`/api/namespaces/${namespaceId}/duplicates/compute`, { method: "POST" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not compute possible duplicates");
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setComputing(false);
    }
  }, [namespaceId, load]);

  useEffect(() => { void load(); }, [load]);
  const showSection = (s: Section) => { setSection(s); setPage(1); };

  // One decision at a time, so a double click cannot count twice.
  const decide = async (p: Pair, status: Decision | "pending") => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/namespaces/${namespaceId}/duplicates`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ a_id: p.a_id, b_id: p.b_id, status }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not save the decision");
      if (status === "pending") { setLast(null); await load(); return; }
      setLast(p);
      // Reload the page so its rows and the tier counts stay in step with the server.
      await load();
    } catch (err: any) {
      // The list may be out of date (for example after a recompute elsewhere): show the error and reload it.
      setError(err.message);
      await load();
    } finally {
      setSaving(false);
    }
  };

  // The server pages by item, so a page holds whole groups; counts are items (a group counts once).
  const items = useMemo(() => toItems(data?.pairs ?? []), [data]);
  const tierCounts = (people: boolean) => (["A", "B", "C"] as const)
    .map(t => [t, data?.counts.find(c => c.people === people && c.tier === t)?.items ?? 0] as const);

  const name = (id: string, label: string, type: string) => (
    <button className="font-semibold text-gray-900 hover:text-indigo-700 hover:underline text-left" onClick={() => onSelect(id)} title="Select on the graph">
      {label} <span className="font-normal text-gray-400">({type})</span>
    </button>
  );
  const facts = (p: Pair) => (
    <span className="text-gray-500">
      <span title={p.rules.map(r => `${r}: ${RULE_TITLES[r]}`).join("\n")}>{p.rules.join("+")}</span>
      {`${p.similarity != null ? ` · similarity ${p.similarity.toFixed(2)}` : ""} · ${p.shared_docs} shared doc${p.shared_docs === 1 ? "" : "s"} · ${p.shared_neighbours} shared link${p.shared_neighbours === 1 ? "" : "s"}`}
      {p.type_match === "conflict" && <span className="ml-1 px-1 rounded bg-amber-100 text-amber-800">types differ</span>}
    </span>
  );
  const buttons = (p: Pair) => (
    <span className="flex gap-1 shrink-0">
      <button className="px-2 py-0.5 rounded border border-emerald-300 text-emerald-800 hover:bg-emerald-50 disabled:opacity-40" disabled={saving} onClick={() => decide(p, "same")}>Same</button>
      <button className="px-2 py-0.5 rounded border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-40" disabled={saving} onClick={() => decide(p, "different")}>Different</button>
    </span>
  );
  const tierBadge = (t: string) => <span className={`text-[10px] font-bold px-1.5 rounded ${tierClass(t)}`} title={TIER_TITLES[t]}>{t}</span>;

  return (
    <div className="absolute z-20 right-3 top-24 bottom-12 w-[min(440px,calc(100%-24px))] flex flex-col bg-white/97 border border-gray-200 rounded-xl shadow-lg text-xs text-gray-700"
      onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-2 px-3 pt-2">
        <span className="font-bold text-gray-800">Possible duplicates</span>
        <button className="ml-auto p-1 rounded hover:bg-gray-100 flex items-center gap-1 disabled:opacity-40" onClick={compute} disabled={computing}
          title="Find pairs again; decided pairs stay decided">
          <RefreshCw size={12} className={computing ? "animate-spin" : ""} /> {data?.computed_at ? "Recompute" : "Find duplicates"}
        </button>
        {last && (
          <button className="p-1 rounded hover:bg-gray-100 flex items-center gap-1" onClick={() => decide(last, "pending")} title={`Undo: ${last.a_name} / ${last.b_name}`}>
            <Undo2 size={12} /> Undo
          </button>
        )}
        <button className="p-1 rounded hover:bg-gray-100" onClick={onClose} title="Close"><X size={14} /></button>
      </div>
      <p className="px-3 pt-1 text-[10px] text-gray-400">
        Pairs that may be one thing under two names. "Same" and "Different" only record your decision; nothing is merged.
        {data?.computed_at && ` Found ${new Date(data.computed_at).toLocaleString()}. Decided: ${data.decided.same} same, ${data.decided.different} different.`}
      </p>
      {error && <p className="px-3 pt-1 text-red-600">{error}</p>}
      {data?.importing && <p className="px-3 pt-1 text-amber-700">An import is running. The list is recomputed when it finishes.</p>}
      <div className="flex gap-1 px-3 pt-2" role="tablist" aria-label="Section">
        {([["people", "People", true], ["other", "Other entities", false]] as const).map(([key, title, people]) => (
          <button key={key} role="tab" aria-selected={section === key} onClick={() => showSection(key)}
            className={`px-2 py-1 rounded-md border flex items-center gap-1.5 ${section === key ? "border-indigo-300 bg-indigo-50 text-indigo-800" : "border-gray-200 hover:bg-gray-50"}`}>
            <span className="font-semibold">{title}</span>
            {tierCounts(people).filter(([, n]) => n > 0).map(([t, n]) => <span key={t} className="text-gray-500">{tierBadge(t)} {n}</span>)}
          </button>
        ))}
      </div>
      <div className="overflow-y-auto min-h-0 px-2 py-2 space-y-1 flex-1">
        {!data && !error && <p className="px-1 text-gray-400">Loading…</p>}
        {data && !data.computed_at && !computing && <p className="px-1 text-gray-500">Not computed yet for this namespace. Press "Find duplicates"; it takes a few seconds.</p>}
        {data?.computed_at && data.pairs.length === 0 && <p className="px-1 text-gray-500">No pending pairs in this section.</p>}
              {items.map(item => item.kind === "pair" ? (
                <div key={item.key} className="rounded-lg border border-gray-200 px-2 py-1.5 space-y-1">
                  <div className="flex items-start gap-1.5">
                    {tierBadge(item.pair.tier)}
                    <div className="flex-1 min-w-0 flex flex-wrap gap-x-1.5">
                      {name(item.pair.a_id, item.pair.a_name, item.pair.a_type)}
                      <span className="text-gray-400">and</span>
                      {name(item.pair.b_id, item.pair.b_name, item.pair.b_type)}
                    </div>
                    {buttons(item.pair)}
                  </div>
                  <div className="pl-5">{facts(item.pair)}</div>
                </div>
              ) : (
                <div key={item.key} className="rounded-lg border border-gray-200 px-2 py-1.5 space-y-1">
                  <div className="flex items-start gap-1.5">
                    {tierBadge(item.tier)}
                    <div className="flex-1 min-w-0">
                      {name(item.short.id, item.short.name, item.short.type)}
                      <span className="text-gray-500"> could be any of {item.possible} longer names{item.pairs.length < item.possible ? ` (${item.pairs.length} listed)` : ""}:</span>
                    </div>
                  </div>
                  {item.pairs.map(p => {
                    const other = p.a_id === item.short.id ? { id: p.b_id, name: p.b_name, type: p.b_type } : { id: p.a_id, name: p.a_name, type: p.a_type };
                    return (
                      <div key={`${p.a_id}|${p.b_id}`} className="pl-5 flex items-start gap-1.5">
                        <div className="flex-1 min-w-0">{name(other.id, other.name, other.type)}<div>{facts(p)}</div></div>
                        {buttons(p)}
                      </div>
                    );
                  })}
                </div>
              ))}
      </div>
      {data && data.pages > 1 && (
        <div className="flex items-center justify-center gap-3 px-3 py-1.5 border-t border-gray-100">
          <button className="px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span className="text-gray-500 tabular-nums">Page {data.page} of {data.pages}</span>
          <button className="px-2 py-0.5 rounded border border-gray-200 hover:bg-gray-50 disabled:opacity-40" disabled={page >= data.pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

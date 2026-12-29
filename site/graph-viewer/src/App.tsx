import React, { useEffect, useMemo, useState } from "react";
import GraphCanvas from "./components/GraphCanvas";
import { GraphNode } from "./types";
import { SiteNode, TYPE_NAMES, readGraph, setEvidenceSource, toAppGraph } from "./staticData";

// Colours per kind of item, matching the rest of the site.
const COLORS: Record<string, string> = {
  Theme: "#1d2bd8", Skill: "#1e7e43", "Reading topic": "#b06000", "Timeline entry": "#80868b", Project: "#7b3fb8",
  Writing: "#0b7a86", "Talk or report": "#c5221f", Section: "#202124", Start: "#202124",
};
const colorOf = (t: string) => COLORS[t] ?? "#5f6368";
const ROOT = "../";
const hrefOf = (n: SiteNode) => (!n.href ? "" : /^https:\/\//.test(n.href) ? n.href : ROOT + n.href);
const num = (n: number) => n.toLocaleString("en-AU");
const LIST_STEP = 60;

function idFromHash() { return decodeURIComponent(location.hash.slice(1)); }

export default function App() {
  const site = useMemo(readGraph, []);
  const { nodes, edges, byId } = useMemo(() => toAppGraph(site), [site]);
  useEffect(() => setEvidenceSource(edges, byId), [edges, byId]);
  const nodeById = useMemo(() => new Map(nodes.map(n => [n.id, n])), [nodes]);
  const links = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const e of edges) {
      (m.get(e.source_node_id) ?? m.set(e.source_node_id, []).get(e.source_node_id)!).push(e.target_node_id);
      (m.get(e.target_node_id) ?? m.set(e.target_node_id, []).get(e.target_node_id)!).push(e.source_node_id);
    }
    return m;
  }, [edges]);
  const [selected, setSelected] = useState<string | null>(() => (byId.has(idFromHash()) ? idFromHash() : null));
  const [search, setSearch] = useState("");
  const [listType, setListType] = useState<string | null>(null);
  const [limit, setLimit] = useState(LIST_STEP);
  const [full, setFull] = useState(false);
  const [walkRequest, setWalkRequest] = useState<{ id: string; n: number } | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);

  // GA4 events through the site's site.js (no-op if analytics is blocked).
  const track = (name: string, p: Record<string, string> = {}) => {
    const t = (window as unknown as { trackEvent?: (n: string, p: Record<string, string>) => void }).trackEvent;
    if (typeof t === "function") t(name, { search_area: "graph", ...p });
  };
  // The address keeps the selected item, so a view can be shared and the back button works.
  const select = (id: string | null, push = true) => {
    setSelected(id);
    const h = id ? "#" + encodeURIComponent(id).replace(/%3A/g, ":").replace(/%2F/g, "/") : "";
    if (push && location.hash !== h) history.pushState(null, "", h || location.pathname);
    const n = id ? byId.get(id) : null;
    if (push && n) track("graph_select", { link_text: n.label, filter: n.type });
  };
  useEffect(() => {
    const on = () => setSelected(byId.has(idFromHash()) ? idFromHash() : null);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, [byId]);
  useEffect(() => {
    document.body.classList.toggle("kg-full", full);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const types = useMemo(() => {
    const c = new Map<string, number>();
    for (const n of nodes) if (n.type !== "Start") c.set(n.type, (c.get(n.type) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [nodes]);
  const q = search.trim().toLowerCase();
  const list = useMemo(() => nodes
    .filter(n => n.type !== "Start" && (!listType || n.type === listType) && (!q || n.name.toLowerCase().includes(q) || (n.description ?? "").toLowerCase().includes(q)))
    .sort((a, b) => (links.get(b.id)?.length ?? 0) - (links.get(a.id)?.length ?? 0) || a.name.localeCompare(b.name)), [nodes, listType, q, links]);
  useEffect(() => setLimit(LIST_STEP), [listType, q]);
  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(() => track("search", { search_term: q }), 1500);
    return () => clearTimeout(t);
  }, [q]);

  const sel = selected ? byId.get(selected) : null;
  const walkFrom = (id: string) => { track("graph_walk", { link_text: byId.get(id)?.label ?? id }); select(id); setWalkRequest({ id, n: Date.now() }); document.querySelector("[data-graph-canvas]")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  const showChapter = (i: number) => { track("graph_tour", { link_text: String(i + 1) }); setChapter(i); select(site.tour[i].node); };

  return (
    <div className="kg font-sans text-gray-800">
      {site.tour.length > 0 && (
        <div className="kg-journey mb-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-gray-500 mr-1">The journey:</span>
          {site.tour.map((c, i) => (
            <button key={c.node} onClick={() => showChapter(i)} className={`px-2 py-1 rounded-full border ${chapter === i ? "bg-[#1d2bd8] border-[#1d2bd8] text-white" : "border-gray-200 bg-white hover:border-[#1d2bd8]"}`}>
              {c.when}
            </button>
          ))}
        </div>
      )}
      {chapter !== null && site.tour[chapter] && (
        <div className="mb-3 rounded-xl border border-[#1d2bd8] bg-white p-3 text-sm">
          <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold">Chapter {chapter + 1} of {site.tour.length} · {site.tour[chapter].when}</p>
          <p className="font-semibold text-base text-gray-900 mt-0.5">{site.tour[chapter].title}</p>
          <p className="mt-1 text-gray-700 leading-relaxed">{site.tour[chapter].text}</p>
          <div className="mt-2 flex gap-2 text-xs">
            <button disabled={chapter === 0} onClick={() => showChapter(chapter - 1)} className="px-2 py-1 rounded border border-gray-200 disabled:opacity-40">← Back</button>
            {chapter < site.tour.length - 1 && <button onClick={() => showChapter(chapter + 1)} className="px-2 py-1 rounded bg-[#1d2bd8] text-white">Next chapter →</button>}
            <button onClick={() => walkFrom(site.tour[chapter].node)} className="px-2 py-1 rounded border border-gray-200">Walk from here</button>
            <button onClick={() => setChapter(null)} className="px-2 py-1 rounded border border-gray-200">Close</button>
          </div>
        </div>
      )}
      <div className={`kg-canvas rounded-2xl border border-gray-200 overflow-hidden bg-white ${full ? "kg-canvas--full" : ""}`}>
        <GraphCanvas nodes={nodes} edges={edges} selectedNodeId={selected} onSelectNode={(n: GraphNode | null) => select(n ? n.id : null)}
          searchQuery={search} fullView={full} onToggleFullView={() => { if (!full) track("graph_fullscreen"); setFull(f => !f); }} colorOf={colorOf} startId="me" walkRequest={walkRequest} />
      </div>

      <div className="kg-lower mt-4 grid gap-4 rounded-2xl border border-gray-200 bg-white overflow-hidden">
        <div className="p-4 min-w-0">
          <p className="text-sm font-semibold text-[#1d2bd8] mb-2">Items and links ({num(nodes.length)} · {num(edges.length)})</p>
          <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search skills, projects, posts, topics…"
            aria-label="Search the graph" className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-[#1d2bd8]" />
          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            <button onClick={() => { setListType(null); track("graph_filter", { filter: "kind", link_text: "all" }); }} className={`px-2.5 py-1 rounded-full border ${!listType ? "bg-[#1d2bd8] text-white border-[#1d2bd8]" : "border-gray-200"}`}>All kinds</button>
            {types.map(([t, c]) => (
              <button key={t} onClick={() => { setListType(listType === t ? null : t); track("graph_filter", { filter: "kind", link_text: listType === t ? "all" : t }); }} className={`px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 ${listType === t ? "bg-[#1d2bd8] text-white border-[#1d2bd8]" : "border-gray-200"}`}>
                <span className="w-2 h-2 rounded-full" style={{ background: colorOf(t) }} />{t} <span className="opacity-60 tabular-nums">{c}</span>
              </button>
            ))}
          </div>
          <ul className="mt-3 space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {list.slice(0, limit).map(n => {
              const s = byId.get(n.id)!;
              return (
                <li key={n.id}>
                  <button onClick={() => select(n.id)} className={`w-full text-left rounded-xl border px-3 py-2 hover:border-[#1d2bd8] ${selected === n.id ? "border-[#1d2bd8] bg-indigo-50/40" : "border-gray-200"}`}>
                    <span className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-gray-900">{n.name}</span>
                      <span className="text-[9px] uppercase tracking-wide font-semibold px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{n.type}</span>
                      <span className="ml-auto text-[11px] text-gray-400 tabular-nums">{links.get(n.id)?.length ?? 0} links</span>
                    </span>
                    {(s.sub || s.text) && <span className="block mt-0.5 text-[11px] text-gray-500 truncate">{s.sub ? s.sub + (s.text ? " · " : "") : ""}{s.text}</span>}
                  </button>
                </li>
              );
            })}
            {!list.length && <li className="text-sm text-gray-400">Nothing matches.</li>}
          </ul>
          {list.length > limit && <button onClick={() => setLimit(l => l + LIST_STEP)} className="mt-2 text-xs text-[#1d2bd8] hover:underline">Show more ({num(list.length - limit)} left)</button>}
        </div>
        <aside className="kg-detail p-4 border-t border-gray-200 min-w-0" aria-live="polite">
          {!sel ? (
            <p className="text-sm text-gray-400 text-center mt-10">Pick any item on the graph or in the list to see what it is and what it connects to.</p>
          ) : (
            <Detail n={sel} ids={links.get(sel.id) ?? []} byId={byId} nameOf={id => nodeById.get(id)?.name ?? id} onPick={id => select(id)} onWalk={() => walkFrom(sel.id)} />
          )}
        </aside>
      </div>
      <p className="mt-3 text-[11px] text-gray-500">Graph viewer adapted from my own knowledge-graph tool. Here it runs on this site's public data only{site.asOf ? `; stars last counted on ${site.asOf}` : ""}.</p>
    </div>
  );
}

function Detail({ n, ids, byId, nameOf, onPick, onWalk }: { n: SiteNode; ids: string[]; byId: Map<string, SiteNode>; nameOf: (id: string) => string; onPick: (id: string) => void; onWalk: () => void }) {
  const h = hrefOf(n);
  const groups = new Map<string, string[]>();
  for (const id of [...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
    const t = TYPE_NAMES[byId.get(id)?.type ?? ""] ?? "Other";
    if (t === "Start") continue;
    (groups.get(t) ?? groups.set(t, []).get(t)!).push(id);
  }
  const max = Math.max(1, ...(n.years ?? []).map(y => y[1]));
  return (
    <div className="text-sm">
      <p className="text-[10px] uppercase tracking-wide font-semibold text-gray-500">{TYPE_NAMES[n.type] ?? n.type}</p>
      <h2 className="text-xl font-semibold text-gray-900 leading-tight mt-0.5">{n.label}</h2>
      {n.sub && <p className="text-xs text-gray-500 mt-1">{n.sub}</p>}
      {n.text && <p className="mt-2 text-gray-700 leading-relaxed">{n.text}</p>}
      {n.type === "theme" && (
        <>
          <p className="mt-2 text-gray-700">{num(n.stars ?? 0)} repositories starred and {num(n.reads ?? 0)} links saved on this theme. Stars by year:</p>
          <div className="mt-1 flex items-end gap-0.5 h-10" aria-hidden="true">
            {(n.years ?? []).map(y => <span key={y[0]} title={`${y[0]}: ${y[1]}`} className="flex-1 rounded-t bg-[#1d2bd8]/70" style={{ height: `${Math.max(4, (y[1] / max) * 100)}%` }} />)}
          </div>
        </>
      )}
      {n.type === "reading" && n.links && n.links.length > 0 && (
        <>
          <p className="mt-2 text-gray-700">{num(n.n ?? 0)} links saved. The newest:</p>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">{n.links.map(l => <li key={l.url}><a href={l.url} rel="noopener" className="text-[#1d2bd8] hover:underline">{l.title}</a></li>)}</ul>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {h && <a href={h} rel={/^https:/.test(h) ? "noopener" : undefined} className="px-2.5 py-1 rounded-lg bg-[#1d2bd8] text-white">Open{/^https:/.test(h) ? " ↗" : " →"}</a>}
        <button onClick={onWalk} className="px-2.5 py-1 rounded-lg border border-gray-200 hover:border-[#1d2bd8]">Walk from here</button>
      </div>
      {[...groups.entries()].map(([t, list]) => (
        <details key={t} open={list.length < 12} className="mt-3 border-t border-gray-100 pt-2">
          <summary className="cursor-pointer font-semibold text-gray-700">{t} <span className="text-gray-400 font-normal tabular-nums">{list.length}</span></summary>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {list.map(id => (
              <button key={id} onClick={() => onPick(id)} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-gray-200 text-xs hover:border-[#1d2bd8]">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: colorOf(TYPE_NAMES[byId.get(id)?.type ?? ""] ?? "") }} />{nameOf(id)}
              </button>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

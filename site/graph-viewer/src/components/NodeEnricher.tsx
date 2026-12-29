import { useEffect, useState } from "react";
import { GraphNode } from "../types";
import { ChevronLeft, Loader2, FileText, PanelLeft, PanelRight, ExternalLink } from "lucide-react";
import EntityNotes, { NotesData } from "./EntityNotes";
import SourceViewer from "./SourceViewer";

interface NodeEnricherProps {
  nodeId: string;
  nodes: GraphNode[];
  currentNamespaceId: string;
  namespaceName?: string;
  onBack: () => void;
  onNavigateToNode: (nodeId: string) => void;
}

// The app's full entity page, read-only: its notes editor and AI dossier write to the app's store, so the middle
// column here shows what the site says about the entity instead.
export default function NodeEnricher({ nodeId, nodes, currentNamespaceId, namespaceName, onBack, onNavigateToNode }: NodeEnricherProps) {
  const [notes, setNotes] = useState<NotesData | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [source, setSource] = useState<{ documentId: string; focusStart?: number } | null>(null);
  const [sourceOpen, setSourceOpen] = useState(true);
  const [detailsOpen, setDetailsOpen] = useState(true);

  useEffect(() => {
    const ctrl = new AbortController();
    setNotes(null); setNotesError(null); setSource(null);
    fetch(`/api/namespaces/${encodeURIComponent(currentNamespaceId)}/nodes/${encodeURIComponent(nodeId)}/notes`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(json => json.success ? setNotes(json.data) : setNotesError(json.error || "Failed to load entity"))
      .catch(err => { if (err.name !== "AbortError") setNotesError(err.message); });
    return () => ctrl.abort();
  }, [currentNamespaceId, nodeId]);

  const firstSource = notes?.documents.find(d => d.has_source);
  const shownSource = source ?? (firstSource ? { documentId: firstSource.id } : null);
  const node = (notes?.node ?? nodes.find(n => n.id === nodeId)) as (GraphNode & { properties?: Record<string, any> }) | undefined;

  if (!node || !notes) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <p className="text-sm text-gray-500 flex items-center gap-2">
          {!notesError && <Loader2 size={13} className="animate-spin" />}{notesError ?? "Loading entity..."}
        </p>
        <button onClick={onBack} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer">Go Back</button>
      </div>
    );
  }

  const openSource = (documentId: string, focusStart?: number) => { setSource({ documentId, focusStart }); setSourceOpen(true); };
  const toggleBtn = (on: boolean) => `p-2 rounded-xl border transition cursor-pointer ${on ? "bg-indigo-50 border-indigo-200 text-indigo-600" : "bg-white border-gray-200 text-gray-500 hover:text-indigo-600"}`;
  const p = node.properties ?? {};
  const years = Object.entries((p.stars_by_year ?? {}) as Record<string, number>);
  const max = Math.max(1, ...years.map(([, v]) => v));
  const newest = (p.newest_links ?? []) as { title: string; url: string; month: string }[];
  const byKind = new Map<string, NotesData["relationships"]>();
  for (const r of notes.relationships) (byKind.get(r.other.type) ?? byKind.set(r.other.type, []).get(r.other.type)!).push(r);

  return (
    <div className="flex flex-col h-full bg-[#fcfcfc] overflow-hidden">
      <header className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-gray-200 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={onBack} className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-gray-100 rounded-xl transition cursor-pointer" title="Back to the graph">
            <ChevronLeft size={16} />
          </button>
          <button onClick={() => setDetailsOpen(v => !v)} className={toggleBtn(detailsOpen)} title="Entity details">
            <PanelLeft size={14} />
          </button>
          <h2 dir="auto" className="text-sm font-bold text-gray-900 font-display truncate">{node.name}</h2>
          <span className="text-[10px] px-2 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-600 font-bold uppercase rounded-md shrink-0">{node.type}</span>
          <span className="text-[10px] text-gray-400 font-mono truncate hidden md:inline">{namespaceName || currentNamespaceId}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {p.href && (
            <a href={p.href} className="flex items-center gap-1.5 py-2 px-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition shadow-sm">
              <ExternalLink size={13} /> Open on the site
            </a>
          )}
          <button onClick={() => setSourceOpen(v => !v)} disabled={!shownSource} className={`${toggleBtn(sourceOpen && !!shownSource)} disabled:opacity-40`} title="Source document">
            <PanelRight size={14} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {detailsOpen && (
          <aside className="w-[340px] max-w-[45%] shrink-0 border-r border-gray-200 overflow-y-auto p-3 bg-[#fafafa]">
            <EntityNotes data={notes} namespaceId={currentNamespaceId} namespaceName={namespaceName} onNavigateToNode={onNavigateToNode} onOpenSource={openSource} />
          </aside>
        )}
        <main className="flex-1 min-w-0 bg-white overflow-y-auto px-8 py-6">
          <h1 dir="auto" className="text-2xl font-bold text-gray-900 font-display">{node.name}</h1>
          {p.detail && <p className="text-xs text-gray-500 mt-1">{p.detail}</p>}
          {node.description && <p className="mt-4 text-[15px] leading-relaxed text-gray-700 max-w-prose">{node.description}</p>}
          {years.length > 0 && (
            <section className="mt-6">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Stars by year</h3>
              <div className="mt-2 flex items-end gap-1 h-24 max-w-md" aria-hidden="true">
                {years.map(([y, v]) => (
                  <div key={y} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${y}: ${v}`}>
                    <div className="w-full rounded-t bg-indigo-500/80" style={{ height: `${Math.max(3, (v / max) * 100)}%` }} />
                    <span className="text-[9px] text-gray-400 font-mono">{y.slice(2)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {newest.length > 0 && (
            <section className="mt-6">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Newest saved links ({p.saved_links ?? newest.length} in all)</h3>
              <ul className="mt-2 space-y-1.5 text-sm">
                {newest.map(l => <li key={l.url}><a href={l.url} className="text-indigo-600 hover:underline">{l.title}</a> <span className="text-[10px] text-gray-400 font-mono">{l.month}</span></li>)}
              </ul>
            </section>
          )}
          {[...byKind.entries()].map(([kind, rs]) => (
            <section key={kind} className="mt-6">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">{kind} ({rs.length})</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {rs.map(r => (
                  <button key={r.id} onClick={() => onNavigateToNode(r.other.id)} className="text-xs px-2.5 py-1 rounded-full border border-gray-200 hover:border-indigo-300 hover:text-indigo-600 cursor-pointer">
                    {r.direction === "out" ? "→" : "←"} {r.other.name}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </main>
        {sourceOpen && shownSource && (
          <aside className="w-[38%] min-w-[300px] max-w-[640px] shrink-0 border-l border-gray-200 hidden md:block">
            <SourceViewer key={`${shownSource.documentId}:${shownSource.focusStart ?? ""}`} namespaceId={currentNamespaceId} documentId={shownSource.documentId}
              nodeId={nodeId} focusStart={shownSource.focusStart} onClose={() => setSourceOpen(false)} />
          </aside>
        )}
        {!shownSource && sourceOpen && (
          <aside className="w-[220px] shrink-0 border-l border-gray-200 p-4 text-xs text-gray-400 hidden md:flex items-start gap-2">
            <FileText size={13} className="shrink-0 mt-0.5" /> No source text for this entity: it comes from the site's structure, not from one page.
          </aside>
        )}
      </div>
    </div>
  );
}

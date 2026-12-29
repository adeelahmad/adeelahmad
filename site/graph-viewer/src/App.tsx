// The knowledge-graph app's shell (sidebar, header, graph tab, Ask, chat, SQL), running on this site's public graph.
// staticApi.ts answers the app's /api routes in the browser, so the components below are the app's own.
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown, Database, Download, FileJson, FileSpreadsheet, Gauge, HelpCircle, Map as MapIcon, Menu, MessageSquare, MessageSquareQuote,
  Network, PanelLeft, PanelLeftClose, Plus, RefreshCw, RotateCcw, Search, Sparkles, Trash2, X, Footprints,
} from "lucide-react";
import GraphCanvas from "./components/GraphCanvas";
import GraphExplorer from "./components/GraphExplorer";
import GlobalSearch from "./components/GlobalSearch";
import AskPanel from "./components/AskPanel";
import SqlConsole from "./components/SqlConsole";
import ChatInterface from "./components/ChatInterface";
import NerdOverlay from "./components/NerdOverlay";
import NodeEnricher from "./components/NodeEnricher";
import { Document, GraphEdge, GraphNode, Namespace } from "./types";
import { NS, NS_NAME, SiteGraph, hasEdits, resetEdits } from "./staticApi";

type Tab = "visual" | "ask" | "chat" | "sql";
const NERD_OVERLAY_KEY = "kg_nerd_overlay";
const idFromHash = () => decodeURIComponent(location.hash.slice(1));

export default function App({ site, version }: { site: SiteGraph; version: number }) {
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  const [activeTab, setActiveTab] = useState<Tab>("visual");
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [namespaces, setNamespaces] = useState<Namespace[]>([]);
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [graphVersion, setGraphVersion] = useState(0);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [fullView, setFullView] = useState(false);
  const [nerdOverlay, setNerdOverlay] = useState(() => { try { return localStorage.getItem(NERD_OVERLAY_KEY) === "1"; } catch { return false; } });
  const [enrichmentNodeId, setEnrichmentNodeId] = useState<string | null>(null);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showDownload, setShowDownload] = useState(false);
  const [conversations, setConversations] = useState<{ id: string; namespace_id: string; title: string; created_at: string }[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversationSearch, setConversationSearch] = useState("");
  const [chapter, setChapter] = useState<number | null>(null);
  const [edited, setEdited] = useState(hasEdits);
  const downloadRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  // The whole graph, as the app's shared state. The canvas asks for its own rule-filtered view.
  useEffect(() => {
    let stop = false;
    setLoading(true);
    Promise.all([fetch(`/api/namespaces/${NS}/graph`).then(r => r.json()), fetch("/api/namespaces").then(r => r.json())]).then(([g, ns]) => {
      if (stop) return;
      setNodes(g.data.nodes); setEdges(g.data.edges); setDocuments(g.data.documents); setNamespaces(ns.data);
      setGraphVersion(v => v + 1); setEdited(hasEdits()); setLoading(false);
      setSelectedNode(cur => (cur ? g.data.nodes.find((n: GraphNode) => n.id === cur.id) ?? null : g.data.nodes.find((n: GraphNode) => n.id === (idFromHash() || "me")) ?? null));
    });
    return () => { stop = true; };
  }, [refresh, version]);

  // GA4 events through the site's site.js (no-op if analytics is blocked).
  const track = (name: string, p: Record<string, string> = {}) => {
    const t = (window as unknown as { trackEvent?: (n: string, p: Record<string, string>) => void }).trackEvent;
    if (typeof t === "function") t(name, { search_area: "graph", ...p });
  };
  // The address keeps the selected item, so a view can be shared and the back button works.
  const select = (n: GraphNode | null) => {
    setSelectedNode(n);
    if (n && n.id !== selectedNode?.id) track("graph_select", { link_text: n.name, filter: n.type });
    const h = n ? "#" + encodeURIComponent(n.id).replace(/%3A/g, ":").replace(/%2F/g, "/") : "";
    if (location.hash !== h) history.pushState(null, "", h || location.pathname + location.search);
  };
  useEffect(() => {
    const on = () => setSelectedNode(nodes.find(n => n.id === idFromHash()) ?? null);
    window.addEventListener("popstate", on);
    return () => window.removeEventListener("popstate", on);
  }, [nodes]);

  const fetchConversations = () => fetch(`/api/namespaces/${NS}/chat_conversations`).then(r => r.json()).then(j => j.success && setConversations(j.data));
  useEffect(() => { void fetchConversations(); }, []);
  const newChat = async () => {
    const j = await (await fetch(`/api/namespaces/${NS}/chat_conversations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "New Conversation" }) })).json();
    if (j.success) { await fetchConversations(); setActiveConversationId(j.data.id); setActiveTab("chat"); }
  };
  const deleteChat = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await fetch(`/api/namespaces/${NS}/chat_conversations/${id}`, { method: "DELETE" });
    if (activeConversationId === id) setActiveConversationId(null);
    await fetchConversations();
  };

  useEffect(() => { try { localStorage.setItem(NERD_OVERLAY_KEY, nerdOverlay ? "1" : "0"); } catch { /* not remembered */ } }, [nerdOverlay]);
  useEffect(() => {
    document.body.classList.toggle("kg-full", fullView);
    if (!fullView) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setFullView(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fullView]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (downloadRef.current && !downloadRef.current.contains(e.target as Node)) setShowDownload(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  // The app's shortcuts: Ctrl+K search, Ctrl+B sidebar, Ctrl+H help, Ctrl+1..4 tabs.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      const go: Record<string, () => void> = { k: () => setShowGlobalSearch(true), b: () => setSidebarOpen(v => !v), h: () => setShowShortcuts(true), "1": () => setActiveTab("visual"), "2": () => setActiveTab("ask"), "3": () => setActiveTab("sql"), "4": () => setActiveTab("chat") };
      if (go[k]) { e.preventDefault(); go[k](); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const goToNode = (id: string) => {
    const n = nodes.find(x => x.id === id);
    setActiveTab("visual"); setShowGlobalSearch(false);
    if (n) select(n);
  };
  const showChapter = (i: number) => { track("graph_tour", { link_text: String(i + 1) }); setChapter(i); goToNode(site.tour[i].node); };

  const download = (text: string, name: string, type: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    setShowDownload(false);
  };
  const prefix = `adeelahmad-graph-${new Date().toISOString().slice(0, 10)}`;
  const downloadJSON = () => download(JSON.stringify({ namespace: { id: NS, name: NS_NAME }, exported_at: new Date().toISOString(), counts: { nodes: nodes.length, edges: edges.length }, nodes, edges }, null, 2), `${prefix}.json`, "application/json;charset=utf-8");
  const downloadCSV = () => {
    const cell = (v: unknown) => { if (v == null) return ""; const s = typeof v === "object" ? JSON.stringify(v) : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const name = new Map(nodes.map(n => [n.id, n.name]));
    const head = ["record_type", "id", "namespace_id", "name", "type", "source_node_id", "source_node_name", "target_node_id", "target_node_name", "relationship_type", "weight", "description", "source_document_id", "properties"];
    const rows = [
      ...nodes.map(n => ["node", n.id, n.namespace_id, n.name, n.type, "", "", "", "", "", "", n.description, n.source_document_id, n.properties]),
      ...edges.map(e => ["edge", e.id, e.namespace_id, "", "", e.source_node_id, name.get(e.source_node_id), e.target_node_id, name.get(e.target_node_id), e.relationship_type, e.weight, e.description, e.source_document_id, ""]),
    ];
    download([head, ...rows].map(r => r.map(cell).join(",")).join("\r\n"), `${prefix}.csv`, "text/csv;charset=utf-8");
  };

  // Local edits (rename, merge, edit, delete) live in this browser only.
  const nodeCall = async (id: string, method: "PUT" | "DELETE", body?: unknown) => {
    const isDoc = documents.some(d => d.id === id);
    await fetch(`/api/namespaces/${NS}/${isDoc ? "documents" : "nodes"}/${encodeURIComponent(id)}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (method === "DELETE" && selectedNode?.id === id) select(null);
  };

  const nerdStats = (): [string, [string, string][]][] => {
    const n = (v: number) => v.toLocaleString("en-AU");
    const byType = new Map<string, number>(), byRel = new Map<string, number>(), deg = new Map<string, number>();
    for (const x of nodes) byType.set(x.type, (byType.get(x.type) ?? 0) + 1);
    for (const e of edges) { byRel.set(e.relationship_type, (byRel.get(e.relationship_type) ?? 0) + 1); for (const id of [e.source_node_id, e.target_node_id]) deg.set(id, (deg.get(id) ?? 0) + 1); }
    // Connected parts, by union-find.
    const parent = new Map(nodes.map(x => [x.id, x.id]));
    const find = (a: string): string => { let r = a; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(a, r); return r; };
    for (const e of edges) if (parent.has(e.source_node_id) && parent.has(e.target_node_id)) parent.set(find(e.source_node_id), find(e.target_node_id));
    const parts = new Map<string, number>(); for (const x of nodes) { const r = find(x.id); parts.set(r, (parts.get(r) ?? 0) + 1); }
    const sizes = [...parts.values()].sort((a, b) => b - a);
    const ds = [...deg.values()];
    const top = [...deg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, d]) => `${nodes.find(x => x.id === id)?.name} (${d})`);
    return [
      ["Graph", [["Nodes", n(nodes.length)], ["Edges", n(edges.length)], ["Documents", n(documents.length)], ["Density", nodes.length > 1 ? (2 * edges.length / (nodes.length * (nodes.length - 1))).toFixed(4) : "—"],
        ["Degree", ds.length ? `avg ${(ds.reduce((a, b) => a + b, 0) / nodes.length).toFixed(1)} · max ${Math.max(...ds)}` : "—"], ["Parts", `${n(sizes.length)} · largest ${n(sizes[0] ?? 0)}`], ["Hubs", top.join(", ")]]],
      ["Node types", [...byType.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, n(v)])],
      ["Link kinds", [...byRel.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, n(v)])],
      ["Data", [["Built", site.asOf || "—"], ["Source", "the site build (public data only)"], ["Server", "none: answered in this browser"], ["Your edits", hasEdits() ? "yes (this browser only)" : "none"]]],
    ];
  };

  const tabBtn = (t: Tab, icon: React.ReactNode, label: string, title: string) => (
    <button onClick={() => { track("graph_tab", { filter: t }); setActiveTab(t); if (window.innerWidth < 768) setSidebarOpen(false); }} title={title}
      className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-bold rounded-xl transition ${activeTab === t ? "bg-indigo-50/80 text-indigo-600 border border-indigo-100/30 shadow-sm" : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"}`}>
      {icon}{sidebarOpen && <span className="truncate">{label}</span>}
    </button>
  );
  const ico = (t: Tab) => (activeTab === t ? "text-indigo-600" : "text-gray-400");
  const head = "p-2.5 bg-white border border-gray-200 text-gray-500 hover:text-indigo-600 hover:bg-gray-50 rounded-xl transition cursor-pointer shadow-sm flex items-center gap-1.5 text-xs font-semibold";

  if (enrichmentNodeId) {
    return (
      <div ref={shellRef} className="kg-app kg-shell font-sans text-gray-800 bg-white border border-gray-200/80 rounded-2xl overflow-hidden">
        <NodeEnricher nodeId={enrichmentNodeId} nodes={nodes} currentNamespaceId={NS} namespaceName={NS_NAME} onBack={() => setEnrichmentNodeId(null)}
          onNavigateToNode={id => setEnrichmentNodeId(id)} />
      </div>
    );
  }

  return (
    <div ref={shellRef} className="kg-app kg-shell relative flex font-sans text-gray-800 bg-white border border-gray-200/80 rounded-2xl overflow-hidden">
      {sidebarOpen && <div onClick={() => setSidebarOpen(false)} className="md:hidden absolute inset-0 bg-black/30 backdrop-blur-sm z-30" />}
      <aside className={`bg-[#f8fafd] border-r border-gray-200/80 shrink-0 transition-all duration-300 flex flex-col h-full select-none z-40 absolute inset-y-0 left-0 md:relative ${sidebarOpen ? "w-64 translate-x-0" : "w-0 md:w-16 -translate-x-full md:translate-x-0"} overflow-hidden`}>
        <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100 shrink-0">
          {sidebarOpen ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-1.5 bg-indigo-50 border border-indigo-100 rounded-lg shrink-0 shadow-sm"><Sparkles size={16} className="text-indigo-600" /></div>
              <div className="min-w-0">
                <h2 className="text-xs font-black text-gray-950 tracking-tight truncate font-display">Graph explorer</h2>
                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">adeelahmad.net</p>
              </div>
            </div>
          ) : (
            <div className="w-full flex justify-center"><button onClick={() => setSidebarOpen(true)} className="p-1.5 hover:bg-gray-200/60 text-gray-500 rounded-lg cursor-pointer" title="Expand the sidebar"><Menu size={18} /></button></div>
          )}
          {sidebarOpen && <button onClick={() => setSidebarOpen(false)} className="p-1 hover:bg-gray-200/60 text-gray-500 rounded-lg cursor-pointer" title="Collapse the sidebar"><PanelLeftClose size={16} /></button>}
        </div>
        <div className="px-3.5 pt-4 pb-2 shrink-0 space-y-3">
          <button onClick={newChat} className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-white hover:bg-indigo-50/40 border border-gray-200 hover:border-indigo-200 text-gray-800 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer" title="Start a chat about the graph">
            <Plus size={15} className="text-indigo-600" />{sidebarOpen && <span className="text-gray-700">New Chat</span>}
          </button>
          <nav className="space-y-1">
            {tabBtn("visual", <Network size={15} className={ico("visual")} />, "Interactive Graph", "Interactive graph")}
            {tabBtn("ask", <MessageSquareQuote size={15} className={ico("ask")} />, "Ask the graph", "Ask the graph: answers with citations")}
            {tabBtn("sql", <Database size={15} className={ico("sql")} />, "SQL Console", "Read-only SQL over the graph")}
          </nav>
        </div>
        {sidebarOpen && (
          <div className="flex-1 flex flex-col min-h-0 border-t border-gray-100 pt-3">
            <div className="px-3.5 mb-2 shrink-0">
              <div className="flex items-center gap-1.5 bg-gray-100/70 border border-gray-200/80 rounded-lg px-2 py-1 focus-within:border-indigo-400">
                <Search size={12} className="text-gray-400 shrink-0" />
                <input type="text" placeholder="Search chats..." value={conversationSearch} onChange={e => setConversationSearch(e.target.value)} className="bg-transparent text-[11px] font-semibold text-gray-700 outline-none w-full placeholder-gray-400" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-2 space-y-0.5">
              <h4 className="px-2 text-[9px] font-bold text-gray-400 uppercase tracking-widest mb-1.5">Recent Chats</h4>
              {conversations.filter(c => c.title.toLowerCase().includes(conversationSearch.toLowerCase())).map(c => {
                const on = activeConversationId === c.id && activeTab === "chat";
                return (
                  <div key={c.id} onClick={() => { setActiveConversationId(c.id); setActiveTab("chat"); }}
                    className={`flex items-center justify-between group p-2 rounded-xl cursor-pointer text-xs ${on ? "bg-indigo-50 text-indigo-600 font-bold border border-indigo-100/30" : "text-gray-600 hover:bg-gray-100"}`}>
                    <div className="flex items-center gap-2 min-w-0 flex-1"><MessageSquare size={13} className={on ? "text-indigo-600" : "text-gray-400"} /><span className="truncate font-semibold text-[11px]">{c.title}</span></div>
                    <button onClick={e => deleteChat(c.id, e)} className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 rounded cursor-pointer" title="Delete chat"><Trash2 size={12} /></button>
                  </div>
                );
              })}
              {!conversations.length && <p className="px-2 py-3 text-[10px] text-gray-400 italic">No chats yet. They stay in this browser.</p>}
            </div>
          </div>
        )}
        <div className="p-3 border-t border-gray-100 shrink-0 mt-auto">
          {sidebarOpen ? (
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-gray-400 font-mono">WORKSPACE TOTALS</span>
              <span className="text-[9px] font-mono font-bold py-0.5 px-1.5 bg-gray-100 rounded text-gray-500">{nodes.length} N • {edges.length} E</span>
            </div>
          ) : (
            <button onClick={() => setSidebarOpen(true)} className="w-full flex justify-center p-1 hover:bg-gray-200/60 text-gray-500 rounded-lg cursor-pointer" title="Expand the sidebar"><PanelLeft size={16} /></button>
          )}
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden bg-[#fafbfe]">
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 md:px-6 py-3 bg-white border-b border-gray-200/80 shrink-0 shadow-sm z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setSidebarOpen(v => !v)} className="p-2 -ml-2 hover:bg-gray-100 text-gray-600 rounded-xl cursor-pointer md:hidden" title="Menu"><Menu size={18} /></button>
            <div className="min-w-0">
              <h1 className="text-sm font-extrabold tracking-tight text-gray-950 flex items-center gap-1.5 font-display">Knowledge Graph
                <span className="text-[9px] py-0.5 px-2 bg-indigo-50 border border-indigo-100 text-indigo-600 font-bold rounded-full uppercase tracking-wider font-mono">Public</span></h1>
              <p className="text-[10px] text-gray-500 mt-0.5 font-medium truncate">Skills, work, writing, readings and stars, as one graph</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button onClick={() => setNerdOverlay(v => !v)} className={`${head} ${nerdOverlay ? "border-indigo-300 text-indigo-600 bg-indigo-50/40" : ""}`} title="Stats for nerds over the canvas">
              <Gauge size={15} /><span className="hidden lg:inline">Stats for nerds</span>
            </button>
            <button onClick={() => { track("graph_search_open"); setShowGlobalSearch(true); }} className="flex items-center gap-2 bg-gray-50 border border-gray-200 hover:border-indigo-200 rounded-xl px-3 py-2 text-xs text-gray-500 cursor-pointer shadow-sm" title="Search everything (Ctrl+K)">
              <Search size={14} className="text-indigo-600" /><span className="font-semibold text-gray-700 hidden md:inline">Search nodes & docs...</span>
              <kbd className="hidden lg:inline-flex items-center py-0.5 px-1.5 bg-white border border-gray-200 rounded text-[9px] font-bold text-gray-400 font-mono">⌘K</kbd>
            </button>
            <button onClick={() => setShowShortcuts(true)} className={head} title="Keyboard shortcuts (Ctrl+H)"><HelpCircle size={15} /><span className="hidden xl:inline">Shortcuts</span></button>
            <div className="relative" ref={downloadRef}>
              <button onClick={() => setShowDownload(v => !v)} className={`${head} ${showDownload ? "border-indigo-300 text-indigo-600" : ""}`} title="Download the graph (JSON or CSV)" aria-expanded={showDownload} aria-haspopup="menu">
                <Download size={15} className="text-indigo-600" /><span className="hidden md:inline">Download</span><ChevronDown size={12} className={showDownload ? "rotate-180" : ""} />
              </button>
              {showDownload && (
                <div role="menu" className="absolute right-0 mt-2 w-60 bg-white border border-gray-200 rounded-xl shadow-xl py-1.5 z-50 text-left">
                  <div className="px-3.5 py-2 border-b border-gray-100">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Export Graph Data</p>
                    <p className="text-[11px] font-semibold text-gray-600 mt-0.5 font-mono">{nodes.length} nodes · {edges.length} edges</p>
                  </div>
                  <button role="menuitem" onClick={downloadJSON} className="w-full px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-indigo-50/60 cursor-pointer text-left">
                    <FileJson size={16} className="text-indigo-600 mt-0.5 shrink-0" /><div><div className="text-xs font-bold text-gray-800">Download as JSON</div><div className="text-[10px] text-gray-500">Structured nodes & edges (.json)</div></div>
                  </button>
                  <button role="menuitem" onClick={downloadCSV} className="w-full px-3.5 py-2.5 flex items-start gap-2.5 hover:bg-indigo-50/60 cursor-pointer text-left">
                    <FileSpreadsheet size={16} className="text-emerald-600 mt-0.5 shrink-0" /><div><div className="text-xs font-bold text-gray-800">Download as CSV</div><div className="text-[10px] text-gray-500">Spreadsheet table of nodes & edges (.csv)</div></div>
                  </button>
                </div>
              )}
            </div>
            {edited && (
              <button onClick={() => { resetEdits(); setRefresh(r => r + 1); }} className={head} title="Undo every rename, merge, edit and removal you made in this browser">
                <RotateCcw size={15} /><span className="hidden md:inline">Reset my edits</span>
              </button>
            )}
            <button onClick={() => setRefresh(r => r + 1)} disabled={loading} className="p-2.5 bg-white border border-gray-200 text-gray-400 hover:text-indigo-600 rounded-xl cursor-pointer shadow-sm" title="Reload the graph">
              <RefreshCw size={15} className={loading ? "animate-spin text-indigo-600" : ""} />
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 md:p-6 overflow-y-auto min-h-0">
          {activeTab === "visual" ? (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-h-0">
              <div className="xl:col-span-3 flex flex-col min-h-0 order-2 xl:order-1">
                <Journey site={site} chapter={chapter} onPick={showChapter} onClose={() => setChapter(null)} />
              </div>
              <div className="xl:col-span-9 flex flex-col gap-6 min-h-0 order-1 xl:order-2">
                <div data-graph-canvas className={fullView ? "fixed inset-0 z-[100] bg-white" : "kg-canvas bg-white border border-gray-200/80 rounded-2xl relative shadow-sm overflow-hidden"}>
                  <GraphCanvas namespaceId={NS} nodes={nodes} edges={edges} selectedNodeId={selectedNode?.id || null} onSelectNode={select} searchQuery={searchQuery}
                    fullView={fullView} onToggleFullView={() => { if (!fullView) track("graph_fullscreen"); setFullView(v => !v); }} graphVersion={graphVersion} nerdStats={nerdOverlay}
                    onToggleNerdStats={() => setNerdOverlay(v => !v)} onGraphChanged={() => setRefresh(r => r + 1)} />
                  {nerdOverlay && <NerdOverlay namespaceId={NS} stats={nerdStats} graph={{ nodes: nodes.length, edges: edges.length, documents: documents.length }} onClose={() => setNerdOverlay(false)} />}
                </div>
                <div className="kg-lower">
                  <GraphExplorer nodes={nodes} edges={edges} documents={documents} selectedNode={selectedNode} onSelectNode={select}
                    onDeleteNode={id => nodeCall(id, "DELETE")} onDeleteDocument={id => nodeCall(id, "DELETE")} searchQuery={searchQuery} setSearchQuery={setSearchQuery}
                    namespaces={namespaces} currentNamespaceId={NS} onUpdateNode={(id, d) => nodeCall(id, "PUT", d)} onViewFullPage={setEnrichmentNodeId} />
                </div>
              </div>
            </div>
          ) : activeTab === "ask" ? (
            <div className="kg-tab"><AskPanel namespaceId={NS} allNamespaces={false} /></div>
          ) : activeTab === "chat" ? (
            <div className="kg-tab">
              <ChatInterface namespaceId={NS} conversationId={activeConversationId} selectedNodeId={selectedNode?.id ?? null} onRefreshConversations={fetchConversations} onNavigateToVisual={() => setActiveTab("visual")} />
            </div>
          ) : (
            <div className="kg-tab overflow-hidden bg-white border border-gray-200/80 rounded-2xl shadow-sm"><SqlConsole /></div>
          )}
        </main>
      </div>

      <GlobalSearch isOpen={showGlobalSearch} onClose={() => setShowGlobalSearch(false)} onNavigateNode={(_ns, id) => { setShowGlobalSearch(false); setEnrichmentNodeId(id); }} onNavigateDocument={(_ns, id) => goToNode(id)} />

      {showShortcuts && (
        <div className="fixed inset-0 bg-gray-950/40 backdrop-blur-sm z-[120] flex items-center justify-center p-4" onClick={() => setShowShortcuts(false)}>
          <div className="bg-white w-full max-w-sm rounded-2xl border border-gray-200 shadow-2xl overflow-hidden font-sans" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between bg-gray-50 px-5 py-4 border-b border-gray-100">
              <h3 className="text-xs font-bold text-gray-800 uppercase tracking-wider font-mono flex items-center gap-2"><HelpCircle size={14} className="text-indigo-600" />Keyboard Shortcuts Guide</h3>
              <button onClick={() => setShowShortcuts(false)} className="text-gray-400 hover:text-gray-600 cursor-pointer" title="Close"><X size={16} /></button>
            </div>
            <div className="p-5 space-y-2 text-xs">
              {[["Search everything", "Ctrl + K"], ["Toggle the sidebar", "Ctrl + B"], ["This guide", "Ctrl + H"], ["Interactive graph", "Ctrl + 1"], ["Ask the graph", "Ctrl + 2"], ["SQL console", "Ctrl + 3"], ["Chat", "Ctrl + 4"],
                ["Leave full view", "Esc"], ["Explore: back / take step", "← / 1-7"], ["Auto tour: play / step", "Space / ← →"], ["Select: add to selection", "Shift + click"], ["Select: lasso", "Alt + drag"]].map(([a, b]) => (
                <div key={a} className="flex justify-between items-center py-1.5 border-b border-gray-50">
                  <span className="text-gray-700 font-bold">{a}</span>
                  <kbd className="px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-[9px] font-bold text-gray-500 font-mono shadow-sm">{b}</kbd>
                </div>
              ))}
            </div>
            <div className="bg-gray-50 px-5 py-3 border-t border-gray-100 flex justify-end">
              <button onClick={() => setShowShortcuts(false)} className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold rounded-lg shadow-sm cursor-pointer">Dismiss</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// In the app this column is the importer. Here it is the journey: the chapters of the site's story, each tied to a node.
function Journey({ site, chapter, onPick, onClose }: { site: SiteGraph; chapter: number | null; onPick: (i: number) => void; onClose: () => void }) {
  const c = chapter !== null ? site.tour[chapter] : null;
  return (
    <div className="bg-white border border-gray-200/80 rounded-2xl shadow-sm overflow-hidden flex flex-col">
      <div className="px-5 pt-4 border-b border-gray-100">
        <div className="flex items-center gap-2 pb-3 text-indigo-600 border-b-2 border-indigo-600 w-fit text-xs font-bold"><MapIcon size={14} /> The journey</div>
      </div>
      <div className="p-4 space-y-3">
        <p className="text-[11px] text-gray-500 leading-relaxed">Seven chapters, oldest first. Pick one to jump to it on the graph, then use <b>Walk through</b> to follow its links.</p>
        <ol className="space-y-2">
          {site.tour.map((t, i) => (
            <li key={t.node}>
              <button onClick={() => onPick(i)} className={`w-full text-left rounded-xl border px-3 py-2 transition cursor-pointer ${chapter === i ? "border-indigo-300 bg-indigo-50/50" : "border-gray-200 hover:border-indigo-200"}`}>
                <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-gray-400">{i + 1} · {t.when}</span>
                <span className="block text-xs font-bold text-gray-800 mt-0.5">{t.title}</span>
              </button>
            </li>
          ))}
        </ol>
        {c && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 text-xs">
            <p className="text-[10px] uppercase tracking-wide text-gray-500 font-bold">Chapter {chapter! + 1} of {site.tour.length}</p>
            <p className="mt-1 text-gray-700 leading-relaxed">{c.text}</p>
            <div className="mt-2 flex gap-2">
              <button disabled={chapter === 0} onClick={() => onPick(chapter! - 1)} className="px-2 py-1 rounded-lg border border-gray-200 bg-white disabled:opacity-40 cursor-pointer">← Back</button>
              {chapter! < site.tour.length - 1 && <button onClick={() => onPick(chapter! + 1)} className="px-2 py-1 rounded-lg bg-indigo-600 text-white cursor-pointer">Next →</button>}
              <button onClick={onClose} className="px-2 py-1 rounded-lg border border-gray-200 bg-white cursor-pointer flex items-center gap-1"><Footprints size={11} /> Done</button>
            </div>
          </div>
        )}
        <p className="text-[10px] text-gray-400 leading-relaxed border-t border-gray-100 pt-3">The viewer of my own knowledge-graph tool, running on this site's public data only{site.asOf ? `; stars counted ${site.asOf}` : ""}. There is no server or model: search, Ask and SQL run in your browser, and anything you change stays in it.</p>
      </div>
    </div>
  );
}

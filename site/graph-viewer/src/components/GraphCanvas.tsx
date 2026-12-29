import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { formatSourceDate } from "./SourceMeta";
import ForceGraph2D, { ForceGraphMethods } from "react-force-graph-2d";
import { forceCollide, forceX, forceY } from "d3";
import { GraphNode, GraphEdge, Document } from "../types";
import { Boxes, Route, Maximize2, Minimize2, Compass, Download, Footprints, GitMerge, MousePointer2, Pause, Play, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  Direction, LOOSE_ENDS, Traversal, TreeOrientation, adjacency, bfs, bfsQueue, clusterGraph, dfs, endId, linksByPair, nextSteps, nodeRadius,
  pathTo, reach, treePositions,
} from "../graphLayout";
import GraphWalkPanel from "./GraphWalkPanel";
import GraphExplorePanel, { WalkMode } from "./GraphExplorePanel";
import GraphClusterPanel from "./GraphClusterPanel";
import DuplicatesPanel from "./DuplicatesPanel";
import GraphPathPanel from "./GraphPathPanel";
import type { Node3D, Link3D } from "./Graph3D";
const Graph3D = React.lazy(() => import("./Graph3D"));
import SelectionActions, { ALL_NAMESPACES, SelectionUnit, membersOf } from "./SelectionActions";
import SelectionBox from "./SelectionBox";

interface GraphCanvasProps {
  /** Positions are kept per namespace; a new namespace lays out from scratch. */
  namespaceId: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId?: string | null;
  onSelectNode: (node: GraphNode | null) => void;
  searchQuery: string;
  fullView: boolean;
  onToggleFullView: () => void;
  /** Bumped after every committed graph fetch, so the rules view refetches too. */
  graphVersion: number;
  /** YouTube-style stats box over the canvas, toggled from the background right-click menu. */
  nerdStats: boolean;
  onToggleNerdStats: () => void;
  /** Called after a rename or merge, so the app refetches the graph. */
  onGraphChanged: () => void;
}

type HiddenCounts = { owner: number; listed: number; type_words: number; calendar: number; short: number; min_docs: number; documents: number };
interface FrequentEntity { id: string; name: string; type: string; doc_count: number; hidden: boolean }
interface RulesView {
  nodes: GraphNode[];
  edges: GraphEdge[];
  documents: Document[];
  totals: { entities: number; documents: number; edges: number };
  hidden: HiddenCounts;
  view: { min_docs: number };
  /** Set by the All namespaces route when nodes were capped. */
  capped?: { shown: number; total: number; cap: number };
}

function hiddenSummary(h: HiddenCounts, minDocs: number): string {
  const parts: [number, string][] = [
    [h.owner, "owner"],
    [h.listed, "ticked"],
    [h.type_words, "type words"],
    [h.calendar, "days/months"],
    [h.short, "short"],
    [h.min_docs, `in <${minDocs} docs`],
    [h.documents, "documents"],
  ];
  const shown = parts.filter(([n]) => n > 0).map(([n, label]) => `${n.toLocaleString()} ${label}`);
  return shown.length ? `hidden: ${shown.join(", ")}` : "nothing hidden";
}

const typeColors: Record<string, string> = {
  person: "#e11d48",
  organization: "#2563eb",
  location: "#059669",
  "product/tool": "#7c3aed",
  technology: "#7c3aed",
  project: "#c026d3",
  concept: "#d97706",
  event: "#0891b2",
  // This site's own kinds of item.
  theme: "#2563eb",
  skill: "#059669",
  reading: "#d97706",
  section: "#64748b",
  default: "#4b5563",
};

function getNodeColor(type: string): string {
  const t = type.toLowerCase().trim();
  if (typeColors[t]) return typeColors[t];
  for (const key in typeColors) if (t.includes(key)) return typeColors[key];
  return typeColors.default;
}

type Layout = "force" | TreeOrientation | "clusters";
const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "force", label: "Force" },
  { value: "td", label: "Tree, top-down" },
  { value: "lr", label: "Tree, left-right" },
  { value: "radial", label: "Radial tree" },
];
const isTree = (l: Layout): l is TreeOrientation => l === "td" || l === "lr" || l === "radial";
const DEPTHS = [1, 2, 3, 4, 5, 6, 8, 10];
const ALL_DEPTHS = 1000;
const FOLLOW: { value: Direction; label: string }[] = [
  { value: "any", label: "Any direction" },
  { value: "out", label: "Outgoing only" },
  { value: "in", label: "Incoming only" },
];
const CLUSTER_COLORS = [
  "#2563eb", "#e11d48", "#059669", "#d97706", "#7c3aed", "#0891b2", "#c026d3", "#65a30d", "#ea580c",
  "#4f46e5", "#0d9488", "#ca8a04", "#be185d", "#0284c7", "#16a34a", "#9333ea", "#b45309", "#475569",
];
const clusterColor = (id: number) => (id === LOOSE_ENDS ? "#94a3b8" : CLUSTER_COLORS[id % CLUSTER_COLORS.length]);
const GHOST = "rgba(203,213,225,0.35)";
const NS_COLORS = ["#0f766e", "#b45309", "#7c3aed", "#be123c", "#1d4ed8", "#4d7c0f", "#a21caf", "#0369a1"];
const nsColor = (ns: string) => NS_COLORS[[...ns].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % NS_COLORS.length];
const EXPLORE_PANEL_PX = 412;

type GNode = GraphNode & { x?: number; y?: number; vx?: number; vy?: number; fx?: number; fy?: number; degree: number };
type GLink = GraphEdge & { source: string | GNode; target: string | GNode };
// How the walk marks nodes and links. Auto tour: current, visited, queued (BFS), path (DFS). Explore: current,
// trail, choice (the shown next steps), option (the rest under "More").
type Mark = "current" | "visited" | "queued" | "path" | "unvisited" | "trail" | "choice" | "option";
type LinkMark = "hop" | "tree" | "trail" | "choice" | "option";
interface Guide { centre: string; mark: (id: string) => Mark; labelled: Set<string>; link: (l: GLink) => LinkMark | undefined }
const noOrder = () => 0;

function download(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export default function GraphCanvas({
  namespaceId, nodes: allNodes, edges: allEdges, selectedNodeId, onSelectNode, searchQuery, fullView, onToggleFullView, graphVersion,
  nerdStats, onToggleNerdStats, onGraphChanged,
}: GraphCanvasProps) {
  const isAll = namespaceId === ALL_NAMESPACES;
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<GNode, GLink>>(undefined);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [minDegree, setMinDegree] = useState(2);
  const deferredMinDegree = useDeferredValue(minDegree);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState<Layout>("force");
  const [showLabels, setShowLabels] = useState(true);
  // Time: show what existed by a year. Dates are real (timeline, posts, talks, first star, first saved link);
  // undated things stay shown, marked undated, unless "Undated" is unticked.
  const [is3d, setIs3d] = useState(false);
  const [pathOpen, setPathOpen] = useState(false);
  const [pathFrom, setPathFrom] = useState<string | null>(null);
  const [pathEnd, setPathEnd] = useState<string | null>(null);
  const [timeOn, setTimeOn] = useState(false);
  const [yearTo, setYearTo] = useState(0);
  const [showUndated, setShowUndated] = useState(true);
  const [yearsPlaying, setYearsPlaying] = useState(false);
  // Colour by the server's stored GraphRAG communities (level 0) instead of node type.
  const [storedCommunities, setStoredCommunities] = useState<Map<string, number> | null>(null);
  const toggleStoredCommunities = async (on: boolean) => {
    if (!on) return setStoredCommunities(null);
    try {
      const j = await (await fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/communities/membership?level=0`)).json();
      if (j.success) setStoredCommunities(new Map(Object.entries(j.data.membership as Record<string, number>)));
    } catch { setStoredCommunities(null); }
  };
  useEffect(() => setStoredCommunities(null), [namespaceId]);
  const [running, setRunning] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);
  // node: null is the background menu
  const [menu, setMenu] = useState<{ x: number; y: number; node: GNode | null } | null>(null);
  // View rules are applied by the server; the old view shows the full graph with the min-links slider.
  const [oldView, setOldView] = useState(false);
  const [minDocs, setMinDocs] = useState(2);
  const deferredMinDocs = useDeferredValue(minDocs);
  const [includeDocuments, setIncludeDocuments] = useState(true);
  const [hideOwner, setHideOwner] = useState(false);
  const [hideTypeWords, setHideTypeWords] = useState(true);
  const [hideShort, setHideShort] = useState(true);
  const [hideListed, setHideListed] = useState(true);
  const [hideCalendar, setHideCalendar] = useState(true);
  const [frequent, setFrequent] = useState<{ documents: number; entities: FrequentEntity[] } | null>(null);
  const [frequentTicks, setFrequentTicks] = useState<Set<string>>(new Set());
  const [frequentOpen, setFrequentOpen] = useState(false);
  const [frequentSaving, setFrequentSaving] = useState(false);
  const [listedVersion, setListedVersion] = useState(0);
  const [view, setView] = useState<RulesView | null>(null);
  const [viewError, setViewError] = useState("");
  const [docFilter, setDocFilter] = useState<string | null>(null);
  const [docQuery, setDocQuery] = useState("");
  const [docListOpen, setDocListOpen] = useState(false);
  // Traversal settings shared by the tree layouts and the step-by-step walk.
  const [traversal, setTraversal] = useState<Traversal>("bfs");
  const [follow, setFollow] = useState<Direction>("any");
  const [maxDepth, setMaxDepth] = useState(3);
  const [rootId, setRootId] = useState<string | null>(null);
  const [crossLinks, setCrossLinks] = useState(false);
  const [walkOpen, setWalkOpen] = useState(false);
  // The duplicates list and the walk share the right-hand side, so opening one closes the other.
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [walkStep, setWalkStep] = useState(0);
  const [walkPlaying, setWalkPlaying] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState(1200);
  const [walkFollow, setWalkFollow] = useState(true);
  const [walkMode, setWalkMode] = useState<WalkMode>("explore");
  const [trail, setTrail] = useState<string[]>([]);
  // A cluster is remembered by its top member, since cluster numbers change when the data does.
  const [activeClusterKey, setActiveClusterKey] = useState<string | null>(null);
  // Clusters start folded into one bubble each; a click on a bubble opens it. Adeel never folds away.
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const bubblesRef = useRef(new Map<string, GNode>());
  // Node objects are reused across updates so live additions keep existing positions.
  const cacheRef = useRef(new Map<string, GNode>());
  const cacheNsRef = useRef(namespaceId);
  // Where the user dragged nodes in a free layout; restored after a tree layout moves them.
  const pinnedRef = useRef(new Map<string, { x: number; y: number }>());
  const targetsRef = useRef<Map<string, { x: number; y: number }> | null>(null);
  const followActiveRef = useRef(false);
  const defaultLinkStrengthRef = useRef<unknown>(null);
  const fittedRef = useRef(false);
  // Fits leave out the one-link leaves at the edge, so the middle of the graph fills the view.
  const coreNode = (n: { degree?: number }) => (n.degree ?? 0) >= 3;
  const labelsRef = useRef<{ text: string; x: number; y: number; strong: boolean; rank: number }[]>([]);
  const halosRef = useRef<{ id: number; x: number; y: number; r: number }[]>([]);
  const prevLayoutRef = useRef<Layout>("force");
  // Multi-selection for the selection actions; clusters are kept as units.
  const [selection, setSelection] = useState<SelectionUnit[]>([]);
  const [selectMode, setSelectMode] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setFocusId(null); setHiddenTypes(new Set()); setDocFilter(null); setDocQuery(""); setView(null);
    setRootId(null); setWalkOpen(false); setWalkPlaying(false); setTrail([]); setActiveClusterKey(null); pinnedRef.current = new Map();
    setSelection([]);
  }, [namespaceId]);

  useEffect(() => {
    if (oldView) return;
    const ctrl = new AbortController();
    const params = new URLSearchParams({
      min_docs: String(deferredMinDocs),
      include_documents: String(includeDocuments),
      hide_owner: String(hideOwner),
      hide_type_words: String(hideTypeWords),
      hide_short: String(hideShort),
      hide_listed: String(hideListed),
      hide_calendar: String(hideCalendar),
    });
    fetch(`/api/namespaces/${namespaceId}/graph?${params}`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(data => {
        if (!data.success) throw new Error(data.error || "Failed to load graph view");
        setView(data.data);
        setViewError("");
      })
      .catch(err => { if (!ctrl.signal.aborted) setViewError(err.message); });
    return () => ctrl.abort();
  }, [oldView, namespaceId, graphVersion, deferredMinDocs, includeDocuments, hideOwner, hideTypeWords, hideShort, hideListed, hideCalendar, listedVersion]);

  // Frequent entities are candidates only: nothing is hidden until the user ticks it and saves.
  useEffect(() => {
    if (!frequentOpen) return;
    const ctrl = new AbortController();
    fetch(`/api/namespaces/${namespaceId}/frequent-entities`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(data => {
        if (!data.success) throw new Error(data.error || "Failed to load frequent entities");
        setFrequent(data.data);
        setFrequentTicks(new Set(data.data.hidden_names));
      })
      .catch(err => { if (!ctrl.signal.aborted) setViewError(err.message); });
    return () => ctrl.abort();
  }, [frequentOpen, namespaceId, listedVersion]);

  const saveFrequentTicks = async () => {
    if (!frequent) return;
    setFrequentSaving(true);
    try {
      // The ticks start from every saved name, so names that have dropped below the threshold stay hidden.
      const res = await fetch(`/api/namespaces/${namespaceId}/hidden-names`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ names: [...frequentTicks] }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Failed to save hidden names");
      setListedVersion(v => v + 1);
    } catch (err: any) {
      setViewError(err.message);
    } finally {
      setFrequentSaving(false);
    }
  };

  const nodes = oldView ? allNodes : view?.nodes ?? [];
  const edges = oldView ? allEdges : view?.edges ?? [];

  const allTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes) counts.set(n.type, (counts.get(n.type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [nodes]);

  const yearOf = (n: GraphNode) => { const w = String(n.properties?.when ?? ""); return /^\d{4}/.test(w) ? Number(w.slice(0, 4)) : null; };
  const years = useMemo(() => {
    const ys = allNodes.map(yearOf).filter((y): y is number => y !== null);
    return ys.length ? { min: Math.min(...ys), max: Math.max(...ys) } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNodes]);
  const until = yearTo || years?.max || 0;
  const inTime = (n: GraphNode) => {
    if (!timeOn || n.id === "me" || n.type === "Section") return true;
    const y = yearOf(n);
    return y === null ? showUndated : y <= until;
  };
  useEffect(() => {
    if (!yearsPlaying || !years) return;
    const t = setInterval(() => setYearTo(y => {
      const next = (y || years.min) + 1;
      if (next >= years.max) { setYearsPlaying(false); return years.max; }
      return next;
    }), 900);
    return () => clearInterval(t);
  }, [yearsPlaying, years]);
  const baseData = useMemo(() => {
    if (cacheNsRef.current !== namespaceId) { cacheNsRef.current = namespaceId; cacheRef.current = new Map(); }
    const degree = new Map<string, number>();
    for (const e of edges) {
      degree.set(e.source_node_id, (degree.get(e.source_node_id) ?? 0) + 1);
      degree.set(e.target_node_id, (degree.get(e.target_node_id) ?? 0) + 1);
    }
    const allLinks: GLink[] = edges.map(e => ({ ...e, source: e.source_node_id, target: e.target_node_id }));
    const focusSet = focusId
      ? new Set([...reach(focusId, adjacency(allLinks, "out", noOrder)), ...reach(focusId, adjacency(allLinks, "in", noOrder))])
      : null;
    const cache = cacheRef.current;
    const next = new Map<string, GNode>();
    for (const n of nodes) {
      const d = degree.get(n.id) ?? 0;
      const visible = focusSet
        ? focusSet.has(n.id)
        : !hiddenTypes.has(n.type) && (!oldView || d >= deferredMinDegree || n.id === selectedNodeId) && inTime(n);
      if (!visible) continue;
      next.set(n.id, Object.assign(cache.get(n.id) ?? ({} as GNode), n, { degree: d }));
    }
    for (const [id, obj] of next) cache.set(id, obj);
    return {
      nodes: [...next.values()],
      links: allLinks.filter(l => next.has(l.source as string) && next.has(l.target as string)),
    };
    // selectedNodeId only keeps a hidden selection visible; it must not reshape the graph on every click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [namespaceId, nodes, edges, deferredMinDegree, hiddenTypes, focusId, oldView, timeOn, yearTo, showUndated]);

  const nodeById = useMemo(() => new Map(baseData.nodes.map(n => [n.id, n])), [baseData]);
  const nameOf = useCallback((id: string) => nodeById.get(id)?.name ?? id, [nodeById]);
  // Panels show the type with the date, so a walk says when each thing happened.
  const typeOf = useCallback((id: string) => {
    const n = nodeById.get(id);
    if (!n) return "";
    const w = n.properties?.when;
    return w && w !== "undated" ? `${n.type}, ${w}` : n.id === "me" || n.type === "Section" ? n.type : `${n.type}, undated`;
  }, [nodeById]);

  // The walk starts from the chosen root, or else the best-linked entity in view.
  const touring = walkOpen && walkMode === "tour";
  const exploring = walkOpen && walkMode === "explore";
  const needsWalk = isTree(layout) || touring;
  const bestLinked = useMemo(() => {
    let best: GNode | null = null;
    for (const n of baseData.nodes) if (n.type !== "Document" && (!best || n.degree > best.degree)) best = n;
    return best?.id ?? baseData.nodes[0]?.id ?? null;
  }, [baseData]);
  const effectiveRoot = useMemo(() => {
    if (!needsWalk) return null;
    return rootId && nodeById.has(rootId) ? rootId : bestLinked;
  }, [needsWalk, rootId, nodeById, bestLinked]);

  // Neighbours are tried best-linked first, then by name, so the walk is the same every time.
  const walk = useMemo(() => {
    if (!effectiveRoot) return null;
    const order = (a: string, b: string) =>
      (nodeById.get(b)?.degree ?? 0) - (nodeById.get(a)?.degree ?? 0) || nameOf(a).localeCompare(nameOf(b));
    const adj = adjacency(baseData.links, follow, order);
    return traversal === "bfs" ? bfs(effectiveRoot, adj, maxDepth) : dfs(effectiveRoot, adj, maxDepth);
  }, [effectiveRoot, baseData, follow, traversal, maxDepth, nodeById, nameOf]);

  useEffect(() => { setWalkStep(0); setWalkPlaying(false); }, [effectiveRoot, traversal, follow, maxDepth]);

  // Tree layouts draw only what the walk reached, with its tree links (other links on request).
  const treeData = useMemo(() => {
    if (!isTree(layout) || !walk) return baseData;
    const treeLinks = new Set(walk.steps.map(s => s.link));
    return {
      nodes: baseData.nodes.filter(n => walk.order.has(n.id)),
      links: baseData.links.filter(l =>
        treeLinks.has(l) || (crossLinks && walk.order.has(endId(l.source)) && walk.order.has(endId(l.target)))),
    };
  }, [layout, walk, baseData, crossLinks]);

  const clustering = useMemo(() => {
    if (layout !== "clusters") return null;
    const c = clusterGraph(baseData.nodes, baseData.links);
    for (const x of c.clusters) c.of.set(`cluster:${x.id}`, x.id);
    return c;
  }, [layout, baseData]);
  const folded = (id: string) => id !== "me" && !!clustering && collapsed.has(clustering.of.get(id) ?? LOOSE_ENDS);
  const graphData = useMemo(() => {
    if (!clustering || !collapsed.size) return treeData;
    const shown = (id: string) => (folded(id) ? `cluster:${clustering.of.get(id) ?? LOOSE_ENDS}` : id);
    const nodes: GNode[] = treeData.nodes.filter(n => !folded(n.id));
    for (const c of clustering.clusters) {
      if (!collapsed.has(c.id) || !c.members.some(m => m !== "me")) continue;
      const id = `cluster:${c.id}`;
      const size = c.members.filter(m => m !== "me").length;
      const old = bubblesRef.current.get(id);
      const b = { ...(old ?? {}), id, name: `${c.name} (${size})`, type: "Cluster", degree: size * 4, doc_ids: [], properties: {} } as unknown as GNode;
      bubblesRef.current.set(id, b);
      nodes.push(b);
    }
    const seen = new Set<string>();
    const links: GLink[] = [];
    for (const l of treeData.links) {
      const a = endId(l.source), b = endId(l.target);
      const a2 = shown(a), b2 = shown(b);
      if (a2 === b2) continue;
      if (a2 === a && b2 === b) { links.push(l); continue; }
      const k = a2 < b2 ? `${a2}|${b2}` : `${b2}|${a2}`;
      if (seen.has(k)) continue;
      seen.add(k);
      links.push({ ...l, id: k, source: a2, target: b2 } as GLink);
    }
    return { nodes, links };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeData, clustering, collapsed]);
  // Turning clusters on shows the bubbles first; a picked node, or the path finder, opens what it needs.
  useEffect(() => {
    setCollapsed(layout === "clusters" && clustering ? new Set(clustering.clusters.map(c => c.id)) : new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);
  useEffect(() => {
    if (selectedNodeId && folded(selectedNodeId)) setCollapsed(prev => { const n = new Set(prev); n.delete(clustering!.of.get(selectedNodeId) ?? LOOSE_ENDS); return n; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNodeId, collapsed]);
  useEffect(() => { if (pathOpen) setCollapsed(new Set()); }, [pathOpen]);
  const openBubble = (id: string) => {
    const c = clustering?.of.get(id);
    if (c === undefined) return;
    expandCluster(c);
    const members = new Set(clustering!.clusters.find(x => x.id === c)?.members ?? []);
    setTimeout(() => fgRef.current?.zoomToFit(600, 60, n => members.has(n.id as string)), 900);
  };
  const expandCluster = (id: number) => setCollapsed(prev => { const n = new Set(prev); n.delete(id); return n; });
  const activeCluster = clustering?.clusters.find(c => c.members[0] === activeClusterKey)?.id ?? null;
  const pickCluster = (id: number | null) => setActiveClusterKey(clustering?.clusters.find(c => c.id === id)?.members[0] ?? null);
  followActiveRef.current = walkOpen && walkFollow;

  const selectedSet = useMemo(() => new Set(selection.flatMap(membersOf)), [selection]);
  const clusterUnit = (id: number): SelectionUnit | null => {
    const c = clustering?.clusters.find(x => x.id === id);
    if (!c) return null;
    const rep = c.members.find(m => nodeById.get(m)?.type !== "Document") ?? c.members[0];
    return { kind: "cluster", key: `cluster:${c.members[0]}`, name: c.name, members: c.members, rep };
  };
  const unitKey = (u: SelectionUnit) => (u.kind === "node" ? u.id : u.key);
  const toggleUnits = (units: SelectionUnit[], additive: boolean) => setSelection(prev => {
    if (!additive) return units;
    const keys = new Set(prev.map(unitKey));
    const adding = units.filter(u => !keys.has(unitKey(u)));
    // A single additive click on something already selected removes it.
    if (units.length === 1 && !adding.length) return prev.filter(u => unitKey(u) !== unitKey(units[0]));
    return [...prev, ...adding];
  });
  // Drop units whose nodes left the view (after a merge, a refetch or a filter change).
  useEffect(() => {
    setSelection(prev => {
      const next = prev.filter(u => nodeById.has(u.kind === "node" ? u.id : u.rep));
      return next.length === prev.length ? prev : next;
    });
  }, [nodeById]);
  const nodePoints = () => {
    const fg = fgRef.current;
    if (!fg) return [];
    return graphData.nodes.filter(n => n.x !== undefined && n.y !== undefined).map(n => {
      const p = fg.graph2ScreenCoords(n.x!, n.y!);
      return { id: n.id, x: p.x, y: p.y, r: nodeRadius(n.degree) * fg.zoom() };
    });
  };
  const screenPos = (id: string) => {
    const n = nodeById.get(id), fg = fgRef.current;
    return n?.x !== undefined && n.y !== undefined && fg ? fg.graph2ScreenCoords(n.x, n.y) : null;
  };

  // A selection the rules hide (opened from a link, a chapter or search) lowers "Seen in N+ documents" just enough to show it.
  useEffect(() => {
    if (oldView || !view || !selectedNodeId || view.nodes.some(n => n.id === selectedNodeId)) return;
    const n = allNodes.find(x => x.id === selectedNodeId);
    if (!n) return;
    const docs = n.doc_ids?.length ?? 0;
    if (docs < minDocs) setMinDocs(docs);
  }, [selectedNodeId, view, oldView, allNodes, minDocs]);

  useEffect(() => {
    if (!focusId) return;
    const t = setTimeout(() => fgRef.current?.zoomToFit(600, 60), 500);
    return () => clearTimeout(t);
  }, [focusId]);

  // Forces per layout. Tree layouts fix every node at its tree position, eased in from where it was.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const link = fg.d3Force("link");
    if (link && defaultLinkStrengthRef.current === null) defaultLinkStrengthRef.current = link.strength();
    fg.d3Force("charge")?.strength(graphData.nodes.length > 1000 ? -40 : -120);
    // Every node is fixed in a tree layout, so collisions would only cost time.
    fg.d3Force("collide", isTree(layout) ? null : forceCollide<GNode>(n => nodeRadius(n.degree) + 1.5).strength(0.7));
    if (clustering) {
      const center = (n: GNode) => clustering.centers.get(clustering.of.get(n.id) ?? LOOSE_ENDS) ?? { x: 0, y: 0 };
      fg.d3Force("clusterX", forceX<GNode>(n => center(n).x).strength(0.2));
      fg.d3Force("clusterY", forceY<GNode>(n => center(n).y).strength(0.2));
      link?.distance(30).strength((l: GLink) =>
        clustering.of.get(endId(l.source)) === clustering.of.get(endId(l.target)) ? 0.4 : 0.005);
    } else {
      fg.d3Force("clusterX", null);
      fg.d3Force("clusterY", null);
      link?.distance(50).strength(defaultLinkStrengthRef.current);
    }
    // A light pull to the middle keeps nodes with no drawn link from drifting off and shrinking every fit
    // (the inventory's problem 6).
    if (!isTree(layout)) {
      fg.d3Force("gravityX", forceX<GNode>(0).strength(clustering ? 0 : 0.04));
      fg.d3Force("gravityY", forceY<GNode>(0).strength(clustering ? 0 : 0.04));
    } else {
      fg.d3Force("gravityX", null);
      fg.d3Force("gravityY", null);
    }
    // Adeel sits at the middle of the force layout; everything else grows out from him.
    const me = cacheRef.current.get("me");
    if (me && !isTree(layout)) {
      if (layout === "force") { me.fx = 0; me.fy = 0; } else { delete me.fx; delete me.fy; }
    }
    const switched = prevLayoutRef.current !== layout;
    prevLayoutRef.current = layout;
    if (!isTree(layout) || !walk) {
      targetsRef.current = null;
      // Leaving a tree layout releases its fixed positions; graph data changes already restart the simulation.
      if (!switched) return;
      for (const n of cacheRef.current.values()) {
        const pin = pinnedRef.current.get(n.id);
        if (pin) { n.fx = pin.x; n.fy = pin.y; } else { delete n.fx; delete n.fy; }
      }
      fg.d3ReheatSimulation();
      return;
    }
    const targets = treePositions(walk, layout, id => nodeRadius(nodeById.get(id)?.degree ?? 0));
    targetsRef.current = targets;
    const moves = graphData.nodes.flatMap(n => {
      const to = targets.get(n.id);
      return to ? [{ n, from: { x: n.x ?? to.x, y: n.y ?? to.y }, to }] : [];
    });
    const t0 = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      for (const { n, from, to } of moves) {
        n.fx = n.x = from.x + (to.x - from.x) * e;
        n.fy = n.y = from.y + (to.y - from.y) * e;
      }
      fg.d3ReheatSimulation();
      if (k < 1) raf = requestAnimationFrame(frame);
      else if (!followActiveRef.current) fg.zoomToFit(500, 50);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [layout, graphData, clustering, walk, nodeById]);

  useEffect(() => { fittedRef.current = false; }, [graphData, layout]);
  // Free layouts settle, then fit.
  useEffect(() => {
    if (isTree(layout)) return;
    const t = setTimeout(() => fgRef.current?.zoomToFit(600, 40, coreNode), 1500);
    return () => clearTimeout(t);
  }, [layout]);

  // Everything reachable from the selection stays bright; the rest dims.
  // The shortest way from the path's start to its end over the links drawn, ignoring direction.
  const path = useMemo(() => {
    if (!pathOpen || !pathFrom || !pathEnd || pathFrom === pathEnd) return null;
    const nb = new Map<string, { id: string; l: GLink }[]>();
    for (const l of graphData.links) {
      const a = endId(l.source), b = endId(l.target);
      (nb.get(a) ?? nb.set(a, []).get(a)!).push({ id: b, l });
      (nb.get(b) ?? nb.set(b, []).get(b)!).push({ id: a, l });
    }
    const prev = new Map<string, { id: string; l: GLink }>([[pathFrom, { id: "", l: null as unknown as GLink }]]);
    const queue = [pathFrom];
    while (queue.length && !prev.has(pathEnd)) {
      const cur = queue.shift()!;
      for (const x of (nb.get(cur) ?? []).sort((p, q) => (nodeById.get(q.id)?.degree ?? 0) - (nodeById.get(p.id)?.degree ?? 0)))
        if (!prev.has(x.id)) { prev.set(x.id, { id: cur, l: x.l }); queue.push(x.id); }
    }
    if (!prev.has(pathEnd)) return { hops: null, nodes: new Set<string>(), links: new Set<GLink>() };
    const hops: { from: string; to: string; rel: string; description?: string; edgeId?: string; l: GLink }[] = [];
    for (let at = pathEnd; at !== pathFrom;) {
      const p = prev.get(at)!;
      hops.unshift({ from: p.id, to: at, rel: p.l.relationship_type, description: p.l.description ?? undefined, edgeId: p.l.id, l: p.l });
      at = p.id;
    }
    return { hops, nodes: new Set([pathFrom, ...hops.map(h => h.to)]), links: new Set(hops.map(h => h.l)) };
  }, [pathOpen, pathFrom, pathEnd, graphData, nodeById]);
  useEffect(() => {
    if (!path?.hops) return;
    const ids = path.nodes;
    const t = setTimeout(() => fgRef.current?.zoomToFit(600, 60, n => ids.has(n.id as string)), 300);
    return () => clearTimeout(t);
  }, [path]);
  const highlight = useMemo(
    () => (path?.hops ? path.nodes : selectedNodeId ? reach(selectedNodeId, adjacency(graphData.links, "any", noOrder)) : null),
    [selectedNodeId, graphData, path],
  );

  const walkView = useMemo(() => {
    if (!touring || !walk) return null;
    const k = Math.min(walkStep, walk.steps.length - 1);
    const current = walk.steps[k];
    const marked = new Set((walk.kind === "bfs" ? bfsQueue(walk, k) : pathTo(walk, current.id)).map(s => s.id));
    const childStep = new Map(walk.steps.flatMap((s, i) => (s.link ? [[s.link, i] as const] : [])));
    return { k, current, marked, childStep };
  }, [touring, walk, walkStep]);

  // Explore steps along drawn links only: a tree layout draws just the entities its tree reached.
  const pairs = useMemo(() => {
    if (!exploring) return null;
    if (!isTree(layout)) return linksByPair(baseData.links);
    const drawn = new Set(graphData.nodes.map(n => n.id));
    return linksByPair(baseData.links.filter(l => drawn.has(endId(l.source)) && drawn.has(endId(l.target))));
  }, [exploring, layout, baseData, graphData]);
  // The trail keeps only entities still drawn; the last one is the current entity. An emptied trail restarts.
  const drawnIds = useMemo(() => new Set(graphData.nodes.map(n => n.id)), [graphData]);
  const liveTrail = useMemo(() => trail.filter(id => drawnIds.has(id)), [trail, drawnIds]);
  useEffect(() => {
    if (!exploring || liveTrail.length === trail.length) return;
    setTrail(liveTrail.length ? liveTrail : bestLinked && drawnIds.has(bestLinked) ? [bestLinked] : graphData.nodes[0] ? [graphData.nodes[0].id] : []);
  }, [exploring, liveTrail, trail.length, bestLinked, drawnIds, graphData]);
  const explore = useMemo(() => {
    if (!exploring || !pairs || !liveTrail.length) return null;
    const current = liveTrail[liveTrail.length - 1];
    const { choices, more } = nextSteps(current, pairs, id => nodeById.get(id)?.doc_ids, nameOf, new Set(liveTrail));
    return { current, choices, more, allOnTrail: !choices.length && !more.length && (pairs.get(current)?.size ?? 0) > 0 };
  }, [exploring, pairs, liveTrail, nodeById, nameOf]);

  const guide = useMemo((): Guide | null => {
    if (walkView && walk) {
      const { k, current, marked, childStep } = walkView;
      return {
        centre: current.id,
        mark: id => {
          const i = walk.order.get(id);
          if (i === undefined) return "unvisited";
          if (i === k) return "current";
          if (marked.has(id)) return walk.kind === "bfs" ? "queued" : "path";
          return i < k ? "visited" : "unvisited";
        },
        labelled: new Set([current.id, ...(current.parent ? [current.parent] : [])]),
        link: l => (l === current.link ? "hop" : (childStep.get(l) ?? Infinity) <= k ? "tree" : undefined),
      };
    }
    if (explore && pairs) {
      const { current, choices, more } = explore;
      const marks = new Map<string, Mark>();
      const links = new Map<GLink, LinkMark>();
      for (const s of more) { marks.set(s.id, "option"); for (const l of s.links) links.set(l, "option"); }
      for (const s of choices) { marks.set(s.id, "choice"); for (const l of s.links) links.set(l, "choice"); }
      liveTrail.forEach((id, i) => {
        marks.set(id, "trail");
        if (i > 0) for (const l of pairs.get(liveTrail[i - 1])?.get(id) ?? []) links.set(l, i === liveTrail.length - 1 ? "hop" : "trail");
      });
      marks.set(current, "current");
      return {
        centre: current,
        mark: id => marks.get(id) ?? "unvisited",
        labelled: new Set([...liveTrail, ...choices.map(s => s.id)]),
        link: l => links.get(l),
      };
    }
    return null;
  }, [walkView, walk, explore, pairs, liveTrail]);

  // In a tree layout the node may still be easing in, so aim at where it will end up.
  const centre = guide?.centre;
  useEffect(() => {
    if (!centre || !walkFollow) return;
    const n = nodeById.get(centre);
    const p = targetsRef.current?.get(centre) ?? (n?.x !== undefined && n.y !== undefined ? { x: n.x, y: n.y } : null);
    // The Explore list sits on the right, so centre the entity in the space left of it.
    const fg = fgRef.current;
    const shift = exploring && size.width > EXPLORE_PANEL_PX * 1.8 && fg ? EXPLORE_PANEL_PX / 2 / fg.zoom() : 0;
    if (p) fg?.centerAt(p.x + shift, p.y, 400);
  }, [centre, walkFollow, nodeById, walk, exploring, size.width]);

  // Explore starts from the given entity, the selection, or the best-linked entity; the tour starts there too.
  const openWalk = (start?: string) => {
    // Only an explicit start (or the selection) moves the tree root; otherwise the walk starts at the current root.
    const explicit = start ?? (selectedNodeId && nodeById.has(selectedNodeId) ? selectedNodeId : null);
    const from = explicit ?? (rootId && nodeById.has(rootId) ? rootId : bestLinked);
    if (!from) return;
    setTrail([from]);
    if (explicit) setRootId(explicit);
    setWalkStep(0);
    setWalkOpen(true);
    setDuplicatesOpen(false);
  };
  const switchMode = (m: WalkMode) => {
    if (m === walkMode) return;
    if (m === "tour" && explore) setRootId(explore.current);
    // Coming back from a tour that moved on starts a new trail where the tour stopped.
    if (m === "explore" && walkView && walkView.current.id !== liveTrail[liveTrail.length - 1]) setTrail([walkView.current.id]);
    setWalkPlaying(false);
    setWalkStep(0);
    setWalkMode(m);
  };
  const closeWalk = useCallback(() => { setWalkOpen(false); setWalkPlaying(false); }, []);
  const q = searchQuery.trim().toLowerCase();
  const activeDocFilter = oldView ? null : docFilter;
  const inDoc = (n: GNode) =>
    !activeDocFilter || !!n.doc_ids?.includes(activeDocFilter) || (n.type === "Document" && n.source_document_id === activeDocFilter);
  const isLit = (n: GNode) =>
    (!highlight || highlight.has(n.id)) && inDoc(n) && (!q || n.name.toLowerCase().includes(q) || n.type.toLowerCase().includes(q)) &&
    (activeCluster === null || clustering?.of.get(n.id) === activeCluster);
  const baseColor = (n: GNode) => (clustering ? clusterColor(clustering.of.get(n.id) ?? LOOSE_ENDS)
    : storedCommunities ? clusterColor(storedCommunities.get(n.id) ?? LOOSE_ENDS) : getNodeColor(n.type));
  const nodeFill = (n: GNode) => {
    // Explore marks win over search, document and cluster dimming; the tour's visited nodes still respect them.
    const w = guide?.mark(n.id);
    if (w === "queued") return "#fde68a";
    if (w === "current" || w === "trail" || w === "choice" || w === "option") return baseColor(n);
    if (w === "unvisited") return GHOST;
    return isLit(n) ? baseColor(n) : GHOST;
  };
  // Once a document is picked its title fills the box; the list then shows every document again.
  const docMatches = useMemo(() => {
    const docs = view?.documents ?? [];
    const dq = docQuery.trim().toLowerCase();
    const picked = docs.find(d => d.id === docFilter)?.title.toLowerCase() === dq;
    return (picked || !dq ? docs : docs.filter(d => d.title.toLowerCase().includes(dq))).slice(0, 200);
  }, [view, docQuery, docFilter]);
  // Tooltip: the source-date span of a node's documents (from their parsed metadata).
  const docDates = useMemo(() => new Map((view?.documents ?? []).map(d => [d.id, d.metadata?.source_date ?? null])), [view]);
  const docSpan = (ids?: string[]) => {
    const dates = (ids ?? []).map(id => docDates.get(id)).filter((x): x is string => Boolean(x)).sort();
    if (!dates.length) return "";
    const a = formatSourceDate(dates[0]), b = formatSourceDate(dates.at(-1));
    return ` · ${a}${b !== a ? ` – ${b}` : ""}`;
  };
  const docHighlighted = activeDocFilter ? graphData.nodes.filter(n => n.doc_ids?.includes(activeDocFilter)).length : 0;

  const toggleType = (t: string) =>
    setHiddenTypes(prev => { const s = new Set(prev); if (s.has(t)) s.delete(t); else s.add(t); return s; });

  const exportPng = () => {
    const canvas = containerRef.current?.querySelector("canvas");
    if (canvas) download(canvas.toDataURL("image/png"), `graph-${namespaceId}.png`);
  };

  const exportSvg = () => {
    const ns = graphData.nodes.filter(n => n.x !== undefined);
    if (!ns.length) return;
    const xs = ns.map(n => n.x!), ys = ns.map(n => n.y!);
    const pad = 40, minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
    const w = Math.max(...xs) - minX + pad * 4, h = Math.max(...ys) - minY + pad;
    const lines = graphData.links.map(l => {
      const s = l.source as GNode, t = l.target as GNode;
      return `<line x1="${s.x}" y1="${s.y}" x2="${t.x}" y2="${t.y}" stroke="#cbd5e1" stroke-width="0.6"/>`;
    });
    const circles = ns.map(n =>
      `<g transform="translate(${n.x},${n.y})"><circle r="${nodeRadius(n.degree)}" fill="${baseColor(n)}"/>` +
      (showLabels ? `<text x="${nodeRadius(n.degree) + 2}" y="3" font-size="8" font-family="sans-serif" fill="#1a1a1a">${esc(n.name)}</text>` : "") +
      `</g>`);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}">` +
      `<rect x="${minX}" y="${minY}" width="${w}" height="${h}" fill="#ffffff"/>${lines.join("")}${circles.join("")}</svg>`;
    download(URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })), `graph-${namespaceId}.svg`);
  };

  // The 3D view takes plain copies: colours and labels follow the same rules as the 2D canvas.
  const top3d = useMemo(() => new Set([...graphData.nodes].sort((a, b) => b.degree - a.degree).slice(0, 16).map(n => n.id)), [graphData]);
  const nodes3d: Node3D[] = is3d ? graphData.nodes.map(n => ({
    id: n.id, name: n.type === "Cluster" ? n.name.replace(/^([^·]+·[^·]+?) · .*?( \(\d+\))$/, "$1$2") : n.name, type: n.type, degree: n.degree, color: nodeFill(n),
    label: showLabels && (n.id === "me" || n.type === "Cluster" || n.id === selectedNodeId || !!path?.nodes.has(n.id) || top3d.has(n.id)),
    ring: n.id === pathFrom && pathOpen ? "#059669" : n.id === pathEnd && pathOpen ? "#dc2626" : n.id === selectedNodeId ? "#4338ca" : undefined,
  })) : [];
  const links3d: Link3D[] = is3d ? graphData.links.map(l => {
    const a = endId(l.source), b = endId(l.target), onPath = !!path?.links.has(l);
    const touch = !!selectedNodeId && (a === selectedNodeId || b === selectedNodeId);
    return { source: a, target: b, key: l.id ?? `${a}|${b}|${l.relationship_type}`, strong: onPath || touch, color: onPath ? "#4f46e5" : touch ? "#6366f1" : "#94a3b8" };
  }) : [];

  const zoomBy = (f: number) => { const fg = fgRef.current; if (fg) fg.zoom(fg.zoom() * f, 250); };

  const btn = "bg-white/95 border border-gray-200 rounded-lg px-2 py-1 shadow-sm text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1";

  return (
    <div className="kg-graph flex flex-col w-full h-full bg-white">
      <div className="relative z-20 flex flex-wrap gap-1.5 items-center px-2 py-2 border-b border-gray-100 bg-white" onClick={e => e.stopPropagation()}>
        <select value={layout === "clusters" ? "force" : layout} title="Layout" disabled={is3d} className={btn} onChange={e => {
          const next = e.target.value as Layout;
          if (isTree(next) && !isTree(layout) && selectedNodeId && nodeById.has(selectedNodeId)) setRootId(selectedNodeId);
          if (next === "clusters") setRunning(true);
          setLayout(next);
        }}>
          {LAYOUTS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-bold shadow-sm" role="group" aria-label="2D or 3D">
          {[false, true].map(v => (
            <button key={String(v)} onClick={() => { setIs3d(v); setMenu(null); if (v && isTree(layout)) setLayout("force"); }}
              className={`px-2 py-1 ${is3d === v ? "bg-indigo-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}
              title={v ? "Turn the graph in 3D: drag to rotate, scroll to zoom" : "Flat graph"}>{v ? "3D" : "2D"}</button>
          ))}
        </div>
        {needsWalk && walk && (
          <div className={`${btn} !gap-1.5`}>
            <div className="flex rounded border border-gray-200 overflow-hidden" role="group" aria-label="Traversal">
              {(["bfs", "dfs"] as const).map(t => (
                <button key={t} onClick={() => setTraversal(t)} title={t === "bfs" ? "Breadth-first: all neighbours, then theirs" : "Depth-first: as deep as possible, then back"}
                  className={`px-1.5 ${traversal === t ? "bg-indigo-600 text-white" : "hover:bg-gray-100"}`}>{t.toUpperCase()}</button>
              ))}
            </div>
            <select value={maxDepth} onChange={e => setMaxDepth(Number(e.target.value))} title="How many hops from the root" className="bg-transparent">
              {DEPTHS.map(d => <option key={d} value={d}>Depth {d}</option>)}
              <option value={ALL_DEPTHS}>All depths</option>
            </select>
            <select value={follow} onChange={e => setFollow(e.target.value as Direction)} title="Which link directions to follow" className="bg-transparent">
              {FOLLOW.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
            <span className="font-normal text-gray-500 max-w-[200px] truncate" title={`Root: ${nameOf(walk.steps[0].id)}. Right-click a node to change it.`}>
              Root: <span className="font-bold text-gray-700">{nameOf(walk.steps[0].id)}</span>
              <span className="tabular-nums"> · {walk.steps.length}/{baseData.nodes.length} reached</span>
            </span>
            {selectedNodeId && selectedNodeId !== walk.steps[0].id && nodeById.has(selectedNodeId) && (
              <button className="text-indigo-600 hover:underline font-normal" onClick={() => setRootId(selectedNodeId)}>use selected</button>
            )}
            {isTree(layout) && (
              <label className="flex items-center gap-1 font-normal" title="Also draw links between reached nodes that are not part of the tree">
                <input type="checkbox" checked={crossLinks} onChange={e => setCrossLinks(e.target.checked)} /> other links
              </label>
            )}
          </div>
        )}
        <button className={`${btn} ${layout === "clusters" ? "!bg-indigo-600 !text-white !border-indigo-600" : ""}`}
          onClick={() => { setRunning(true); setLayout(layout === "clusters" ? "force" : "clusters"); }} aria-pressed={layout === "clusters"}
          title="Group the graph into clusters of things that link a lot; click a bubble to open it">
          <Boxes size={12} /> Clusters
        </button>
        <button className={`${btn} ${pathOpen ? "!bg-indigo-600 !text-white !border-indigo-600" : ""}`}
          onClick={() => { if (pathOpen) { setPathOpen(false); return; } closeWalk(); setPathOpen(true); if (!pathFrom && selectedNodeId) setPathFrom(selectedNodeId); }}
          title="Find the way from one thing to another">
          <Route size={12} /> Path
        </button>
        <button className={`${btn} ${walkOpen ? "!bg-indigo-600 !text-white !border-indigo-600" : ""}`} onClick={() => { setPathOpen(false); if (walkOpen) closeWalk(); else openWalk(); }}
          title="Walk from entity to entity, choosing each next step">
          <Footprints size={12} /> Walk through
        </button>
        <>
            <div className="relative">
              <input aria-label="Filter by document" value={docQuery} placeholder="Filter by a post or entry…"
                onFocus={() => setDocListOpen(true)} onBlur={() => setDocListOpen(false)}
                onChange={e => { setDocQuery(e.target.value); setDocListOpen(true); if (!e.target.value) setDocFilter(null); }}
                className={`${btn} w-52 font-normal`} />
              {docListOpen && docMatches.length > 0 && (
                <ul className="absolute mt-1 w-80 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg text-xs py-1 z-30">
                  {docMatches.map(d => (
                    <li key={d.id}>
                      <button className={`block w-full text-left px-3 py-1.5 truncate hover:bg-indigo-50 ${d.id === docFilter ? "font-bold text-indigo-700" : ""}`}
                        title={d.title}
                        onMouseDown={e => { e.preventDefault(); setDocFilter(d.id); setDocQuery(d.title); setDocListOpen(false); }}>
                        {d.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {activeDocFilter && (
              <button className={`${btn} !bg-indigo-600 !text-white !border-indigo-600`} onClick={() => { setDocFilter(null); setDocQuery(""); }}>
                <X size={12} /> {docHighlighted} in document
              </button>
            )}
        </>
        <label className={btn}>
          <input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)} /> Labels
        </label>
        {years && (
          <div className={`${btn} !gap-1.5 whitespace-nowrap`} title="Show what existed by a year. Undated things are marked undated.">
            <label className="flex items-center gap-1"><input type="checkbox" checked={timeOn} onChange={e => { setTimeOn(e.target.checked); if (!e.target.checked) setYearsPlaying(false); }} /> By year</label>
            {timeOn && <>
              <button type="button" aria-label={yearsPlaying ? "Stop growing" : "Grow the graph year by year"} title={yearsPlaying ? "Stop" : "Grow the graph year by year"}
                onClick={() => { if (!yearsPlaying && until >= years.max) setYearTo(years.min); setYearsPlaying(p => !p); }} className="px-1 rounded hover:bg-gray-100">
                {yearsPlaying ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <input type="range" min={years.min} max={years.max} value={until} aria-label="Up to year"
                onChange={e => { setYearsPlaying(false); setYearTo(Number(e.target.value)); }} className="w-28 accent-indigo-600" />
              <span className="tabular-nums text-indigo-700">up to {until}</span>
              <label className="flex items-center gap-1 font-normal"><input type="checkbox" checked={showUndated} onChange={e => setShowUndated(e.target.checked)} /> undated</label>
            </>}
          </div>
        )}
        <label className={btn} title="Colour each node by the theme it belongs to">
          <input type="checkbox" checked={Boolean(storedCommunities)} onChange={e => toggleStoredCommunities(e.target.checked)} /> Colour by theme
        </label>
        {!is3d && <>
        <button className={btn} onClick={() => zoomBy(1.4)} title="Zoom in" aria-label="Zoom in"><ZoomIn size={12} /></button>
        <button className={btn} onClick={() => zoomBy(1 / 1.4)} title="Zoom out" aria-label="Zoom out"><ZoomOut size={12} /></button>
        <button className={btn} onClick={() => fgRef.current?.zoomToFit(500, 40, coreNode)} title="Fit the graph to the view" aria-label="Fit the graph to the view"><Compass size={12} /></button>
        <button className={btn} onClick={exportPng} title="Save the graph as a picture"><Download size={12} />Save image</button>
        </>}
        <button className={btn} onClick={onToggleFullView} aria-label={fullView ? "Exit full view" : "Expand canvas to full view"}>
          {fullView ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
        {focusId && (
          <button className={`${btn} !bg-indigo-600 !text-white !border-indigo-600`} onClick={() => setFocusId(null)}>
            <X size={12} /> Exit focus: {nodes.find(n => n.id === focusId)?.name ?? ""}
          </button>
        )}
      </div>

      <div className="kg-body flex-1 min-h-0 flex">
      <div ref={containerRef} className="kg-plot relative flex-1 min-w-0 min-h-[300px] overflow-hidden" onClick={() => setMenu(null)}>
        {allNodes.length === 0 || nodes.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
            {allNodes.length === 0 ? "No graph data yet." : viewError ? `Graph view failed: ${viewError}` : view ? "No entities match these rules." : "Loading…"}
          </div>
        ) : is3d ? (
          <React.Suspense fallback={<div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">Loading 3D…</div>}>
            <Graph3D width={size.width} height={size.height} nodes={nodes3d} links={links3d} focusId={selectedNodeId ?? null}
              onClick={id => {
                if (id.startsWith("cluster:")) { openBubble(id); return; }
                const n = nodeById.get(id);
                if (!n) return;
                onSelectNode(allNodes.find(x => x.id === id) ?? n);
                if (pathOpen) { if (!pathFrom || (pathFrom && pathEnd)) { setPathFrom(id); setPathEnd(null); } else if (id !== pathFrom) setPathEnd(id); }
              }}
              onRightClick={(id, x, y) => { const n = nodeById.get(id); if (n) setMenu({ x, y, node: n }); }} />
          </React.Suspense>
        ) : (
          <ForceGraph2D<GNode, GLink>
            ref={fgRef}
            width={size.width}
            height={size.height}
            graphData={graphData}
            backgroundColor="#ffffff"
            cooldownTicks={running || isTree(layout) ? 200 : 0}
            onEngineStop={() => {
              // Refit once the layout has settled, so the first fit (taken while it still moves) is not the last word.
              if (fittedRef.current || isTree(layout) || followActiveRef.current || walkOpen) return;
              fittedRef.current = true;
              fgRef.current?.zoomToFit(500, 40, coreNode);
            }}
            nodeId="id"
            nodeLabel={n => `${esc(n.name)} (${esc(n.type)}) · ${esc(String(n.properties?.when ?? "undated"))} · ${n.degree} links${n.doc_count !== undefined ? ` · ${n.doc_count} docs` : ""}${docSpan(n.doc_ids)}`}
            nodeRelSize={1}
            nodeVal={n => nodeRadius(n.degree) ** 2}
            nodeColor={nodeFill}
            nodeCanvasObjectMode={() => "after"}
            nodeCanvasObject={(n, ctx, scale) => {
              const r = nodeRadius(n.degree);
              const selected = n.id === selectedNodeId;
              const w = guide?.mark(n.id);
              const ring = (color: string, width: number, gap: number) => {
                ctx.beginPath();
                ctx.arc(n.x!, n.y!, r + gap / scale, 0, 2 * Math.PI);
                ctx.strokeStyle = color;
                ctx.lineWidth = width / scale;
                ctx.stroke();
              };
              if (w === "current") ring("#4f46e5", 3, 4);
              else if (w === "path" || w === "trail") ring("#6366f1", 1.5, 2);
              else if (w === "queued") ring("#d97706", 1.5, 1);
              else if (w === "choice") ring("#d97706", 2, 2);
              if (selected) ring("#4f46e5", 2, w === "current" ? 8 : 3);
            if (n.id === pathFrom && pathOpen) ring("#059669", 3, 5);
            if (n.id === pathEnd && pathOpen) ring("#dc2626", 3, 5);
              if (selectedSet.has(n.id)) ring("#f59e0b", 2.5, selected ? 6 : 3);
              // In All namespaces, a small square in the namespace's colour marks where each node lives.
              if (isAll) {
                const s = Math.max(2.5, 4 / scale);
                ctx.fillStyle = nsColor(n.namespace_id);
                ctx.fillRect(n.x! + r * 0.6, n.y! - r * 0.6 - s, s, s);
              }
              // Labels only where readable: hubs first, everything once zoomed in. The walk labels its current hop.
              const hop = n.type === "Cluster" || !!path?.nodes.has(n.id) || !!guide?.labelled.has(n.id) || (selectedSet.size <= 30 && selectedSet.has(n.id));
              const lit = w ? w !== "unvisited" : isLit(n);
              const readable = n.degree * scale * scale >= 2 || (isTree(layout) && (scale >= 0.85 || n.id === walk?.steps[0].id));
              if (!hop && !selected && (!showLabels || !lit || !readable)) return;
              const strong = selected || hop;
              // Labels are queued here and drawn after every circle, best-linked first, skipping any that would
              // overlap one already drawn (the inventory's problem 1: labels under circles and on top of each other).
              labelsRef.current.push({ text: n.name, x: n.x! + r + 3 / scale, y: n.y! + 3 / scale, strong, rank: (selected ? 2e6 : strong ? 1e6 : 0) + n.degree });
              if (isAll) {
                const x = n.x! + r + 3 / scale + ctx.measureText(n.name).width + 4 / scale;
                ctx.font = `600 ${8 / scale}px sans-serif`;
                ctx.fillStyle = nsColor(n.namespace_id);
                ctx.fillText(n.namespace_id, x, n.y! + 3 / scale);
              }
            }}
            onRenderFramePost={(ctx, scale) => {
              const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
              const labels = labelsRef.current.sort((a, b) => b.rank - a.rank);
              for (const l of labels) {
                ctx.font = `${l.strong ? 600 : 500} ${(l.strong ? 12 : 11) / scale}px Inter, sans-serif`;
                const w = ctx.measureText(l.text).width, h = (l.strong ? 13 : 12) / scale;
                const box = { x0: l.x - 1 / scale, y0: l.y - h * 0.8, x1: l.x + w + 1 / scale, y1: l.y + h * 0.25 };
                if (placed.length && placed.some(p => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) continue;
                placed.push(box);
                ctx.lineWidth = 3 / scale; ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineJoin = "round";
                ctx.strokeText(l.text, l.x, l.y);
                ctx.fillStyle = l.strong ? "#4338ca" : "#1f2937";
                ctx.fillText(l.text, l.x, l.y);
              }
              labelsRef.current = [];
            }}
            onRenderFramePre={(ctx, scale) => {
              labelsRef.current = [];
              if (!clustering) { halosRef.current = []; return; }
              // A soft circle around each cluster, labelled when it is big enough on screen.
              const halos: { id: number; x: number; y: number; r: number }[] = [];
              for (const c of clustering.clusters) {
                if (collapsed.has(c.id)) continue;
                const ms = c.members.map(id => nodeById.get(id)).filter((m): m is GNode => m?.x !== undefined && m.y !== undefined);
                if (!ms.length) continue;
                const x = ms.reduce((t, m) => t + m.x!, 0) / ms.length, y = ms.reduce((t, m) => t + m.y!, 0) / ms.length;
                const rms = Math.sqrt(ms.reduce((t, m) => t + (m.x! - x) ** 2 + (m.y! - y) ** 2, 0) / ms.length);
                const r = rms * 1.5 + 18;
                halos.push({ id: c.id, x, y, r });
                const color = clusterColor(c.id), active = activeCluster === c.id;
                ctx.beginPath();
                ctx.arc(x, y, r, 0, 2 * Math.PI);
                ctx.fillStyle = color + (active ? "26" : "12");
                ctx.fill();
                ctx.strokeStyle = color + (active ? "aa" : "44");
                ctx.lineWidth = (active ? 2 : 1) / scale;
                ctx.stroke();
                if (r * scale < 28 && !active) continue;
                ctx.font = `700 ${(active ? 14 : 12) / scale}px sans-serif`;
                ctx.textAlign = "center";
                ctx.fillStyle = color;
                ctx.fillText(c.name.length > 48 ? `${c.name.slice(0, 47)}…` : c.name, x, y - r - 5 / scale);
                ctx.textAlign = "start";
              }
              halosRef.current = halos;
            }}
            linkLineDash={l => (l.relationship_type === "SAME_ENTITY" ? [4, 2] : null)}
            linkColor={l => {
              if (l.relationship_type === "SAME_ENTITY") return "rgba(217,119,6,0.8)";
              if (guide) {
                const m = guide.link(l);
                return m === "hop" ? "#4f46e5" : m === "tree" || m === "trail" ? "rgba(99,102,241,0.5)"
                  : m === "choice" ? "rgba(217,119,6,0.75)" : m === "option" ? "rgba(100,116,139,0.45)" : "rgba(226,232,240,0.3)";
              }
              return isLit(l.source as GNode) && isLit(l.target as GNode) ? "rgba(148,163,184,0.55)" : "rgba(226,232,240,0.25)";
            }}
            linkWidth={l => {
              if (path?.links.has(l)) return 3.5;
              if (guide) {
                const m = guide.link(l);
                return m === "hop" ? 3 : m === "choice" ? 1.6 : m === "tree" || m === "trail" ? 1.3 : m === "option" ? 0.8 : 0.5;
              }
              return selectedNodeId && (endId(l.source) === selectedNodeId || endId(l.target) === selectedNodeId) ? 1.8 : 0.6;
            }}
            linkDirectionalArrowLength={focusId || layout !== "force" || guide ? 3 : 0}
            linkDirectionalArrowRelPos={1}
            linkDirectionalParticles={l => (guide?.link(l) === "hop" ? 3 : 0)}
            linkDirectionalParticleWidth={3}
            linkDirectionalParticleColor={() => "#4f46e5"}
            linkLabel={l => `${esc((l.source as GNode).name)} → ${esc(l.relationship_type)} → ${esc((l.target as GNode).name)}`}
            onNodeClick={(n, e) => {
              if (n.type === "Cluster") { openBubble(n.id); return; }
              const additive = e.shiftKey || e.metaKey || e.ctrlKey;
              toggleUnits([{ kind: "node", id: n.id }], additive);
              if (additive) return;
              onSelectNode(allNodes.find(x => x.id === n.id) ?? n);
            if (pathOpen) { if (!pathFrom || (pathFrom && pathEnd)) { setPathFrom(n.id); setPathEnd(null); } else if (n.id !== pathFrom) setPathEnd(n.id); return; }
              // In Explore a click on a next step takes it; in the tour it jumps to that node's step.
              const m = guide?.mark(n.id);
              if (exploring && (m === "choice" || m === "option")) setTrail([...liveTrail, n.id]);
              const i = walk?.order.get(n.id);
              if (touring && i !== undefined) { setWalkPlaying(false); setWalkStep(i); }
            }}
            onNodeRightClick={(n, e) => {
              e.preventDefault();
              const r = containerRef.current!.getBoundingClientRect();
              setMenu({ x: e.clientX - r.left, y: e.clientY - r.top, node: n });
            }}
            onBackgroundRightClick={e => {
              e.preventDefault();
              const r = containerRef.current!.getBoundingClientRect();
              setMenu({ x: e.clientX - r.left, y: e.clientY - r.top, node: null });
            }}
            onBackgroundClick={e => {
              const additive = e.shiftKey || e.metaKey || e.ctrlKey;
              if (!additive) { onSelectNode(null); setSelection([]); }
              if (!clustering || !fgRef.current) return;
              const p = fgRef.current.screen2GraphCoords(e.offsetX, e.offsetY);
              const hit = halosRef.current.filter(h => Math.hypot(h.x - p.x, h.y - p.y) <= h.r).sort((a, b) => a.r - b.r)[0];
              const unit = hit ? clusterUnit(hit.id) : null;
              if (unit) toggleUnits([unit], additive);
              if (!additive) pickCluster(hit ? hit.id : null);
            }}
            onNodeDragEnd={n => {
              n.fx = n.x; n.fy = n.y;
              if (!isTree(layout) && n.x !== undefined && n.y !== undefined) pinnedRef.current.set(n.id, { x: n.x, y: n.y });
            }}
          />
        )}
  
        {menu && !menu.node && (
          <div className="absolute z-20 bg-white border border-gray-200 rounded-lg shadow-lg text-xs py-1" style={{ left: menu.x, top: menu.y }}>
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { onToggleNerdStats(); setMenu(null); }}>
              {nerdStats ? "Hide stats for nerds" : "Stats for nerds"}
            </button>
          </div>
        )}
  
        {menu && menu.node && (() => { const node = menu.node; return (
          <div className="absolute z-20 bg-white border border-gray-200 rounded-lg shadow-lg text-xs py-1" style={{ left: menu.x, top: menu.y }}>
            <div className="px-3 py-1 font-bold text-gray-500 max-w-[220px] truncate">{node.name}</div>
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { openWalk(node.id); setMenu(null); }}>
              Walk from here
            </button>
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { closeWalk(); setPathOpen(true); setPathFrom(node.id); if (pathEnd === node.id) setPathEnd(null); setMenu(null); }}>
              Path starts here
            </button>
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { closeWalk(); setPathOpen(true); setPathEnd(node.id); if (pathFrom === node.id) setPathFrom(null); setMenu(null); }}>
              Path ends here
            </button>
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { setFocusId(node.id); setMenu(null); }}>
              Show only its links
            </button>
            {isTree(layout) && (
              <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { setRootId(node.id); setMenu(null); }}>
                Use as tree root
              </button>
            )}
          </div>
        ); })()}
  
        {selectMode && nodes.length > 0 && (
          <SelectionBox points={nodePoints} onSelect={(ids, additive) => {
            toggleUnits(ids.map(id => ({ kind: "node" as const, id })), additive);
            if (ids.length === 1 && !additive) { const n = allNodes.find(x => x.id === ids[0]); if (n) onSelectNode(n); }
          }} />
        )}
        </div>
      {pathOpen || (touring && walk) || (exploring && explore) || clustering ? (
        <aside className="kg-side flex flex-col min-h-0 border-gray-100 bg-white" onClick={e => e.stopPropagation()}>
        {pathOpen ? (
          <GraphPathPanel namespaceId={namespaceId} from={pathFrom} to={pathEnd} onFrom={setPathFrom} onTo={setPathEnd} hops={path ? path.hops : null}
            candidates={baseData.nodes.map(n => ({ id: n.id, name: n.name, type: n.type }))} nameOf={nameOf} typeOf={typeOf}
            onFocus={id => { const n = allNodes.find(x => x.id === id); if (n) onSelectNode(n); }} onClose={() => setPathOpen(false)} />
        ) : <>
      {touring && walk && (
          <GraphWalkPanel namespaceId={namespaceId} walk={walk} step={walkStep} onStep={setWalkStep} playing={walkPlaying} onPlaying={setWalkPlaying}
            speedMs={walkSpeed} onSpeed={setWalkSpeed} follow={walkFollow} onFollow={setWalkFollow} nameOf={nameOf} typeOf={typeOf} onClose={closeWalk}
            mode={walkMode} onMode={switchMode} />
        )}
        {exploring && explore && (
          <GraphExplorePanel namespaceId={namespaceId} trail={liveTrail} onTrail={setTrail} choices={explore.choices} more={explore.more}
            allOnTrail={explore.allOnTrail} nameOf={nameOf} typeOf={typeOf} linksOf={id => pairs?.get(id)?.size ?? 0} docsOf={id => nodeById.get(id)?.doc_count}
            follow={walkFollow} onFollow={setWalkFollow} mode={walkMode} onMode={switchMode} onClose={closeWalk} />
        )}
            {!walkOpen && clustering && (
  <GraphClusterPanel clustering={clustering} active={activeCluster} colorOf={clusterColor} collapsed={collapsed}
            onFold={(id, fold) => setCollapsed(prev => { const n = new Set(prev); if (id === null) return fold ? new Set(clustering.clusters.map(c => c.id)) : new Set(); if (fold) n.add(id); else n.delete(id); return n; })}
            onPick={id => {
            if (id !== null) expandCluster(id);
            pickCluster(id);
            const unit = id === null ? null : clusterUnit(id);
            setSelection(unit ? [unit] : []);
            const c = clustering.clusters.find(x => x.id === id);
            if (c) { const ids = new Set(c.members); setTimeout(() => fgRef.current?.zoomToFit(600, 60, n => ids.has(n.id as string)), collapsed.has(c.id) ? 900 : 0); }
          }} />
          )}
        </>}
        </aside>
      ) : null}
      </div>
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2 border-t border-gray-100 bg-white" onClick={e => e.stopPropagation()}>
      {nodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {allTypes.map(([t, c]) => (
              <label key={t} className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                <input type="checkbox" checked={!hiddenTypes.has(t)} onChange={() => toggleType(t)} disabled={!!focusId} />
                <span className="w-2.5 h-2.5 rounded-full" style={clustering ? { border: `2px solid ${getNodeColor(t)}` } : { background: getNodeColor(t) }} />
                <span className={hiddenTypes.has(t) ? "text-gray-400 line-through" : "text-gray-700"}>{t}</span>
                <span className="text-gray-400 tabular-nums ">{c}</span>
              </label>
            ))}
          </div>
        )}
        </div>
    </div>
  );
}

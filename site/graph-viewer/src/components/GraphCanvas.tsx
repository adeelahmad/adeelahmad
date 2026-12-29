import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import ForceGraph2D, { ForceGraphMethods } from "react-force-graph-2d";
import { forceCollide, forceX, forceY } from "d3";
import { GraphNode, GraphEdge } from "../types";
import { Maximize2, Minimize2, Compass, Download, Footprints, Pause, Play, X, ZoomIn, ZoomOut } from "lucide-react";
import {
  Direction, LOOSE_ENDS, Traversal, TreeOrientation, adjacency, bfs, bfsQueue, clusterGraph, dfs, endId, linksByPair, nextSteps, nodeRadius,
  pathTo, reach, treePositions,
} from "../graphLayout";
import GraphWalkPanel from "./GraphWalkPanel";
import GraphExplorePanel, { WalkMode } from "./GraphExplorePanel";
import GraphClusterPanel from "./GraphClusterPanel";

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId?: string | null;
  onSelectNode: (node: GraphNode | null) => void;
  searchQuery: string;
  fullView: boolean;
  onToggleFullView: () => void;
  /** Colour of each node type (the site's palette). */
  colorOf: (type: string) => string;
  /** Where the graph starts: walks and trees use it as their first root. */
  startId?: string;
  /** Asked from outside (the list, the detail pane) to walk from an item. */
  walkRequest?: { id: string; n: number } | null;
}


type Layout = "force" | TreeOrientation | "clusters";
const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "force", label: "Force" },
  { value: "td", label: "Tree, top-down" },
  { value: "lr", label: "Tree, left-right" },
  { value: "radial", label: "Radial tree" },
  { value: "clusters", label: "Clusters" },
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
  nodes: allNodes, edges: allEdges, selectedNodeId, onSelectNode, searchQuery, fullView, onToggleFullView, colorOf: getNodeColor, startId, walkRequest,
}: GraphCanvasProps) {
  const namespaceId = "site";
  const containerRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<ForceGraphMethods<GNode, GLink>>(undefined);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [minDegree, setMinDegree] = useState(1);
  const deferredMinDegree = useDeferredValue(minDegree);
  const [hiddenTypes, setHiddenTypes] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState<Layout>("force");
  const [showLabels, setShowLabels] = useState(true);
  const [running, setRunning] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);
  // node: null is the background menu
  const [menu, setMenu] = useState<{ x: number; y: number; node: GNode | null } | null>(null);
  const oldView = true;
  // Traversal settings shared by the tree layouts and the step-by-step walk.
  const [traversal, setTraversal] = useState<Traversal>("bfs");
  const [follow, setFollow] = useState<Direction>("any");
  const [maxDepth, setMaxDepth] = useState(3);
  const [rootId, setRootId] = useState<string | null>(startId ?? null);
  const [crossLinks, setCrossLinks] = useState(false);
  const [walkOpen, setWalkOpen] = useState(false);
  const [walkStep, setWalkStep] = useState(0);
  const [walkPlaying, setWalkPlaying] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState(1200);
  const [walkFollow, setWalkFollow] = useState(true);
  const [walkMode, setWalkMode] = useState<WalkMode>("explore");
  const [trail, setTrail] = useState<string[]>([]);
  // A cluster is remembered by its top member, since cluster numbers change when the data does.
  const [activeClusterKey, setActiveClusterKey] = useState<string | null>(null);
  // Node objects are reused across updates so live additions keep existing positions.
  const cacheRef = useRef(new Map<string, GNode>());
  const cacheNsRef = useRef(namespaceId);
  // Where the user dragged nodes in a free layout; restored after a tree layout moves them.
  const pinnedRef = useRef(new Map<string, { x: number; y: number }>());
  const targetsRef = useRef<Map<string, { x: number; y: number }> | null>(null);
  const followActiveRef = useRef(false);
  const defaultLinkStrengthRef = useRef<unknown>(null);
  const halosRef = useRef<{ id: number; x: number; y: number; r: number }[]>([]);
  const prevLayoutRef = useRef<Layout>("force");

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setFocusId(null); setHiddenTypes(new Set());
    setRootId(startId ?? null); setWalkOpen(false); setWalkPlaying(false); setTrail([]); setActiveClusterKey(null); pinnedRef.current = new Map();
  }, [namespaceId]);

  const nodes = allNodes;
  const edges = allEdges;

  const allTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of nodes) counts.set(n.type, (counts.get(n.type) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [nodes]);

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
        : !hiddenTypes.has(n.type) && (!oldView || d >= deferredMinDegree || n.id === selectedNodeId);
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
  }, [namespaceId, nodes, edges, deferredMinDegree, hiddenTypes, focusId, oldView]);

  const nodeById = useMemo(() => new Map(baseData.nodes.map(n => [n.id, n])), [baseData]);
  const nameOf = useCallback((id: string) => nodeById.get(id)?.name ?? id, [nodeById]);
  const typeOf = useCallback((id: string) => nodeById.get(id)?.type ?? "", [nodeById]);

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
  const graphData = useMemo(() => {
    if (!isTree(layout) || !walk) return baseData;
    const treeLinks = new Set(walk.steps.map(s => s.link));
    return {
      nodes: baseData.nodes.filter(n => walk.order.has(n.id)),
      links: baseData.links.filter(l =>
        treeLinks.has(l) || (crossLinks && walk.order.has(endId(l.source)) && walk.order.has(endId(l.target)))),
    };
  }, [layout, walk, baseData, crossLinks]);

  const clustering = useMemo(
    () => (layout === "clusters" ? clusterGraph(baseData.nodes, baseData.links) : null),
    [layout, baseData],
  );
  const activeCluster = clustering?.clusters.find(c => c.members[0] === activeClusterKey)?.id ?? null;
  const pickCluster = (id: number | null) => setActiveClusterKey(clustering?.clusters.find(c => c.id === id)?.members[0] ?? null);
  followActiveRef.current = walkOpen && walkFollow;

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

  // Free layouts settle, then fit.
  useEffect(() => {
    if (isTree(layout)) return;
    const t = setTimeout(() => fgRef.current?.zoomToFit(600, 40), 1500);
    return () => clearTimeout(t);
  }, [layout]);

  // Everything reachable from the selection stays bright; the rest dims.
  const highlight = useMemo(
    () => (selectedNodeId ? reach(selectedNodeId, adjacency(graphData.links, "any", noOrder)) : null),
    [selectedNodeId, graphData],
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
  // The list and the detail pane outside the canvas can start a walk too.
  useEffect(() => { if (walkRequest && nodeById.has(walkRequest.id)) openWalk(walkRequest.id); }, [walkRequest]);
  const closeWalk = useCallback(() => { setWalkOpen(false); setWalkPlaying(false); }, []);
  const q = searchQuery.trim().toLowerCase();
  const inDoc = (_n: GNode) => true;
  const isLit = (n: GNode) =>
    (!highlight || highlight.has(n.id)) && inDoc(n) && (!q || n.name.toLowerCase().includes(q) || n.type.toLowerCase().includes(q)) &&
    (activeCluster === null || clustering?.of.get(n.id) === activeCluster);
  const baseColor = (n: GNode) => (clustering ? clusterColor(clustering.of.get(n.id) ?? LOOSE_ENDS)
    : getNodeColor(n.type));
  const nodeFill = (n: GNode) => {
    // Explore marks win over search, document and cluster dimming; the tour's visited nodes still respect them.
    const w = guide?.mark(n.id);
    if (w === "queued") return "#fde68a";
    if (w === "current" || w === "trail" || w === "choice" || w === "option") return baseColor(n);
    if (w === "unvisited") return GHOST;
    return isLit(n) ? baseColor(n) : GHOST;
  };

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

  const zoomBy = (f: number) => { const fg = fgRef.current; if (fg) fg.zoom(fg.zoom() * f, 250); };

  const btn = "bg-white/95 border border-gray-200 rounded-lg px-2 py-1 shadow-sm text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-1";

  return (
    <div ref={containerRef} data-graph-canvas className="relative w-full h-full min-h-[420px] bg-white overflow-hidden" onClick={() => setMenu(null)}>
      {allNodes.length === 0 || nodes.length === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-gray-400">
          {"No graph data yet."}
        </div>
      ) : (
        <ForceGraph2D<GNode, GLink>
          ref={fgRef}
          width={size.width}
          height={size.height}
          graphData={graphData}
          backgroundColor="#ffffff"
          cooldownTicks={running || isTree(layout) ? 200 : 0}
          nodeId="id"
          nodeLabel={n => `${esc(n.name)} (${esc(n.type)}) · ${n.degree} links`}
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
            // Labels only where readable: hubs first, everything once zoomed in. The walk labels its current hop.
            const hop = !!guide?.labelled.has(n.id);
            const lit = w ? w !== "unvisited" : isLit(n);
            const readable = n.degree * scale * scale >= 6 || (isTree(layout) && (scale >= 0.85 || n.id === walk?.steps[0].id));
            if (!hop && !selected && (!showLabels || !lit || !readable)) return;
            const strong = selected || hop;
            ctx.font = `${strong ? 600 : 500} ${(strong ? 12 : 11) / scale}px sans-serif`;
            ctx.fillStyle = strong ? "#4338ca" : "#1f2937";
            ctx.fillText(n.name, n.x! + r + 3 / scale, n.y! + 3 / scale);
          }}
          onRenderFramePre={(ctx, scale) => {
            if (!clustering) { halosRef.current = []; return; }
            // A soft circle around each cluster, labelled when it is big enough on screen.
            const halos: { id: number; x: number; y: number; r: number }[] = [];
            for (const c of clustering.clusters) {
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
            onSelectNode(allNodes.find(x => x.id === n.id) ?? n);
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
          onBackgroundClick={e => {
            onSelectNode(null);
            if (!clustering || !fgRef.current) return;
            const p = fgRef.current.screen2GraphCoords(e.offsetX, e.offsetY);
            const hit = halosRef.current.filter(h => Math.hypot(h.x - p.x, h.y - p.y) <= h.r).sort((a, b) => a.r - b.r)[0];
            pickCluster(hit ? hit.id : null);
          }}
          onNodeDragEnd={n => {
            n.fx = n.x; n.fy = n.y;
            if (!isTree(layout) && n.x !== undefined && n.y !== undefined) pinnedRef.current.set(n.id, { x: n.x, y: n.y });
          }}
        />
      )}

      {menu && menu.node && (() => { const node = menu.node!; return (
        <div className="absolute z-20 bg-white border border-gray-200 rounded-lg shadow-lg text-xs py-1" style={{ left: menu.x, top: menu.y }}>
          <div className="px-3 py-1 font-bold text-gray-500 max-w-[220px] truncate">{node.name}</div>
          <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { openWalk(node.id); setMenu(null); }}>
            Walk from here
          </button>
          <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { setRootId(node.id); setMenu(null); }}>
            Use as tree root
          </button>
          <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => { setFocusId(node.id); setMenu(null); }}>
            Start from here
          </button>
          {!isTree(layout) && (
            <button className="block w-full text-left px-3 py-1.5 hover:bg-indigo-50" onClick={() => {
              delete node.fx; delete node.fy; pinnedRef.current.delete(node.id); fgRef.current?.d3ReheatSimulation(); setMenu(null);
            }}>
              Unpin
            </button>
          )}
        </div>
      ); })()}

      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap gap-2 items-center pointer-events-none [&>*]:pointer-events-auto">
        <select value={layout} title="Layout" className={btn} onChange={e => {
          const next = e.target.value as Layout;
          if (isTree(next) && !isTree(layout) && selectedNodeId && nodeById.has(selectedNodeId)) setRootId(selectedNodeId);
          if (next === "clusters") setRunning(true);
          setLayout(next);
        }}>
          {LAYOUTS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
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
        <button className={`${btn} ${walkOpen ? "!bg-indigo-600 !text-white !border-indigo-600" : ""}`} onClick={() => (walkOpen ? closeWalk() : openWalk())}
          title="Walk from entity to entity, choosing each next step">
          <Footprints size={12} /> Walk through
        </button>
          <div className={btn} title="Hide nodes with fewer connections than this">
            <label htmlFor="min-degree" className="whitespace-nowrap">Min links {minDegree}</label>
            <input id="min-degree" type="range" min={0} max={30} value={minDegree} disabled={!!focusId}
              onChange={e => setMinDegree(Number(e.target.value))} className="w-20 accent-indigo-600" />
            <span className="text-gray-400 tabular-nums">{graphData.nodes.length}/{nodes.length}</span>
          </div>
        <label className={btn}>
          <input type="checkbox" checked={showLabels} onChange={e => setShowLabels(e.target.checked)} /> Labels
        </label>
        {!isTree(layout) && (
          <button className={btn} onClick={() => setRunning(r => !r)} title={running ? "Freeze layout" : "Resume layout"}>
            {running ? <Pause size={12} /> : <Play size={12} />}
          </button>
        )}
        <button className={btn} onClick={() => zoomBy(1.4)} title="Zoom in"><ZoomIn size={12} /></button>
        <button className={btn} onClick={() => zoomBy(1 / 1.4)} title="Zoom out"><ZoomOut size={12} /></button>
        <button className={btn} onClick={() => fgRef.current?.zoomToFit(500, 40)} title="Fit to view"><Compass size={12} /></button>
        <button className={btn} onClick={exportPng} title="Export PNG"><Download size={12} />PNG</button>
        <button className={btn} onClick={exportSvg} title="Export SVG"><Download size={12} />SVG</button>
        <button className={btn} onClick={onToggleFullView} aria-label={fullView ? "Exit full view" : "Expand canvas to full view"}>
          {fullView ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
        </button>
        {focusId && (
          <button className={`${btn} !bg-indigo-600 !text-white !border-indigo-600`} onClick={() => setFocusId(null)}>
            <X size={12} /> Exit focus: {nodes.find(n => n.id === focusId)?.name ?? ""}
          </button>
        )}
      </div>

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
      {clustering && (
        <GraphClusterPanel clustering={clustering} active={activeCluster} colorOf={clusterColor} onPick={id => {
          pickCluster(id);
          const c = clustering.clusters.find(x => x.id === id);
          if (c) { const ids = new Set(c.members); fgRef.current?.zoomToFit(600, 60, n => ids.has(n.id as string)); }
        }} />
      )}

      {nodes.length > 0 && (
        <div className="absolute bottom-3 left-3 z-10 bg-white/95 border border-gray-200 rounded-lg shadow-sm p-2 text-xs max-h-48 overflow-y-auto">
          {allTypes.map(([t, c]) => (
            <label key={t} className="flex items-center gap-1.5 cursor-pointer py-0.5">
              <input type="checkbox" checked={!hiddenTypes.has(t)} onChange={() => toggleType(t)} disabled={!!focusId} />
              <span className="w-2.5 h-2.5 rounded-full" style={clustering ? { border: `2px solid ${getNodeColor(t)}` } : { background: getNodeColor(t) }} />
              <span className={hiddenTypes.has(t) ? "text-gray-400 line-through" : "text-gray-700"}>{t}</span>
              <span className="text-gray-400 tabular-nums ml-auto pl-2">{c}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

import { hierarchy, pack, stratify, tree } from "d3";

// Pure graph helpers for the canvas: traversal (BFS/DFS), tree and radial positions, and clustering.

export type Direction = "any" | "out" | "in";
export type Traversal = "bfs" | "dfs";
export type TreeOrientation = "td" | "lr" | "radial";

export interface LinkLike {
  id: string;
  source: string | { id: string };
  target: string | { id: string };
  relationship_type: string;
  description?: string;
}

export const endId = (v: string | { id: string }): string => (typeof v === "string" ? v : v.id);

/** Node size grows with the square root of its link count, so a circle's area tracks its links. */
export const nodeRadius = (degree: number): number => Math.min(3 + 2 * Math.sqrt(degree), 36);

export interface Hop<L extends LinkLike = LinkLike> { to: string; link: L }

/**
 * Neighbours per node, one entry per neighbour (the first link wins), sorted by `order`.
 * "out" follows source->target, "in" the reverse, "any" ignores direction. Self-loops are skipped.
 */
export function adjacency<L extends LinkLike>(links: L[], direction: Direction, order: (a: string, b: string) => number): Map<string, Hop<L>[]> {
  const adj = new Map<string, Hop<L>[]>();
  const seen = new Map<string, Set<string>>();
  const add = (a: string, b: string, link: L) => {
    if (a === b) return;
    const s = seen.get(a) ?? seen.set(a, new Set()).get(a)!;
    if (s.has(b)) return;
    s.add(b);
    (adj.get(a) ?? adj.set(a, []).get(a)!).push({ to: b, link });
  };
  for (const l of links) {
    const s = endId(l.source), t = endId(l.target);
    if (direction !== "in") add(s, t, l);
    if (direction !== "out") add(t, s, l);
  }
  for (const list of adj.values()) list.sort((x, y) => order(x.to, y.to));
  return adj;
}

/** Every node reachable from `start`. */
export function reach(start: string, adj: Map<string, Hop[]>): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    for (const { to } of adj.get(queue[head]) ?? []) if (!seen.has(to)) { seen.add(to); queue.push(to); }
  }
  return seen;
}

/** Every link between each pair of entities, both directions, self-loops skipped. */
export function linksByPair<L extends LinkLike>(links: L[]): Map<string, Map<string, L[]>> {
  const out = new Map<string, Map<string, L[]>>();
  const add = (a: string, b: string, l: L) => {
    const m = out.get(a) ?? out.set(a, new Map()).get(a)!;
    (m.get(b) ?? m.set(b, []).get(b)!).push(l);
  };
  for (const l of links) {
    const s = endId(l.source), t = endId(l.target);
    if (s === t) continue;
    add(s, t, l);
    add(t, s, l);
  }
  return out;
}

export const HUB_NEIGHBOURS = 25;
export const NEXT_STEPS_SHOWN = 7;

export interface NextStep<L extends LinkLike = LinkLike> {
  id: string;
  /** All links between the current entity and this one. */
  links: L[];
  /** Documents both entities appear in. */
  shared: number;
  /** Sum of link weights between the two (a link's weight grows when the same link is extracted again). */
  weight: number;
  /** Distinct entities this one links to in the view. */
  neighbours: number;
  hub: boolean;
}

/**
 * Next steps from `current`: neighbours ranked by shared documents, then link weight, then name. Entities linked
 * to more than HUB_NEIGHBOURS others are hubs and go last, in `more`, after the non-hubs beyond the first seven.
 * Entities in `exclude` (the trail) are left out.
 */
export function nextSteps<L extends LinkLike & { weight?: number }>(
  current: string,
  pairs: Map<string, Map<string, L[]>>,
  docIdsOf: (id: string) => string[] | undefined,
  nameOf: (id: string) => string,
  exclude: Set<string>,
): { choices: NextStep<L>[]; more: NextStep<L>[] } {
  const mine = new Set(docIdsOf(current) ?? []);
  const steps: NextStep<L>[] = [];
  for (const [id, pairLinks] of pairs.get(current) ?? []) {
    if (exclude.has(id)) continue;
    const neighbours = pairs.get(id)?.size ?? 0;
    // The heaviest link is the one shown; the sort is stable, so ties keep data order.
    const links = [...pairLinks].sort((a, b) => (b.weight ?? 1) - (a.weight ?? 1));
    steps.push({
      id, links,
      shared: (docIdsOf(id) ?? []).filter(d => mine.has(d)).length,
      weight: links.reduce((t, l) => t + (l.weight ?? 1), 0),
      neighbours,
      hub: neighbours > HUB_NEIGHBOURS,
    });
  }
  steps.sort((a, b) => b.shared - a.shared || b.weight - a.weight || nameOf(a.id).localeCompare(nameOf(b.id)));
  const plain = steps.filter(s => !s.hub);
  return { choices: plain.slice(0, NEXT_STEPS_SHOWN), more: [...plain.slice(NEXT_STEPS_SHOWN), ...steps.filter(s => s.hub)] };
}

export interface Step<L extends LinkLike = LinkLike> {
  id: string;
  parent: string | null;
  /** The link used to reach this node from its parent. */
  link: L | null;
  depth: number;
}

export interface Walk<L extends LinkLike = LinkLike> {
  kind: Traversal;
  steps: Step<L>[];
  /** Node id -> its position in `steps`. */
  order: Map<string, number>;
  /** BFS only: discoveredAt[i] is the step during which steps[i] joined the queue (non-decreasing). */
  discoveredAt: number[];
}

/** Breadth-first: visits nodes in the order they joined the queue, up to `maxDepth` hops from the root. */
export function bfs<L extends LinkLike>(root: string, adj: Map<string, Hop<L>[]>, maxDepth: number): Walk<L> {
  const steps: Step<L>[] = [{ id: root, parent: null, link: null, depth: 0 }];
  const discoveredAt = [-1];
  const order = new Map([[root, 0]]);
  for (let head = 0; head < steps.length; head++) {
    const s = steps[head];
    if (s.depth >= maxDepth) continue;
    for (const { to, link } of adj.get(s.id) ?? []) {
      if (order.has(to)) continue;
      order.set(to, steps.length);
      steps.push({ id: to, parent: s.id, link, depth: s.depth + 1 });
      discoveredAt.push(head);
    }
  }
  return { kind: "bfs", steps, order, discoveredAt };
}

/** Depth-first preorder: goes as deep as it can (up to `maxDepth`) before backtracking. */
export function dfs<L extends LinkLike>(root: string, adj: Map<string, Hop<L>[]>, maxDepth: number): Walk<L> {
  const steps: Step<L>[] = [{ id: root, parent: null, link: null, depth: 0 }];
  const order = new Map([[root, 0]]);
  const stack: { step: Step<L>; next: number }[] = [{ step: steps[0], next: 0 }];
  while (stack.length) {
    const top = stack[stack.length - 1];
    const hops = top.step.depth < maxDepth ? adj.get(top.step.id) ?? [] : [];
    let child: Step<L> | null = null;
    while (top.next < hops.length && !child) {
      const { to, link } = hops[top.next++];
      if (!order.has(to)) child = { id: to, parent: top.step.id, link, depth: top.step.depth + 1 };
    }
    if (!child) { stack.pop(); continue; }
    order.set(child.id, steps.length);
    steps.push(child);
    stack.push({ step: child, next: 0 });
  }
  return { kind: "dfs", steps, order, discoveredAt: [] };
}

/** BFS queue after step `k`: nodes already discovered but not yet visited, in visit order. */
export function bfsQueue(walk: Walk, k: number): Step[] {
  const out: Step[] = [];
  for (let i = k + 1; i < walk.steps.length && walk.discoveredAt[i] <= k; i++) out.push(walk.steps[i]);
  return out;
}

/** Root-to-node path through the traversal tree. */
export function pathTo(walk: Walk, id: string): Step[] {
  const path: Step[] = [];
  for (let i = walk.order.get(id); i !== undefined; ) {
    const s = walk.steps[i];
    path.push(s);
    i = s.parent === null ? undefined : walk.order.get(s.parent);
  }
  return path.reverse();
}

export interface Point { x: number; y: number }

/**
 * Tidy-tree positions for a traversal tree, with sibling gaps sized to the node circles.
 * Top-down puts depth on y, left-right on x (labels sit to the right, so levels are wider), radial on rings.
 */
export function treePositions(walk: Walk, orientation: TreeOrientation, radiusOf: (id: string) => number): Map<string, Point> {
  const root = stratify<Step>().id(s => s.id).parentId(s => s.parent)(walk.steps);
  const out = new Map<string, Point>();
  if (orientation === "radial") {
    // Sibling gaps are the pixels two circles need, divided by depth because outer rings are longer.
    // Ring spacing L then gives every same-ring neighbour pair that many pixels of arc: L >= width / 2pi.
    const gap = (a: string, b: string) => radiusOf(a) + radiusOf(b) + 8;
    tree<Step>().nodeSize([1, 1]).separation((a, b) => gap(a.data.id, b.data.id) * (a.parent === b.parent ? 1 : 1.3) / Math.max(1, a.depth))(root);
    const all = root.descendants();
    const xs = all.map(n => n.x ?? 0);
    const minX = Math.min(...xs), wrap = all.length > 1 ? 16 : 0;
    const width = Math.max(...xs) - minX + wrap;
    const maxR = Math.max(...walk.steps.map(s => radiusOf(s.id)));
    const level = Math.max(90, width / (2 * Math.PI), 2 * maxR + 24);
    for (const n of all) {
      const r = n.depth * level, a = width ? (((n.x ?? 0) - minX) / width) * 2 * Math.PI - Math.PI / 2 : 0;
      out.set(n.data.id, { x: r * Math.cos(a), y: r * Math.sin(a) });
    }
    return out;
  }
  const level = orientation === "lr" ? 200 : 90;
  tree<Step>()
    .nodeSize([1, level])
    .separation((a, b) => (radiusOf(a.data.id) + radiusOf(b.data.id) + (orientation === "lr" ? 6 : 10)) * (a.parent === b.parent ? 1 : 1.5))(root);
  for (const n of root.descendants()) {
    const breadth = n.x ?? 0, depth = n.y ?? 0;
    out.set(n.data.id, orientation === "lr" ? { x: depth, y: breadth } : { x: breadth, y: depth });
  }
  return out;
}

export const LOOSE_ENDS = -1;
const MIN_CLUSTER = 3;

export interface ClusterNode { id: string; name: string; type: string; degree: number; doc_ids?: string[] }

export interface Cluster {
  id: number;
  name: string;
  members: string[];
  people: string[];
  /** Top non-person entities by links, used for the name. */
  top: string[];
}

export interface Clustering {
  clusters: Cluster[];
  of: Map<string, number>;
  centers: Map<number, Point>;
}

/**
 * Louvain modularity clustering (undirected, links weighted by count). Deterministic for the same nodes and links
 * in any order: nodes are visited in id order and ties go to the lowest community. Returns a community per node.
 */
export function louvain(ids: string[], links: LinkLike[]): Map<string, number> {
  const sorted = [...new Set(ids)].sort();
  const index = new Map(sorted.map((id, i) => [id, i]));
  let n = sorted.length;
  let edges = new Map<number, number>(); // key a*n+b with a<b -> weight
  let loops = new Float64Array(n);
  for (const l of links) {
    const a = index.get(endId(l.source)), b = index.get(endId(l.target));
    if (a === undefined || b === undefined) continue;
    if (a === b) { loops[a] += 1; continue; }
    const key = a < b ? a * n + b : b * n + a;
    edges.set(key, (edges.get(key) ?? 0) + 1);
  }
  let member = sorted.map((_, i) => i); // original node -> current level node
  for (let level = 0; level < 20; level++) {
    // Compressed adjacency: neighbours of i are nbr[start[i] .. start[i+1]).
    const deg = new Int32Array(n + 1);
    for (const key of edges.keys()) { deg[Math.floor(key / n)]++; deg[key % n]++; }
    const start = new Int32Array(n + 1);
    for (let i = 0; i < n; i++) start[i + 1] = start[i] + deg[i];
    const fill = start.slice(0, n), nbr = new Int32Array(start[n]), wt = new Float64Array(start[n]);
    for (const [key, w] of edges) {
      const a = Math.floor(key / n), b = key % n;
      nbr[fill[a]] = b; wt[fill[a]++] = w;
      nbr[fill[b]] = a; wt[fill[b]++] = w;
    }
    const k = new Float64Array(n);
    let m2 = 0;
    for (let i = 0; i < n; i++) {
      let s = 2 * loops[i];
      for (let e = start[i]; e < start[i + 1]; e++) s += wt[e];
      k[i] = s; m2 += s;
    }
    if (m2 === 0) break;
    const com = Int32Array.from({ length: n }, (_, i) => i);
    const tot = Float64Array.from(k);
    const wTo = new Float64Array(n);
    const touched: number[] = [];
    let moved = false;
    for (let pass = 0; pass < 50; pass++) {
      let changed = 0;
      for (let i = 0; i < n; i++) {
        const own = com[i];
        touched.length = 0;
        for (let e = start[i]; e < start[i + 1]; e++) {
          const c = com[nbr[e]];
          if (wTo[c] === 0) touched.push(c);
          wTo[c] += wt[e];
        }
        tot[own] -= k[i];
        // Move only for a strict gain over staying; equal gains go to the lowest community id.
        const stay = wTo[own] - (tot[own] * k[i]) / m2;
        let best = own, bestGain = stay;
        for (const c of touched) {
          if (c === own) continue;
          const gain = wTo[c] - (tot[c] * k[i]) / m2;
          if (gain <= stay + 1e-9) continue;
          if (best === own || gain > bestGain + 1e-9 || (gain > bestGain - 1e-9 && c < best)) { best = c; bestGain = gain; }
        }
        tot[best] += k[i];
        for (const c of touched) wTo[c] = 0;
        if (best !== own) { com[i] = best; changed++; }
      }
      if (!changed) break;
      moved = true;
    }
    if (!moved) break;
    // Aggregate: one node per community, numbered in order of first appearance.
    const renum = new Int32Array(n).fill(-1);
    let nn = 0;
    for (let i = 0; i < n; i++) if (renum[com[i]] < 0) renum[com[i]] = nn++;
    const nloops = new Float64Array(nn);
    const nedges = new Map<number, number>();
    for (let i = 0; i < n; i++) nloops[renum[com[i]]] += loops[i];
    for (const [key, w] of edges) {
      const a = renum[com[Math.floor(key / n)]], b = renum[com[key % n]];
      if (a === b) { nloops[a] += w; continue; }
      const nk = a < b ? a * nn + b : b * nn + a;
      nedges.set(nk, (nedges.get(nk) ?? 0) + w);
    }
    member = member.map(m => renum[com[m]]);
    edges = nedges;
    loops = nloops;
    n = nn;
  }
  return new Map(sorted.map((id, i) => [id, member[i]]));
}

/**
 * Clusters for the canvas. Clusters with fewer than three members are dissolved: each of their nodes joins
 * the cluster it shares the most documents with, or else "Loose ends". Names come from non-person entities.
 */
export function clusterGraph(nodes: ClusterNode[], links: LinkLike[]): Clustering {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const raw = louvain(nodes.map(n => n.id), links);
  const groups = new Map<number, string[]>();
  for (const [id, c] of raw) (groups.get(c) ?? groups.set(c, []).get(c)!).push(id);
  const kept = [...groups.values()].filter(g => g.length >= MIN_CLUSTER).sort((a, b) => b.length - a.length);
  const of = new Map<string, number>();
  kept.forEach((g, i) => g.forEach(id => of.set(id, i)));

  // Documents -> cluster counts, to attach the leftovers.
  const docCounts = new Map<string, Map<number, number>>();
  for (const [id, c] of of) for (const d of byId.get(id)?.doc_ids ?? []) {
    const m = docCounts.get(d) ?? docCounts.set(d, new Map()).get(d)!;
    m.set(c, (m.get(c) ?? 0) + 1);
  }
  for (const n of nodes) {
    if (of.has(n.id)) continue;
    const score = new Map<number, number>();
    for (const d of n.doc_ids ?? []) for (const [c, k] of docCounts.get(d) ?? []) score.set(c, (score.get(c) ?? 0) + k);
    let best = LOOSE_ENDS, bestScore = 0;
    for (const [c, s] of score) if (s > bestScore || (s === bestScore && c < best)) { best = c; bestScore = s; }
    of.set(n.id, best);
  }

  const isPerson = (n: ClusterNode) => n.type.toLowerCase() === "person";
  const isDoc = (n: ClusterNode) => n.type.toLowerCase() === "document";
  const build = (id: number, members: string[]): Cluster => {
    const ms = members.map(m => byId.get(m)!).sort((a, b) => b.degree - a.degree || a.name.localeCompare(b.name));
    const things = ms.filter(m => !isPerson(m) && !isDoc(m));
    const people = ms.filter(isPerson).map(m => m.name);
    const top = things.slice(0, 8).map(m => m.name);
    const name = id === LOOSE_ENDS ? "Loose ends" : (top.length ? top.slice(0, 3) : people.slice(0, 3)).join(" · ") || "Unnamed";
    return { id, name, members: ms.map(m => m.id), people, top };
  };
  const byCluster = new Map<number, string[]>();
  for (const [id, c] of of) (byCluster.get(c) ?? byCluster.set(c, []).get(c)!).push(id);
  const clusters = kept.map((_, i) => build(i, byCluster.get(i) ?? []));
  const loose = byCluster.get(LOOSE_ENDS) ?? [];
  if (loose.length) clusters.push(build(LOOSE_ENDS, loose));

  // Pack the cluster circles, sized by member count, around the origin.
  const packed = pack<{ c?: Cluster; children?: { c: Cluster }[] }>()
    .radius(d => 14 * Math.sqrt(d.data.c?.members.length ?? 1))
    .padding(40)(hierarchy<{ c?: Cluster; children?: { c: Cluster }[] }>({ children: clusters.map(c => ({ c })) }).sum(() => 1));
  const centers = new Map<number, Point>();
  for (const leaf of packed.leaves()) if (leaf.data.c) centers.set(leaf.data.c.id, { x: leaf.x - packed.x, y: leaf.y - packed.y });
  return { clusters, of, centers };
}

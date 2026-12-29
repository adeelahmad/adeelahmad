// The site's graph, read from the page (the site build writes it into <script id="graph-data">).
// This replaces the knowledge-graph app's server: nothing here makes a network request.
import type { GraphNode, GraphEdge } from "./types";

export interface SiteNode { id: string; type: string; label: string; href?: string; sub?: string; text?: string; n?: number; stars?: number; reads?: number; area?: string; years?: [number, number][]; links?: { title: string; url: string; month: string }[] }
export interface SiteGraph { asOf: string; nodes: SiteNode[]; edges: [number, number][]; tour: { when: string; title: string; text: string; node: string }[] }

export const TYPE_NAMES: Record<string, string> = { me: "Start", hub: "Section", theme: "Theme", reading: "Reading topic", skill: "Skill", project: "Project", post: "Writing", talk: "Talk or report", entry: "Timeline entry" };
// How two kinds of item are joined, read from the first to the second.
const RELATION: Record<string, string> = {
  "me>theme": "is interested in", "me>hub": "has", "hub>project": "includes", "hub>post": "includes", "hub>talk": "includes",
  "theme>reading": "has reading on", "skill>theme": "belongs to", "skill>reading": "has reading on", "entry>skill": "used",
  "project>skill": "uses", "project>entry": "described in", "post>theme": "is about", "post>skill": "is about", "post>entry": "writes about", "talk>entry": "came from",
};
const ORDER = ["me", "hub", "theme", "reading", "project", "post", "talk", "entry", "skill"];

export function readGraph(): SiteGraph {
  const el = document.getElementById("graph-data");
  return el ? JSON.parse(el.textContent || "{}") : { asOf: "", nodes: [], edges: [], tour: [] };
}

export function toAppGraph(g: SiteGraph): { nodes: GraphNode[]; edges: GraphEdge[]; byId: Map<string, SiteNode> } {
  const nodes: GraphNode[] = g.nodes.map(n => ({ id: n.id, namespace_id: "site", name: n.label, type: TYPE_NAMES[n.type] ?? n.type, description: n.text || n.sub || "" }));
  const edges: GraphEdge[] = g.edges.map(([a, b], i) => {
    let [s, t] = [g.nodes[a], g.nodes[b]];
    // Point each link the way it reads: from the start outwards, and from what I did to what it used.
    if (!RELATION[s.type + ">" + t.type] && (RELATION[t.type + ">" + s.type] || ORDER.indexOf(t.type) < ORDER.indexOf(s.type))) [s, t] = [t, s];
    return { id: "e" + i, namespace_id: "site", source_node_id: s.id, target_node_id: t.id, relationship_type: RELATION[s.type + ">" + t.type] ?? "linked to" };
  });
  return { nodes, edges, byId: new Map(g.nodes.map(n => [n.id, n])) };
}

let cached: { edges: Map<string, GraphEdge>; byId: Map<string, SiteNode> } | null = null;
export function setEvidenceSource(edges: GraphEdge[], byId: Map<string, SiteNode>) { cached = { edges: new Map(edges.map(e => [e.id, e])), byId }; }

// Stands in for the app's /edges/:id/evidence route: the "evidence" for a link is the text of the item
// that explains it (the timeline entry, project, post or talk), or a plain sentence when neither has text.
export function evidenceFetch(id: string): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
  const e = cached?.edges.get(id);
  let row: { quote: string; document_title: string } | null = null;
  if (e && cached) {
    const s = cached.byId.get(e.source_node_id), t = cached.byId.get(e.target_node_id);
    const withText = [s, t].find(n => n && n.text && n.type !== "me" && n.type !== "hub");
    if (withText) row = { quote: withText.text!, document_title: withText.label + (withText.sub ? " · " + withText.sub : "") };
  }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ success: true, data: row ? [row] : [] }) });
}

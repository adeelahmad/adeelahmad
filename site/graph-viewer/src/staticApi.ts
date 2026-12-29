// A stand-in for the knowledge-graph app's server, so its components run unchanged on a static page.
// It answers the app's /api routes from the graph the site build writes into the page (<script id="graph-data">),
// in the shapes the server returns. Nothing leaves the browser: choices such as hidden names, duplicate decisions
// and chats are kept in this browser's localStorage. There is no model: "Ask" and chat answer by keyword search
// over the site's own public text and show the sentences they found.
import type { GraphNode, GraphEdge, Document } from "./types";
import type { DocMetadata } from "./components/SourceMeta";

export interface SiteNode { id: string; type: string; label: string; href?: string; sub?: string; text?: string; n?: number; stars?: number; reads?: number; area?: string; when?: string; years?: [number, number][]; links?: { title: string; url: string; month: string }[] }
export interface SiteGraph { asOf: string; nodes: SiteNode[]; edges: [number, number][]; tour: { when: string; title: string; text: string; node: string }[] }

export const NS = "site";
export const NS_NAME = "adeelahmad.net";
const ORIGIN = "https://adeelahmad.net/";
export const TYPE_NAMES: Record<string, string> = { me: "Person", hub: "Section", theme: "Theme", reading: "Reading topic", skill: "Skill", project: "Project", post: "Document", talk: "Document", entry: "Document" };
export const ENTITY_TYPES = ["Theme", "Skill", "Reading topic", "Project", "Person"];
const DOC_TYPES = new Set(["entry", "post", "talk"]);
const DOC_KIND: Record<string, string> = { entry: "timeline_entry", post: "blog_post", talk: "talk_or_report" };
const RELATION: Record<string, string> = {
  "me>theme": "IS_INTERESTED_IN", "me>hub": "HAS", "hub>project": "INCLUDES", "hub>post": "INCLUDES", "hub>talk": "INCLUDES",
  "theme>reading": "HAS_READING_ON", "skill>theme": "BELONGS_TO", "skill>reading": "HAS_READING_ON", "project>skill": "USES",
  "post>entry": "WRITES_ABOUT", "talk>entry": "CAME_FROM",
};
const TYPE_WORDS = ["entity", "concept", "person", "organization", "location", "product", "tool", "product/tool", "project", "event", "document", "node", "people"];
const CALENDAR = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const LINEAGE = ["Document", "Source Type", "Connector Instance"];

export interface Store {
  site: SiteGraph; byId: Map<string, SiteNode>;
  nodes: (GraphNode & { doc_count: number; doc_ids: string[] })[]; edges: GraphEdge[]; documents: Document[];
  nodeById: Map<string, GraphNode & { doc_count: number; doc_ids: string[] }>; docById: Map<string, Document>; text: Map<string, string>;
  ownerNames: string[]; sectionNames: string[]; edgeById: Map<string, GraphEdge>; adj: Map<string, GraphEdge[]>;
}

const dateOf = (when?: string) => { const m = /^(\d{4})(-\d{2})?(-\d{2})?$/.exec(when ?? ""); return m ? m[1] + (m[2] ?? "-01") + (m[3] ?? "-01") : null; };
const urlOf = (n: SiteNode) => (!n.href ? ORIGIN : /^https:\/\//.test(n.href) ? n.href : n.href.startsWith("#") ? ORIGIN + n.href : ORIGIN + n.href.replace(/^\//, ""));

export function readSite(): SiteGraph {
  const el = document.getElementById("graph-data");
  return el ? JSON.parse(el.textContent || "{}") : { asOf: "", nodes: [], edges: [], tour: [] };
}

export function buildStore(site: SiteGraph): Store {
  site = JSON.parse(JSON.stringify(site));
  const byId = new Map(site.nodes.map(n => [n.id, n]));
  const text = new Map<string, string>();
  const documents: Document[] = [];
  for (const n of site.nodes) {
    if (!DOC_TYPES.has(n.type)) continue;
    const body = [n.label, n.sub, n.text].filter(Boolean).join("\n\n");
    text.set(n.id, body);
    const md: DocMetadata = {
      kind: DOC_KIND[n.type], display_title: n.label, source_date: dateOf(n.when), source_date_kind: "published", source_url: urlOf(n),
      words: body.split(/\s+/).filter(Boolean).length, chars: body.length, language: "en", converter: "site build",
    };
    documents.push({ id: n.id, namespace_id: NS, title: n.label, source_type: "url", source_url: urlOf(n), content_summary: n.text || n.sub || "", created_at: md.source_date ?? undefined, metadata: md });
  }
  const docById = new Map(documents.map(d => [d.id, d]));
  const edges: GraphEdge[] = [];
  site.edges.forEach(([a, b], i) => {
    let s = site.nodes[a], t = site.nodes[b];
    const sd = DOC_TYPES.has(s.type), td = DOC_TYPES.has(t.type);
    let rel: string;
    if (sd !== td) {
      // A document mentions an entity: the app's MENTIONS link, from the document.
      if (td) [s, t] = [t, s];
      rel = "MENTIONS";
    } else {
      if (!RELATION[s.type + ">" + t.type] && RELATION[t.type + ">" + s.type]) [s, t] = [t, s];
      rel = RELATION[s.type + ">" + t.type] ?? "RELATED_TO";
    }
    const docId = DOC_TYPES.has(s.type) ? s.id : undefined;
    edges.push({ id: "e" + i, namespace_id: NS, source_node_id: s.id, target_node_id: t.id, relationship_type: rel, source_document_id: docId, weight: 1, description: describe(s, t, rel) });
  });
  // Skills used together in two or more timeline entries are linked to each other, as the app's extraction would
  // link two entities named in the same documents.
  const skillsOf = new Map<string, string[]>();
  for (const e of edges) if (e.relationship_type === "MENTIONS" && byId.get(e.target_node_id)?.type === "skill" && byId.get(e.source_node_id)?.type === "entry")
    (skillsOf.get(e.source_node_id) ?? skillsOf.set(e.source_node_id, []).get(e.source_node_id)!).push(e.target_node_id);
  const together = new Map<string, string[]>();
  for (const [doc, ss] of skillsOf) for (let i = 0; i < ss.length; i++) for (let k = i + 1; k < ss.length; k++) {
    const key = [ss[i], ss[k]].sort().join("|");
    (together.get(key) ?? together.set(key, []).get(key)!).push(doc);
  }
  for (const [key, docs] of together) if (docs.length >= 2) {
    const [a, b] = key.split("|");
    edges.push({ id: "w" + edges.length, namespace_id: NS, source_node_id: a, target_node_id: b, relationship_type: "USED_WITH", weight: docs.length, description: `${byId.get(a)!.label} and ${byId.get(b)!.label} were used together in ${docs.length} timeline entries.` });
  }
  // Documents behind each entity: the ones that mention it, and for themes and reading topics the ones that
  // mention their skills, since the site files skills under them.
  const direct = new Map<string, Set<string>>();
  for (const e of edges) if (e.relationship_type === "MENTIONS") (direct.get(e.target_node_id) ?? direct.set(e.target_node_id, new Set()).get(e.target_node_id)!).add(e.source_node_id);
  const docsOf = (id: string) => {
    const n = byId.get(id)!, s = new Set(direct.get(id) ?? []);
    if (n.type === "theme" || n.type === "reading") for (const e of edges) {
      const other = e.target_node_id === id ? e.source_node_id : e.source_node_id === id ? e.target_node_id : null;
      if (other && byId.get(other)?.type === "skill") for (const d of direct.get(other) ?? []) s.add(d);
    }
    if (n.type === "project") for (const e of edges) if (e.target_node_id === id && e.relationship_type === "MENTIONS") s.add(e.source_node_id);
    return [...s].sort();
  };
  const nodes = site.nodes.map(n => {
    const doc = DOC_TYPES.has(n.type);
    const ids = doc ? [n.id] : docsOf(n.id);
    return {
      id: n.id, namespace_id: NS, name: n.label, type: TYPE_NAMES[n.type] ?? n.type, description: n.text || n.sub || (n.type === "theme" ? `${(n.stars ?? 0).toLocaleString("en-AU")} starred repositories and ${(n.reads ?? 0).toLocaleString("en-AU")} saved links on this theme.` : n.type === "reading" ? `${n.n ?? 0} saved links in the garden.` : ""),
      source_document_id: doc ? n.id : undefined, created_at: dateOf(n.when) ?? undefined,
      properties: { href: urlOf(n), when: n.when || "undated", ...(n.sub ? { detail: n.sub } : {}), ...(n.stars ? { stars: n.stars } : {}), ...(n.reads ? { saved_links: n.reads } : {}), ...(n.n && n.type === "reading" ? { saved_links: n.n } : {}), ...(n.area ? { area: n.area } : {}), ...(n.years ? { stars_by_year: Object.fromEntries(n.years) } : {}), ...(n.links ? { newest_links: n.links } : {}) },
      doc_count: doc ? 0 : ids.length, doc_ids: doc ? [] : ids,
    };
  });
  const adj = new Map<string, GraphEdge[]>();
  for (const e of edges) for (const id of [e.source_node_id, e.target_node_id]) (adj.get(id) ?? adj.set(id, []).get(id)!).push(e);
  return {
    site, byId, nodes, edges, documents, text, nodeById: new Map(nodes.map(n => [n.id, n])), docById, adj, edgeById: new Map(edges.map(e => [e.id, e])),
    ownerNames: site.nodes.filter(n => n.type === "me").map(n => n.label), sectionNames: site.nodes.filter(n => n.type === "hub").map(n => n.label.toLowerCase()),
  };
}

function describe(s: SiteNode, t: SiteNode, rel: string) {
  if (rel === "MENTIONS") return `“${s.label}” mentions ${t.label}.`;
  return `${s.label} ${rel.toLowerCase().replace(/_/g, " ")} ${t.label}.`;
}

// ---- small helpers --------------------------------------------------------------------------------------
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fail = (error: string, status = 400) => ok({ success: false, error }, status);
const KEY = "kg_site_";
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) as T : d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* private mode */ } };
const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");
const words = (s: string) => s.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}+#.]+/u).map(w => w.replace(/^\.+|\.+$/g, "")).filter(w => w.length > 1);
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every place a name occurs in a text, case ignored, whole words only. */
export function findHits(text: string, names: string[]): { start: number; end: number }[] {
  const hits: { start: number; end: number }[] = [];
  for (const name of names) {
    if (!name.trim()) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${escRe(name.trim())}(?![\\p{L}\\p{N}])`, "giu");
    for (const m of text.matchAll(re)) hits.push({ start: m.index!, end: m.index! + m[0].length });
  }
  hits.sort((a, b) => a.start - b.start);
  return hits.filter((h, i) => i === 0 || h.start >= hits[i - 1].end);
}

/** Sentences of a text, with their offsets. */
function sentences(text: string): { start: number; end: number; s: string }[] {
  const out: { start: number; end: number; s: string }[] = [];
  const re = /[^.!?\n]+(?:[.!?]+|$)/g;
  for (const m of text.matchAll(re)) {
    const raw = m[0], lead = raw.length - raw.trimStart().length, s = raw.trim();
    if (s.length > 2) out.push({ start: m.index! + lead, end: m.index! + lead + s.length, s });
  }
  return out;
}

/** The sentence of a document that best shows a name, or its first sentence. */
function quoteFor(st: Store, docId: string, names: string[]) {
  const text = st.text.get(docId) ?? "";
  const ss = sentences(text);
  const body = ss.slice(1); // the first "sentence" is the title
  const hit = findHits(text, names)[0];
  const sent = (hit && ss.find(s => s.start <= hit.start && s.end >= hit.end && s !== ss[0])) || body[0] || ss[0];
  return sent ? { quote: sent.s, quote_start: sent.start, quote_end: sent.end } : { quote: text, quote_start: 0, quote_end: text.length };
}

function evidenceRow(st: Store, docId: string, names: string[], target: string) {
  const d = st.docById.get(docId)!;
  const q = quoteFor(st, docId, names);
  return { id: `ev:${target}:${docId}`, document_id: docId, document_title: d.title, source_type: d.source_type, source_url: d.source_url, document_metadata: d.metadata,
    ...q, chunk_start: 0, chunk_end: (st.text.get(docId) ?? "").length, page_number: null, classification: "site text", model: null, created_at: d.created_at ?? null };
}

function nodeEvidence(st: Store, id: string) {
  const n = st.nodeById.get(id);
  if (!n) return [];
  if (n.type === "Document") return [evidenceRow(st, id, [], id)];
  return n.doc_ids.slice(0, 40).map(d => evidenceRow(st, d, [n.name], id));
}

function edgeEvidence(st: Store, id: string) {
  const e = st.edgeById.get(id);
  if (!e) return [];
  const s = st.nodeById.get(e.source_node_id)!, t = st.nodeById.get(e.target_node_id)!;
  if (e.source_document_id) return [evidenceRow(st, e.source_document_id, [t.name], id)];
  // Two entities: the documents that mention both, quoted where the second one is named.
  const both = s.doc_ids.filter(d => t.doc_ids.includes(d) && findHits(st.text.get(d) ?? "", [s.name, t.name]).length);
  return both.slice(0, 5).map(d => evidenceRow(st, d, [t.name, s.name], id));
}

// ---- the graph route with its view rules -----------------------------------------------------------------
function graphView(st: Store, q: URLSearchParams) {
  const flag = (k: string, d: boolean) => (q.has(k) ? !/^(0|false|off|no)$/i.test(q.get(k)!) : d);
  const view = {
    min_docs: q.has("min_docs") ? Number(q.get("min_docs")) : 2, include_documents: flag("include_documents", true), hide_owner: flag("hide_owner", false),
    hide_listed: flag("hide_listed", true), hide_calendar: flag("hide_calendar", true), hide_type_words: flag("hide_type_words", true), hide_short: flag("hide_short", true),
  };
  const listed = new Set(load<string[]>("hidden_names", []).map(x => x.trim().toLowerCase()));
  const owners = new Set(st.ownerNames.map(norm));
  const typeWords = new Set([...TYPE_WORDS, ...ENTITY_TYPES.map(t => t.toLowerCase())]);
  const hidden = { owner: 0, listed: 0, type_words: 0, calendar: 0, short: 0, min_docs: 0, documents: 0 };
  const shown = new Set<string>();
  let entities = 0, docs = 0;
  for (const n of st.nodes) {
    const isDoc = n.type === "Document";
    isDoc ? docs++ : entities++;
    const name = n.name.trim().toLowerCase();
    // Adeel, the site sections, the themes and the projects are the frame of the graph: always shown.
    const anchor = n.type === "Person" || n.type === "Section" || n.type === "Theme" || n.type === "Project";
    const by = anchor ? null : isDoc ? (view.include_documents ? null : "documents")
      : view.hide_owner && owners.has(norm(n.name)) ? "owner"
      : view.hide_listed && listed.has(name) ? "listed"
      : view.hide_type_words && typeWords.has(name) ? "type_words"
      : view.hide_calendar && CALENDAR.includes(name) ? "calendar"
      : view.hide_short && name.length <= 2 ? "short"
      : n.doc_count < view.min_docs ? "min_docs" : null;
    if (by) hidden[by as keyof typeof hidden]++;
    else shown.add(n.id);
  }
  return {
    nodes: st.nodes.filter(n => shown.has(n.id)), edges: st.edges.filter(e => shown.has(e.source_node_id) && shown.has(e.target_node_id)),
    documents: st.documents, totals: { entities, documents: docs, edges: st.edges.length }, hidden, view,
  };
}

// ---- possible duplicates, worked out in the browser -------------------------------------------------------
interface Pair { a_id: string; a_name: string; a_type: string; b_id: string; b_name: string; b_type: string; rules: string[]; tier: "A" | "B" | "C"; similarity: number | null; contained: boolean; type_match: string; shared_neighbours: number; shared_docs: number; possible_matches: number | null; group_id: string | null; people: boolean }

function bigrams(s: string) { const out = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); out.set(g, (out.get(g) ?? 0) + 1); } return out; }
function dice(a: string, b: string) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const A = bigrams(a), B = bigrams(b); let both = 0;
  for (const [g, n] of A) both += Math.min(n, B.get(g) ?? 0);
  return (2 * both) / (a.length - 1 + b.length - 1);
}
const initials = (s: string) => s.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 || /^[A-Z]/.test(w)).map(w => w[0]).join("").toLowerCase();

function computeDuplicates(st: Store): Pair[] {
  const ents = st.nodes.filter(n => !LINEAGE.includes(n.type) && n.type !== "Section");
  const neighbours = new Map(ents.map(n => [n.id, new Set((st.adj.get(n.id) ?? []).map(e => (e.source_node_id === n.id ? e.target_node_id : e.source_node_id)))]));
  const keys = ents.map(n => ({ n, k: norm(n.name), w: words(n.name), i: initials(n.name) }));
  const pairs: Pair[] = [];
  for (let x = 0; x < keys.length; x++) for (let y = x + 1; y < keys.length; y++) {
    const A = keys[x], B = keys[y];
    if (!A.k || !B.k) continue;
    const rules: string[] = [];
    const sim = dice(A.k, B.k);
    if (A.k === B.k) rules.push(A.n.name.toLowerCase() === B.n.name.toLowerCase() ? "B8" : "B1");
    if (A.w[0] && A.w[0] === B.w[0] && A.w[0].length > 3 && (A.w.length > 1 || B.w.length > 1)) rules.push("B2");
    if (A.w.length && B.w.length && A.w[A.w.length - 1] === B.w[B.w.length - 1] && A.w[A.w.length - 1].length > 5 && A.w.length + B.w.length > 2) rules.push("B3");
    if ((A.k.length <= 5 && A.k === B.i && B.i.length > 1) || (B.k.length <= 5 && B.k === A.i && A.i.length > 1)) rules.push("B4");
    if (A.k.slice(0, 4) === B.k.slice(0, 4) && sim >= 0.8) rules.push("B5");
    else if (A.k.slice(0, 3) === B.k.slice(0, 3) && sim >= 0.85) rules.push("B6");
    if (A.k.length > 5 && A.k.slice(-4) === B.k.slice(-4) && sim >= 0.8) rules.push("B7");
    const contained = A.k !== B.k && (A.k.includes(B.k) || B.k.includes(A.k)) && Math.min(A.k.length, B.k.length) >= 3;
    if (!rules.length && !contained && sim < 0.88) continue;
    const na = neighbours.get(A.n.id)!, nb = neighbours.get(B.n.id)!;
    const sharedN = [...na].filter(v => nb.has(v)).length;
    const sharedD = A.n.doc_ids.filter(d => B.n.doc_ids.includes(d)).length;
    const shares = sharedN + sharedD > 0;
    const tier: Pair["tier"] = rules.includes("B1") || rules.includes("B8") ? "A"
      : shares && (rules.includes("B4") || sim >= 0.9 || (contained && (rules.includes("B2") || rules.includes("B3")))) ? "B"
      : sim >= 0.93 || rules.includes("B4") || (contained && shares) || rules.length > 1 ? "C" : null as never;
    if (!tier) continue;
    pairs.push({ a_id: A.n.id, a_name: A.n.name, a_type: A.n.type, b_id: B.n.id, b_name: B.n.name, b_type: B.n.type, rules, tier, similarity: Math.round(sim * 100) / 100,
      contained, type_match: A.n.type === B.n.type ? "same" : "differ", shared_neighbours: sharedN, shared_docs: sharedD, possible_matches: null, group_id: null, people: A.n.type === "Person" || B.n.type === "Person" });
  }
  // A short name inside several longer ones becomes one group in tier C.
  const shortCount = new Map<string, Pair[]>();
  for (const p of pairs) if (p.tier === "C" && p.contained) {
    const short = p.a_name.length <= p.b_name.length ? p.a_id : p.b_id;
    (shortCount.get(short) ?? shortCount.set(short, []).get(short)!).push(p);
  }
  for (const [short, ps] of shortCount) if (ps.length > 1) for (const p of ps) { p.group_id = short; p.possible_matches = ps.length; }
  const order = { A: 0, B: 1, C: 2 };
  return pairs.sort((a, b) => order[a.tier] - order[b.tier] || (b.similarity ?? 0) - (a.similarity ?? 0));
}

// ---- keyword search for Ask and chat ------------------------------------------------------------------------
interface Unit { doc: string; start: number; end: number; s: string; terms: string[] }
let unitsCache: Unit[] | null = null;
function units(st: Store) {
  if (unitsCache) return unitsCache;
  unitsCache = [];
  for (const [doc, text] of st.text) for (const s of sentences(text)) unitsCache.push({ doc, start: s.start, end: s.end, s: s.s, terms: words(s.s) });
  return unitsCache;
}
const STOP = new Set("the a an and or of to in on for with what which who how why when where is are was were do does did i my me you your it its this that these those about from by at as be been has have had any all there their they them than then so if into over more most".split(" "));
function bm25(st: Store, question: string, k = 8) {
  const us = units(st), N = us.length, avg = us.reduce((s, u) => s + u.terms.length, 0) / Math.max(1, N);
  const qs = [...new Set(words(question).filter(w => !STOP.has(w)))];
  const df = new Map(qs.map(t => [t, us.filter(u => u.terms.some(w => w === t || (t.length > 4 && w.startsWith(t)))).length]));
  return us.map(u => {
    let score = 0;
    for (const t of qs) {
      const f = u.terms.filter(w => w === t || (t.length > 4 && w.startsWith(t))).length;
      if (!f) continue;
      const idf = Math.log(1 + (N - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
      score += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * u.terms.length / avg));
    }
    return { u, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}
function entitiesIn(st: Store, text: string) {
  const t = " " + text.toLowerCase() + " ";
  return st.nodes.filter(n => n.type !== "Document" && n.name.length > 2 && new RegExp(`(?<![\\p{L}\\p{N}])${escRe(n.name.toLowerCase())}(?![\\p{L}\\p{N}])`, "u").test(t))
    .sort((a, b) => b.name.length - a.name.length);
}
function themeOf(st: Store, id: string): string | null {
  const n = st.byId.get(id);
  if (!n) return null;
  if (n.type === "theme") return id;
  const counts = new Map<string, number>();
  for (const e of st.adj.get(id) ?? []) {
    const o = e.source_node_id === id ? e.target_node_id : e.source_node_id;
    if (st.byId.get(o)?.type === "theme") counts.set(o, (counts.get(o) ?? 0) + 3);
    else if (st.byId.get(o)?.type === "skill" && n.type !== "skill") for (const e2 of st.adj.get(o) ?? []) {
      const o2 = e2.source_node_id === o ? e2.target_node_id : e2.source_node_id;
      if (st.byId.get(o2)?.type === "theme") counts.set(o2, (counts.get(o2) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
function linksOf(st: Store, id: string) {
  return (st.adj.get(id) ?? []).map(e => ({ e, other: st.nodeById.get(e.source_node_id === id ? e.target_node_id : e.source_node_id)!, out: e.source_node_id === id }));
}

function ask(st: Store, question: string, mode: string, followups: number) {
  const t0 = performance.now();
  const ents = entitiesIn(st, question).slice(0, 6);
  const isOverview = /\b(overall|overview|themes?|main|summar|everything|broad|areas?)\b/i.test(question);
  const used = mode === "auto" ? (isOverview ? "global" : ents.length ? "local" : "passages") : mode;
  const hits = bm25(st, question + " " + ents.map(e => e.name).join(" "), 8);
  const cites: { source: string; namespace_id: string; document_id: string; title: string; quote: string; start: number; end: number; text_unit_id: string | null; origin: string; metadata?: DocMetadata | null }[] = [];
  const cite = (doc: string, start: number, end: number, quote: string) => {
    const have = cites.find(c => c.document_id === doc && c.start === start);
    if (have) return have.source;
    const d = st.docById.get(doc)!;
    const c = { source: "S" + (cites.length + 1), namespace_id: NS, document_id: doc, title: d.title, quote, start, end, text_unit_id: `${doc}:${start}`, origin: "evidence", metadata: d.metadata };
    cites.push(c);
    return c.source;
  };
  const lines: string[] = [];
  const communities: { id: string; title?: string; level?: number }[] = [];
  if (used === "global" || used === "drift") {
    const themes = st.site.nodes.filter(n => n.type === "theme").map(n => ({ n, size: linksOf(st, n.id).length })).sort((a, b) => b.size - a.size);
    const pick = ents.filter(e => e.type === "Theme").map(e => themes.find(t => t.n.id === e.id)!).filter(Boolean);
    const list = (pick.length ? pick : themes.slice(0, 6));
    lines.push(pick.length ? "What the site files under that theme:" : "The site groups everything under these themes, largest first:");
    for (const { n } of list) {
      communities.push({ id: n.id, title: n.label, level: 0 });
      const ls = linksOf(st, n.id);
      const skills = ls.filter(l => l.other.type === "Skill").map(l => l.other).sort((a, b) => b.doc_count - a.doc_count).slice(0, 5).map(s => s.name);
      const reads = ls.filter(l => l.other.type === "Reading topic").length;
      lines.push(`- **${n.label}**: ${skills.length ? "skills such as " + skills.join(", ") : "no skills filed here yet"}; ${reads} reading topics; ${(n.stars ?? 0).toLocaleString("en-AU")} starred repositories.`);
    }
  }
  if (used === "local" || used === "drift") {
    for (const e of ents.slice(0, 3)) {
      const ls = linksOf(st, e.id).filter(l => l.other.type !== "Document");
      const byType = new Map<string, string[]>();
      for (const l of ls) (byType.get(l.other.type) ?? byType.set(l.other.type, []).get(l.other.type)!).push(l.other.name);
      const parts = [...byType.entries()].map(([t, ns]) => `${t.toLowerCase()}${ns.length > 1 ? "s" : ""} ${ns.slice(0, 6).join(", ")}${ns.length > 6 ? ` and ${ns.length - 6} more` : ""}`);
      lines.push(`**${e.name}** (${e.type}) appears in ${e.doc_count} source${e.doc_count === 1 ? "" : "s"}${parts.length ? ` and links to ${parts.join("; ")}` : ""}.`);
      for (const d of e.doc_ids.slice(0, 2)) { const q = quoteFor(st, d, [e.name]); lines.push(`> ${q.quote} [${cite(d, q.quote_start, q.quote_end, q.quote)}]`); }
    }
  }
  if (used === "passages" || used === "local" || used === "drift" || (used === "global" && !lines.length)) {
    const fresh = hits.filter(h => h.u.s.length >= 40 && !cites.some(c => c.document_id === h.u.doc && c.start === h.u.start)).slice(0, used === "passages" ? 5 : 3);
    if (fresh.length) {
      lines.push(used === "passages" ? "The closest passages on the site:" : "Other passages that match:");
      for (const h of fresh) lines.push(`- ${h.u.s} [${cite(h.u.doc, h.u.start, h.u.end, h.u.s)}]`);
    }
  }
  if (!lines.length) lines.push("Nothing on the site matches those words. Try a skill, a project or a theme by name.");
  const found = [...new Map([...ents, ...hits.flatMap(h => entitiesIn(st, h.u.s))].map(e => [e.id, e])).values()];
  const fq = found.filter(e => e.type !== "Person").slice(0, 3).flatMap(e => e.type === "Theme" ? [`What skills belong to ${e.name}?`] : e.type === "Skill" ? [`Where was ${e.name} used?`] : e.type === "Project" ? [`What does ${e.name} use?`] : [`What is ${e.name} about?`]);
  const drift = used === "drift" ? { primer: lines[0], followups: fq.slice(0, followups).map(q => ({ question: q, answer: bm25(st, q, 1)[0]?.u.s ?? "No passage found.", citations: 1 })) } : undefined;
  return {
    answer: lines.join("\n\n"), mode: used, requested_mode: mode, citations: cites, unverified_citations: 0,
    entities: found.slice(0, 12).map((e, i) => ({ id: e.id, name: e.name, type: e.type, score: 1 - i / 20 })),
    communities_used: communities.length ? communities : [...new Set(found.map(e => themeOf(st, e.id)).filter(Boolean) as string[])].slice(0, 4).map(id => ({ id, title: st.byId.get(id)!.label, level: 0 })),
    followup_questions: fq.slice(0, 3), timings: { total_ms: Math.max(1, Math.round(performance.now() - t0)), model_calls: { chat: 0, embed: 0 } }, drift,
  };
}

function chatAnswer(st: Store, message: string, selected?: string) {
  const sel = selected ? st.nodeById.get(selected) : undefined;
  const r = ask(st, sel && !entitiesIn(st, message).length ? `${message} ${sel.name}` : message, "auto", 0);
  const body = r.answer.replace(/ \[S\d+\]/g, "");
  const srcs = [...new Set(r.citations.map(c => c.title))].slice(0, 4);
  return body + (srcs.length ? `\n\nFrom: ${srcs.join("; ")}.` : "") + "\n\nThere is no model behind this page: answers are sentences found by keyword search in the site's own text.";
}

// ---- SQL over the graph, in the browser (sql.js, loaded only when the console is used) ----------------------
let sqlDb: Promise<{ exec: (sql: string) => { columns: string[]; values: unknown[][] }[] }> | null = null;
function sqlFor(st: Store) {
  if (sqlDb) return sqlDb;
  sqlDb = (async () => {
    const init = (await import("sql.js")).default;
    const SQL = await init({ locateFile: () => new URL("sql-wasm.wasm", document.baseURI).href });
    const db = new SQL.Database();
    db.run(`CREATE TABLE namespaces (id TEXT, name TEXT, description TEXT, entity_types TEXT);
      CREATE TABLE nodes (id TEXT PRIMARY KEY, namespace_id TEXT, name TEXT, type TEXT, description TEXT, properties TEXT, source_document_id TEXT, created_at TEXT, doc_count INTEGER);
      CREATE TABLE edges (id TEXT PRIMARY KEY, namespace_id TEXT, source_node_id TEXT, target_node_id TEXT, relationship_type TEXT, description TEXT, source_document_id TEXT, weight REAL);
      CREATE TABLE documents (id TEXT PRIMARY KEY, namespace_id TEXT, title TEXT, source_type TEXT, source_url TEXT, content_summary TEXT, created_at TEXT, metadata TEXT);`);
    db.run("INSERT INTO namespaces VALUES (?,?,?,?)", [NS, NS_NAME, "Public graph of adeelahmad.net", JSON.stringify(ENTITY_TYPES)]);
    const n = db.prepare("INSERT INTO nodes VALUES (?,?,?,?,?,?,?,?,?)");
    for (const x of st.nodes) n.run([x.id, NS, x.name, x.type, x.description ?? "", JSON.stringify(x.properties ?? {}), x.source_document_id ?? null, x.created_at ?? null, x.doc_count]);
    n.free();
    const e = db.prepare("INSERT INTO edges VALUES (?,?,?,?,?,?,?,?)");
    for (const x of st.edges) e.run([x.id, NS, x.source_node_id, x.target_node_id, x.relationship_type, x.description ?? "", x.source_document_id ?? null, x.weight ?? 1]);
    e.free();
    const d = db.prepare("INSERT INTO documents VALUES (?,?,?,?,?,?,?,?)");
    for (const x of st.documents) d.run([x.id, NS, x.title, x.source_type, x.source_url ?? "", x.content_summary ?? "", x.created_at ?? null, JSON.stringify(x.metadata ?? {})]);
    d.free();
    return db as unknown as { exec: (sql: string) => { columns: string[]; values: unknown[][] }[] };
  })();
  return sqlDb;
}
const READ_ONLY = /^\s*(with\b[\s\S]*?\)\s*)?(select|values|explain|pragma\s+table_info)\b/i;

// ---- a store-only zip, for the selection export ---------------------------------------------------------------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function zip(files: { name: string; data: string }[]) {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.data);
    let crc = 0xffffffff; for (const b of data) crc = CRC[(crc ^ b) & 0xff] ^ (crc >>> 8); crc = (crc ^ 0xffffffff) >>> 0;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

// ---- the router -----------------------------------------------------------------------------------------
// Rename and merge change only this browser's copy, kept in localStorage; "Reset my edits" clears them.
export interface Edits { renames: Record<string, string>; merges: { keep: string; drop: string[] }[]; descriptions?: Record<string, string>; deleted?: string[] }
export const loadEdits = () => load<Edits>("edits", { renames: {}, merges: [] });
export const resetEdits = () => save("edits", { renames: {}, merges: [] });
export const hasEdits = () => { const e = loadEdits(); return Object.keys(e.renames).length + e.merges.length + Object.keys(e.descriptions ?? {}).length + (e.deleted ?? []).length > 0; };
export function applyEdits(st: Store, ed: Edits = loadEdits()): Store {
  const aliases = new Map<string, string[]>();
  for (const [id, name] of Object.entries(ed.renames)) {
    const n = st.nodeById.get(id);
    if (n && name.trim()) { (aliases.get(id) ?? aliases.set(id, []).get(id)!).push(n.name); n.name = name.trim(); }
  }
  for (const { keep, drop } of ed.merges) {
    const k = st.nodeById.get(keep);
    if (!k) continue;
    for (const d of drop) {
      const o = st.nodeById.get(d);
      if (!o || d === keep) continue;
      (aliases.get(keep) ?? aliases.set(keep, []).get(keep)!).push(o.name);
      k.doc_ids = [...new Set([...k.doc_ids, ...o.doc_ids])].sort(); k.doc_count = k.doc_ids.length;
      for (const e of st.edges) { if (e.source_node_id === d) e.source_node_id = keep; if (e.target_node_id === d) e.target_node_id = keep; }
      st.nodes = st.nodes.filter(n => n.id !== d); st.nodeById.delete(d);
    }
    st.edges = st.edges.filter(e => e.source_node_id !== e.target_node_id);
  }
  for (const [id, d] of Object.entries(ed.descriptions ?? {})) { const n = st.nodeById.get(id); if (n) n.description = d; }
  const gone = new Set(ed.deleted ?? []);
  if (gone.size) {
    st.nodes = st.nodes.filter(n => !gone.has(n.id)); for (const g of gone) st.nodeById.delete(g);
    st.edges = st.edges.filter(e => !gone.has(e.source_node_id) && !gone.has(e.target_node_id));
    st.documents = st.documents.filter(d => !gone.has(d.id));
    for (const n of st.nodes) if (n.doc_ids.some(d => gone.has(d))) { n.doc_ids = n.doc_ids.filter(d => !gone.has(d)); n.doc_count = n.doc_ids.length; }
  }
  for (const [id, a] of aliases) { const n = st.nodeById.get(id); if (n) n.properties = { ...n.properties, aliases: a }; }
  st.adj = new Map(); for (const e of st.edges) for (const id of [e.source_node_id, e.target_node_id]) (st.adj.get(id) ?? st.adj.set(id, []).get(id)!).push(e);
  st.edgeById = new Map(st.edges.map(e => [e.id, e]));
  return st;
}

export function installStaticApi(site: SiteGraph, onChange: () => void) {
  let st = applyEdits(buildStore(site));
  const rebuild = () => { st = applyEdits(buildStore(site)); unitsCache = null; sqlDb = null; onChange(); };
  const realFetch = window.fetch.bind(window);
  const route = async (url: URL, init: RequestInit): Promise<Response> => {
    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body === "string" && init.body ? JSON.parse(init.body) : {};
    const p = url.pathname.replace(/^.*?\/api\//, "/api/");
    const q = url.searchParams;
    let m: RegExpExecArray | null;
    const nsPath = (re: string) => (m = new RegExp(`^/api/namespaces/[^/]+${re}$`).exec(p));
    if (p === "/api/namespaces") return ok({ success: true, data: [{ id: NS, name: NS_NAME, description: "The public graph of this site", entity_types: ENTITY_TYPES, owner_names: st.ownerNames, hidden_names: load("hidden_names", []) }] });
    if (nsPath("/graph")) return ok({ success: true, data: q.toString() ? graphView(st, q) : { nodes: st.nodes, edges: st.edges, documents: st.documents, totals: { entities: st.nodes.filter(n => n.type !== "Document").length, documents: st.documents.length, edges: st.edges.length }, hidden: { owner: 0, listed: 0, type_words: 0, calendar: 0, short: 0, min_docs: 0, documents: 0 }, view: null } });
    if (nsPath("/frequent-entities")) {
      const share = Number(q.get("share") ?? 0.25), docs = st.documents.length, names = load<string[]>("hidden_names", []), listed = new Set(names.map(x => x.toLowerCase()));
      const direct = (id: string) => new Set(st.edges.filter(e => e.target_node_id === id && e.relationship_type === "MENTIONS").map(e => e.source_node_id)).size;
      const rows = st.nodes.filter(n => n.type !== "Document").map(n => ({ id: n.id, name: n.name, type: n.type, doc_count: direct(n.id) })).filter(r => r.doc_count > share * docs)
        .sort((a, b) => b.doc_count - a.doc_count || a.name.localeCompare(b.name)).map(r => ({ ...r, hidden: listed.has(r.name.toLowerCase()) }));
      // A site this size has few names in a quarter of its sources, so the review also offers the most-mentioned ones.
      const extra = rows.length < 8 ? st.nodes.filter(n => n.type !== "Document" && !rows.some(r => r.id === n.id)).map(n => ({ id: n.id, name: n.name, type: n.type, doc_count: direct(n.id) })).filter(r => r.doc_count >= 5).sort((a, b) => b.doc_count - a.doc_count).slice(0, 12 - rows.length).map(r => ({ ...r, hidden: listed.has(r.name.toLowerCase()) })) : [];
      return ok({ success: true, data: { documents: docs, share, hidden_names: names, entities: [...rows, ...extra] } });
    }
    if (nsPath("/hidden-names") && method === "PUT") { save("hidden_names", body.names ?? []); return ok({ success: true, data: { hidden_names: body.names ?? [] } }); }
    if (nsPath("/communities/membership")) {
      const themes = st.site.nodes.filter(n => n.type === "theme");
      const of = new Map<string, string>();
      for (const n of st.nodes) if (n.type !== "Document") { const t = themeOf(st, n.id); if (t) of.set(n.id, t); }
      const size = (t: string) => [...of.values()].filter(v => v === t).length;
      const ordered = [...themes].sort((a, b) => size(b.id) - size(a.id));
      const idx = new Map(ordered.map((t, i) => [t.id, i]));
      return ok({ success: true, data: { level: 0, communities: ordered.map((t, i) => ({ index: i, id: t.id, title: t.label })), membership: Object.fromEntries([...of.entries()].map(([k, v]) => [k, idx.get(v)!])) } });
    }
    if (nsPath("/nodes/([^/]+)/evidence")) return ok({ success: true, data: nodeEvidence(st, decodeURIComponent(m![1])) });
    if (nsPath("/edges/([^/]+)/evidence")) return ok({ success: true, data: edgeEvidence(st, decodeURIComponent(m![1])) });
    if (nsPath("/duplicates/compute")) { save("dup_computed", new Date().toISOString()); return ok({ success: true, data: { pairs: computeDuplicates(st).length } }); }
    if (nsPath("/duplicates") && method === "PUT") {
      const dec = load<Record<string, string>>("dup_decisions", {});
      const k = `${body.a_id}|${body.b_id}`;
      if (body.status === "pending") delete dec[k]; else dec[k] = body.status;
      save("dup_decisions", dec);
      return ok({ success: true });
    }
    if (nsPath("/duplicates")) {
      const computed = load<string | null>("dup_computed", null) ?? new Date().toISOString();
      save("dup_computed", computed);
      const dec = load<Record<string, string>>("dup_decisions", {});
      const all = computeDuplicates(st);
      const pending = all.filter(p => !dec[`${p.a_id}|${p.b_id}`]);
      const section = q.get("section") === "people";
      const counts = (["A", "B", "C"] as const).flatMap(t => [true, false].map(people => ({ people, tier: t, items: pending.filter(p => p.tier === t && p.people === people).length })));
      const list = pending.filter(p => p.people === section);
      const page = Math.max(1, Number(q.get("page") ?? 1)), per = 25, pages = Math.max(1, Math.ceil(list.length / per));
      const vals = Object.values(dec);
      return ok({ success: true, data: { computed_at: computed, decided: { same: vals.filter(v => v === "same").length, different: vals.filter(v => v === "different").length }, pairs: list.slice((page - 1) * per, page * per), counts, page, pages, importing: false } });
    }
    if (nsPath("/nodes/([^/]+)/notes")) {
      const id = decodeURIComponent(m![1]), node = st.nodeById.get(id);
      if (!node) return fail("Entity not found", 404);
      const relationships = [], hidden = { lineage: 0, file_names: 0 };
      for (const l of linksOf(st, id)) {
        if (LINEAGE.includes(l.other.type)) { hidden.lineage++; continue; }
        relationships.push({ id: l.e.id, relationship_type: l.e.relationship_type, description: l.e.description, weight: 1, direction: l.out ? "out" : "in", other: { id: l.other.id, name: l.other.name, type: l.other.type } });
      }
      const docIds = node.type === "Document" ? [id] : node.doc_ids;
      const documents = docIds.map(d => {
        const doc = st.docById.get(d)!, hits = findHits(st.text.get(d) ?? "", [node.name]);
        return { id: d, title: doc.title, display_title: doc.title, subtitle: st.byId.get(d)?.sub ?? null, date: doc.metadata?.source_date ?? null, source_type: doc.source_type, created_at: doc.created_at, language: "English", has_source: true, mention_count: hits.length, evidence_count: 1, metadata: doc.metadata };
      }).sort((a, b) => b.mention_count - a.mention_count || String(b.date).localeCompare(String(a.date)));
      const evidence = nodeEvidence(st, id).map(r => ({ id: r.id, document_id: r.document_id, quote: r.quote, quote_start: r.quote_start, quote_end: r.quote_end, chunk_start: r.chunk_start, chunk_end: r.chunk_end, page_number: null, classification: r.classification, document_title: r.document_title }));
      return ok({ success: true, data: { node, aliases: [], relationships, documents, evidence, link: null, hidden } });
    }
    if (nsPath("/documents/([^/]+)/source")) {
      const id = decodeURIComponent(m![1]), doc = st.docById.get(id), text = st.text.get(id);
      if (!doc || text == null) return fail("Document not found", 404);
      const node = q.get("node_id") ? st.nodeById.get(q.get("node_id")!) : undefined;
      return ok({ success: true, data: { document: { ...doc, language: "English", display_title: doc.title, subtitle: st.byId.get(id)?.sub ?? null, date: doc.metadata?.source_date ?? null }, text, hits: node ? findHits(text, [node.name]) : [] } });
    }
    if (p === "/api/search") {
      const term = (q.get("q") ?? "").trim().toLowerCase();
      if (!term) return ok({ success: true, nodes: [], documents: [] });
      const nodes = st.nodes.filter(n => n.type !== "Document").map(n => ({ ...n, namespace_name: NS_NAME, description: n.description ?? "",
        score: (n.name.toLowerCase().includes(term) ? 10 : 0) + (n.type.toLowerCase().includes(term) ? 5 : 0) + ((n.description ?? "").toLowerCase().includes(term) ? 2 : 0) }))
        .filter(n => n.score > 0).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 50);
      const documents = st.documents.map(d => ({ ...d, namespace_name: NS_NAME, score: (d.title.toLowerCase().includes(term) ? 10 : 0) + ((d.content_summary ?? "").toLowerCase().includes(term) ? 3 : 0) }))
        .filter(d => d.score > 0).sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, 50);
      return ok({ success: true, nodes, documents });
    }
    if (nsPath("/graphrag/status")) {
      const us = units(st);
      return ok({ success: true, data: { text_units: { stories: st.documents.length, chunks: us.length, retrievable: us.length, documents: st.documents.length }, embeddings: [{ target_type: "keyword index", model: "BM25", n: us.length }],
        communities: [{ level: 0, n: st.site.nodes.filter(n => n.type === "theme").length, multi_source: st.site.nodes.filter(n => n.type === "theme").length }], community_summaries: 0, claims: { n: 0, verified: 0 }, claims_enabled: false, jobs: [], runs: [] } });
    }
    if (nsPath("/graphrag/index")) { unitsCache = null; units(st); return ok({ success: true, data: { job_id: "local" } }); }
    if (nsPath("/ask") || p === "/api/ask") {
      if (!String(body.question ?? "").trim()) return fail("Ask a question first");
      return ok({ success: true, data: ask(st, String(body.question).slice(0, 2000), body.mode ?? "auto", Math.min(5, Number(body.max_followups ?? 2))) });
    }
    if (nsPath("/chat")) return ok({ success: true, text: chatAnswer(st, String(body.message ?? ""), body.selectedNodeId) });
    if (nsPath("/chat_conversations") && method === "GET") return ok({ success: true, data: load("chats", []) });
    if (nsPath("/chat_conversations") && method === "POST") {
      const c = { id: "chat_" + Math.random().toString(36).slice(2, 11), namespace_id: NS, title: body.title || "New Conversation", created_at: new Date().toISOString() };
      save("chats", [c, ...load<unknown[]>("chats", [])]);
      return ok({ success: true, data: c });
    }
    if (nsPath("/chat_conversations/([^/]+)") && method === "PUT") { save("chats", load<{ id: string }[]>("chats", []).map(c => (c.id === m![1] ? { ...c, title: body.title } : c))); return ok({ success: true }); }
    if (nsPath("/chat_conversations/([^/]+)") && method === "DELETE") { save("chats", load<{ id: string }[]>("chats", []).filter(c => c.id !== m![1])); localStorage.removeItem(KEY + "msgs_" + m![1]); return ok({ success: true }); }
    if (nsPath("/chat_conversations/([^/]+)/messages")) {
      const id = m![1], k = "msgs_" + id, msgs = load<{ id: string; conversation_id: string; sender: string; text: string; created_at: string }[]>(k, []);
      if (method === "GET") return ok({ success: true, data: msgs });
      const now = new Date().toISOString();
      const text = String(body.message ?? "");
      msgs.push({ id: "m" + msgs.length, conversation_id: id, sender: "user", text, created_at: now }, { id: "m" + (msgs.length + 1), conversation_id: id, sender: "bot", text: chatAnswer(st, text, body.selectedNodeId), created_at: now });
      save(k, msgs);
      const chats = load<{ id: string; title: string }[]>("chats", []);
      save("chats", chats.map(c => (c.id === id && c.title === "New Conversation" ? { ...c, title: text.slice(0, 48) } : c)));
      return ok({ success: true });
    }
    if (nsPath("/nodes/([^/]+)/rename")) {
      const id = decodeURIComponent(m![1]), ed = loadEdits();
      if (!st.nodeById.get(id)) return fail("Entity not found", 404);
      ed.renames[id] = String(body.name ?? "").trim(); save("edits", ed); rebuild();
      return ok({ success: true, data: { id, name: ed.renames[id] } });
    }
    if ((nsPath("/nodes/([^/]+)") || nsPath("/documents/([^/]+)")) && (method === "PUT" || method === "DELETE")) {
      const id = decodeURIComponent(m![1]), ed = loadEdits();
      if (method === "DELETE") ed.deleted = [...new Set([...(ed.deleted ?? []), id])];
      else { if (body.name) ed.renames[id] = String(body.name).trim(); if (body.description !== undefined) ed.descriptions = { ...(ed.descriptions ?? {}), [id]: String(body.description) }; }
      save("edits", ed); rebuild();
      return ok({ success: true });
    }
    if (nsPath("/merge-nodes")) {
      const ids: string[] = body.node_ids ?? [], ed = loadEdits();
      const ns = ids.map(i => st.nodeById.get(i)).filter(Boolean) as Store["nodes"];
      if (ns.length < 2) return fail("Select two or more entities");
      const keep = [...ns].sort((a, b) => (st.adj.get(b.id)?.length ?? 0) - (st.adj.get(a.id)?.length ?? 0))[0];
      ed.merges.push({ keep: keep.id, drop: ns.filter(n => n !== keep).map(n => n.id) }); save("edits", ed); rebuild();
      return ok({ success: true, data: { id: keep.id, name: keep.name, merged: ns.filter(n => n !== keep).map(n => n.id) } });
    }
    if (nsPath("/reprocess")) return ok({ success: false, error: "Nothing to reprocess here: the site build makes this graph, there is no extraction step." });
    if (p === "/api/query") {
      const sql = String(body.sql ?? "").trim();
      if (!READ_ONLY.test(sql) || /;\s*\S/.test(sql.replace(/;\s*$/, ""))) return ok({ success: false, error: "Read-only: one SELECT (or WITH … SELECT) at a time. Tables: nodes, edges, documents, namespaces." });
      try {
        const db = await sqlFor(st);
        const [r] = db.exec(sql);
        const columns = r?.columns ?? [], values = r?.values ?? [];
        return ok({ success: true, columns, rows: values.slice(0, 1000).map(v => Object.fromEntries(columns.map((c, i) => [c, v[i]]))), truncated: values.length > 1000 });
      } catch (err) { return ok({ success: false, error: (err as Error).message }); }
    }
    if (p === "/api/export-selection") {
      const ids: string[] = (body.nodes ?? []).map((n: { id: string }) => n.id);
      const set = new Set(ids);
      const nodes = st.nodes.filter(n => set.has(n.id)), edges = st.edges.filter(e => set.has(e.source_node_id) || set.has(e.target_node_id));
      const docIds = new Set([...nodes.flatMap(n => (n.type === "Document" ? [n.id] : n.doc_ids))]);
      const docs = st.documents.filter(d => docIds.has(d.id));
      const md = nodes.map(n => `## ${n.name} (${n.type})\n\n${n.description ?? ""}\n\n${linksOf(st, n.id).filter(l => l.other.type !== "Document").map(l => `- ${l.out ? "→" : "←"} ${l.e.relationship_type} ${l.other.name}`).join("\n")}\n`).join("\n");
      const blob = zip([
        { name: "manifest.json", data: JSON.stringify({ source: ORIGIN + "graph/", exported_at: new Date().toISOString(), nodes: nodes.length, edges: edges.length, documents: docs.length }, null, 1) },
        { name: "nodes.json", data: JSON.stringify(nodes, null, 1) }, { name: "edges.json", data: JSON.stringify(edges, null, 1) },
        { name: "documents.json", data: JSON.stringify(docs.map(d => ({ ...d, text: st.text.get(d.id) })), null, 1) },
        { name: "evidence.json", data: JSON.stringify(nodes.flatMap(n => nodeEvidence(st, n.id)), null, 1) }, { name: "notes.md", data: md },
      ]);
      return new Response(blob, { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="graph-selection.zip"' } });
    }
    return fail("This page is read-only: that part of the app needs its own server.", 501);
  };
  window.fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, location.href);
    if (url.origin === location.origin && /^\/(?:.*\/)?api\//.test(url.pathname) && raw.startsWith("/api/")) return route(url, init);
    return realFetch(input as RequestInfo, init);
  };
}

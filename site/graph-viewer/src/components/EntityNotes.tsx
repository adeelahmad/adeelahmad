import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, FileText, Quote } from "lucide-react";
import SourceMeta, { type DocMetadata } from "./SourceMeta";

export interface NotesRelationship {
  id: string;
  relationship_type: string;
  description?: string | null;
  weight: number | null;
  direction: "out" | "in";
  other: { id: string; name: string; type: string };
}

export interface NotesDocument {
  id: string;
  title: string;
  display_title: string;
  subtitle: string | null;
  date: string | null;
  source_type: string;
  language: string | null;
  has_source: boolean;
  mention_count: number;
  evidence_count: number;
  metadata?: DocMetadata | null;
}

export interface NotesEvidence {
  id: string;
  document_id: string;
  document_title: string;
  quote: string;
  quote_start: number | null;
  quote_end: number | null;
  page_number: number | null;
  classification: string;
}

export interface NotesData {
  node: { id: string; name: string; type: string; description?: string | null; properties?: Record<string, unknown>; rich_content?: string | null };
  aliases: string[];
  relationships: NotesRelationship[];
  documents: NotesDocument[];
  evidence: NotesEvidence[];
  hidden: { lineage: number; file_names: number };
  link?: { status: string; dbpedia_uri: string | null; dbpedia_types: string | null; linked_type: string | null; wikidata_id: string | null; confidence: number | null } | null;
}

interface EntityNotesProps {
  data: NotesData;
  namespaceId: string;
  namespaceName?: string;
  onNavigateToNode: (nodeId: string) => void;
  onOpenSource: (documentId: string, focusStart?: number) => void;
}

const PAGE = 10;
const GROUP_PREVIEW = 6;

function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-end gap-2 pt-2 text-[11px] text-gray-500">
      <button disabled={page === 0} onClick={() => onPage(page - 1)} className="px-2 py-1 border border-gray-200 rounded-lg disabled:opacity-40 cursor-pointer">Prev</button>
      <span className="font-mono">{page + 1} / {pages}</span>
      <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className="px-2 py-1 border border-gray-200 rounded-lg disabled:opacity-40 cursor-pointer">Next</button>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-3">
      <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-widest font-mono">
        {title}{count !== undefined && <span className="ml-1.5 text-gray-300">({count})</span>}
      </h3>
      {children}
    </section>
  );
}

const relLabel = (t: string) => t.trim().toUpperCase().replace(/[\s_]+/g, " ");

export default function EntityNotes({ data, namespaceId, namespaceName, onNavigateToNode, onOpenSource }: EntityNotesProps) {
  const { node, aliases, relationships, documents, evidence, hidden } = data;
  const docMeta = useMemo(() => new Map(documents.map(d => [d.id, d.metadata ?? null])), [documents]);
  const [docPage, setDocPage] = useState(0);
  const [evPage, setEvPage] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [showAllDescription, setShowAllDescription] = useState(false);

  const descriptionParts = useMemo(
    () => [...new Set((node.description || "").split("; ").map(s => s.trim()).filter(Boolean))],
    [node.description]
  );
  const groups = useMemo(() => {
    const map = new Map<string, NotesRelationship[]>();
    for (const r of relationships) {
      const key = relLabel(r.relationship_type);
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [relationships]);
  const properties = Object.entries(node.properties ?? {}).filter(([, v]) => v !== "" && v != null);

  return (
    <div className="space-y-4">
      <section className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-3">
        <div className="flex items-start gap-2 flex-wrap">
          <h1 dir="auto" className="text-lg font-bold text-gray-900 font-display break-words min-w-0">{node.name}</h1>
          <span className="mt-1 text-[10px] px-2 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-600 font-bold uppercase rounded-md">{node.type}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
          <dt className="text-gray-400 font-medium">Namespace</dt>
          <dd className="text-gray-800 break-all" title={namespaceId}>{namespaceName && namespaceName !== namespaceId ? <>{namespaceName} <span className="text-gray-400 font-mono">({namespaceId})</span></> : <span className="font-mono">{namespaceId}</span>}</dd>
          <dt className="text-gray-400 font-medium">Entity id</dt>
          <dd className="text-gray-600 font-mono break-all">{node.id}</dd>
          <dt className="text-gray-400 font-medium">DBpedia</dt>
          <dd className="text-gray-600 break-all">
            {data.link?.status === "linked" && data.link.dbpedia_uri ? (
              <>
                <a href={data.link.dbpedia_uri} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{decodeURIComponent(data.link.dbpedia_uri.split("/").pop() || "")}</a>
                {data.link.confidence != null && <span className="text-gray-400"> · {data.link.confidence.toFixed(2)}</span>}
                {data.link.linked_type && data.link.linked_type !== node.type && (
                  <span className="ml-1 text-[10px] px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 rounded font-bold" title={`Model type ${node.type}; DBpedia classes: ${data.link.dbpedia_types}`}>
                    DBpedia says {data.link.linked_type}
                  </span>
                )}
                {data.link.wikidata_id && <span className="text-gray-400 font-mono"> · {data.link.wikidata_id}</span>}
              </>
            ) : <span className="text-gray-400 italic">unchecked</span>}
          </dd>
          <dt className="text-gray-400 font-medium">Counts</dt>
          <dd className="text-gray-600">{relationships.length} links · {documents.length} sources · {evidence.length} citations</dd>
        </dl>
        {aliases.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono mr-1">Also appears as</span>
            {aliases.map(a => (
              <span key={a} dir="auto" className="text-xs px-2 py-0.5 bg-gray-50 border border-gray-200 rounded-full text-gray-700">{a}</span>
            ))}
          </div>
        )}
        {descriptionParts.length === 1 && <p dir="auto" className="text-xs text-gray-700 leading-relaxed">{descriptionParts[0]}</p>}
        {descriptionParts.length > 1 && (
          <ul className="list-disc pl-5 space-y-1">
            {(showAllDescription ? descriptionParts : descriptionParts.slice(0, 5)).map(p => <li key={p} dir="auto" className="text-xs text-gray-700 leading-relaxed">{p}</li>)}
          </ul>
        )}
        {descriptionParts.length > 5 && (
          <button onClick={() => setShowAllDescription(v => !v)} className="text-[11px] text-indigo-600 font-semibold cursor-pointer">
            {showAllDescription ? "Show fewer" : `Show all ${descriptionParts.length} descriptions`}
          </button>
        )}
        {properties.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs pt-1">
            {properties.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-gray-400 font-medium">{k}</dt>
                <dd dir="auto" className="text-gray-800">{String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <Section title="Relationships" count={relationships.length}>
        {groups.length === 0 && <p className="text-xs text-gray-400 italic">No relationships to other entities.</p>}
        <div className="space-y-2">
          {groups.map(([label, rels]) => {
            const isOpen = openGroups[label] ?? relationships.length <= 40;
            const shown = expandedGroups[label] ? rels : rels.slice(0, GROUP_PREVIEW);
            return (
              <div key={label} className="border border-gray-100 rounded-xl">
                <button
                  onClick={() => setOpenGroups(g => ({ ...g, [label]: !isOpen }))}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left cursor-pointer hover:bg-gray-50 rounded-xl"
                >
                  {isOpen ? <ChevronDown size={12} className="text-gray-400" /> : <ChevronRight size={12} className="text-gray-400" />}
                  <span className="text-[10px] font-bold px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded uppercase tracking-wider font-mono">{label}</span>
                  <span className="text-[11px] text-gray-400">{rels.length}</span>
                </button>
                {isOpen && (
                  <ul className="px-3 pb-2 space-y-1">
                    {shown.map(r => (
                      <li key={r.id} className="flex items-start gap-2 text-xs" title={r.description || undefined}>
                        {r.direction === "out"
                          ? <ArrowRight size={11} className="text-indigo-400 mt-0.5 shrink-0" />
                          : <ArrowLeft size={11} className="text-amber-500 mt-0.5 shrink-0" />}
                        <span className="text-gray-400 shrink-0 w-12">{r.direction === "out" ? "to" : "from"}</span>
                        <button dir="auto" onClick={() => onNavigateToNode(r.other.id)} className="font-semibold text-indigo-700 hover:underline cursor-pointer text-left">
                          {r.other.name}
                        </button>
                        <span className="text-[10px] text-gray-400 uppercase mt-0.5">{r.other.type}</span>
                        {r.description && <span dir="auto" className="text-gray-500 truncate min-w-0">— {r.description}</span>}
                      </li>
                    ))}
                    {rels.length > GROUP_PREVIEW && (
                      <li>
                        <button onClick={() => setExpandedGroups(g => ({ ...g, [label]: !g[label] }))} className="text-[11px] text-indigo-600 font-semibold cursor-pointer">
                          {expandedGroups[label] ? "Show fewer" : `Show all ${rels.length}`}
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        {hidden.file_names > 0 && (
          <p className="text-[10px] text-gray-400">{hidden.file_names} relationship(s) to file-name artifacts hidden.</p>
        )}
      </Section>

      <Section title="Sources" count={documents.length}>
        {documents.length === 0 && <p className="text-xs text-gray-400 italic">No source documents recorded.</p>}
        <ul className="divide-y divide-gray-100">
          {documents.slice(docPage * PAGE, docPage * PAGE + PAGE).map(d => (
            <li key={d.id}>
              <button
                disabled={!d.has_source}
                onClick={() => onOpenSource(d.id)}
                className="w-full flex items-start gap-3 py-2.5 text-left cursor-pointer hover:bg-indigo-50/40 rounded-lg px-2 disabled:cursor-default disabled:opacity-60"
                title={d.title}
              >
                <FileText size={14} className="text-indigo-500 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="text-sm font-semibold text-gray-800 truncate">{d.display_title}</p>
                  {d.subtitle && <p dir="auto" className="text-xs text-gray-500 truncate">{d.subtitle}</p>}
                  <SourceMeta metadata={d.metadata} interactive={false} className="mt-1" />
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold text-gray-700">{d.mention_count} mention{d.mention_count === 1 ? "" : "s"}</p>
                  <p className="text-[10px] text-gray-400 font-mono">{d.language}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
        <Pager page={docPage} pages={Math.ceil(documents.length / PAGE)} onPage={setDocPage} />
      </Section>

      <Section title="Citations" count={evidence.length}>
        {evidence.length === 0 && <p className="text-xs text-gray-400 italic">No verbatim evidence stored for this entity.</p>}
        <ul className="space-y-2">
          {evidence.slice(evPage * PAGE, evPage * PAGE + PAGE).map(ev => (
            <li key={ev.id}>
              <button
                onClick={() => onOpenSource(ev.document_id, ev.quote_start ?? undefined)}
                className="w-full text-left p-3 border border-gray-100 hover:border-indigo-300 rounded-xl cursor-pointer space-y-1.5"
              >
                <div className="flex gap-2">
                  <Quote size={12} className="text-indigo-300 shrink-0 mt-1" />
                  <p dir="auto" className="text-xs text-gray-800 leading-relaxed">{ev.quote}</p>
                </div>
                <p className="text-[10px] text-gray-400 flex gap-2 flex-wrap">
                  <span dir="auto" className="font-semibold text-gray-500">{ev.document_title}</span>
                  {ev.page_number != null && <span>page {ev.page_number}</span>}
                  <span className="uppercase font-mono">{ev.classification}</span>
                </p>
                <SourceMeta metadata={docMeta.get(ev.document_id)} interactive={false} />
              </button>
            </li>
          ))}
        </ul>
        <Pager page={evPage} pages={Math.ceil(evidence.length / PAGE)} onPage={setEvPage} />
      </Section>
    </div>
  );
}

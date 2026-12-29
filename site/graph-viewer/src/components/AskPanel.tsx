import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Loader2, MessageSquareQuote, RefreshCw, Send } from "lucide-react";
import SourceViewer from "./SourceViewer";
import SourceMeta, { type DocMetadata, type StoryMetadata } from "./SourceMeta";

type Mode = "auto" | "passages" | "local" | "global" | "drift";
interface Citation { source: string; namespace_id: string; document_id: string; title: string; quote: string; start: number; end: number; text_unit_id: string | null; origin: string; metadata?: DocMetadata | null; story?: StoryMetadata | null }
interface AskResult {
  answer: string; mode: string; requested_mode: string; citations: Citation[]; unverified_citations: number;
  entities: Array<{ id: string; name: string; type: string; score: number }>;
  communities_used: Array<{ id: string; title?: string; level?: number; period?: string | null }>;
  followup_questions: string[]; timings: Record<string, any>;
  drift?: { primer: string; followups: Array<{ question: string; answer: string; citations: number }> };
}
interface Status { text_units: { stories: number; chunks: number }; embeddings: Array<{ target_type: string; n: number }>; communities: Array<{ level: number; n: number; multi_source: number }>; jobs: Array<{ id: string; status: string; step: string | null; progress: string | null; error: string | null }> }

interface AskPanelProps { namespaceId: string; allNamespaces: boolean }

const MODES: Array<[Mode, string]> = [["auto", "Auto"], ["passages", "Passages"], ["local", "Local"], ["global", "Global"], ["drift", "DRIFT"]];

/** "Ask the graph": GraphRAG Q&A (POST .../ask) with clickable quote citations that open the source at the quote. */
export default function AskPanel({ namespaceId, allNamespaces }: AskPanelProps) {
  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<Mode>("auto");
  const [followups, setFollowups] = useState(2);
  const [hybrid, setHybrid] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);
  const [source, setSource] = useState<Citation | null>(null);
  const [status, setStatus] = useState<Status | null>(null);

  const loadStatus = () => {
    if (allNamespaces) return;
    fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/graphrag/status`).then(r => r.json()).then(j => j.success && setStatus(j.data)).catch(() => {});
  };
  useEffect(() => { setStatus(null); setResult(null); loadStatus(); }, [namespaceId, allNamespaces]);
  const running = status?.jobs.find(j => j.status === "running");
  useEffect(() => {
    if (!running) return;
    const t = setInterval(loadStatus, 3000);
    return () => clearInterval(t);
  }, [running?.id]);

  const buildIndex = async () => {
    await fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/graphrag/index`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    loadStatus();
  };

  const ask = async (q = question) => {
    if (!q.trim()) return;
    setQuestion(q);
    setBusy(true); setError(null); setSource(null);
    try {
      const url = allNamespaces ? "/api/ask" : `/api/namespaces/${encodeURIComponent(namespaceId)}/ask`;
      const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: q, mode, max_followups: followups, hybrid }) });
      const j = await r.json();
      if (!j.success) throw new Error(j.error);
      setResult(j.data);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const vectors = (t: string) => status?.embeddings.find(e => e.target_type === t)?.n ?? 0;
  return (
    <div className="flex h-full min-h-0 bg-white border border-gray-200/80 rounded-2xl shadow-sm overflow-hidden">
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-5 py-4 border-b border-gray-100 space-y-3">
          <div className="flex items-center gap-2">
            <MessageSquareQuote size={16} className="text-indigo-600" />
            <h2 className="text-sm font-bold text-gray-800">Ask the graph</h2>
            <span className="text-[11px] text-gray-400">{allNamespaces ? "all indexed namespaces" : namespaceId}</span>
            <div className="flex-1" />
            {status && (
              <span className="text-[10px] font-mono text-gray-500" title="GraphRAG index">
                {status.text_units.stories} stories · {status.text_units.chunks} chunks · {vectors("text_unit")} unit / {vectors("node")} entity vectors · {status.communities.map(c => `L${c.level}: ${c.n}`).join(" ") || "no communities"}
              </span>
            )}
            {!allNamespaces && (
              <button onClick={buildIndex} disabled={Boolean(running)} className="flex items-center gap-1 px-2 py-1 text-[11px] font-bold border border-gray-200 rounded-lg hover:border-indigo-300 disabled:opacity-50 cursor-pointer"
                title="Segment stories, embed new or changed units and entities, rebuild communities (uses the embedding endpoint from the Model panel)">
                {running ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />} {running ? `${running.step ?? "indexing"} ${running.progress ?? ""}` : "Update index"}
              </button>
            )}
          </div>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); ask(); }}>
            <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask a question about your documents…"
              className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-indigo-300" />
            <select value={mode} onChange={e => setMode(e.target.value as Mode)} className="border border-gray-200 rounded-xl px-2 text-xs" title="Search mode">
              {MODES.map(([m, label]) => <option key={m} value={m}>{label}</option>)}
            </select>
            {mode === "drift" && (
              <input type="number" min={0} max={5} value={followups} onChange={e => setFollowups(Number(e.target.value))} className="w-14 border border-gray-200 rounded-xl px-2 text-xs" title="Follow-up questions" />
            )}
            <label className="flex items-center gap-1 text-[11px] text-gray-600" title="Fuse keyword (BM25) matches into the passage ranking: helps names, numbers and spellings that embeddings blur">
              <input type="checkbox" checked={hybrid} onChange={e => setHybrid(e.target.checked)} /> Keywords
            </label>
            <button disabled={busy || !question.trim()} className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl cursor-pointer">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            </button>
          </form>
          <p className="text-[10px] text-gray-400">Passages: plain dense passage retrieval (plus keywords). Local: the same passages plus graph entities, one hop and evidence quotes. Global: community summaries. DRIFT: a Global primer, then follow-ups answered with Local. Auto: Global for themes and overviews, Local for entities and relationships, Passages for specific facts.</p>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-sm">
          {error && <p className="text-red-600">{error}</p>}
          {busy && <p className="text-gray-400 flex items-center gap-2"><Loader2 size={13} className="animate-spin" /> Thinking ({mode})…</p>}
          {result && !busy && (
            <>
              <div className="text-[10px] font-mono text-gray-400">
                {result.mode}{result.requested_mode === "auto" ? " (auto)" : ""} · {result.timings.total_ms} ms · {result.timings.model_calls?.chat ?? 0} chat + {result.timings.model_calls?.embed ?? 0} embedding calls · {result.citations.length} citations{result.unverified_citations ? `, ${result.unverified_citations} dropped (quote not in source)` : ""}
              </div>
              <div className="prose prose-sm max-w-none"><ReactMarkdown>{result.answer}</ReactMarkdown></div>
              {result.citations.length > 0 && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold text-gray-700">Citations</h3>
                  {result.citations.map((c, i) => (
                    <button key={`${c.document_id}:${c.start}:${i}`} onClick={() => setSource(c)}
                      className={`block w-full text-left border rounded-lg px-3 py-2 hover:border-indigo-300 cursor-pointer ${source === c ? "border-indigo-400 bg-indigo-50/50" : "border-gray-200"}`}>
                      <span className="text-[10px] font-mono text-indigo-600 mr-2">[{c.source}]</span>
                      <span className="text-[11px] font-semibold text-gray-700">{c.title}</span>
                      <span className="text-[10px] text-gray-400 ml-2">{c.origin === "evidence" ? "stored evidence" : "model quote, verified"}</span>
                      {c.story?.headline && c.story.headline !== c.title && <span dir="auto" className="block text-[11px] text-gray-500">{c.story.headline}</span>}
                      <SourceMeta metadata={c.metadata} story={c.story} interactive={false} className="mt-1" />
                      <span dir="auto" className="block text-xs text-gray-600 mt-0.5">“{c.quote.length > 300 ? `${c.quote.slice(0, 300)}…` : c.quote}”</span>
                    </button>
                  ))}
                </div>
              )}
              {result.drift && (
                <details className="text-xs text-gray-600">
                  <summary className="cursor-pointer font-bold text-gray-700">DRIFT steps</summary>
                  <p className="mt-1"><b>Primer:</b> {result.drift.primer}</p>
                  {result.drift.followups.map((f, i) => <p key={i} className="mt-1"><b>{f.question}</b> {f.answer}</p>)}
                </details>
              )}
              {result.followup_questions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {result.followup_questions.map(f => (
                    <button key={f} onClick={() => ask(f)} className="text-[11px] px-2 py-1 border border-gray-200 rounded-full hover:border-indigo-300 text-gray-600 cursor-pointer">{f}</button>
                  ))}
                </div>
              )}
              <div className="text-[11px] text-gray-500 space-y-1">
                {result.entities.length > 0 && <p><b>Entities:</b> {result.entities.slice(0, 12).map(e => e.name).join(", ")}</p>}
                {result.communities_used.length > 0 && <p><b>Communities:</b> {result.communities_used.slice(0, 8).map(c => c.title ? `${c.title}${c.period ? ` (${c.period})` : ""}` : c.id).join("; ")}</p>}
              </div>
            </>
          )}
        </div>
      </div>
      {source && (
        <div className="w-1/2 min-w-[360px] border-l border-gray-200">
          <SourceViewer key={`${source.document_id}:${source.start}`} namespaceId={source.namespace_id} documentId={source.document_id} nodeId=""
            highlight={{ start: source.start, end: source.end }} focusStart={source.start} onClose={() => setSource(null)} />
        </div>
      )}
    </div>
  );
}

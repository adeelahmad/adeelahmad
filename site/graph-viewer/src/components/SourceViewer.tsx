import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, RefreshCw, Scissors, X } from "lucide-react";
import SourceMeta, { type DocMetadata } from "./SourceMeta";

interface Hit { start: number; end: number }
interface SourceData {
  document: { id: string; title: string; source_url?: string; display_title: string; subtitle: string | null; date: string | null; source_type: string; language: string | null; converter: string | null; metadata?: DocMetadata | null };
  text: string;
  hits: Hit[];
}

interface SourceViewerProps {
  namespaceId: string;
  documentId: string;
  nodeId: string;
  /** Offset to scroll to instead of the first hit (a clicked citation). */
  focusStart?: number;
  /** A cited quote to mark instead of the node's mentions (Ask panel citations). */
  highlight?: Hit;
  onClose: () => void;
}

const BLOCK_CHARS = 3000;
type Segment = { text: string; hit: number | null; first: boolean };
type Block = { start: number; segments: Segment[] };

// Text is cut at line breaks into ~3k-char blocks; offscreen blocks skip layout via content-visibility.
function buildBlocks(text: string, hits: Hit[]): Block[] {
  const blocks: Block[] = [];
  let hi = 0;
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + BLOCK_CHARS);
    if (end < text.length) {
      const nl = text.indexOf("\n", end);
      end = nl === -1 || nl - end > BLOCK_CHARS ? end : nl + 1;
    }
    const segments: Segment[] = [];
    let pos = start;
    while (hi < hits.length && hits[hi].end <= start) hi++;
    for (let h = hi; h < hits.length && hits[h].start < end; h++) {
      const s = Math.max(hits[h].start, start), e = Math.min(hits[h].end, end);
      if (s > pos) segments.push({ text: text.slice(pos, s), hit: null, first: false });
      segments.push({ text: text.slice(s, e), hit: h, first: s === hits[h].start });
      pos = e;
    }
    if (pos < end) segments.push({ text: text.slice(pos, end), hit: null, first: false });
    blocks.push({ start, segments });
    start = end;
  }
  return blocks;
}

function offsetIn(node: Node, offset: number): number | null {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const block = el?.closest<HTMLElement>("[data-start]");
  if (!block) return null;
  const range = document.createRange();
  range.setStart(block, 0);
  range.setEnd(node, offset);
  return Number(block.dataset.start) + range.toString().length;
}

export default function SourceViewer({ namespaceId, documentId, nodeId, focusStart, highlight, onClose }: SourceViewerProps) {
  const [data, setData] = useState<SourceData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [selection, setSelection] = useState<Hit | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setData(null); setError(null); setSelection(null); setStatus(null);
    const ctrl = new AbortController();
    fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/documents/${encodeURIComponent(documentId)}/source?node_id=${encodeURIComponent(nodeId)}`, { signal: ctrl.signal })
      .then(r => r.json())
      .then(json => json.success ? setData(highlight ? { ...json.data, hits: [highlight] } : json.data) : setError(json.error || "Failed to load source"))
      .catch(err => { if (err.name !== "AbortError") setError(err.message); });
    return () => ctrl.abort();
  }, [namespaceId, documentId, nodeId, highlight?.start, highlight?.end]);

  const blocks = useMemo(() => data ? buildBlocks(data.text, data.hits) : [], [data]);

  // First hit, or the hit at/after a clicked citation.
  useEffect(() => {
    if (!data) return;
    const idx = focusStart === undefined ? 0 : Math.max(0, data.hits.findIndex(h => h.end > focusStart));
    setCurrent(idx);
    requestAnimationFrame(() => scrollToHit(idx));
  }, [data, focusStart]);

  const scrollToHit = (i: number) => {
    // Scroll only the source pane, never the site page around the viewer.
    const box = containerRef.current, hit = box?.querySelector<HTMLElement>(`[data-hit-first="${i}"]`);
    if (box && hit) box.scrollTop += hit.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
  };
  const go = (delta: number) => {
    if (!data?.hits.length) return;
    const next = (current + delta + data.hits.length) % data.hits.length;
    setCurrent(next);
    scrollToHit(next);
  };

  const onMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.anchorNode || !sel.focusNode || !containerRef.current?.contains(sel.anchorNode)) { setSelection(null); return; }
    const a = offsetIn(sel.anchorNode, sel.anchorOffset), b = offsetIn(sel.focusNode, sel.focusOffset);
    if (a === null || b === null || a === b) { setSelection(null); return; }
    setSelection({ start: Math.min(a, b), end: Math.max(a, b) });
  };

  const reprocess = async (span?: Hit) => {
    const what = span ? `the selected ${span.end - span.start} characters` : "the whole document";
    if (!window.confirm(`Re-extract ${what}? Entities and relationships from that region are replaced when the job finishes.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/reprocess`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(span ? { document_id: documentId, span } : { document_id: documentId }),
      });
      const json = await res.json();
      setStatus(json.success ? `Queued job ${json.job_id}; progress shows in the import queue.` : `Failed: ${json.error}`);
      if (json.success) { setSelection(null); window.getSelection()?.removeAllRanges(); }
    } catch (err: any) {
      setStatus(`Failed: ${err.message}`);
    } finally { setBusy(false); }
  };

  const hitCount = data?.hits.length ?? 0;
  return (
    <div className="flex flex-col h-full min-h-0 bg-white">
      <div className="px-5 py-3 border-b border-gray-200 space-y-2 shrink-0">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p dir="auto" className="text-sm font-bold text-gray-900 truncate">{data?.document.display_title ?? "Loading…"}</p>
            <p className="text-[10px] text-gray-400 font-mono truncate" title={data?.document.title}>
              {data ? [data.document.language, data.document.source_type, data.document.converter, `${data.text.length.toLocaleString()} chars`].filter(Boolean).join(" · ") : ""}
            </p>
            {data?.document.metadata && <SourceMeta metadata={data.document.metadata} expandable className="mt-1" />}
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer" title="Close source">
            <X size={14} />
          </button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {hitCount > 1 && (
            <div className="flex items-center gap-1">
              <button onClick={() => go(-1)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer" title="Previous mention"><ChevronUp size={12} /></button>
              <button onClick={() => go(1)} className="p-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer" title="Next mention"><ChevronDown size={12} /></button>
            </div>
          )}
          {data && (hitCount > 0 || nodeId || highlight) && <span className="text-[11px] font-mono text-gray-500">{hitCount ? `${current + 1} of ${hitCount}` : "no mentions found"}</span>}
          <div className="flex-1" />
          {/* The app reprocesses a document or a selection here; this page has no extraction, so it links to the source. */}
          {data?.document?.source_url && (
            <a href={data.document.source_url} className="flex items-center gap-1 py-1.5 px-2.5 border border-gray-200 hover:border-indigo-400 text-gray-600 rounded-lg text-[11px] font-bold">
              Open on the site
            </a>
          )}
        </div>
        {status && <p className="text-[11px] text-gray-600">{status}</p>}
      </div>
      <div ref={containerRef} onMouseUp={onMouseUp} className="flex-1 overflow-y-auto px-6 py-4 text-[13px] leading-relaxed text-gray-800">
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!data && !error && <p className="text-sm text-gray-400 flex items-center gap-2"><Loader2 size={13} className="animate-spin" /> Loading source…</p>}
        {blocks.map(b => (
          <div key={b.start} data-start={b.start} dir="auto" className="whitespace-pre-wrap break-words"
            style={{ contentVisibility: "auto", containIntrinsicSize: "auto 400px", unicodeBidi: "plaintext" } as React.CSSProperties}>
            {b.segments.map((s, i) => s.hit === null
              ? s.text
              : <mark key={i} data-hit={s.hit} data-hit-first={s.first ? s.hit : undefined} className={s.hit === current ? "bg-orange-400 text-white rounded-sm" : "bg-yellow-200 rounded-sm"}>{s.text}</mark>)}
          </div>
        ))}
      </div>
    </div>
  );
}

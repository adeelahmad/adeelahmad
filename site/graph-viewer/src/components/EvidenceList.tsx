import React, { useState } from "react";
import SourceMeta, { type DocMetadata } from "./SourceMeta";

interface Evidence {
  id: string;
  document_title?: string;
  document_id: string;
  source_type?: string;
  source_url?: string;
  quote?: string | null;
  quote_start?: number | null;
  quote_end?: number | null;
  chunk_start?: number | null;
  chunk_end?: number | null;
  page_number?: number | null;
  classification?: string | null;
  model?: string | null;
  document_metadata?: DocMetadata | null;
}

export default function EvidenceList({ namespaceId, kind, id }: {
  namespaceId: string; kind: "nodes" | "edges"; id: string;
}) {
  const [open, setOpen] = useState(false);
  const [records, setRecords] = useState<Evidence[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    if (open) { setOpen(false); return; }
    setOpen(true);
    if (records !== null) return;
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`/api/namespaces/${encodeURIComponent(namespaceId)}/${kind}/${encodeURIComponent(id)}/evidence`);
      const result = await response.json();
      if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || "Could not load citations.");
      setRecords(result.data);
    } catch (err: any) {
      setError(err.message || "Could not load citations.");
    } finally {
      setLoading(false);
    }
  };

  return <div className="space-y-2">
    <button type="button" onClick={toggle} aria-expanded={open} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer">
      {open ? "Hide citations" : "Show citations"}
    </button>
    {open && <div className="space-y-2 text-xs">
      {loading && <p className="text-gray-500">Loading citations…</p>}
      {error && <p className="text-red-600">{error} Close and reopen to retry.</p>}
      {!loading && records?.length === 0 && <p className="text-gray-500">No passage-level citations available for this item.</p>}
      {records?.map(record => <div key={record.id} className="rounded-lg border border-gray-200 bg-white p-2 space-y-1 break-words">
        <p className="font-semibold text-gray-800">{record.document_metadata?.display_title || record.document_title || record.document_id}{record.page_number != null ? ` · page ${record.page_number}` : ""}</p>
        <SourceMeta metadata={record.document_metadata} />
        {record.quote ? <blockquote className="border-l-2 border-indigo-200 pl-2 whitespace-pre-wrap text-gray-700">{record.quote}</blockquote> : <p className="text-gray-500">No exact source passage was matched.</p>}
        {record.quote_start != null && record.quote_end != null && <p className="text-gray-500">Text offsets: {record.quote_start}–{record.quote_end}</p>}
        <p className="text-gray-500">{record.classification ? `Model classification: ${record.classification}` : "Classification unavailable"}{record.model ? ` · ${record.model}` : ""}. Source support has not been independently verified.</p>
      </div>)}
    </div>}
  </div>;
}

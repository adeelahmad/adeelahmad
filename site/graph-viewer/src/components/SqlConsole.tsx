import React, { useState } from "react";
import { Play, Database, Table, HelpCircle, FileSpreadsheet, Loader2, AlertTriangle, Lock } from "lucide-react";
import { SQLResult } from "../types";

const templates = [
  {
    name: "Entity Counts by Type",
    sql: "SELECT type, COUNT(*) as entity_count FROM nodes GROUP BY type ORDER BY entity_count DESC;"
  },
  {
    name: "Analyze Dense Relations",
    sql: `SELECT 
  e.relationship_type, 
  n1.name as source_node, 
  n2.name as target_node,
  e.description
FROM edges e
JOIN nodes n1 ON e.source_node_id = n1.id
JOIN nodes n2 ON e.target_node_id = n2.id
LIMIT 20;`
  },
  {
    name: "List of Saved Documents",
    sql: "SELECT title, source_type, content_summary, created_at FROM documents ORDER BY created_at DESC;"
  },
  {
    name: "Search orphan entities",
    sql: `SELECT name, type FROM nodes 
WHERE id NOT IN (SELECT source_node_id FROM edges)
  AND id NOT IN (SELECT target_node_id FROM edges);`
  }
];

export default function SqlConsole() {
  const [sql, setSql] = useState("SELECT * FROM nodes LIMIT 15;");
  const [result, setResult] = useState<SQLResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disabledMessage, setDisabledMessage] = useState<string | null>(null);

  const handleRunQuery = async (queryToRun?: string) => {
    const q = queryToRun || sql;
    if (!q.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: q })
      });
      const data = await response.json().catch(() => ({ success: false, error: `Request failed (HTTP ${response.status})` }));
      if (data.disabled) {
        setDisabledMessage(data.error);
        return;
      }
      if (!data.success) {
        throw new Error(data.error);
      }
      setResult({
        columns: data.columns || [],
        rows: data.rows || [],
        truncated: Boolean(data.truncated)
      });
    } catch (err: any) {
      setError(err.message || "An error occurred while executing the query.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm h-full">
      {/* Console Header */}
      <div className="flex justify-between items-center bg-gray-50/50 px-5 py-3.5 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <Database size={15} className="text-indigo-600" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-800">SQL Query Console</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
          <span className="text-[10px] font-mono text-gray-400 font-medium">In-browser SQLite · read-only</span>
        </div>
      </div>

      {/* Query input and Quick templates */}
      <div className="p-4 bg-white border-b border-gray-100">
        {/* Templates list */}
        <div className="mb-3.5">
          <label className="block text-[10px] font-semibold text-gray-400 uppercase tracking-widest mb-1.5 flex items-center gap-1">
            <HelpCircle size={12} className="text-gray-400" />
            Quick Templates
          </label>
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tmpl) => (
              <button
                key={tmpl.name}
                onClick={() => {
                  setSql(tmpl.sql);
                  handleRunQuery(tmpl.sql);
                }}
                className="px-2.5 py-1 text-[10px] font-medium bg-gray-50 border border-gray-200 hover:border-gray-300 hover:bg-gray-100 text-gray-500 hover:text-gray-800 rounded-lg transition cursor-pointer"
              >
                {tmpl.name}
              </button>
            ))}
          </div>
        </div>

        {/* Text editor box */}
        <div className="relative">
          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            className="w-full bg-gray-50/50 border border-gray-200 focus:bg-white focus:border-indigo-500 rounded-xl p-3 text-xs font-mono text-gray-900 outline-none transition h-32 resize-none placeholder:text-gray-400"
            placeholder="Type a SELECT over nodes, edges, documents..."
          />
          <button
            onClick={() => handleRunQuery()}
            disabled={loading}
            className="absolute bottom-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50 transition shadow-sm"
          >
            {loading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Run Query
          </button>
        </div>
      </div>

      {/* Results Workspace */}
      <div className="flex-1 p-4 overflow-y-auto bg-gray-50/10">
        {disabledMessage && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200/80 text-amber-900 rounded-xl p-3.5 text-xs">
            <Lock size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">SQL Console Disabled</p>
              <p className="mt-0.5 leading-relaxed">{disabledMessage}</p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 bg-rose-50 border border-rose-200/80 text-rose-800 rounded-xl p-3.5 text-xs">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold text-rose-900">Query Failed</p>
              <p className="mt-0.5 font-mono text-[11px] leading-relaxed">{error}</p>
            </div>
          </div>
        )}

        {!disabledMessage && !error && !result && !loading && (
          <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400">
            <Table size={28} className="text-gray-200 mb-2.5" />
            <p className="text-xs">Execute queries on nodes, edges, or documents tables.</p>
            <p className="text-[10px] text-gray-400 mt-1">Try clicking on one of the Quick Templates above.</p>
          </div>
        )}

        {loading && (
          <div className="flex flex-col items-center justify-center py-12 text-gray-400">
            <Loader2 size={24} className="animate-spin text-indigo-600 mb-2" />
            <p className="text-xs">Running DuckDB engine query...</p>
          </div>
        )}

        {!loading && result && (
          <div className="space-y-3">
            <div className="flex justify-between items-center text-[10px] text-gray-400 font-mono">
              <span className="flex items-center gap-1">
                <FileSpreadsheet size={12} className="text-indigo-600" />
                Returned {result.rows.length} rows{result.truncated && " (truncated at row limit)"}
              </span>
              <span>SQLite (sql.js) in your browser</span>
            </div>

            {result.rows.length === 0 ? (
              <div className="text-center py-6 text-gray-400 text-xs border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                Empty set returned.
              </div>
            ) : (
              <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
                <div className="overflow-x-auto max-w-full">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-150">
                        {result.columns.map((col) => (
                          <th key={col} className="p-2.5 text-[10px] font-bold text-gray-500 uppercase tracking-wider font-mono">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {result.rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 transition">
                          {result.columns.map((col) => {
                            const val = row[col];
                            return (
                              <td key={col} className="p-2.5 text-xs text-gray-700 font-mono truncate max-w-xs" title={String(val)}>
                                {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

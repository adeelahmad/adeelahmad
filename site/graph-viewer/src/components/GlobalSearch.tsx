import React, { useState, useEffect, useRef } from "react";
import { 
  Search, 
  Sparkles, 
  FileText, 
  Network, 
  MapPin, 
  User, 
  Building2, 
  ArrowRight, 
  CornerDownLeft, 
  Database,
  Mail,
  FolderOpen,
  Link,
  ChevronRight,
  Command,
  X
} from "lucide-react";
import SourceMeta, { type DocMetadata } from "./SourceMeta";

interface SearchNode {
  id: string;
  namespace_id: string;
  namespace_name: string;
  name: string;
  type: string;
  description: string;
  properties: any;
  score: number;
}

interface SearchDocument {
  id: string;
  namespace_id: string;
  namespace_name: string;
  title: string;
  source_type: string;
  source_url: string;
  content_summary: string;
  score: number;
  metadata?: DocMetadata | null;
}

interface GlobalSearchProps {
  onNavigateNode: (namespaceId: string, nodeId: string) => void;
  onNavigateDocument: (namespaceId: string, docId: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export default function GlobalSearch({ onNavigateNode, onNavigateDocument, isOpen, onClose }: GlobalSearchProps) {
  const [query, setQuery] = useState("");
  const [nodes, setNodes] = useState<SearchNode[]>([]);
  const [documents, setDocuments] = useState<SearchDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
      setSelectedIndex(0);
    } else {
      setQuery("");
      setNodes([]);
      setDocuments([]);
    }
  }, [isOpen]);

  // Debounce API requests for search
  useEffect(() => {
    if (!query.trim()) {
      setNodes([]);
      setDocuments([]);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        const data = await res.json();
        if (data.success) {
          setNodes(data.nodes || []);
          setDocuments(data.documents || []);
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error("Global search failed:", err);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(delayDebounce);
  }, [query]);

  // Combined flat list for keyboard navigation
  const totalResultsCount = nodes.length + documents.length;

  const getSelectedItem = () => {
    if (selectedIndex < nodes.length) {
      return { type: "node", data: nodes[selectedIndex] };
    } else {
      const docIndex = selectedIndex - nodes.length;
      return { type: "document", data: documents[docIndex] };
    }
  };

  // Keyboard navigation & controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % (totalResultsCount || 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + (totalResultsCount || 1)) % (totalResultsCount || 1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (totalResultsCount > 0) {
          const selected = getSelectedItem();
          if (selected.type === "node") {
            const n = selected.data as SearchNode;
            onNavigateNode(n.namespace_id, n.id);
          } else {
            const d = selected.data as SearchDocument;
            onNavigateDocument(d.namespace_id, d.id);
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, selectedIndex, nodes, documents, totalResultsCount]);

  if (!isOpen) return null;

  const getNodeIcon = (type: string) => {
    const lowerType = type.toLowerCase();
    if (lowerType.includes("person") || lowerType.includes("user") || lowerType.includes("employee")) {
      return <User size={14} className="text-blue-500" />;
    }
    if (lowerType.includes("org") || lowerType.includes("company") || lowerType.includes("business")) {
      return <Building2 size={14} className="text-amber-500" />;
    }
    if (lowerType.includes("loc") || lowerType.includes("city") || lowerType.includes("country")) {
      return <MapPin size={14} className="text-emerald-500" />;
    }
    return <Network size={14} className="text-indigo-500" />;
  };

  const getDocIcon = (sourceType: string) => {
    const lowerSource = sourceType.toLowerCase();
    if (lowerSource.includes("gmail") || lowerSource.includes("email")) {
      return <Mail size={14} className="text-red-500" />;
    }
    if (lowerSource.includes("drive") || lowerSource.includes("folder")) {
      return <FolderOpen size={14} className="text-emerald-500" />;
    }
    if (lowerSource.includes("url") || lowerSource.includes("web") || lowerSource.includes("link")) {
      return <Link size={14} className="text-sky-500" />;
    }
    return <FileText size={14} className="text-gray-500" />;
  };

  return (
    <div className="fixed inset-0 bg-gray-950/45 backdrop-blur-md flex items-start justify-center p-4 md:p-12 z-50 animate-fade-in select-none">
      <div 
        className="bg-white border border-gray-200/80 rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[620px] overflow-hidden relative mt-12 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4 shrink-0">
          <Search size={18} className="text-gray-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search entities, custom fields, and documents across the graph..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-gray-950 outline-none placeholder-gray-400 font-medium"
          />
          {loading ? (
            <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
          ) : (
            <kbd className="hidden sm:inline-flex items-center gap-0.5 py-0.5 px-2 bg-gray-50 border border-gray-200 rounded text-[10px] font-bold text-gray-400 font-mono">
              ESC
            </kbd>
          )}
          <button 
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-lg text-gray-400 hover:text-gray-600 transition shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Results Container */}
        <div ref={resultsRef} className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {!query.trim() ? (
            // No Query - Welcome Screen with Tips & Shortcuts
            <div className="py-8 px-4 text-center space-y-4 max-w-md mx-auto">
              <div className="w-12 h-12 bg-indigo-50 border border-indigo-100/50 rounded-2xl flex items-center justify-center mx-auto text-indigo-500 shadow-sm animate-pulse">
                <Command size={22} />
              </div>
              <div className="space-y-1">
                <h3 className="text-xs font-bold text-gray-950 font-display">Global Command Search Menu</h3>
                <p className="text-[11px] text-gray-500 leading-relaxed font-medium">
                  Type a name, tag, custom property, or summary keyword to find instantly across all your distinct research workspaces.
                </p>
              </div>
              
              <div className="border border-gray-100 rounded-xl p-3 bg-gray-50/50 text-left space-y-2 text-[10px] font-medium text-gray-500 leading-normal">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                  <span>Use <b className="text-gray-700">Ctrl+K</b> / <b className="text-gray-700">Cmd+K</b> to open this search anytime</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Type keywords like <span className="font-mono bg-white px-1.5 border border-gray-100 rounded text-gray-700">gmail</span> to inspect specific integrations</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span>Click results to instantly hop between workspaces and node panels</span>
                </div>
              </div>
            </div>
          ) : nodes.length === 0 && documents.length === 0 && !loading ? (
            // No Results Found
            <div className="py-16 text-center text-gray-400 space-y-2">
              <p className="text-xs font-bold">No matches found for "{query}"</p>
              <p className="text-[10px] max-w-xs mx-auto leading-relaxed">
                Check spelling, try simpler terms, or confirm the namespace is not empty.
              </p>
            </div>
          ) : (
            // Search Results Lists
            <div className="space-y-4">
              {/* MATCHED ENTITIES */}
              {nodes.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="px-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Network size={12} />
                    Knowledge Entities ({nodes.length})
                  </h4>
                  <div className="space-y-1">
                    {nodes.map((n, idx) => {
                      const isSelected = idx === selectedIndex;
                      return (
                        <div
                          key={`node-${n.id}`}
                          onClick={() => onNavigateNode(n.namespace_id, n.id)}
                          className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                            isSelected 
                              ? 'bg-indigo-50/85 border-indigo-200 text-indigo-950 shadow-sm' 
                              : 'bg-white hover:bg-gray-50/70 border-gray-100/60 text-gray-700'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="mt-0.5 shrink-0">
                              {getNodeIcon(n.type)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-xs truncate text-gray-900">{n.name}</span>
                                <span className="text-[10px] px-2 py-0.5 bg-gray-100 border border-gray-200/60 rounded font-semibold text-gray-500 uppercase font-mono">{n.type}</span>
                                <span className="text-[9px] font-bold py-0.5 px-1.5 bg-indigo-50 border border-indigo-100/60 text-indigo-600 rounded">📂 {n.namespace_name}</span>
                              </div>
                              {n.description && (
                                <p className="text-[10px] text-gray-400 font-medium truncate mt-1 max-w-[480px]">
                                  {n.description}
                                </p>
                              )}
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 shrink-0 pl-2">
                            {isSelected && (
                              <span className="text-[10px] text-indigo-600 font-semibold flex items-center gap-0.5">
                                jump <CornerDownLeft size={10} />
                              </span>
                            )}
                            <ChevronRight size={13} className="text-gray-300" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* MATCHED DOCUMENTS */}
              {documents.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="px-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
                    <FileText size={12} />
                    Source Documents ({documents.length})
                  </h4>
                  <div className="space-y-1">
                    {documents.map((d, idx) => {
                      const absoluteIndex = nodes.length + idx;
                      const isSelected = absoluteIndex === selectedIndex;
                      return (
                        <div
                          key={`doc-${d.id}`}
                          onClick={() => onNavigateDocument(d.namespace_id, d.id)}
                          className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                            isSelected 
                              ? 'bg-indigo-50/85 border-indigo-200 text-indigo-950 shadow-sm' 
                              : 'bg-white hover:bg-gray-50/70 border-gray-100/60 text-gray-700'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className="mt-0.5 shrink-0">
                              {getDocIcon(d.source_type)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-xs truncate text-gray-900" title={d.title}>{d.metadata?.display_title || d.title}</span>
                                <span className="text-[10px] px-2 py-0.5 bg-gray-100 border border-gray-200/60 rounded font-semibold text-gray-500 uppercase font-mono">{d.source_type}</span>
                                <span className="text-[9px] font-bold py-0.5 px-1.5 bg-indigo-50 border border-indigo-100/60 text-indigo-600 rounded">📂 {d.namespace_name}</span>
                              </div>
                              <SourceMeta metadata={d.metadata} interactive={false} className="mt-1" />
                              {d.content_summary && (
                                <p className="text-[10px] text-gray-400 font-medium truncate mt-1 max-w-[480px]">
                                  {d.content_summary}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pl-2">
                            {isSelected && (
                              <span className="text-[10px] text-indigo-600 font-semibold flex items-center gap-0.5">
                                open <CornerDownLeft size={10} />
                              </span>
                            )}
                            <ChevronRight size={13} className="text-gray-300" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Console Keyboard Actions Tip Footer */}
        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50 text-[10px] font-bold text-gray-400 flex justify-between items-center shrink-0">
          <div className="flex gap-4">
            <span className="flex items-center gap-1">↑↓ <span className="font-normal font-sans">to navigate</span></span>
            <span className="flex items-center gap-1">Enter <span className="font-normal font-sans">to select</span></span>
            <span className="flex items-center gap-1">Esc <span className="font-normal font-sans">to close</span></span>
          </div>
          <div className="flex items-center gap-1 font-mono">
            <Command size={10} /> + K
          </div>
        </div>
      </div>
    </div>
  );
}

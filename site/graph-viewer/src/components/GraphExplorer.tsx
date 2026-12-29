import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import SourceViewer from "./SourceViewer";
import { GraphNode, GraphEdge, Document, Namespace } from "../types";
import EvidenceList from "./EvidenceList";
import SourceMeta, { formatSourceDate, sourceDateOf } from "./SourceMeta";
import { 
  Search, Filter, BookOpen, Layers, CheckCircle2, ChevronRight, Hash, Trash2, ArrowRight, ExternalLink, Calendar,
  MessageSquare, Send, Sparkles, HelpCircle, Download, ChevronDown
} from "lucide-react";

interface GraphExplorerProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  documents: Document[];
  selectedNode: GraphNode | null;
  onSelectNode: (node: GraphNode | null) => void;
  onDeleteNode: (nodeId: string) => void;
  onDeleteDocument: (docId: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  namespaces?: Namespace[];
  currentNamespaceId?: string;
  onUpdateNode?: (nodeId: string, updatedData: { name: string; type: string; description: string; properties: any }) => void;
  onViewFullPage?: (nodeId: string) => void;
}

const formatChatMessage = (text: string) => {
  if (!text) return null;
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return (
    <span className="whitespace-pre-line leading-relaxed">
      {parts.map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={index} className="font-bold text-gray-900">{part.slice(2, -2)}</strong>;
        }
        return part;
      })}
    </span>
  );
};

export default function GraphExplorer({
  nodes,
  edges,
  documents,
  selectedNode,
  onSelectNode,
  onDeleteNode,
  onDeleteDocument,
  searchQuery,
  setSearchQuery,
  namespaces = [],
  currentNamespaceId = "default",
  onUpdateNode,
  onViewFullPage
}: GraphExplorerProps) {
  const [activeSubTab, setActiveSubTab] = useState<'nodes' | 'docs'>('nodes');
  // Source document open in the viewer overlay; nodeId highlights that entity's mentions.
  const [openSource, setOpenSource] = useState<{ namespaceId: string; documentId: string; nodeId: string } | null>(null);
  const openDoc = (doc: Document, nodeId = "") => setOpenSource({ namespaceId: doc.namespace_id || currentNamespaceId || "", documentId: doc.id, nodeId });
  const [showExportDropdown, setShowExportDropdown] = useState(false);

  // Export functions
  const downloadFile = (content: string, filename: string, contentType: string) => {
    const blob = new Blob([content], { type: contentType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    const data = JSON.stringify({ nodes, edges }, null, 2);
    downloadFile(data, `graph-data-${currentNamespaceId}.json`, "application/json");
    setShowExportDropdown(false);
  };

  const handleExportNodesCSV = () => {
    const headers = ["id", "name", "type", "description"];
    const rows = nodes.map(n => [n.id, n.name, n.type, n.description || ""]);
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    downloadFile(csvContent, `graph-nodes-${currentNamespaceId}.csv`, "text/csv;charset=utf-8;");
    setShowExportDropdown(false);
  };

  const handleExportEdgesCSV = () => {
    const headers = ["id", "source_node_id", "target_node_id", "relationship_type", "description"];
    const rows = edges.map(e => [e.id, e.source_node_id, e.target_node_id, e.relationship_type, e.description || ""]);
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    downloadFile(csvContent, `graph-edges-${currentNamespaceId}.csv`, "text/csv;charset=utf-8;");
    setShowExportDropdown(false);
  };

  const handleExportMermaid = () => {
    let output = "graph TD\n";
    nodes.forEach(node => {
      const safeName = node.name.replace(/"/g, '\\"');
      output += `  ${node.id}["${safeName} (${node.type})"]\n`;
    });
    edges.forEach(edge => {
      const safeRel = edge.relationship_type.replace(/"/g, '\\"');
      output += `  ${edge.source_node_id} -->|${safeRel}| ${edge.target_node_id}\n`;
    });
    downloadFile(output, `graph-diagram-${currentNamespaceId}.mmd`, "text/plain");
    setShowExportDropdown(false);
  };
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Edit node states
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editProperties, setEditProperties] = useState<any>({});

  // Reset/populate edit state when selected node changes
  useEffect(() => {
    if (selectedNode) {
      setEditName(selectedNode.name);
      setEditType(selectedNode.type);
      setEditDescription(selectedNode.description || "");
      setEditProperties(selectedNode.properties || {});
    }
    setIsEditing(false);
  }, [selectedNode]);

  // Find configuration of active namespace
  const activeNamespace = namespaces.find(ns => ns.id === currentNamespaceId);
  const allowedEntityTypes = activeNamespace?.entity_types || ["Person", "Organization", "Location"];
  const allowedCustomAttributes = activeNamespace?.custom_attributes || [];

  // Get unique node types
  const uniqueTypes = Array.from(new Set(nodes.map(n => n.type)));

  // Filter nodes based on search and type filter
  const filteredNodes = nodes.filter(node => {
    const matchesSearch = node.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (node.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || node.type === typeFilter;
    return matchesSearch && matchesType;
  });

  // A provisional node (still being extracted) has no stored row yet, so actions that call the API are disabled.
  const isPending = Boolean(selectedNode?.pending_doc_id);

  // Get relationships of the selected node
  const selectedNodeRelationships = selectedNode ? edges.filter(
    e => e.source_node_id === selectedNode.id || e.target_node_id === selectedNode.id
  ) : [];

  // Sidebar dual-tab state
  const [sidebarTab, setSidebarTab] = useState<'details' | 'chat'>('details');
  const [chatMessages, setChatMessages] = useState<{ sender: 'user' | 'bot'; text: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Initialize/reset chatbot greeting when selected node changes
  useEffect(() => {
    if (selectedNode) {
      setChatMessages([
        {
          sender: 'bot',
          text: `Ask about **${selectedNode.name}**: where it appears and what it links to. Answers come from keyword search over this site's text, not from a model.`
        }
      ]);
    } else {
      setChatMessages([]);
    }
    setSidebarTab('details');
  }, [selectedNode]);

  const handleSendChatMessage = async () => {
    if (!chatInput.trim() || isChatLoading) return;
    const userMsg = chatInput.trim();
    setChatInput("");
    setChatMessages(prev => [...prev, { sender: 'user', text: userMsg }]);
    setIsChatLoading(true);

    try {
      const historyPayload = chatMessages.map(msg => ({
        role: msg.sender === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
      }));

      const res = await fetch(`/api/namespaces/${currentNamespaceId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg,
          history: historyPayload,
          selectedNodeId: isPending ? undefined : selectedNode?.id
        })
      });
      const data = await res.json();
      if (data.success) {
        setChatMessages(prev => [...prev, { sender: 'bot', text: data.text }]);
      } else {
        setChatMessages(prev => [...prev, { sender: 'bot', text: `Error: ${data.error}` }]);
      }
    } catch (err: any) {
      setChatMessages(prev => [...prev, { sender: 'bot', text: `Connection error: ${err.message}` }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="flex flex-col bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm h-full">
      {/* Sub-tab selection */}
      <div className="flex bg-gray-50/50 px-4 border-b border-gray-200 justify-between items-center relative">
        <div className="flex">
          <button
            onClick={() => setActiveSubTab('nodes')}
            className={`flex items-center gap-2 py-3 px-3.5 text-xs font-semibold tracking-wide border-b-2 transition duration-150 cursor-pointer ${
              activeSubTab === 'nodes' 
                ? 'border-indigo-600 text-indigo-600 font-bold' 
                : 'border-transparent text-gray-400 hover:text-gray-600'
            }`}
          >
            <Layers size={13} />
            Nodes & Edges ({nodes.length})
          </button>
          <button
            onClick={() => setActiveSubTab('docs')}
            className={`flex items-center gap-2 py-3 px-3.5 text-xs font-semibold tracking-wide border-b-2 transition duration-150 cursor-pointer ${
              activeSubTab === 'docs' 
                ? 'border-indigo-600 text-indigo-600 font-bold' 
                : 'border-transparent text-gray-400 hover:text-gray-600'
            }`}
          >
            <BookOpen size={13} />
            Sources ({documents.length})
          </button>
        </div>

        {/* Export Graph Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowExportDropdown(!showExportDropdown)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-gray-200 hover:border-indigo-500 rounded-lg text-[11px] font-semibold text-gray-600 hover:text-indigo-600 shadow-sm transition duration-150 cursor-pointer"
            title="Export Graph Data"
          >
            <Download size={12} />
            <span>Export</span>
            <ChevronDown size={10} />
          </button>

          {showExportDropdown && (
            <>
              <div 
                className="fixed inset-0 z-20" 
                onClick={() => setShowExportDropdown(false)} 
              />
              <div className="absolute right-0 mt-1.5 w-40 bg-white border border-gray-200 rounded-xl shadow-lg z-30 py-1 font-sans text-xs">
                <button
                  onClick={handleExportJSON}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 hover:text-indigo-600 font-semibold transition cursor-pointer"
                >
                  Export JSON
                </button>
                <button
                  onClick={handleExportNodesCSV}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 hover:text-indigo-600 font-semibold transition cursor-pointer"
                >
                  Export Nodes CSV
                </button>
                <button
                  onClick={handleExportEdgesCSV}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 hover:text-indigo-600 font-semibold transition cursor-pointer"
                >
                  Export Edges CSV
                </button>
                <button
                  onClick={handleExportMermaid}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 hover:text-indigo-600 font-semibold transition cursor-pointer"
                >
                  Export Mermaid.js
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden divide-y md:divide-y-0 md:divide-x divide-gray-200">
        {/* Left Side: Lists */}
        <div className="flex-1 flex flex-col p-4 overflow-y-auto max-h-[500px] md:max-h-full">
          {/* Sub-tab: NODES */}
          {activeSubTab === 'nodes' && (
            <div className="space-y-4 flex-1 flex flex-col min-h-0">
              {/* Search & Filter bar */}
              <div className="space-y-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-3 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search entities, definitions..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-gray-50/50 border border-gray-200 focus:bg-white focus:border-indigo-500 rounded-xl py-2 pl-9 pr-4 text-xs text-gray-900 outline-none transition"
                  />
                </div>

                {/* Category filters */}
                <div className="flex flex-wrap gap-1.5 overflow-x-auto pb-1">
                  <button
                    onClick={() => setTypeFilter("all")}
                    className={`px-2.5 py-1 text-[10px] font-semibold rounded-lg border transition cursor-pointer ${
                      typeFilter === "all"
                        ? "bg-indigo-600 border-indigo-600 text-white"
                        : "bg-gray-50 border-gray-200 text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                    }`}
                  >
                    All Types
                  </button>
                  {uniqueTypes.map(type => (
                    <button
                      key={type}
                      onClick={() => setTypeFilter(type)}
                      className={`px-2.5 py-1 text-[10px] font-semibold rounded-lg border transition cursor-pointer ${
                        typeFilter === type
                          ? "bg-indigo-600 border-indigo-600 text-white"
                          : "bg-gray-50 border-gray-200 text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {/* Node list items */}
              {filteredNodes.length === 0 ? (
                <div className="text-center py-12 text-gray-400 flex-1 flex flex-col justify-center">
                  <p className="text-xs">No matching nodes found.</p>
                </div>
              ) : (
                <div className="space-y-1.5 flex-1 overflow-y-auto max-h-96 pr-1">
                  {filteredNodes.map(node => (
                    <div
                      key={node.id}
                      onClick={() => onSelectNode(node)}
                      className={`flex justify-between items-center p-2.5 rounded-xl cursor-pointer transition text-xs border ${
                        selectedNode?.id === node.id
                          ? "bg-indigo-50/60 border-indigo-200 text-indigo-900 shadow-sm"
                          : "bg-gray-50/50 border-gray-200/80 text-gray-800 hover:bg-gray-100/60"
                      }`}
                    >
                      <div className="min-w-0 pr-4">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold truncate">{node.name}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 border rounded font-mono uppercase font-bold tracking-wide ${
                            selectedNode?.id === node.id
                              ? "bg-indigo-100 text-indigo-700 border-indigo-200"
                              : "bg-gray-100 text-gray-600 border-gray-200"
                          }`}>{node.type}</span>
                        </div>
                        {node.description && (
                          <p className="text-[10px] text-gray-400 truncate mt-1 leading-relaxed">{node.description}</p>
                        )}
                      </div>
                      <ChevronRight size={13} className="text-gray-400 shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sub-tab: SOURCES (Documents) */}
          {activeSubTab === 'docs' && (
            <div className="space-y-3 flex-1 overflow-y-auto">
              {documents.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <p className="text-xs">No source documents imported yet.</p>
                </div>
              ) : (
                documents.map(doc => (
                  <div key={doc.id} className="bg-gray-50/30 border border-gray-100 rounded-xl p-3.5 space-y-2 hover:border-gray-200 transition shadow-sm">
                    <div className="flex justify-between items-start">
                      <div className="min-w-0 pr-4">
                        <button type="button" onClick={() => openDoc(doc)} className="flex items-center gap-2 min-w-0 text-left cursor-pointer group" title={`Open source: ${doc.title}`}>
                          <BookOpen size={14} className="text-indigo-600 shrink-0" />
                          <h4 className="text-xs font-semibold text-gray-800 truncate group-hover:text-indigo-700 group-hover:underline">{doc.metadata?.display_title || doc.title}</h4>
                        </button>
                        <div className="flex items-center gap-2 text-[10px] text-gray-400 font-mono mt-1">
                          <span className="uppercase font-semibold">{doc.source_type}</span>
                          {doc.source_url && !doc.metadata?.source_url && (
                            <a href={doc.source_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-0.5 text-indigo-600 hover:underline">
                              <ExternalLink size={10} /> Link
                            </a>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => onDeleteDocument(doc.id)}
                        className="p-1 text-gray-400 hover:text-red-500 rounded hover:bg-gray-100 transition cursor-pointer"
                        title="Delete Source & associated edges"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <SourceMeta metadata={doc.metadata} expandable />
                    {doc.content_summary && (
                      <p className="text-[11px] text-gray-500 leading-relaxed bg-gray-50/50 border border-gray-100 p-2 rounded-lg">
                        {doc.content_summary}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Right Side: Selected Details Panel */}
        <div className="w-full md:w-[340px] bg-gray-50/20 p-4 shrink-0 flex flex-col justify-between h-full border-l border-gray-100 min-h-0">
          {selectedNode ? (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Sidebar Tabs */}
              <div className="flex bg-gray-100 p-1 rounded-xl mb-4 shrink-0">
                <button
                  onClick={() => setSidebarTab('details')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    sidebarTab === 'details'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <Layers size={13} />
                  Details
                </button>
                <button
                  onClick={() => setSidebarTab('chat')}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                    sidebarTab === 'chat'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <MessageSquare size={13} className={sidebarTab === 'chat' ? 'text-white' : 'text-indigo-500'} />
                  Ask
                </button>
              </div>

              {/* Sidebar Content */}
              {sidebarTab === 'details' ? (
                isEditing ? (
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-0">
                    <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                      <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider font-mono">Edit Entity</h3>
                      <button
                        onClick={() => setIsEditing(false)}
                        className="text-xs font-bold text-gray-400 hover:text-gray-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="space-y-3">
                      {/* Name Input */}
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">Name</label>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg py-1.5 px-3 text-xs text-gray-900 outline-none focus:border-indigo-500 transition font-medium"
                        />
                      </div>

                      {/* Type Selection */}
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">Category / Type</label>
                        <select
                          value={editType}
                          onChange={(e) => setEditType(e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg py-1.5 px-3 text-xs text-gray-900 outline-none focus:border-indigo-500 transition font-medium cursor-pointer"
                        >
                          {allowedEntityTypes.map((t, i) => (
                            <option key={i} value={t}>{t}</option>
                          ))}
                          {!allowedEntityTypes.includes(editType) && (
                            <option value={editType}>{editType}</option>
                          )}
                        </select>
                      </div>

                      {/* Description Input */}
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">Description</label>
                        <textarea
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                          rows={3}
                          className="w-full bg-white border border-gray-200 rounded-lg py-1.5 px-3 text-xs text-gray-900 outline-none focus:border-indigo-500 transition leading-relaxed font-medium resize-none"
                        />
                      </div>

                      {/* Custom Attributes Input Fields */}
                      {allowedCustomAttributes.length > 0 && (
                        <div className="space-y-2.5 pt-2 border-t border-gray-100">
                          <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Custom Attributes</h4>
                          {allowedCustomAttributes.map((attr, idx) => (
                            <div key={idx} className="space-y-1">
                              <label className="block text-[10px] font-semibold text-gray-500">{attr}</label>
                              <input
                                type="text"
                                value={editProperties[attr] || ""}
                                onChange={(e) => {
                                  setEditProperties((prev: any) => ({
                                    ...prev,
                                    [attr]: e.target.value
                                  }));
                                }}
                                className="w-full bg-white border border-gray-200 rounded-lg py-1.5 px-3 text-xs text-gray-900 outline-none focus:border-indigo-500 transition"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => setIsEditing(false)}
                        className="flex-1 px-3 py-1.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-600 rounded-lg text-xs font-semibold cursor-pointer transition"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          if (onUpdateNode) {
                            onUpdateNode(selectedNode.id, {
                              name: editName,
                              type: editType,
                              description: editDescription,
                              properties: editProperties
                            });
                          }
                          setIsEditing(false);
                        }}
                        className="flex-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold cursor-pointer transition shadow-sm"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col min-h-0 justify-between">
                    <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-0">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                            {selectedNode.name}
                          </h3>
                          <span className="inline-block text-[10px] px-2 py-0.5 mt-1.5 bg-indigo-50 border border-indigo-100 font-mono text-indigo-600 font-semibold uppercase tracking-wider rounded-md">
                            {selectedNode.type}
                          </span>
                          {isPending && (
                            <span className="inline-block ml-1.5 text-[10px] px-2 py-0.5 mt-1.5 bg-amber-50 border border-amber-200 text-amber-700 font-semibold rounded-md" title="Still being extracted; actions are available once the document is saved">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {onUpdateNode && (
                            <button
                              onClick={() => setIsEditing(true)}
                              disabled={isPending}
                              className="disabled:opacity-40 disabled:cursor-not-allowed px-2 py-1 bg-white border border-gray-200 text-gray-500 hover:text-indigo-600 rounded-lg hover:bg-gray-50 transition cursor-pointer text-[10px] font-semibold shadow-sm"
                              title="Edit entity properties"
                            >
                              Edit
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteNode(selectedNode.id)}
                            disabled={isPending}
                            className="disabled:opacity-40 disabled:cursor-not-allowed p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-gray-100 transition cursor-pointer"
                            title="Remove Node"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {selectedNode.description && (
                        <div className="space-y-1">
                          <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Definition / Role</h4>
                          <p className="text-xs text-gray-700 bg-white p-3 rounded-xl border border-gray-200 shadow-sm leading-relaxed">
                            {selectedNode.description}
                          </p>
                        </div>
                      )}

                      {(() => {
                        // Sources of this entity: its own source document plus the documents of its relationships.
                        const ids = new Set<string>([selectedNode.source_document_id, ...edges.filter(e => e.source_node_id === selectedNode.id || e.target_node_id === selectedNode.id).map(e => e.source_document_id)].filter((x): x is string => Boolean(x)));
                        const docs = documents.filter(d => ids.has(d.id));
                        if (!docs.length) return null;
                        const dates = docs.map(d => sourceDateOf(d.metadata)).filter((x): x is string => Boolean(x)).sort();
                        return (
                          <div className="space-y-1">
                            <p className="text-[11px] text-gray-600">
                              <b>{docs.length} source{docs.length > 1 ? "s" : ""}</b>{dates.length ? ` · ${formatSourceDate(dates[0])}${dates.length > 1 && dates.at(-1) !== dates[0] ? ` – ${formatSourceDate(dates.at(-1))}` : ""}` : ""}
                            </p>
                            <ul className="space-y-0.5 max-h-40 overflow-y-auto">
                              {docs.map(d => (
                                <li key={d.id}>
                                  <button type="button" onClick={() => openDoc(d, selectedNode.id)} className="w-full flex items-center gap-1.5 text-left text-[11px] text-indigo-700 hover:underline cursor-pointer" title={d.title}>
                                    <BookOpen size={11} className="shrink-0" />
                                    <span className="truncate">{d.metadata?.display_title ?? d.title}</span>
                                    <span className="ml-auto shrink-0 text-gray-400">{formatSourceDate(sourceDateOf(d.metadata)) ?? "undated"}</span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })()}
                      {currentNamespaceId && !isPending && <EvidenceList key={`node-${selectedNode.id}`} namespaceId={currentNamespaceId} kind="nodes" id={selectedNode.id} />}

                      {/* Custom Attributes list */}
                      {allowedCustomAttributes.length > 0 && (
                        <div className="space-y-1.5 bg-gray-50/50 p-3 rounded-xl border border-gray-200/60 text-xs">
                          <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono mb-2">Properties</h4>
                          {allowedCustomAttributes.map((attr, idx) => {
                            const val = selectedNode.properties?.[attr];
                            return (
                              <div key={idx} className="flex justify-between items-start py-0.5 border-b border-gray-100/50 last:border-0">
                                <span className="text-gray-500 font-medium">{attr}</span>
                                <span className="font-semibold text-gray-800 text-right max-w-[150px] break-words">
                                  {val || <span className="text-gray-300 italic font-normal">empty</span>}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Linked Semantic connections */}
                      <div className="space-y-2">
                        <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">
                          Linked Connections ({selectedNodeRelationships.length})
                        </h4>
                        
                        {selectedNodeRelationships.length === 0 ? (
                          <p className="text-[11px] text-gray-400 italic">No connected relationships.</p>
                        ) : (
                          <div className="space-y-1.5">
                            {selectedNodeRelationships.map(edge => {
                              const isSource = edge.source_node_id === selectedNode.id;
                              const neighborId = isSource ? edge.target_node_id : edge.source_node_id;
                              const neighborNode = nodes.find(n => n.id === neighborId);

                              return (
                                <div key={edge.id} className="p-2.5 bg-white border border-gray-100 rounded-xl text-xs space-y-1 hover:border-gray-200 shadow-sm transition">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-semibold text-gray-800">
                                      {isSource ? "Self" : neighborNode?.name || "Unknown"}
                                    </span>
                                    <ArrowRight size={11} className="text-indigo-500 shrink-0" />
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded font-mono uppercase">
                                      {edge.relationship_type}
                                    </span>
                                    <ArrowRight size={11} className="text-indigo-500 shrink-0" />
                                    <span className="font-semibold text-gray-800">
                                      {isSource ? neighborNode?.name || "Unknown" : "Self"}
                                    </span>
                                  </div>
                                  {edge.description && (
                                    <p className="text-[10px] text-gray-500 font-medium leading-relaxed mt-0.5">
                                      "{edge.description}"
                                    </p>
                                  )}
                                  {currentNamespaceId && <EvidenceList key={`edge-${edge.id}`} namespaceId={currentNamespaceId} kind="edges" id={edge.id} />}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* VIEW FULL PAGE BUTTON */}
                    {onViewFullPage && (
                      <button
                        onClick={() => onViewFullPage(selectedNode.id)}
                        disabled={isPending}
                        className="disabled:opacity-40 disabled:cursor-not-allowed w-full mt-4 flex items-center justify-center gap-2 py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer transition shadow-md hover:shadow-lg hover:shadow-indigo-100 border border-transparent shrink-0"
                      >
                        <BookOpen size={13} />
                        View Full Page
                      </button>
                    )}
                  </div>
                )
              ) : (
                /* Chatbot Tab Content */
                <div className="flex-1 flex flex-col min-h-0 justify-between">
                  {/* Messages container */}
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 mb-3 scrollbar-thin">
                    {chatMessages.map((msg, index) => (
                      <div
                        key={index}
                        className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3 py-2 text-[11px] leading-relaxed shadow-sm ${
                            msg.sender === 'user'
                              ? 'bg-indigo-600 text-white rounded-tr-none font-medium'
                              : 'bg-white border border-gray-100 text-gray-700 rounded-tl-none'
                          }`}
                        >
                          {msg.sender === 'bot' ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 mb-1 border-b border-gray-50 pb-0.5">
                                <Sparkles size={10} className="text-indigo-500 shrink-0" />
                                <span className="text-[9px] font-mono font-bold text-indigo-600 uppercase tracking-wider">Graph search</span>
                              </div>
                              <div className="text-gray-700 text-[11px] leading-normal font-normal">
                                {formatChatMessage(msg.text)}
                              </div>
                            </div>
                          ) : (
                            formatChatMessage(msg.text)
                          )}
                        </div>
                      </div>
                    ))}
                    {isChatLoading && (
                      <div className="flex justify-start">
                        <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-none px-3.5 py-2 text-xs shadow-sm max-w-[85%] flex items-center gap-2">
                          <div className="flex gap-1">
                            <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                            <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                            <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                          </div>
                          <span className="text-[10px] text-gray-400 font-medium italic animate-pulse">Searching the graph...</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Input area */}
                  <div className="flex gap-2 pt-2 border-t border-gray-100 bg-transparent shrink-0">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSendChatMessage();
                      }}
                      placeholder="Ask the graph about anything..."
                      className="flex-1 bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 outline-none focus:border-indigo-500 transition shadow-sm font-medium"
                    />
                    <button
                      onClick={handleSendChatMessage}
                      disabled={isChatLoading || !chatInput.trim()}
                      className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl shadow-md transition cursor-pointer shrink-0"
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 text-gray-400">
              <Layers size={32} className="text-gray-200 mb-2.5" />
              <p className="text-xs leading-relaxed max-w-[240px] mx-auto">Select any node on the graph canvas or in the list to reveal full semantic details and connections.</p>
            </div>
          )}

          {/* App Metadata / Credits */}
          <div className="border-t border-gray-100 pt-3 mt-6 text-center shrink-0">
            <span className="text-[9px] font-mono text-gray-400 block">Public site data • Runs in your browser</span>
          </div>
        </div>
      </div>
          {openSource && openSource.namespaceId && createPortal(
        <div className="fixed inset-0 z-[1000] bg-black/40 flex justify-end" onClick={() => setOpenSource(null)}>
          <div className="w-full max-w-3xl h-full bg-white shadow-2xl" onClick={e => e.stopPropagation()}>
            <SourceViewer key={`${openSource.documentId}:${openSource.nodeId}`} namespaceId={openSource.namespaceId} documentId={openSource.documentId} nodeId={openSource.nodeId} onClose={() => setOpenSource(null)} />
          </div>
        </div>,
        document.body
      )}
</div>
  );
}

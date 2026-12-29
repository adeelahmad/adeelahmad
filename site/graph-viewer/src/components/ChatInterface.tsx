import React, { useState, useEffect, useRef } from "react";
import { 
  Send, 
  Sparkles, 
  Loader2, 
  MessageSquare, 
  Network, 
  Database, 
  HelpCircle, 
  ArrowRight, 
  Bot, 
  User,
  Table,
  List,
  Compass,
  Zap,
  BookOpen
} from "lucide-react";

interface ChatMessage {
  id: string;
  conversation_id: string;
  sender: string;
  text: string;
  created_at: string;
}

interface ChatInterfaceProps {
  namespaceId: string;
  conversationId: string | null;
  selectedNodeId: string | null;
  onRefreshConversations: () => void;
  onNavigateToVisual: () => void;
}

// Robust, stunning custom renderer for markdown-like text (handles lists, bold, blockquotes, and tables)
const RichMessageRenderer = ({ text }: { text: string }) => {
  if (!text) return null;

  // Render Table if markdown table format is detected
  const renderTable = (lines: string[]) => {
    const tableRows = lines.map(line => {
      const cells = line.split("|").map(c => c.trim()).filter((_, i, arr) => i > 0 && i < arr.length - 1);
      return cells;
    });

    if (tableRows.length < 2) return null;

    const headers = tableRows[0];
    const dataRows = tableRows.slice(2); // Skip separator row

    return (
      <div className="my-4 overflow-x-auto border border-gray-200/80 rounded-xl shadow-sm bg-white">
        <table className="min-w-full divide-y divide-gray-150 text-[11px] leading-relaxed">
          <thead className="bg-gray-50/75">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="px-3.5 py-2 text-left font-bold text-gray-700 tracking-tight uppercase">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {dataRows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-gray-50/50 transition duration-100">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3.5 py-2 text-gray-600 font-medium whitespace-pre-wrap">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const lines = text.split("\n");
  const parsedElements: React.ReactNode[] = [];
  let currentTableLines: string[] = [];
  let isInsideTable = false;

  const parseLineBolding = (lineText: string) => {
    const parts = lineText.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={index} className="font-bold text-gray-950">{part.slice(2, -2)}</strong>;
      }
      return part;
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Table Detection
    if (line.trim().startsWith("|")) {
      isInsideTable = true;
      currentTableLines.push(line);
      continue;
    } else {
      if (isInsideTable) {
        const tbl = renderTable(currentTableLines);
        if (tbl) parsedElements.push(<div key={`table-${i}`}>{tbl}</div>);
        currentTableLines = [];
        isInsideTable = false;
      }
    }

    const trimmed = line.trim();

    // Bullet points
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const content = trimmed.substring(2);
      parsedElements.push(
        <div key={i} className="flex items-start gap-2.5 my-1 text-[12px] leading-relaxed text-gray-700 font-medium ml-3">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 shrink-0" />
          <span className="flex-1">{parseLineBolding(content)}</span>
        </div>
      );
    }
    // Numbered lists
    else if (/^\d+\.\s/.test(trimmed)) {
      const match = trimmed.match(/^(\d+)\.\s(.*)/);
      if (match) {
        const num = match[1];
        const content = match[2];
        parsedElements.push(
          <div key={i} className="flex items-start gap-2.5 my-1 text-[12px] leading-relaxed text-gray-700 font-medium ml-3">
            <span className="text-indigo-600 font-bold shrink-0 text-xs min-w-[12px]">{num}.</span>
            <span className="flex-1">{parseLineBolding(content)}</span>
          </div>
        );
      }
    }
    // Headers (### or ##)
    else if (trimmed.startsWith("### ")) {
      parsedElements.push(
        <h4 key={i} className="text-xs font-bold text-gray-900 mt-4 mb-1.5 tracking-tight uppercase flex items-center gap-1.5 font-display">
          {parseLineBolding(trimmed.substring(4))}
        </h4>
      );
    }
    else if (trimmed.startsWith("## ")) {
      parsedElements.push(
        <h3 key={i} className="text-sm font-bold text-gray-950 mt-5 mb-2.5 tracking-tight font-display border-b border-gray-100 pb-1">
          {parseLineBolding(trimmed.substring(3))}
        </h3>
      );
    }
    // Blockquotes
    else if (trimmed.startsWith("> ")) {
      parsedElements.push(
        <blockquote key={i} className="border-l-3 border-indigo-500 bg-indigo-50/30 px-3.5 py-2 my-2.5 rounded-r-xl text-[11px] font-medium italic text-gray-600 leading-relaxed">
          {parseLineBolding(trimmed.substring(2))}
        </blockquote>
      );
    }
    // Standard paragraph line
    else {
      if (trimmed === "") {
        parsedElements.push(<div key={i} className="h-2" />);
      } else {
        parsedElements.push(
          <p key={i} className="text-[12px] leading-relaxed text-gray-700 font-medium my-1.5 whitespace-pre-wrap">
            {parseLineBolding(line)}
          </p>
        );
      }
    }
  }

  // Fallback cleanup if table ended at last line
  if (isInsideTable) {
    const tbl = renderTable(currentTableLines);
    if (tbl) parsedElements.push(<div key="table-end">{tbl}</div>);
  }

  return <div className="space-y-0.5">{parsedElements}</div>;
};

export default function ChatInterface({ 
  namespaceId, 
  conversationId, 
  selectedNodeId, 
  onRefreshConversations,
  onNavigateToVisual
}: ChatInterfaceProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingMessages, setFetchingMessages] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);

  // Fetch messages when conversationId changes
  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      return;
    }

    const fetchMessages = async () => {
      setFetchingMessages(true);
      try {
        const res = await fetch(`/api/namespaces/${namespaceId}/chat_conversations/${conversationId}/messages`);
        const data = await res.json();
        if (data.success) {
          setMessages(data.data || []);
        }
      } catch (err) {
        console.error("Failed to load chat messages:", err);
      } finally {
        setFetchingMessages(false);
      }
    };

    fetchMessages();
  }, [conversationId, namespaceId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    // Scroll only the thread, never the site page around the viewer.
    const box = threadEndRef.current?.parentElement?.closest<HTMLElement>(".overflow-y-auto");
    box?.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const handleSendMessage = async (customText?: string) => {
    const queryText = customText || input;
    if (!queryText.trim() || loading || !conversationId) return;

    if (!customText) {
      setInput("");
    }

    // Pessimistically add user message first to look lightning fast
    const tempUserMsg: ChatMessage = {
      id: "temp_usr_" + Date.now(),
      conversation_id: conversationId,
      sender: "user",
      text: queryText.trim(),
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMsg]);
    setLoading(true);

    try {
      const res = await fetch(`/api/namespaces/${namespaceId}/chat_conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: queryText.trim(),
          selectedNodeId: selectedNodeId
        })
      });
      const data = await res.json();
      if (data.success) {
        // Refresh entire message history to get real IDs and database-validated timestamps
        const histRes = await fetch(`/api/namespaces/${namespaceId}/chat_conversations/${conversationId}/messages`);
        const histData = await histRes.json();
        if (histData.success) {
          setMessages(histData.data || []);
        }
        onRefreshConversations();
      } else {
        const tempBotErr: ChatMessage = {
          id: "temp_err_" + Date.now(),
          conversation_id: conversationId,
          sender: "bot",
          text: `An error occurred: ${data.error || "Unable to retrieve response."}`,
          created_at: new Date().toISOString()
        };
        setMessages(prev => [...prev, tempBotErr]);
      }
    } catch (err: any) {
      const tempBotErr: ChatMessage = {
        id: "temp_err_" + Date.now(),
        conversation_id: conversationId,
        sender: "bot",
        text: `Network connection failed: ${err.message}`,
        created_at: new Date().toISOString()
      };
      setMessages(prev => [...prev, tempBotErr]);
    } finally {
      setLoading(false);
    }
  };

  const suggestionCards = [
    {
      title: "Trace a skill",
      description: "Where a skill was used and what it connects to.",
      prompt: "Where was Kubernetes used?",
      icon: <Network size={16} className="text-indigo-500" />
    },
    {
      title: "A project",
      description: "What a project is and which skills it uses.",
      prompt: "What does Agent Gateway for Banking use?",
      icon: <Database size={16} className="text-emerald-500" />
    },
    {
      title: "Writing",
      description: "Passages from the blog posts and talks.",
      prompt: "What has Adeel written about language models?",
      icon: <BookOpen size={16} className="text-amber-500" />
    },
    {
      title: "The big picture",
      description: "The themes everything is filed under.",
      prompt: "Give me an overview of the main themes.",
      icon: <Sparkles size={16} className="text-indigo-600 animate-pulse" />
    }
  ];

  return (
    <div className="flex flex-col bg-white border border-gray-200/80 rounded-2xl shadow-sm h-full overflow-hidden select-none">
      {/* Active Conversation Title Header */}
      <div className="flex justify-between items-center px-6 py-4 border-b border-gray-100 shrink-0 bg-gray-50/40">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-sm">
            <MessageSquare size={15} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-gray-900 truncate font-display">Chat with the graph</h3>
            <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider mt-0.5">Namespace Agent: {namespaceId}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onNavigateToVisual}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 border border-indigo-100 hover:bg-indigo-100/65 text-indigo-600 rounded-lg text-[10px] font-bold transition cursor-pointer"
          >
            <Network size={12} />
            <span>Go to Graph</span>
          </button>
        </div>
      </div>

      {/* Messages Thread panel */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {fetchingMessages ? (
          <div className="h-full flex flex-col items-center justify-center space-y-2">
            <Loader2 size={24} className="text-indigo-500 animate-spin" />
            <p className="text-[11px] font-bold text-gray-400">Loading conversation history...</p>
          </div>
        ) : !conversationId ? (
          // Welcome Screen: No Active Chat
          <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6 py-12">
            <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-100/50 flex items-center justify-center text-indigo-500 shadow-md animate-pulse">
              <Bot size={30} />
            </div>
            <div className="space-y-2">
              <h1 className="text-base font-extrabold text-gray-950 font-display tracking-tight">Create or Select a Conversation</h1>
              <p className="text-xs text-gray-500 leading-relaxed font-medium">
                Welcome to your dedicated research chat environment! Use the sidebar to summon past intelligence logs, or click <b>"New Chat"</b> to initiate a fresh session.
              </p>
            </div>
          </div>
        ) : messages.length === 0 ? (
          // Empty Chat: Suggestion Grid
          <div className="max-w-3xl mx-auto space-y-10 py-8">
            {/* Elegant Header Card */}
            <div className="text-center space-y-2.5">
              <h2 className="text-lg font-black text-gray-950 tracking-tight font-display flex items-center justify-center gap-2">
                Ask the <span className="bg-gradient-to-r from-indigo-600 to-indigo-500 bg-clip-text text-transparent">graph</span>
              </h2>
              <p className="text-xs text-gray-500 font-medium leading-normal max-w-md mx-auto">
                Ask about the skills, work, writing and readings on this site. There is no model: answers are sentences found by keyword search, with where they came from.
              </p>
            </div>

            {/* Prompt Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-4">
              {suggestionCards.map((card, idx) => (
                <div 
                  key={idx}
                  onClick={() => handleSendMessage(card.prompt)}
                  className="p-4 bg-gray-50 border border-gray-150 rounded-2xl hover:border-indigo-200 hover:bg-indigo-50/10 cursor-pointer transition-all duration-150 text-left flex gap-3.5 shadow-sm group"
                >
                  <div className="w-9 h-9 rounded-xl bg-white border border-gray-200/50 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition">
                    {card.icon}
                  </div>
                  <div className="space-y-1 flex-1">
                    <h4 className="text-xs font-bold text-gray-950 group-hover:text-indigo-600 transition font-display">{card.title}</h4>
                    <p className="text-[10px] text-gray-400 font-medium leading-relaxed">{card.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          // Message History Thread
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              return (
                <div 
                  key={msg.id}
                  className={`flex gap-4 items-start ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {/* Avatar */}
                  {!isUser && (
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-sm">
                      <Bot size={15} />
                    </div>
                  )}

                  {/* Bubble */}
                  <div className={`max-w-[85%] rounded-2xl px-4.5 py-3 border text-left shadow-sm ${
                    isUser 
                      ? "bg-indigo-600 border-indigo-700 text-white" 
                      : "bg-white border-gray-150 text-gray-800"
                  }`}>
                    {/* Role header */}
                    <div className="flex justify-between items-center mb-1 gap-4">
                      <span className={`text-[9px] font-bold uppercase tracking-wider ${isUser ? "text-indigo-200" : "text-indigo-600"}`}>
                        {isUser ? "You" : "Graph search"}
                      </span>
                      <span className="text-[8px] opacity-40 font-mono font-medium">
                        {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* Content */}
                    {isUser ? (
                      <p className="text-[12px] leading-relaxed whitespace-pre-wrap font-medium">{msg.text}</p>
                    ) : (
                      <RichMessageRenderer text={msg.text} />
                    )}
                  </div>

                  {isUser && (
                    <div className="w-8 h-8 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-600 shrink-0 shadow-sm">
                      <User size={15} />
                    </div>
                  )}
                </div>
              );
            })}

            {/* AI Generation Loading Indicator */}
            {loading && (
              <div className="flex gap-4 items-start justify-start">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0 shadow-sm">
                  <Bot size={15} className="animate-pulse text-indigo-500" />
                </div>
                <div className="max-w-[85%] bg-gray-50/50 border border-gray-150 rounded-2xl px-5 py-3.5 text-left shadow-sm flex items-center gap-3">
                  <Loader2 size={14} className="text-indigo-500 animate-spin" />
                  <span className="text-[11px] font-bold text-gray-400">Searching the graph...</span>
                </div>
              </div>
            )}
            <div ref={threadEndRef} />
          </div>
        )}
      </div>

      {/* Floating Rounded Input Bar */}
      {conversationId && (
        <div className="px-6 py-4.5 border-t border-gray-100 bg-gray-50/30 shrink-0">
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="max-w-3xl mx-auto flex items-center gap-2 relative bg-white border border-gray-200 rounded-2xl shadow-md p-1.5 focus-within:border-indigo-500 transition duration-150"
          >
            <div className="pl-3 text-indigo-500 shrink-0">
              <Sparkles size={16} className={loading ? "animate-spin" : "animate-pulse"} />
            </div>
            <input
              type="text"
              disabled={loading || !conversationId}
              placeholder="Ask anything about relationships, search nodes, trace custom attributes..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 bg-transparent text-xs font-semibold outline-none py-2 px-1 text-gray-900 placeholder-gray-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim() || !conversationId}
              className="p-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl disabled:opacity-40 disabled:hover:bg-indigo-600 transition cursor-pointer shadow-sm"
              title="Transmit Query"
            >
              <Send size={14} />
            </button>
          </form>
          <div className="text-center mt-2.5">
            <p className="text-[9px] font-bold text-gray-400">
              Keyword search over this site's public text, in your browser. Chats stay in this browser.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

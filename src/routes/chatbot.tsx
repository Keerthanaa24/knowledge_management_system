"use client";

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Bot, Send, Plus, MessageSquare, Edit2, RotateCcw, Square,
  ChevronLeft, ChevronRight, Trash2, User as UserIcon
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PageTransition } from "@/components/PageTransition";
import { api } from "@/services/api";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Conversation {
  id: string;
  title: string;
  docId?: string;
  messages: Message[];
  regenerateCount?: number;
  regenerationHistory?: string[];
  currentAnswer?: string;
  displayedHistoryIndex?: number;
}

type ChatSearch = { docId?: string; docTitle?: string };

export const Route = createFileRoute("/chatbot")({
  validateSearch: (s: Record<string, unknown>): ChatSearch => ({
    docId: typeof s.docId === "string" ? s.docId : undefined,
    docTitle: typeof s.docTitle === "string" ? s.docTitle : undefined,
  }),
  component: ChatbotPage,
});

function ChatbotPage() {
  const { docId, docTitle } = Route.useSearch();
  const processedDocIdsRef = useRef<Set<string>>(new Set());

  const defaultConv: Conversation = {
    id: "default",
    title: "General Assistant",
    messages: [{ role: "assistant", content: "Hello! I'm the Nordia Assistant. Ask me about company policies, SAP procedures, or any uploaded document." }],
    regenerateCount: 0,
    regenerationHistory: [],
    currentAnswer: "Hello! I'm the Nordia Assistant. Ask me about company policies, SAP procedures, or any uploaded document.",
    displayedHistoryIndex: 0,
  };

  const [conversations, setConversations] = useState<Conversation[]>([defaultConv]);
  const [activeConvId, setActiveConvId] = useState<string | null>("default");
  const [convsLoaded, setConvsLoaded] = useState(false);
  const [isCreatingDocConv, setIsCreatingDocConv] = useState(false);

  // ── Load conversation list once ──
  useEffect(() => {
    api.get<{ id: string; title: string; doc_id?: number }[]>("/chat/conversations")
      .then(list => {
        const convs: Conversation[] = list.map(c => ({
          id: c.id,
          title: c.title,
          docId: c.doc_id ? `doc-${c.doc_id}` : undefined,
          messages: [],
          regenerateCount: 0,
          regenerationHistory: [],
          currentAnswer: "",
          displayedHistoryIndex: 0,
        }));
        setConversations(prev => {
          // Keep the default conversation and any already added document conversations
          const existingIds = new Set(prev.map(c => c.id));
          const merged = convs.filter(c => !existingIds.has(c.id)).concat(prev);
          return merged;
        });
        setConvsLoaded(true);
        if (convs.length > 0 && !docId) {
          setActiveConvId(convs[0].id);
          // Load messages of first conversation if not loaded
          const firstConv = convs[0];
          if (firstConv.id !== "default" && firstConv.messages.length === 0) {
            api.get<{ messages: Message[]; regeneration_history?: string[] }>(`/chat/conversations/${firstConv.id}`)
              .then(details => {
                const cleaned = details.messages.map(m => ({ ...m, content: m.content.replace(/\*\*/g, "") }));
                const history = details.regeneration_history || [];
                const currentAnswer = cleaned.length && cleaned[cleaned.length - 1].role === "assistant" ? cleaned[cleaned.length - 1].content : "";
                setConversations(prevConv => prevConv.map(c => c.id === firstConv.id ? {
                  ...c,
                  messages: cleaned,
                  regenerationHistory: history,
                  currentAnswer,
                  displayedHistoryIndex: history.length,
                  regenerateCount: history.length,
                } : c));
              }).catch(() => { });
          }
        }
      })
      .catch(() => setConvsLoaded(true));
  }, []);

  // ── Handle incoming document (fast – starts immediately) ──
  useEffect(() => {
    if (!docId || !docTitle || !convsLoaded) return;
    if (processedDocIdsRef.current.has(docId)) return;
    processedDocIdsRef.current.add(docId);

    setIsCreatingDocConv(true);
    const numericId = parseInt(docId.replace("doc-", "")) || null;

    // Immediately show a placeholder conversation
    const tempConvId = `temp-${Date.now()}`;
    const placeholderConv: Conversation = {
      id: tempConvId,
      title: docTitle,
      docId,
      messages: [{ role: "assistant", content: "Reading document…" }],
      regenerateCount: 0,
      regenerationHistory: [],
      currentAnswer: "",
      displayedHistoryIndex: 0,
    };
    setConversations(prev => [placeholderConv, ...prev]);
    setActiveConvId(tempConvId);

    api.post<{ summary: string; conversation_id: string }>("/chat/summarize", {
      doc_id: numericId,
      title: docTitle,
      description: ""
    })
      .then(res => {
        const realConv: Conversation = {
          id: res.conversation_id,
          title: docTitle,
          docId,
          messages: [{ role: "assistant", content: res.summary + "\n\nAsk me anything about this document!" }],
          regenerateCount: 0,
          regenerationHistory: [],
          currentAnswer: res.summary,
          displayedHistoryIndex: 0,
        };
        setConversations(prev => {
          // Remove placeholder and add real conversation, avoid duplicates
          const filtered = prev.filter(c => c.id !== tempConvId && c.id !== res.conversation_id);
          return [realConv, ...filtered];
        });
        setActiveConvId(res.conversation_id);
        setIsCreatingDocConv(false);
      })
      .catch(() => {
        // Fallback with simple message
        const fallbackConvId = `conv-${Date.now()}`;
        const fallbackConv: Conversation = {
          id: fallbackConvId,
          title: docTitle,
          docId,
          messages: [{ role: "assistant", content: `I've read the document **${docTitle}**. Ask me anything about it!` }],
          regenerateCount: 0,
          regenerationHistory: [],
          currentAnswer: "",
          displayedHistoryIndex: 0,
        };
        setConversations(prev => {
          const filtered = prev.filter(c => c.id !== tempConvId && c.id !== fallbackConvId);
          return [fallbackConv, ...filtered];
        });
        setActiveConvId(fallbackConvId);
        setIsCreatingDocConv(false);
      });
  }, [docId, docTitle, convsLoaded]);

  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeConv = conversations.find(c => c.id === activeConvId);
  const messages = activeConv?.messages || [];
  const regenerateCount = activeConv?.regenerateCount || 0;
  const regenerationHistory = activeConv?.regenerationHistory || [];
  const displayedHistoryIndex = activeConv?.displayedHistoryIndex ?? 0;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  // Load conversation details when selected
  useEffect(() => {
    if (!activeConvId || activeConvId === "default" || activeConvId.startsWith("temp-")) return;
    const conv = conversations.find(c => c.id === activeConvId);
    if (conv && conv.messages.length === 0) {
      api.get<{ messages: Message[]; regeneration_history?: string[] }>(`/chat/conversations/${activeConvId}`)
        .then(res => {
          const cleaned = res.messages.map(m => ({ ...m, content: m.content.replace(/\*\*/g, "") }));
          const history = res.regeneration_history || [];
          const currentAnswer = cleaned.length && cleaned[cleaned.length - 1].role === "assistant"
            ? cleaned[cleaned.length - 1].content
            : "";
          setConversations(prev =>
            prev.map(c => c.id === activeConvId ? {
              ...c,
              messages: cleaned,
              regenerationHistory: history,
              currentAnswer,
              displayedHistoryIndex: history.length,
              regenerateCount: history.length,
            } : c)
          );
        });
    }
  }, [activeConvId, conversations]);

  // -------- Send / Regenerate / Edit --------
  const sendMessage = async (questionOverride?: string, isRegenerate = false) => {
    const question = questionOverride || input.trim();
    if (!question || !activeConvId) return;

    abortControllerRef.current?.abort();
    abortControllerRef.current = new AbortController();

    const currentEditIndex = editingIndex;
    const convId = activeConvId;
    const conv = conversations.find(c => c.id === convId);

    setConversations(prev =>
      prev.map(c => {
        if (c.id !== convId) return c;
        const msgs = [...c.messages];
        const history = [...(c.regenerationHistory || [])];

        if (currentEditIndex !== null && currentEditIndex < msgs.length) {
          msgs.splice(currentEditIndex);
          msgs.push({ role: "user", content: question });
          msgs.push({ role: "assistant", content: "" });
          return { ...c, messages: msgs, regenerationHistory: [], currentAnswer: "", displayedHistoryIndex: 0, regenerateCount: 0 };
        }

        if (isRegenerate) {
          const last = msgs[msgs.length - 1];
          if (last && last.role === "assistant" && last.content) {
            history.push(last.content);
          }
          msgs[msgs.length - 1] = { role: "assistant", content: "" };
        } else {
          msgs.push({ role: "user", content: question });
          msgs.push({ role: "assistant", content: "" });
          return { ...c, messages: msgs, regenerationHistory: [], currentAnswer: "", displayedHistoryIndex: 0, regenerateCount: 0 };
        }

        return { ...c, messages: msgs, regenerationHistory: history, displayedHistoryIndex: history.length, regenerateCount: history.length };
      })
    );

    setInput("");
    setEditingIndex(null);
    setIsThinking(true);

    const docIdString = conv?.docId;
    const numericId = docIdString ? parseInt(docIdString.replace("doc-", "")) || null : null;

    try {
      const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api";
      const isEdit = currentEditIndex !== null;
      const url = isEdit ? `${API_BASE}/chat/conversations/${convId}/edit` : `${API_BASE}/chat/query/stream`;
      const body = isEdit
        ? JSON.stringify({ original_index: currentEditIndex, new_question: question })
        : JSON.stringify({
          question,
          doc_id: numericId,
          conversation_id: convId.startsWith("default") || convId.startsWith("temp-") ? null : convId,
          temperature: isRegenerate ? 0.9 : 0.0,
        });

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("access_token") || ""}`,
        },
        body,
        signal: abortControllerRef.current.signal,
      });

      if (isEdit) {
        if (!response.ok) throw new Error("Edit failed");
        const data = await response.json();
        setConversations(prev =>
          prev.map(c =>
            c.id === convId
              ? { ...c, messages: [...c.messages, { role: "assistant", content: data.answer.replace(/\*\*/g, "") }], regenerationHistory: [], currentAnswer: data.answer, displayedHistoryIndex: 0, regenerateCount: 0 }
              : c
          )
        );
        setIsThinking(false);
        return;
      }

      // -------- Streaming --------
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No reader");

      const decoder = new TextDecoder();
      let rawBuffer = "";
      let fullAnswer = "";

      const flushToState = () => {
        const clean = fullAnswer.replace(/\*\*/g, "");
        setConversations(prev =>
          prev.map(c => {
            if (c.id !== convId) return c;
            const msgs = [...c.messages];
            const last = msgs[msgs.length - 1];
            if (last && last.role === "assistant") last.content = clean;
            return { ...c, messages: msgs, currentAnswer: clean };
          })
        );
      };

      let animationId: number | null = null;
      const scheduleFlush = () => {
        if (animationId === null) {
          animationId = requestAnimationFrame(() => {
            flushToState();
            animationId = null;
          });
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        rawBuffer += decoder.decode(value, { stream: true });

        const parts = rawBuffer.split("\n\n");
        rawBuffer = parts.pop() || "";

        for (const part of parts) {
          if (!part.trim()) continue;
          const lines = part.split("\n");
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const payload = line.slice(6);
            if (!payload) continue;
            try {
              const data = JSON.parse(payload);
              if (data.token) {
                fullAnswer += data.token;
                scheduleFlush();
              } else if (data.done) {
                if (animationId) cancelAnimationFrame(animationId);
                flushToState();
                setIsThinking(false);

                const newConvId = data.conversation_id;
                if (newConvId && newConvId !== convId) {
                  setConversations(prev => {
                    const updated = prev.map(c =>
                      c.id === convId ? { ...c, id: newConvId, title: question.slice(0, 50) } : c
                    );
                    if (!updated.find(c => c.id === newConvId)) {
                      const oldConv = prev.find(c => c.id === convId);
                      if (oldConv) {
                        return [oldConv, ...updated.filter(c => c.id !== convId)];
                      }
                    }
                    return updated;
                  });
                  setActiveConvId(newConvId);
                } else if (conv && conv.title === "New Chat") {
                  setConversations(prev =>
                    prev.map(c => (c.id === convId ? { ...c, title: question.slice(0, 50) } : c))
                  );
                }

                const currentConv = conversations.find(c => c.id === convId);
                const currentHistory = currentConv?.regenerationHistory || [];
                api.post(`/chat/conversations/${convId}/history`, { history: currentHistory }).catch(() => { });
              } else if (data.error) {
                throw new Error(data.error);
              }
            } catch (e) {
              console.warn("SSE parse error:", e);
            }
          }
        }
      }
      if (animationId) cancelAnimationFrame(animationId);
      flushToState();
    } catch (err: any) {
      if (err.name === "AbortError") return;
      setIsThinking(false);
      setConversations(prev =>
        prev.map(c =>
          c.id === convId
            ? { ...c, messages: [...c.messages, { role: "assistant", content: "Sorry, I couldn't process your request." }] }
            : c
        )
      );
    }
  };

  const stopGeneration = () => {
    abortControllerRef.current?.abort();
    setIsThinking(false);
  };

  const startEdit = (index: number, content: string) => {
    setInput(content);
    setEditingIndex(index);
  };

  const regenerate = () => {
    const conv = conversations.find(c => c.id === activeConvId);
    if (!conv) return;
    const msgs = conv.messages;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") {
        sendMessage(msgs[i].content, true);
        return;
      }
    }
  };

  const goToHistory = (index: number) => {
    if (!activeConvId) return;
    setConversations(prev =>
      prev.map(c => {
        if (c.id !== activeConvId) return c;
        const history = c.regenerationHistory || [];
        if (index < 0 || index > history.length) return c;
        const msgs = [...c.messages];
        if (msgs.length && msgs[msgs.length - 1].role === "assistant") {
          msgs[msgs.length - 1] = {
            role: "assistant",
            content: index === history.length ? (c.currentAnswer || "") : history[index],
          };
        }
        return { ...c, messages: msgs, displayedHistoryIndex: index };
      })
    );
  };

  const newConversation = () => {
    const newConvId = `conv-${Date.now()}`;
    const newConv: Conversation = {
      id: newConvId, title: "New Chat", messages: [],
      regenerateCount: 0, regenerationHistory: [], currentAnswer: "", displayedHistoryIndex: 0,
    };
    setConversations(prev => [newConv, ...prev]);
    setActiveConvId(newConvId);
  };

  const deleteConversation = async (convId: string) => {
    if (!confirm("Delete this conversation permanently?")) return;
    try {
      await api.del(`/chat/conversations/${convId}`);
      setConversations(prev => prev.filter(c => c.id !== convId));
      if (activeConvId === convId) {
        const remaining = conversations.filter(c => c.id !== convId);
        setActiveConvId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch {
      // ignore
    }
  };

  return (
    <PageTransition>
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(20,200,200,0.25); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(20,200,200,0.45); }
      `}</style>

      <div className="h-[calc(100vh-4rem)] flex">
        {/* ---- Sidebar ---- */}
        <div className="w-72 flex flex-col relative">
          <div className="absolute -inset-2 bg-gradient-to-br from-teal-500/30 via-cyan-400/15 to-blue-500/25 blur-2xl rounded-2xl pointer-events-none" />

          <div className="relative flex flex-col h-full border border-teal-500/20 rounded-r-2xl bg-gradient-to-b from-[#0a0a14]/95 to-[#0d1b2a]/95 backdrop-blur-xl shadow-2xl shadow-teal-500/10">
            <div className="p-4 border-b border-teal-500/15 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-teal-200/80 uppercase tracking-widest">Chats</h2>
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                onClick={newConversation}
                className="p-1.5 rounded-lg bg-teal-500/15 text-teal-300 hover:bg-teal-500/30 hover:text-teal-200 transition-all duration-300 shadow-lg shadow-teal-500/10"
              >
                <Plus className="w-4 h-4" />
              </motion.button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5 custom-scrollbar">
              {conversations.length === 0 ? (
                <div className="p-4 text-center text-teal-200/30 text-sm">No conversations yet</div>
              ) : (
                conversations.map(conv => (
                  <motion.div
                    key={conv.id}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3 }}
                    className="group relative"
                  >
                    <button
                      onClick={() => setActiveConvId(conv.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all duration-300 border-l-4 ${conv.id === activeConvId
                        ? "bg-teal-500/20 border-teal-400 text-teal-100 font-semibold shadow-lg shadow-teal-500/10"
                        : "border-transparent text-teal-200/70 hover:bg-teal-500/10 hover:border-teal-500/30 hover:text-teal-100"
                        }`}
                    >
                      <MessageSquare className={`w-4 h-4 shrink-0 ${conv.id === activeConvId ? "text-teal-400" : "text-teal-300/60"}`} />
                      <div className="text-sm truncate flex-1">{conv.title}</div>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteConversation(conv.id); }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-500/20 rounded-lg transition-all duration-200"
                      title="Delete conversation"
                    >
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </button>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ---- Main Chat Area ---- */}
        <div className="flex-1 flex flex-col bg-gradient-to-br from-[#0d1a2f]/70 to-[#0f1f35]/50 backdrop-blur-sm">
          {activeConvId ? (
            <>
              <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                {messages.length === 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-center text-teal-200/40 mt-32"
                  >
                    <motion.div
                      animate={{ y: [0, -8, 0] }}
                      transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                    >
                      <Bot className="w-20 h-20 mx-auto mb-4 text-teal-400/60" />
                    </motion.div>
                    <p className="text-2xl font-semibold text-teal-100">Nordia Assistant</p>
                    <p className="text-sm mt-2 text-teal-300/50">Ask anything about SAP, policies, or documents.</p>
                  </motion.div>
                )}
                {messages.map((msg, i) => (
                  <div key={`${activeConvId}-${i}`}>
                    <motion.div
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 * i }}
                      className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {msg.role === "assistant" && (
                        <Avatar className="w-9 h-9 shrink-0 ring-2 ring-teal-500/30 shadow-lg shadow-teal-500/20">
                          <AvatarFallback className="bg-gradient-to-br from-teal-600 to-cyan-500 text-white">
                            <Bot className="w-5 h-5" />
                          </AvatarFallback>
                        </Avatar>
                      )}
                      <div
                        className={`max-w-2xl px-5 py-3 rounded-2xl shadow-lg ${msg.role === "user"
                          ? "bg-gradient-to-br from-teal-600 to-cyan-500 text-white shadow-teal-500/20"
                          : "bg-[#1a2940]/80 backdrop-blur-md border border-teal-500/20 text-teal-100"
                          }`}
                      >
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      </div>
                      {msg.role === "user" && (
                        <Avatar className="w-9 h-9 shrink-0 ring-2 ring-teal-500/20">
                          <AvatarFallback className="bg-gradient-to-br from-teal-500/30 to-cyan-500/20 text-teal-200">
                            <UserIcon className="w-4 h-4" />
                          </AvatarFallback>
                        </Avatar>
                      )}
                    </motion.div>
                    {msg.role === "user" && (
                      <div className="flex justify-end mt-1">
                        <button
                          onClick={() => startEdit(i, msg.content)}
                          className="text-xs text-teal-200 font-bold hover:text-teal-100 flex items-center gap-1 transition-colors"
                        >
                          <Edit2 className="w-3 h-3" /> Edit
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {!isThinking && messages.length > 0 && messages[messages.length - 1].role === "assistant" && (
                  <div className="flex items-center justify-between text-sm font-bold text-teal-300/80 px-2 mt-2">
                    <div className="flex items-center gap-2">
                      <button onClick={regenerate} className="flex items-center gap-1.5 hover:text-teal-200 transition-colors">
                        <RotateCcw className="w-4 h-4" /> Regenerate
                      </button>
                      {regenerateCount > 0 && (
                        <span className="text-teal-300/60">({regenerateCount} time{regenerateCount > 1 ? "s" : ""})</span>
                      )}
                    </div>
                    {regenerationHistory.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => goToHistory(displayedHistoryIndex - 1)}
                          disabled={displayedHistoryIndex <= 0}
                          className="p-1 hover:bg-teal-500/10 rounded-md disabled:opacity-30 transition-all"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm">
                          {displayedHistoryIndex + 1}/{regenerationHistory.length + 1}
                        </span>
                        <button
                          onClick={() => goToHistory(displayedHistoryIndex + 1)}
                          disabled={displayedHistoryIndex >= regenerationHistory.length}
                          className="p-1 hover:bg-teal-500/10 rounded-md disabled:opacity-30 transition-all"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {isThinking && (
                  <div className="flex gap-3 items-center">
                    <Avatar className="w-9 h-9 shrink-0 ring-2 ring-teal-500/30 shadow-lg shadow-teal-500/20">
                      <AvatarFallback className="bg-gradient-to-br from-teal-600 to-cyan-500 text-white">
                        <Bot className="w-5 h-5" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex gap-1.5 items-center px-5 py-3 rounded-2xl bg-[#1a2940]/80 backdrop-blur-md border border-teal-500/20">
                      <motion.span
                        className="w-2 h-2 rounded-full bg-teal-400"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1.2, repeat: Infinity, delay: 0 }}
                      />
                      <motion.span
                        className="w-2 h-2 rounded-full bg-teal-400"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1.2, repeat: Infinity, delay: 0.2 }}
                      />
                      <motion.span
                        className="w-2 h-2 rounded-full bg-teal-400"
                        animate={{ opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 1.2, repeat: Infinity, delay: 0.4 }}
                      />
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* ---- Input area ---- */}
              <div className="border-t border-teal-500/15 p-4 backdrop-blur-md bg-[#0b1120]/60">
                <div className="flex gap-3 max-w-3xl mx-auto">
                  <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="flex gap-3 flex-1">
                    <Input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={editingIndex !== null ? "Edit your message…" : "Ask Nordia Assistant…"}
                      className="flex-1 bg-white/5 border border-teal-500/20 text-white placeholder:text-teal-300/40 focus:border-teal-400/60 focus:ring-2 focus:ring-teal-400/20 rounded-xl px-4 py-2.5 transition-all duration-300 backdrop-blur-sm"
                    />
                    <motion.button
                      type="submit"
                      disabled={!input.trim() || isThinking}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-500 text-white font-medium shadow-lg shadow-teal-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300"
                    >
                      <Send className="w-4 h-4" />
                    </motion.button>
                  </form>
                  {isThinking && (
                    <motion.button
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      onClick={stopGeneration}
                      className="px-4 py-2.5 rounded-xl border border-teal-500/30 text-teal-300 hover:bg-teal-500/10 transition-all duration-300 backdrop-blur-sm"
                    >
                      <Square className="w-4 h-4" />
                    </motion.button>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-teal-200/40">
              <p className="text-lg">Select a conversation or start a new one</p>
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
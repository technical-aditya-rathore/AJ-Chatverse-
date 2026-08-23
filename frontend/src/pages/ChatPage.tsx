import { useEffect, useRef, useState } from "react";
import { Sidebar } from "../components/Sidebar";
import { MessageBubble } from "../components/MessageBubble";
import { ChatInput, type PendingAttachment } from "../components/ChatInput";
import { api } from "../lib/api";
import type { Conversation, Message } from "../types";

export function ChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    refreshConversations();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function refreshConversations(selectId?: string) {
    const { conversations } = await api.listConversations();
    setConversations(conversations);
    if (selectId) {
      selectConversation(selectId);
    } else if (!activeId && conversations.length > 0) {
      selectConversation(conversations[0].id);
    }
  }

  async function selectConversation(id: string) {
    setActiveId(id);
    const { conversation } = await api.getConversation(id);
    setMessages(conversation.messages ?? []);
  }

  async function handleNewConversation() {
    const { conversation } = await api.createConversation();
    setConversations((prev) => [conversation, ...prev]);
    setActiveId(conversation.id);
    setMessages([]);
  }

  async function handleDelete(id: string) {
    await api.deleteConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  }

  async function handleSend(text: string, attachments: PendingAttachment[]) {
    let conversationId = activeId;
    if (!conversationId) {
      const { conversation } = await api.createConversation();
      conversationId = conversation.id;
      setActiveId(conversationId);
      setConversations((prev) => [conversation, ...prev]);
    }

    const userMessage: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    const assistantMessage: Message = {
      id: `temp-assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setStreaming(true);
    setError(null);

    await api.streamChat(
      conversationId,
      text,
      (chunk) => {
        setActiveTool(null);
        setMessages((prev) => {
          const copy = [...prev];
          const last = copy[copy.length - 1];
          copy[copy.length - 1] = { ...last, content: last.content + chunk };
          return copy;
        });
      },
      () => {
        setStreaming(false);
        setActiveTool(null);
        refreshConversations(conversationId!);
      },
      (msg) => {
        setStreaming(false);
        setActiveTool(null);
        setError(msg);
      },
      attachments.map((a) => ({ name: a.name, mediaType: a.mediaType, data: a.data })),
      (tool) => setActiveTool(tool)
    );
  }

  return (
    <div className="flex h-screen bg-surface-900">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={selectConversation}
        onNew={handleNewConversation}
        onDelete={handleDelete}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      {sidebarOpen && <button className="fixed inset-0 z-20 bg-black/60 md:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center justify-between border-b border-surface-800 bg-surface-900/95 px-4 backdrop-blur sm:px-6">
          <button onClick={() => setSidebarOpen(true)} className="mr-3 text-xl text-gray-400 md:hidden" aria-label="Open navigation">☰</button>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-accent-500">Private AI workspace</p>
            <h1 className="display-font mt-1 text-lg text-gray-100">
              {conversations.find((conversation) => conversation.id === activeId)?.title ?? "New conversation"}
            </h1>
          </div>
          <div className="hidden text-right text-xs text-gray-500 sm:block">
            <p>Ask, explore, create</p>
            <p className="mt-1 text-gray-600">Your thoughts, in one place.</p>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-[radial-gradient(circle_at_top_right,rgba(220,101,68,0.08),transparent_32%)]">
          {messages.length === 0 ? (
            <div className="rise-in mx-auto flex h-full max-w-3xl flex-col justify-center px-5 py-12 sm:px-6 sm:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-accent-500">Good to see you</p>
              <h2 className="display-font mt-4 max-w-xl text-4xl leading-tight text-gray-100 sm:text-5xl">
                What will we make sense of today?
              </h2>
              <p className="mt-5 max-w-lg text-sm leading-6 text-gray-500">
                Bring a question, a document, or a half-formed idea. ChatVerse is ready to help you shape it.
              </p>
              <div className="mt-8 grid max-w-xl gap-3 text-sm text-gray-400 sm:grid-cols-3">
                {['Draft an idea', 'Summarize a file', 'Solve a problem'].map((prompt) => (
                  <div key={prompt} className="rounded-lg border border-surface-700 bg-surface-800/40 px-3 py-3">{prompt}</div>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => <MessageBubble key={m.id} message={m} />)
          )}
          <div ref={bottomRef} />
        </div>

        {activeTool && (
          <p className="px-4 pb-1 text-xs text-accent-500">
            {activeTool === "calculator" ? "Calculating..." : activeTool === "get_weather" ? "Checking weather..." : `Using ${activeTool}...`}
          </p>
        )}
        {error && <p className="mx-4 mb-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}

        <ChatInput onSend={handleSend} disabled={streaming} />
        <footer className="border-t border-surface-800 bg-surface-950 px-4 py-3 text-center text-xs font-semibold tracking-wide text-gray-300">
          <span className="credit-line">Copyright 2026 · Designed and developed by Aditya Kumar Jha</span>
        </footer>
      </main>
    </div>
  );
}

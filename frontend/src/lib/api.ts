import type { Conversation, RagDocument, User } from "../types";

const apiOrigin = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env.VITE_API_URL
  ?? "https://aj-chatverse-backend.onrender.com";
const BASE = `${apiOrigin}/api`;

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? "Request failed");
  }
  return res.json();
}

export const api = {
  async signup(email: string, password: string, name?: string) {
    const res = await fetch(`${BASE}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });
    return handle<{ token: string; user: User }>(res);
  },

  async login(email: string, password: string) {
    const res = await fetch(`${BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return handle<{ token: string; user: User }>(res);
  },

  async googleLogin(credential: string) {
    const res = await fetch(`${BASE}/auth/google`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    return handle<{ token: string; user: User }>(res);
  },

  async guestLogin() {
    const res = await fetch(`${BASE}/auth/guest`, { method: "POST" });
    return handle<{ token: string; user: User }>(res);
  },

  async listConversations() {
    const res = await fetch(`${BASE}/conversations`, { headers: authHeaders() });
    return handle<{ conversations: Conversation[] }>(res);
  },

  async getConversation(id: string) {
    const res = await fetch(`${BASE}/conversations/${id}`, { headers: authHeaders() });
    return handle<{ conversation: Conversation }>(res);
  },

  async createConversation() {
    const res = await fetch(`${BASE}/conversations`, { method: "POST", headers: authHeaders() });
    return handle<{ conversation: Conversation }>(res);
  },

  async deleteConversation(id: string) {
    const res = await fetch(`${BASE}/conversations/${id}`, { method: "DELETE", headers: authHeaders() });
    if (!res.ok) throw new Error("Failed to delete conversation");
  },

  async listDocuments() {
    const res = await fetch(`${BASE}/documents`, { headers: authHeaders() });
    return handle<{ documents: RagDocument[] }>(res);
  },

  async uploadDocument(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${BASE}/documents`, { method: "POST", headers: authHeaders(), body: formData });
    return handle<{ document: RagDocument }>(res);
  },

  async deleteDocument(id: string) {
    const res = await fetch(`${BASE}/documents/${id}`, { method: "DELETE", headers: authHeaders() });
    if (!res.ok) throw new Error("Failed to delete document");
  },

  // Streams assistant text via SSE, invoking onChunk as tokens arrive. onToolUse
  // fires when the model calls a client tool (calculator/get_weather) so the UI
  // can show a "using X..." indicator while it resolves.
  async streamChat(
    conversationId: string,
    message: string,
    onChunk: (text: string) => void,
    onDone: () => void,
    onError: (msg: string) => void,
    attachments?: { name: string; mediaType: string; data: string }[],
    onToolUse?: (tool: string) => void
  ) {
    const res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ conversationId, message, attachments }),
    });

    if (!res.ok || !res.body) {
      const body = await res.json().catch(() => ({ error: "Stream failed to start" }));
      onError(body.error ?? "Stream failed to start");
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const payload = JSON.parse(line.slice(6));
        if (payload.type === "chunk") onChunk(payload.text);
        else if (payload.type === "done") onDone();
        else if (payload.type === "error") onError(payload.message);
        else if (payload.type === "tool_use") onToolUse?.(payload.tool);
      }
    }
  },
};

export interface User {
  id: string;
  email: string;
  name?: string | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages?: Message[];
}

export interface RagDocument {
  id: string;
  filename: string;
  mimeType: string;
  status: "processing" | "ready" | "failed";
  createdAt: string;
}

import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import type { RagDocument } from "../types";

export function DocumentsPanel() {
  const [documents, setDocuments] = useState<RagDocument[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    const { documents } = await api.listDocuments();
    setDocuments(documents);
  }

  // Poll while any document is still processing, so status flips to "ready" without a manual refresh.
  useEffect(() => {
    if (!documents.some((d) => d.status === "processing")) return;
    const interval = setInterval(refresh, 2500);
    return () => clearInterval(interval);
  }, [documents]);

  async function handleUpload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const { document } = await api.uploadDocument(file);
        setDocuments((prev) => [document, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    await api.deleteDocument(id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  }

  return (
    <div className="border-t border-surface-800 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-gray-500">Documents</span>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="text-xs text-accent-500 hover:underline disabled:opacity-50"
        >
          {uploading ? "Uploading..." : "+ Upload"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,.csv"
          multiple
          className="hidden"
          onChange={(e) => handleUpload(e.target.files)}
        />
      </div>

      {error && <p className="mb-2 text-xs text-red-400">{error}</p>}

      <div className="max-h-36 space-y-1 overflow-y-auto">
        {documents.length === 0 && <p className="text-xs text-gray-600">Upload a file to ground answers</p>}
        {documents.map((doc) => (
          <div key={doc.id} className="group flex items-center justify-between rounded-md px-2 py-2 text-xs hover:bg-surface-800">
            <span className="flex items-center gap-1.5 truncate">
              <StatusDot status={doc.status} />
              <span className="truncate text-gray-300">{doc.filename}</span>
            </span>
            <span className="mr-1 shrink-0 text-[10px] text-gray-600">{doc.status}</span><button
              onClick={() => handleDelete(doc.id)}
              className="hidden text-gray-500 hover:text-red-400 group-hover:block"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: RagDocument["status"] }) {
  const color = status === "ready" ? "bg-green-500" : status === "failed" ? "bg-red-500" : "bg-yellow-500 animate-pulse";
  return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color}`} />;
}

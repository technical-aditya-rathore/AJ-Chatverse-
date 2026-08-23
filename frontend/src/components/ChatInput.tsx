import { useRef, useState, type KeyboardEvent } from "react";

export interface PendingAttachment {
  name: string;
  mediaType: string;
  data: string; // base64
  previewUrl: string;
}

interface Props {
  onSend: (text: string, attachments: PendingAttachment[]) => void;
  disabled?: boolean;
}

export function ChatInput({ onSend, disabled }: Props) {
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFiles(files: FileList | null) {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string; // data:mime;base64,....
        const base64 = result.split(",")[1];
        setAttachments((prev) => [
          ...prev,
          { name: file.name, mediaType: file.type, data: base64, previewUrl: result },
        ]);
      };
      reader.readAsDataURL(file);
    });
  }

  function submit() {
    if (!text.trim() && attachments.length === 0) return;
    onSend(text.trim(), attachments);
    setText("");
    setAttachments([]);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <div className="border-t border-surface-800 bg-surface-950 p-4">
      {attachments.length > 0 && (
        <div className="mb-2 flex gap-2">
          {attachments.map((a, i) => (
            <div key={i} className="relative">
              {a.mediaType.startsWith("image/") ? (
                <img src={a.previewUrl} className="h-16 w-16 rounded-lg object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-surface-800 text-xs text-gray-400">
                  {a.name.slice(0, 8)}
                </div>
              )}
              <button
                onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                className="absolute -right-1 -top-1 rounded-full bg-surface-700 px-1 text-xs text-white"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2 rounded-xl bg-surface-800 p-2">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="rounded-lg px-2 py-2 text-gray-400 hover:bg-surface-700"
          title="Attach image"
          type="button"
        >
          📎
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message ChatVerse..."
          rows={1}
          className="max-h-40 flex-1 resize-none bg-transparent py-2 text-sm text-white outline-none placeholder:text-gray-500"
        />
        <button
          onClick={submit}
          disabled={disabled}
          className="rounded-lg bg-accent-600 px-4 py-2 text-sm font-medium hover:bg-accent-500 disabled:opacity-40"
          type="button"
        >
          Send
        </button>
      </div>
    </div>
  );
}

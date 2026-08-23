import { useRef, useState, type KeyboardEvent } from "react";

interface SpeechRecognitionEvent extends Event { results: { [index: number]: { [index: number]: { transcript: string } } } }
interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
}
interface SpeechRecognitionConstructor { new (): SpeechRecognitionInstance }
declare global { interface Window { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor } }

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
  const [listening, setListening] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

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

  function toggleVoice() {
    if (listening) { recognitionRef.current?.stop(); return; }
    const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => setText((current) => `${current}${current ? " " : ""}${event.results[0][0].transcript}`);
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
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

      <div className="flex items-end gap-1 rounded-xl border border-surface-700 bg-surface-800 p-2 shadow-lg shadow-black/10 sm:gap-2">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="rounded-lg px-1.5 py-2 text-gray-400 hover:bg-surface-700 sm:px-2"
          title="Attach image"
          type="button"
        >
          📎
        </button>
        <button
          onClick={toggleVoice}
          className={`rounded-lg px-1.5 py-2 text-gray-400 hover:bg-surface-700 hover:text-white sm:px-2 ${listening ? "bg-accent-600/20 text-accent-500" : ""}`}
          title={listening ? "Stop voice input" : "Use voice input"}
          type="button"
          aria-label={listening ? "Stop voice input" : "Use voice input"}
        >
          {listening ? "■" : "◉"}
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
          className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-2 text-sm text-white outline-none placeholder:text-gray-500"
        />
        <button
          onClick={submit}
          disabled={disabled}
          className="rounded-lg bg-accent-600 px-3 py-2 text-sm font-medium hover:bg-accent-500 disabled:opacity-40 sm:px-4"
          type="button"
        >
          Send
        </button>
      </div>
    </div>
  );
}

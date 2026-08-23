import type { Conversation } from "../types";
import { useAuth } from "../hooks/useAuth";
import { DocumentsPanel } from "./DocumentsPanel";

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ conversations, activeId, onSelect, onNew, onDelete, open = true, onClose }: Props) {
  const { user, logout } = useAuth();

  return (
    <aside className={`${open ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-30 flex w-[min(88vw,18rem)] flex-col border-r border-surface-800 bg-surface-950 text-white shadow-2xl transition-transform duration-300 md:static md:w-72 md:translate-x-0 md:shadow-none`}>
      <div className="flex items-center justify-between border-b border-surface-800 px-5 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-600 text-sm font-bold tracking-tight text-white shadow-lg shadow-accent-600/20">
            AJ
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white md:hidden" aria-label="Close menu">×</button>
          <div>
            <p className="display-font text-lg leading-none">ChatVerse</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-gray-500">Workspace</p>
          </div>
        </div>
      </div>

      <div className="p-4">
        <button
          onClick={onNew}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-accent-600/50 bg-accent-600/10 py-2.5 text-sm text-accent-500 hover:bg-accent-600/20"
        >
          <span className="text-lg leading-none">+</span> New chat
        </button>
      </div>

      <div className="px-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-600">Recent conversations</div>
      <div className="flex-1 overflow-y-auto px-3">
        {conversations.map((c) => (
          <div
            key={c.id}
            className={`group mb-1 flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm ${
              c.id === activeId ? "bg-surface-800" : "hover:bg-surface-800/60"
            }`}
            onClick={() => onSelect(c.id)}
          >
            <span className="truncate">{c.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(c.id);
              }}
              className="hidden text-gray-500 hover:text-red-400 group-hover:block"
              title="Delete conversation"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <DocumentsPanel />

      <div className="border-t border-surface-800 p-4">
        <div className="flex items-center justify-between text-xs text-gray-400">
          <span className="truncate">{user?.email}</span>
          <button onClick={logout} className="ml-2 text-gray-500 hover:text-accent-500">
            Exit
          </button>
        </div>
      </div>
    </aside>
  );
}

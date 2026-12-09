"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";

type Toast = {
  id: number;
  kind: "success" | "error";
  text: string;
  detail?: string;
  // Shown as an Undo button for UNDO_MS; resolves when the undo has been saved.
  undo?: () => Promise<void>;
};
type Show = (t: Omit<Toast, "id">) => void;

const UNDO_MS = 8000;
const ToastContext = createContext<Show>(() => {});

// Every change in the admin reports back here, so you always know it took effect (or why it didn't).
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback<Show>((t) => {
    const id = next.current++;
    setToasts((all) => [...all.slice(-2), { ...t, id }]);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDone={() => dismiss(t.id)} show={show} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDone, show }: { toast: Toast; onDone: () => void; show: Show }) {
  const [undoing, setUndoing] = useState(false);
  const [paused, setPaused] = useState(false);
  // A new toast re-renders the list; keep the timer from restarting when that happens.
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (paused || undoing) return;
    const ms = toast.kind === "error" ? 12000 : toast.undo ? UNDO_MS : 4000;
    const timer = setTimeout(() => done.current(), ms);
    return () => clearTimeout(timer);
  }, [paused, undoing, toast]);

  async function undo() {
    if (!toast.undo) return;
    setUndoing(true);
    try {
      await toast.undo();
      show({ kind: "success", text: "Undone. The previous version is back." });
    } catch (e) {
      show({ kind: "error", text: "Couldn't undo", detail: e instanceof Error ? e.message : String(e) });
    }
    onDone();
  }

  return (
    <div
      className={`toast is-${toast.kind}`}
      role={toast.kind === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="toast-icon" aria-hidden>
        {toast.kind === "success" ? "✓" : "!"}
      </span>
      <div className="toast-body">
        <p className="toast-text">{toast.text}</p>
        {toast.detail && <p className="toast-detail">{toast.detail}</p>}
      </div>
      {toast.undo && (
        <button type="button" className="toast-action" onClick={undo} disabled={undoing}>
          {undoing ? "Undoing…" : "Undo"}
        </button>
      )}
      <button type="button" className="toast-close" onClick={onDone} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

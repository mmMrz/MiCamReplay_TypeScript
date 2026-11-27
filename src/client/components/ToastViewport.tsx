import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";

export type ToastTone = "info" | "success" | "error";

interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
}

export function useToasts() {
  const nextIdRef = useRef(1);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = nextIdRef.current++;
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismissToast(id), tone === "error" ? 6500 : 4500);
    },
    [dismissToast],
  );

  return { toasts, showToast, dismissToast };
}

interface ToastViewportProps {
  toasts: readonly ToastMessage[];
  onDismiss: (id: number) => void;
}

export function ToastViewport({
  toasts,
  onDismiss,
}: ToastViewportProps) {
  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === "success"
            ? CheckCircle2
            : toast.tone === "error"
              ? AlertCircle
              : Info;
        return (
          <div
            className={`toast toast--${toast.tone}`}
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="关闭提示"
              className="toast__close"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

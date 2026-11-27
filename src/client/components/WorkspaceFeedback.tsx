import { AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";

export function WorkspaceLoading({ label }: { label: string }) {
  return (
    <div className="content-state" aria-live="polite">
      <LoaderCircle className="spin" size={25} aria-hidden="true" />
      <strong>{label}</strong>
      <span>只读取当前需要的目录层级</span>
    </div>
  );
}

interface WorkspaceErrorProps {
  title: string;
  message: string;
  onRetry: () => void;
}

export function WorkspaceError({
  title,
  message,
  onRetry,
}: WorkspaceErrorProps) {
  return (
    <div className="content-state content-state--error" role="alert">
      <AlertCircle size={26} aria-hidden="true" />
      <strong>{title}</strong>
      <span>{message}</span>
      <button
        type="button"
        className="button button--accent button--compact"
        onClick={onRetry}
      >
        <RefreshCw size={15} aria-hidden="true" />
        重试
      </button>
    </div>
  );
}

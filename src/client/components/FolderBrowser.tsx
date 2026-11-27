import {
  AlertCircle,
  ChevronRight,
  Folder,
  FolderOpen,
  HardDrive,
  Home,
  LoaderCircle,
  MonitorPlay,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type {
  BrowseEntry,
  BrowseResponse,
} from "../../shared/contracts";
import { api, getErrorMessage } from "../api/client";

interface FolderBrowserProps {
  open: boolean;
  initialPath: string | null;
  recentPaths: readonly string[];
  onClose: () => void;
  onSelect: (path: string) => Promise<void>;
}

function entryIcon(entry: BrowseEntry) {
  if (entry.kind === "library") {
    return <MonitorPlay size={19} aria-hidden="true" />;
  }
  if (entry.kind === "device") {
    return <HardDrive size={19} aria-hidden="true" />;
  }
  return <Folder size={19} aria-hidden="true" />;
}

export function FolderBrowser({
  open,
  initialPath,
  recentPaths,
  onClose,
  onSelect,
}: FolderBrowserProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [listing, setListing] = useState<BrowseResponse | null>(null);
  const [pathValue, setPathValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSelecting, setIsSelecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPath = useCallback(async (candidatePath?: string) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setIsLoading(true);
    setError(null);
    setPathValue(candidatePath ?? "");

    try {
      const response = await api.browse(candidatePath, controller.signal);
      setListing(response);
      setPathValue(response.path ?? "");
    } catch (loadError) {
      if (
        loadError instanceof DOMException &&
        loadError.name === "AbortError"
      ) {
        return;
      }
      setError(getErrorMessage(loadError));
      try {
        const roots = await api.browse(undefined, controller.signal);
        setListing((current) => current ?? roots);
      } catch {
        // Keep the path error as the primary message.
      }
    } finally {
      if (requestRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
      setIsSelecting(false);
      void loadPath(initialPath ?? undefined);
    } else if (!open && dialog.open) {
      dialog.close();
    }

    return () => {
      requestRef.current?.abort();
    };
  }, [initialPath, loadPath, open]);

  const handlePathSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pathValue.trim()) {
      void loadPath(pathValue.trim());
    }
  };

  const handleSelect = async () => {
    if (!listing?.path || !listing.likelyLibrary) {
      setError("请选择 xiaomi_camera_videos、包含它的目录，或具体设备目录。");
      return;
    }

    setIsSelecting(true);
    setError(null);
    try {
      await onSelect(listing.path);
    } catch (selectError) {
      setError(getErrorMessage(selectError));
      setIsSelecting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="folder-dialog"
      aria-labelledby="folder-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
    >
      <div className="folder-dialog__header">
        <div>
          <span className="eyebrow">录像来源</span>
          <h2 id="folder-dialog-title">选择小米录像目录</h2>
        </div>
        <button
          type="button"
          className="icon-button icon-button--ghost"
          onClick={onClose}
          aria-label="关闭目录选择"
        >
          <X size={19} aria-hidden="true" />
        </button>
      </div>

      <div className="folder-dialog__content">
        <aside className="folder-dialog__recents">
          <h3>快速位置</h3>
          <div className="folder-dialog__root-list">
            {(listing?.roots ?? []).map((root) => (
              <button
                type="button"
                className="folder-root"
                key={root.path}
                onClick={() => void loadPath(root.path)}
              >
                {root.kind === "home" ? (
                  <Home size={17} aria-hidden="true" />
                ) : (
                  <HardDrive size={17} aria-hidden="true" />
                )}
                <span>{root.name}</span>
              </button>
            ))}
          </div>

          {recentPaths.length > 0 ? (
            <>
              <h3>最近使用</h3>
              <div className="folder-dialog__recent-list">
                {recentPaths.map((recentPath) => (
                  <button
                    type="button"
                    className="folder-recent"
                    key={recentPath}
                    title={recentPath}
                    onClick={() => void loadPath(recentPath)}
                  >
                    <FolderOpen size={16} aria-hidden="true" />
                    <span>{recentPath}</span>
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </aside>

        <section className="folder-dialog__browser">
          <form className="folder-path-form" onSubmit={handlePathSubmit}>
            <label className="sr-only" htmlFor="folder-path-input">
              文件夹路径
            </label>
            <input
              id="folder-path-input"
              value={pathValue}
              onChange={(event) => setPathValue(event.target.value)}
              placeholder="输入本机或 NAS 文件夹路径"
              spellCheck={false}
            />
            <button
              type="submit"
              className="button button--quiet"
              disabled={!pathValue.trim() || isLoading}
            >
              前往
            </button>
          </form>

          <div className="folder-browser__location">
            <button
              type="button"
              className="button button--ghost button--compact"
              disabled={!listing?.parentPath}
              onClick={() => {
                if (listing?.parentPath) {
                  void loadPath(listing.parentPath);
                }
              }}
            >
              上一级
            </button>
            <span title={listing?.path ?? "选择一个位置"}>
              {listing?.path ?? "选择磁盘或最近位置"}
            </span>
          </div>

          <div className="folder-browser__entries" aria-busy={isLoading}>
            {isLoading ? (
              <div className="folder-browser__loading">
                <LoaderCircle className="spin" size={22} aria-hidden="true" />
                正在读取目录
              </div>
            ) : listing?.entries.length ? (
              listing.entries.map((entry) => (
                <button
                  type="button"
                  className={`folder-entry folder-entry--${entry.kind}`}
                  key={entry.path}
                  onClick={() => void loadPath(entry.path)}
                >
                  <span className="folder-entry__icon">
                    {entryIcon(entry)}
                  </span>
                  <span className="folder-entry__name">{entry.name}</span>
                  {entry.kind === "library" ? (
                    <span className="folder-entry__badge">录像库</span>
                  ) : null}
                  {entry.kind === "device" ? (
                    <span className="folder-entry__badge">设备</span>
                  ) : null}
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              ))
            ) : listing?.path ? (
              <div className="folder-browser__empty">
                <Folder size={24} aria-hidden="true" />
                这个文件夹中没有子文件夹
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {error ? (
        <div className="folder-dialog__error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <footer className="folder-dialog__footer">
        <p>
          可选择 <code>xiaomi_camera_videos</code>、其上级目录，或直接选择设备
          MAC 目录。
        </p>
        <div className="folder-dialog__actions">
          <button
            type="button"
            className="button button--quiet"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="button button--accent"
            disabled={
              !listing?.path ||
              !listing.likelyLibrary ||
              isLoading ||
              isSelecting
            }
            onClick={() => void handleSelect()}
          >
            {isSelecting ? (
              <LoaderCircle className="spin" size={17} aria-hidden="true" />
            ) : (
              <FolderOpen size={17} aria-hidden="true" />
            )}
            使用此文件夹
          </button>
        </div>
      </footer>
    </dialog>
  );
}

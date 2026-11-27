import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Clock3,
  Database,
  FolderOpen,
  FolderSearch,
  HardDrive,
  ListVideo,
  LoaderCircle,
  MonitorPlay,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { HourSummary } from "../shared/contracts";
import { resolveEpochToClip } from "../shared/playback";
import {
  formatBytes,
  formatDateLabel,
  formatDuration,
  formatHourRange,
  formatHourId,
  formatTimeInHour,
} from "../shared/time";
import { ArchivePlayer } from "./components/ArchivePlayer";
import { FolderBrowser } from "./components/FolderBrowser";
import { IconButton } from "./components/IconButton";
import { Sidebar } from "./components/Sidebar";
import { TimeJumpControl } from "./components/TimeJumpControl";
import {
  ToastViewport,
  useToasts,
} from "./components/ToastViewport";
import { useWorkspace } from "./hooks/useWorkspace";

function HourLoadingState({ label }: { label: string }) {
  return (
    <div className="content-state" aria-live="polite">
      <LoaderCircle className="spin" size={25} aria-hidden="true" />
      <strong>{label}</strong>
      <span>只读取当前需要的目录层级</span>
    </div>
  );
}

function HourErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="content-state content-state--error" role="alert">
      <WifiErrorIcon />
      <strong>无法读取这一小时的录像</strong>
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

function WifiErrorIcon() {
  return <AlertCircle size={26} aria-hidden="true" />;
}

function countGaps(
  clips: ReadonlyArray<{ startEpoch: number; endEpoch: number }>,
): number {
  let gaps = 0;
  for (let index = 1; index < clips.length; index += 1) {
    const previous = clips[index - 1];
    const current = clips[index];
    if (previous && current && current.startEpoch > previous.endEpoch) {
      gaps += 1;
    }
  }
  return gaps;
}

export default function App() {
  const workspace = useWorkspace();
  const { toasts, showToast, dismissToast } = useToasts();
  const [folderBrowserOpen, setFolderBrowserOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [endedNextHour, setEndedNextHour] =
    useState<HourSummary | null>(null);
  const currentPositionRef = useRef<number | null>(null);

  useEffect(() => {
    currentPositionRef.current = null;
    setEndedNextHour(null);
  }, [workspace.selectedHourId]);

  const nextHour = useMemo(() => {
    if (!workspace.hourDetail || !workspace.deviceHours) {
      return null;
    }
    return (
      workspace.deviceHours.hours.find(
        (hour) => hour.startEpoch > workspace.hourDetail!.startEpoch,
      ) ?? null
    );
  }, [workspace.deviceHours, workspace.hourDetail]);

  const handleSelectPath = async (selectedPath: string) => {
    try {
      await workspace.setLibraryPath(selectedPath);
      setFolderBrowserOpen(false);
      showToast("录像目录已更新。", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "无法使用这个录像目录。",
        "error",
      );
      throw error;
    }
  };

  const handleSeekTarget = (epoch: number) => {
    if (!workspace.hourDetail) {
      return;
    }
    const resolution = resolveEpochToClip(
      workspace.hourDetail.clips,
      epoch,
    );
    if (!resolution) {
      showToast("这个时间之后没有可播放的录像。", "error");
      return;
    }
    if (!resolution.exact) {
      showToast(
        `该时间处于录像空档，已定位到 ${formatTimeInHour(
          resolution.seekEpoch,
          workspace.hourDetail.startEpoch,
        )}。`,
        "info",
      );
    }
    setEndedNextHour(null);
    const jumpError = workspace.jumpToEpoch(epoch, true);
    if (jumpError) {
      showToast(jumpError, "error");
    }
  };

  const handleTimeJump = (epoch: number) => {
    setEndedNextHour(null);
    if (
      workspace.hourDetail &&
      formatHourId(epoch) === workspace.hourDetail.hourId
    ) {
      handleSeekTarget(epoch);
      return;
    }
    const jumpError = workspace.jumpToEpoch(epoch, true);
    if (jumpError) {
      showToast(jumpError, "error");
    }
  };

  const handleSelectDevice = (deviceId: string) => {
    currentPositionRef.current = null;
    setEndedNextHour(null);
    workspace.selectDevice(deviceId);
  };

  const handleSelectHour = (hourId: string) => {
    currentPositionRef.current = null;
    setEndedNextHour(null);
    workspace.selectHour(hourId);
  };

  const handleRefresh = async () => {
    if (isRefreshing) {
      return;
    }
    setIsRefreshing(true);
    try {
      await workspace.reloadLibrary();
      workspace.refreshHour(currentPositionRef.current);
      showToast("录像目录已刷新。", "success");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleArchiveEnded = () => {
    if (nextHour) {
      setEndedNextHour(nextHour);
      showToast("当前小时的录像已播放完毕。", "info");
    } else {
      setEndedNextHour(null);
      showToast("已经播放到这台设备的最新录像。", "info");
    }
  };

  const detail = workspace.hourDetail;
  const gapCount = detail ? countGaps(detail.clips) : 0;
  const recordedSeconds = detail
    ? detail.clips.reduce((sum, clip) => sum + clip.durationSeconds, 0)
    : 0;

  return (
    <div className="app-shell">
      <Sidebar
        appPhase={workspace.appPhase}
        settings={workspace.settings}
        devices={workspace.devices}
        selectedDeviceId={workspace.selectedDeviceId}
        deviceHours={workspace.deviceHours}
        devicePhase={workspace.devicePhase}
        deviceError={workspace.deviceError}
        selectedHourId={workspace.selectedHourId}
        onOpenFolder={() => setFolderBrowserOpen(true)}
        onSelectDevice={handleSelectDevice}
        onSelectHour={handleSelectHour}
        onRefresh={() => void handleRefresh()}
      />

      <main className="workspace">
        {workspace.appPhase === "loading" ? (
          <HourLoadingState label="正在载入录像目录" />
        ) : workspace.appPhase === "empty" ? (
          <section className="welcome-state">
            <div className="welcome-state__symbol">
              <FolderSearch size={35} aria-hidden="true" />
            </div>
            <span className="eyebrow">开始使用</span>
            <h1>直接打开 NAS 上的摄像头录像</h1>
            <p>
              选择一个包含 <code>xiaomi_camera_videos</code>{" "}
              的目录。应用只读取文件，不会移动、修改或上传录像。
            </p>
            <button
              type="button"
              className="button button--accent"
              onClick={() => setFolderBrowserOpen(true)}
            >
              <FolderOpen size={18} aria-hidden="true" />
              选择录像目录
            </button>
            <div className="welcome-state__assurances">
              <span>
                <ShieldCheck size={16} aria-hidden="true" />
                素材只读
              </span>
              <span>
                <HardDrive size={16} aria-hidden="true" />
                按需扫描
              </span>
              <span>
                <MonitorPlay size={16} aria-hidden="true" />
                浏览器直接播放
              </span>
            </div>
          </section>
        ) : workspace.appPhase === "error" ? (
          <section className="content-state content-state--error">
            <AlertTriangle size={31} aria-hidden="true" />
            <h1>无法打开录像库</h1>
            <p>{workspace.fatalError ?? "录像目录当前不可用。"}</p>
            <div className="content-state__actions">
              <button
                type="button"
                className="button button--accent"
                onClick={() => void workspace.bootstrap()}
              >
                <RefreshCw size={16} aria-hidden="true" />
                重试
              </button>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => setFolderBrowserOpen(true)}
              >
                <FolderOpen size={16} aria-hidden="true" />
                更换目录
              </button>
            </div>
          </section>
        ) : workspace.devicePhase === "loading" && !workspace.deviceHours ? (
          <HourLoadingState label="正在读取摄像头时间目录" />
        ) : workspace.devicePhase === "error" ? (
          <HourErrorState
            message={workspace.deviceError ?? "无法读取摄像头录像。"}
            onRetry={() => void handleRefresh()}
          />
        ) : workspace.hourPhase === "loading" ? (
          <HourLoadingState label="正在读取这一小时的片段" />
        ) : workspace.hourPhase === "error" ? (
          <HourErrorState
            message={workspace.hourError ?? "无法读取这一小时的录像。"}
            onRetry={() => workspace.refreshHour(currentPositionRef.current)}
          />
        ) : detail ? (
          <div className="workspace__inner">
            <header className="workspace-header">
              <div className="workspace-header__identity">
                <span className="eyebrow">{workspace.selectedDevice?.name}</span>
                <div className="workspace-header__date">
                  <h1>{formatDateLabel(detail.startEpoch)}</h1>
                  <span>{formatHourRange(detail.startEpoch)}</span>
                </div>
              </div>
              <div className="workspace-header__actions">
                <TimeJumpControl
                  hourStartEpoch={detail.startEpoch}
                  onJump={handleTimeJump}
                  disabled={detail.clips.length === 0}
                />
                <IconButton
                  label="刷新录像"
                  onClick={() => void handleRefresh()}
                  disabled={isRefreshing}
                >
                  <RefreshCw
                    className={isRefreshing ? "spin" : ""}
                    size={17}
                    aria-hidden="true"
                  />
                </IconButton>
                <button
                  type="button"
                  className="button button--quiet folder-action"
                  onClick={() => setFolderBrowserOpen(true)}
                >
                  <FolderOpen size={16} aria-hidden="true" />
                  目录
                </button>
              </div>
            </header>

            <ArchivePlayer
              detail={detail}
              request={workspace.playbackRequest}
              onSeekTarget={handleSeekTarget}
              onPositionChange={(epoch) => {
                currentPositionRef.current = epoch;
              }}
              onArchiveEnded={handleArchiveEnded}
            />

            {endedNextHour ? (
              <div className="next-hour-banner">
                <div>
                  <strong>下一小时有录像</strong>
                  <span>
                    {formatDateLabel(endedNextHour.startEpoch)}{" "}
                    {formatHourRange(endedNextHour.startEpoch)}
                  </span>
                </div>
                <button
                  type="button"
                  className="button button--accent button--compact"
                  onClick={() => {
                    handleTimeJump(endedNextHour.startEpoch);
                    setEndedNextHour(null);
                  }}
                >
                  继续播放
                </button>
              </div>
            ) : null}

            {detail.invalidFiles.length > 0 ? (
              <div className="warning-banner" role="status">
                <AlertCircle size={17} aria-hidden="true" />
                <span>
                  有 {detail.invalidFiles.length}{" "}
                  个文件名无法识别，已安全跳过，不影响其他录像。
                </span>
              </div>
            ) : null}

            <section className="hour-summary" aria-label="当前小时概览">
              <div className="summary-item">
                <ListVideo size={18} aria-hidden="true" />
                <span>
                  <small>可用片段</small>
                  <strong>{detail.clips.length} 段</strong>
                </span>
              </div>
              <div className="summary-item">
                <Clock3 size={18} aria-hidden="true" />
                <span>
                  <small>录像时长</small>
                  <strong>{formatDuration(recordedSeconds)}</strong>
                </span>
              </div>
              <div className="summary-item">
                <CalendarDays size={18} aria-hidden="true" />
                <span>
                  <small>录像空档</small>
                  <strong>{gapCount} 处</strong>
                </span>
              </div>
              <div className="summary-item">
                <Database size={18} aria-hidden="true" />
                <span>
                  <small>文件体积</small>
                  <strong>{formatBytes(detail.totalSizeBytes)}</strong>
                </span>
              </div>
            </section>

            <footer className="workspace-footer">
              <span>
                <span className="local-indicator" />
                本地直读
              </span>
              <span title={workspace.settings?.selectedPath ?? undefined}>
                {workspace.settings?.selectedPath}
              </span>
            </footer>
          </div>
        ) : (
          <section className="content-state">
            <CalendarDays size={29} aria-hidden="true" />
            <h1>没有可显示的小时</h1>
            <p>请刷新录像列表，或更换录像目录。</p>
            <button
              type="button"
              className="button button--accent"
              onClick={() => void handleRefresh()}
            >
              <RefreshCw size={16} aria-hidden="true" />
              刷新
            </button>
          </section>
        )}
      </main>

      <FolderBrowser
        open={folderBrowserOpen}
        initialPath={workspace.settings?.selectedPath ?? null}
        recentPaths={workspace.settings?.recentPaths ?? []}
        onClose={() => setFolderBrowserOpen(false)}
        onSelect={handleSelectPath}
      />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

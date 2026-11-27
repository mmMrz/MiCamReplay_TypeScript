import {
  AlertTriangle,
  Gauge,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  HourDetailResponse,
  PlaybackRequest,
} from "../../shared/contracts";
import {
  formatDuration,
  formatTimeInHour,
} from "../../shared/time";
import { useArchivePlayer } from "../player/useArchivePlayer";
import { IconButton } from "./IconButton";
import { Timeline } from "./Timeline";

interface ArchivePlayerProps {
  detail: HourDetailResponse | null;
  request: PlaybackRequest | null;
  onSeekTarget: (epoch: number) => void;
  onPositionChange: (epoch: number | null) => void;
  onArchiveEnded: () => void;
}

const PLAYBACK_RATES = [0.5, 1, 1.25, 1.5, 2];

export function ArchivePlayer({
  detail,
  request,
  onSeekTarget,
  onPositionChange,
  onArchiveEnded,
}: ArchivePlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [previewEpoch, setPreviewEpoch] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const clips = detail?.clips ?? [];

  const player = useArchivePlayer({
    clips,
    request,
    onPositionChange,
    onArchiveEnded,
  });

  useEffect(() => {
    const updateFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", updateFullscreenState);
    return () =>
      document.removeEventListener(
        "fullscreenchange",
        updateFullscreenState,
      );
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      setIsFullscreen(false);
    }
  }, []);

  const handleTimelineCommit = (epoch: number) => {
    setPreviewEpoch(null);
    onSeekTarget(epoch);
  };

  const timelinePosition =
    previewEpoch ?? player.globalEpoch ?? clips[0]?.startEpoch ?? null;
  const currentAbsoluteLabel =
    player.globalEpoch && detail
      ? `${detail.hourId.slice(0, 4)}-${detail.hourId.slice(4, 6)}-${detail.hourId.slice(6, 8)} ${formatTimeInHour(player.globalEpoch, detail.startEpoch)}`
      : "--";

  return (
    <section
      ref={containerRef}
      className={`player-shell ${isFullscreen ? "player-shell--fullscreen" : ""}`}
      aria-label="录像播放器"
    >
      <div className="video-stage">
        {([0, 1] as const).map((slot) => (
          <video
            key={slot}
            ref={player.videoRefs[slot]}
            className={`video-stage__media ${player.activeSlot === slot ? "video-stage__media--active" : ""}`}
            preload="auto"
            playsInline
            controls={false}
            onLoadedMetadata={() => player.handleLoadedMetadata(slot)}
            onCanPlay={() => player.handleCanPlay(slot)}
            onTimeUpdate={() => player.handleTimeUpdate(slot)}
            onEnded={() => player.handleEnded(slot)}
            onPlay={() => player.handlePlay(slot)}
            onPause={() => player.handlePause(slot)}
            onError={() => player.handleMediaError(slot)}
            onClick={() => player.togglePlay()}
          />
        ))}

        <div className="video-stage__shade" aria-hidden="true" />
        <div className="video-stage__status">
          <span>{currentAbsoluteLabel}</span>
          <span>
            {player.currentIndex >= 0
              ? `片段 ${player.currentIndex + 1} / ${clips.length}`
              : `${clips.length} 段录像`}
          </span>
        </div>

        {player.isBuffering && !player.error ? (
          <div className="video-stage__loading">
            <LoaderCircle className="spin" size={24} aria-hidden="true" />
            <span>正在读取片段</span>
          </div>
        ) : null}

        {!player.isPlaying &&
        !player.isBuffering &&
        !player.error &&
        player.currentClip ? (
          <button
            type="button"
            className="video-stage__play"
            onClick={() => void player.play()}
            aria-label="播放录像"
          >
            <Play size={30} fill="currentColor" aria-hidden="true" />
          </button>
        ) : null}

        {player.error ? (
          <div className="player-error" role="alert">
            <AlertTriangle size={26} aria-hidden="true" />
            <div>
              <strong>{player.error.title}</strong>
              <p>{player.error.message}</p>
            </div>
            {player.error.action === "none" ? null : (
              <button
                type="button"
                className="button button--accent button--compact"
                onClick={() => {
                  if (player.error?.action === "play") {
                    void player.play();
                  } else {
                    player.retry();
                  }
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
                {player.error.action === "play" ? "继续播放" : "重新读取"}
              </button>
            )}
          </div>
        ) : null}

        {clips.length === 0 ? (
          <div className="video-stage__empty">
            <AlertTriangle size={24} aria-hidden="true" />
            <strong>这一小时没有可播放录像</strong>
            <span>时间轴仍会保留，方便确认录像缺失。</span>
          </div>
        ) : null}
      </div>

      <div className="transport">
        <div className="transport__main">
          <IconButton
            label="上一段"
            onClick={() => player.playAdjacentClip(-1)}
            disabled={player.currentIndex <= 0}
          >
            <SkipBack size={18} fill="currentColor" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={player.isPlaying ? "暂停" : "播放"}
            variant="accent"
            onClick={() => player.togglePlay()}
            disabled={clips.length === 0}
            className="transport__play-button"
          >
            {player.isPlaying ? (
              <Pause size={20} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={20} fill="currentColor" aria-hidden="true" />
            )}
          </IconButton>
          <IconButton
            label="下一段"
            onClick={() => player.playAdjacentClip(1)}
            disabled={
              player.currentIndex < 0 ||
              player.currentIndex >= clips.length - 1
            }
          >
            <SkipForward size={18} fill="currentColor" aria-hidden="true" />
          </IconButton>

          <div className="transport__time">
            <strong>
              {formatDuration(player.currentTime)} /{" "}
              {formatDuration(player.duration)}
            </strong>
            <span>{currentAbsoluteLabel}</span>
          </div>
        </div>

        <div className="transport__tools">
          <div className="volume-control">
            <IconButton
              label={player.isMuted ? "取消静音" : "静音"}
              variant="ghost"
              onClick={player.toggleMuted}
            >
              {player.isMuted || player.volume === 0 ? (
                <VolumeX size={18} aria-hidden="true" />
              ) : player.volume < 0.55 ? (
                <Volume1 size={18} aria-hidden="true" />
              ) : (
                <Volume2 size={18} aria-hidden="true" />
              )}
            </IconButton>
            <input
              className="volume-slider"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={player.isMuted ? 0 : player.volume}
              onChange={(event) =>
                player.setVolume(Number(event.target.value))
              }
              aria-label="音量"
            />
          </div>

          <label className="speed-control">
            <Gauge size={16} aria-hidden="true" />
            <span className="sr-only">播放速度</span>
            <select
              value={player.playbackRate}
              onChange={(event) =>
                player.changePlaybackRate(Number(event.target.value))
              }
            >
              {PLAYBACK_RATES.map((rate) => (
                <option value={rate} key={rate}>
                  {rate}x
                </option>
              ))}
            </select>
          </label>

          <IconButton
            label={isFullscreen ? "退出全屏" : "全屏"}
            variant="ghost"
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? (
              <Minimize size={18} aria-hidden="true" />
            ) : (
              <Maximize size={18} aria-hidden="true" />
            )}
          </IconButton>
        </div>
      </div>

      {detail ? (
        <div className="timeline-wrap">
          <Timeline
            clips={clips}
            hourStartEpoch={detail.startEpoch}
            hourEndEpoch={detail.endEpoch}
            positionEpoch={timelinePosition}
            onScrub={setPreviewEpoch}
            onCommit={handleTimelineCommit}
            disabled={clips.length === 0}
          />
        </div>
      ) : null}
    </section>
  );
}

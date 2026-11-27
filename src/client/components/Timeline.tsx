import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { ClipSummary } from "../../shared/contracts";
import { clampEpoch } from "../../shared/playback";
import {
  formatTimeInHour,
  getUtc8Parts,
} from "../../shared/time";

interface TimelineProps {
  clips: readonly ClipSummary[];
  hourStartEpoch: number;
  hourEndEpoch: number;
  positionEpoch: number | null;
  onScrub: (epoch: number) => void;
  onCommit: (epoch: number) => void;
  disabled?: boolean;
}

const TICK_SECONDS = [0, 15 * 60, 30 * 60, 45 * 60, 60 * 60];

function percentageForEpoch(
  epoch: number,
  startEpoch: number,
  endEpoch: number,
): number {
  const span = Math.max(1, endEpoch - startEpoch);
  return Math.max(0, Math.min(100, ((epoch - startEpoch) / span) * 100));
}

export function Timeline({
  clips,
  hourStartEpoch,
  hourEndEpoch,
  positionEpoch,
  onScrub,
  onCommit,
  disabled = false,
}: TimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragEpoch, setDragEpoch] = useState<number | null>(null);
  const [hoverEpoch, setHoverEpoch] = useState<number | null>(null);

  const displayedEpoch = dragEpoch ?? positionEpoch;
  const playheadPercent =
    displayedEpoch === null
      ? 0
      : percentageForEpoch(
          displayedEpoch,
          hourStartEpoch,
          hourEndEpoch,
        );
  const hoverPercent =
    hoverEpoch === null
      ? 0
      : percentageForEpoch(hoverEpoch, hourStartEpoch, hourEndEpoch);

  const epochFromClientX = useCallback(
    (clientX: number): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) {
        return hourStartEpoch;
      }
      const ratio = Math.max(
        0,
        Math.min(1, (clientX - rect.left) / rect.width),
      );
      return clampEpoch(
        Math.floor(hourStartEpoch + ratio * (hourEndEpoch - hourStartEpoch)),
        hourStartEpoch,
        hourEndEpoch,
      );
    },
    [hourEndEpoch, hourStartEpoch],
  );

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const epoch = epochFromClientX(event.clientX);
    setIsDragging(true);
    setDragEpoch(epoch);
    setHoverEpoch(epoch);
    onScrub(epoch);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    const epoch = epochFromClientX(event.clientX);
    setHoverEpoch(epoch);
    if (isDragging) {
      setDragEpoch(epoch);
      onScrub(epoch);
    }
  };

  const finishDrag = (
    event: PointerEvent<HTMLDivElement>,
    commit: boolean,
  ) => {
    if (!isDragging) {
      return;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const epoch = commit ? epochFromClientX(event.clientX) : dragEpoch;
    setIsDragging(false);
    setDragEpoch(null);
    if (commit && epoch !== null) {
      onCommit(epoch);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    const base = displayedEpoch ?? hourStartEpoch;
    const step = event.shiftKey ? 30 : 5;
    let nextEpoch: number | null = null;
    if (event.key === "ArrowLeft") {
      nextEpoch = base - step;
    } else if (event.key === "ArrowRight") {
      nextEpoch = base + step;
    } else if (event.key === "Home") {
      nextEpoch = hourStartEpoch;
    } else if (event.key === "End") {
      nextEpoch = hourEndEpoch - 1;
    }

    if (nextEpoch !== null) {
      event.preventDefault();
      const safeEpoch = clampEpoch(
        nextEpoch,
        hourStartEpoch,
        hourEndEpoch,
      );
      onScrub(safeEpoch);
      onCommit(safeEpoch);
    }
  };

  const segments = useMemo(
    () =>
      clips.map((clip) => {
        const left = percentageForEpoch(
          clip.startEpoch,
          hourStartEpoch,
          hourEndEpoch,
        );
        const right = percentageForEpoch(
          Math.min(clip.endEpoch, hourEndEpoch),
          hourStartEpoch,
          hourEndEpoch,
        );
        return {
          id: clip.id,
          left,
          width: Math.max(0.18, right - left),
        };
      }),
    [clips, hourEndEpoch, hourStartEpoch],
  );

  const startParts = getUtc8Parts(hourStartEpoch);
  const playheadLabel =
    displayedEpoch === null
      ? "--:--:--"
      : formatTimeInHour(displayedEpoch, hourStartEpoch);

  return (
    <div className={`timeline ${disabled ? "timeline--disabled" : ""}`}>
      <div className="timeline__labels" aria-hidden="true">
        <span>当前 {playheadLabel}</span>
        <span>{clips.length} 段录像</span>
      </div>
      <div
        ref={trackRef}
        className={`timeline__track ${isDragging ? "timeline__track--dragging" : ""}`}
        role="slider"
        aria-label="录像时间轴"
        aria-valuemin={hourStartEpoch}
        aria-valuemax={hourEndEpoch - 1}
        aria-valuenow={Math.floor(displayedEpoch ?? hourStartEpoch)}
        aria-valuetext={`${startParts.year}-${String(startParts.month).padStart(2, "0")}-${String(startParts.day).padStart(2, "0")} ${playheadLabel}`}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, true)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onPointerLeave={() => {
          if (!isDragging) {
            setHoverEpoch(null);
          }
        }}
        onKeyDown={handleKeyDown}
      >
        <div className="timeline__availability" aria-hidden="true">
          {segments.map((segment) => (
            <span
              className="timeline__segment"
              key={segment.id}
              style={{
                left: `${segment.left}%`,
                width: `${segment.width}%`,
              }}
            />
          ))}
        </div>

        {TICK_SECONDS.map((seconds, index) => (
          <span
            className="timeline__tick"
            key={seconds}
            style={{ left: `${(index / (TICK_SECONDS.length - 1)) * 100}%` }}
          >
            <span className="timeline__tick-label">
              {seconds === 3600
                ? `${String((startParts.hour + 1) % 24).padStart(2, "0")}:00`
                : `${String(startParts.hour).padStart(2, "0")}:${String(seconds / 60).padStart(2, "0")}`}
            </span>
          </span>
        ))}

        {hoverEpoch !== null ? (
          <span
            className="timeline__hover"
            style={{ left: `${hoverPercent}%` }}
          >
            <span>{formatTimeInHour(hoverEpoch, hourStartEpoch)}</span>
          </span>
        ) : null}

        {displayedEpoch !== null ? (
          <span
            className="timeline__playhead"
            style={{ left: `${playheadPercent}%` }}
            aria-hidden="true"
          >
            <span className="timeline__playhead-handle" />
          </span>
        ) : null}
      </div>
    </div>
  );
}

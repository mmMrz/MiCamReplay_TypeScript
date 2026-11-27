import {
  CalendarDays,
  Clock3,
  Database,
  ListVideo,
} from "lucide-react";
import type { HourDetailResponse } from "../../shared/contracts";
import { formatBytes, formatDuration } from "../../shared/time";

function countGaps(clips: HourDetailResponse["clips"]): number {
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

export function HourOverview({ detail }: { detail: HourDetailResponse }) {
  const recordedSeconds = detail.clips.reduce(
    (sum, clip) => sum + clip.durationSeconds,
    0,
  );

  return (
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
          <strong>{countGaps(detail.clips)} 处</strong>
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
  );
}

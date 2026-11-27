import type { ClipResolution, ClipSummary } from "./contracts";

export function resolveEpochToClip(
  clips: readonly ClipSummary[],
  targetEpoch: number,
): ClipResolution | null {
  if (clips.length === 0) {
    return null;
  }

  for (const clip of clips) {
    if (targetEpoch >= clip.startEpoch && targetEpoch < clip.endEpoch) {
      return {
        clip,
        seekEpoch: targetEpoch,
        exact: true,
      };
    }
  }

  const following = clips.find((clip) => clip.startEpoch > targetEpoch);
  if (following) {
    return {
      clip: following,
      seekEpoch: following.startEpoch,
      exact: false,
    };
  }

  return null;
}

export function getNextClip(
  clips: readonly ClipSummary[],
  currentClipId: string,
): ClipSummary | null {
  const index = clips.findIndex((clip) => clip.id === currentClipId);
  if (index < 0 || index >= clips.length - 1) {
    return null;
  }
  return clips[index + 1] ?? null;
}

export function clampEpoch(
  epochSeconds: number,
  startEpoch: number,
  endEpoch: number,
): number {
  return Math.max(startEpoch, Math.min(endEpoch - 1, epochSeconds));
}

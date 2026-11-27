import { describe, expect, it } from "vitest";
import type { ClipSummary } from "./contracts";
import { clampEpoch, getNextClip, resolveEpochToClip } from "./playback";

const clips: ClipSummary[] = [
  {
    id: "a.mp4",
    fileName: "a.mp4",
    startEpoch: 1000,
    endEpoch: 1060,
    durationSeconds: 60,
    sizeBytes: 1,
    streamUrl: "/a",
    prefixOffsetSeconds: 0,
    timestampOffsetSeconds: 0,
  },
  {
    id: "b.mp4",
    fileName: "b.mp4",
    startEpoch: 1080,
    endEpoch: 1140,
    durationSeconds: 60,
    sizeBytes: 1,
    streamUrl: "/b",
    prefixOffsetSeconds: 80,
    timestampOffsetSeconds: 80,
  },
];

describe("playback mapping", () => {
  it("resolves exact positions and recording gaps", () => {
    expect(resolveEpochToClip(clips, 1025)).toMatchObject({
      clip: clips[0],
      seekEpoch: 1025,
      exact: true,
    });
    expect(resolveEpochToClip(clips, 1070)).toMatchObject({
      clip: clips[1],
      seekEpoch: 1080,
      exact: false,
    });
  });

  it("does not invent playback after the final recording", () => {
    expect(resolveEpochToClip(clips, 1200)).toBeNull();
    expect(resolveEpochToClip([], 1200)).toBeNull();
  });

  it("walks to the next clip and clamps time ranges", () => {
    expect(getNextClip(clips, "a.mp4")).toBe(clips[1]);
    expect(getNextClip(clips, "b.mp4")).toBeNull();
    expect(clampEpoch(900, 1000, 1060)).toBe(1000);
    expect(clampEpoch(1100, 1000, 1060)).toBe(1059);
  });
});

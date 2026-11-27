import { describe, expect, it } from "vitest";
import {
  isHourDirectoryName,
  isMacDirectoryName,
  parseRecordingFileName,
  recordingFileToClip,
} from "./library-names";

describe("library file names", () => {
  it("recognizes MAC, hour, and recording names", () => {
    expect(isMacDirectoryName("78DF72155FC9")).toBe(true);
    expect(isHourDirectoryName("2026091500")).toBe(true);
    expect(isHourDirectoryName("2026131500")).toBe(false);

    const parsed = parseRecordingFileName(
      "00M50S_1789401650.mp4",
      1789401600,
    );
    expect(parsed).toMatchObject({
      minute: 0,
      second: 50,
      prefixOffsetSeconds: 50,
      timestampOffsetSeconds: 50,
      startEpoch: 1789401650,
    });

    const clip = recordingFileToClip(
      parsed!,
      12098136,
      "/api/media/78DF72155FC9/2026091500/00M50S_1789401650.mp4",
    );
    expect(clip.endEpoch).toBe(1789401710);
    expect(clip.durationSeconds).toBe(60);
  });

  it("rejects malformed or out-of-range recording names", () => {
    expect(
      parseRecordingFileName("60M00S_1789401600.mp4", 1789401600),
    ).toBeNull();
    expect(
      parseRecordingFileName("00M60S_1789401600.mp4", 1789401600),
    ).toBeNull();
    expect(parseRecordingFileName("recording.mp4", 1789401600)).toBeNull();
  });
});

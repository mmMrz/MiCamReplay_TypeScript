import {
  NOMINAL_CLIP_DURATION_SECONDS,
  type ClipSummary,
} from "./contracts";
import { parseHourId } from "./time";

export const MAC_DIRECTORY_PATTERN = /^[0-9A-F]{12}$/i;
export const HOUR_DIRECTORY_PATTERN = /^\d{10}$/;
export const RECORDING_FILE_PATTERN =
  /^(\d{2})M(\d{2})S_(\d+)\.mp4$/i;

export interface ParsedRecordingFile {
  fileName: string;
  minute: number;
  second: number;
  prefixOffsetSeconds: number;
  startEpoch: number;
  timestampOffsetSeconds: number;
}

export function isMacDirectoryName(name: string): boolean {
  return MAC_DIRECTORY_PATTERN.test(name);
}

export function isHourDirectoryName(name: string): boolean {
  return (
    HOUR_DIRECTORY_PATTERN.test(name) && parseHourId(name) !== null
  );
}

export function parseRecordingFileName(
  fileName: string,
  hourStartEpoch: number,
): ParsedRecordingFile | null {
  const match = RECORDING_FILE_PATTERN.exec(fileName);
  if (!match) {
    return null;
  }

  const [, minuteText, secondText, epochText] = match;
  if (!minuteText || !secondText || !epochText) {
    return null;
  }

  const minute = Number(minuteText);
  const second = Number(secondText);
  const startEpoch = Number(epochText);
  if (
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    !Number.isSafeInteger(startEpoch) ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const prefixOffsetSeconds = minute * 60 + second;
  return {
    fileName,
    minute,
    second,
    prefixOffsetSeconds,
    startEpoch,
    timestampOffsetSeconds: startEpoch - hourStartEpoch,
  };
}

export function recordingFileToClip(
  parsed: ParsedRecordingFile,
  sizeBytes: number,
  streamUrl: string,
): ClipSummary {
  return {
    id: parsed.fileName,
    fileName: parsed.fileName,
    startEpoch: parsed.startEpoch,
    endEpoch: parsed.startEpoch + NOMINAL_CLIP_DURATION_SECONDS,
    durationSeconds: NOMINAL_CLIP_DURATION_SECONDS,
    sizeBytes,
    streamUrl,
    prefixOffsetSeconds: parsed.prefixOffsetSeconds,
    timestampOffsetSeconds: parsed.timestampOffsetSeconds,
  };
}

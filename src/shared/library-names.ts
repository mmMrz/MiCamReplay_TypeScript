import {
  NOMINAL_CLIP_DURATION_SECONDS,
  type ClipSummary,
} from "./contracts";
import { parseHourId } from "./time";

const MAC_DIRECTORY_PATTERN = /^[0-9A-F]{12}$/i;
const HOUR_DIRECTORY_PATTERN = /^\d{10}$/;
const RECORDING_FILE_PATTERN =
  /^(\d{2})M(\d{2})S_(\d+)\.mp4$/i;

interface ParsedRecordingFile {
  fileName: string;
  minute: number;
  second: number;
  prefixOffsetSeconds: number;
  startEpoch: number;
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
  };
}

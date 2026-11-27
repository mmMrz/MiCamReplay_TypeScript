import type { ClipSummary } from "./contracts";

const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, "0");
}

function validateDateParts(parts: DateParts): boolean {
  const epochMs =
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    ) - UTC8_OFFSET_MS;
  const roundTrip = getUtc8Parts(epochMs / 1000);

  return (
    roundTrip.year === parts.year &&
    roundTrip.month === parts.month &&
    roundTrip.day === parts.day &&
    roundTrip.hour === parts.hour &&
    roundTrip.minute === parts.minute &&
    roundTrip.second === parts.second
  );
}

export function datePartsToEpoch(parts: DateParts): number | null {
  if (!validateDateParts(parts)) {
    return null;
  }

  return (
    Math.floor(
      Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
        parts.second,
      ) / 1000,
    ) -
    UTC8_OFFSET_MS / 1000
  );
}

export function getUtc8Parts(epochSeconds: number): DateParts {
  const shifted = new Date((epochSeconds + UTC8_OFFSET_MS / 1000) * 1000);

  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

export function parseHourId(hourId: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})$/.exec(hourId);
  if (!match) {
    return null;
  }

  const [, year, month, day, hour] = match;
  if (!year || !month || !day || !hour) {
    return null;
  }

  return datePartsToEpoch({
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: 0,
    second: 0,
  });
}

export function formatHourId(epochSeconds: number): string {
  const parts = getUtc8Parts(epochSeconds);
  return `${parts.year}${pad(parts.month)}${pad(parts.day)}${pad(parts.hour)}`;
}

export function getHourStartEpoch(epochSeconds: number): number {
  return Math.floor(epochSeconds / 3600) * 3600;
}

export function formatTimeInHour(
  epochSeconds: number,
  hourStartEpoch: number,
): string {
  const offset = Math.max(
    0,
    Math.min(3599, Math.floor(epochSeconds - hourStartEpoch)),
  );
  const hours = Math.floor(offset / 3600);
  const minutes = Math.floor((offset % 3600) / 60);
  const seconds = offset % 60;

  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatDateTime(epochSeconds: number): string {
  const parts = getUtc8Parts(Math.floor(epochSeconds));
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}:${pad(parts.second)}`;
}

export function formatDateLabel(epochSeconds: number): string {
  const parts = getUtc8Parts(epochSeconds);
  return `${parts.year}年${parts.month}月${parts.day}日`;
}

export function formatHourRange(startEpoch: number): string {
  const parts = getUtc8Parts(startEpoch);
  const endParts = getUtc8Parts(startEpoch + HOUR_MS / 1000);
  const start = `${pad(parts.hour)}:00`;
  const end = `${pad(endParts.hour)}:00`;
  return `${start} - ${end}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024)),
  );
  const value = bytes / 1024 ** exponent;
  const decimals = exponent === 0 || value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[exponent]}`;
}

export function formatDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remaining = safeSeconds % 60;

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(remaining)}`;
  }
  return `${pad(minutes)}:${pad(remaining)}`;
}

export function parseJumpInput(
  input: string,
  anchorHourStartEpoch: number,
): number | null {
  const value = input.trim();
  if (!value) {
    return null;
  }

  const timeOnly = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(value);
  if (timeOnly) {
    const [, hour, minute, second] = timeOnly;
    if (!hour || !minute || !second) {
      return null;
    }
    const anchor = getUtc8Parts(anchorHourStartEpoch);
    return datePartsToEpoch({
      ...anchor,
      hour: Number(hour),
      minute: Number(minute),
      second: Number(second),
    });
  }

  const fullDateTime =
    /^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{1,2}):(\d{2}):(\d{2})$/.exec(
      value,
    );
  if (!fullDateTime) {
    return null;
  }

  const [, year, month, day, hour, minute, second] = fullDateTime;
  if (!year || !month || !day || !hour || !minute || !second) {
    return null;
  }

  return datePartsToEpoch({
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour),
    minute: Number(minute),
    second: Number(second),
  });
}

export function formatClockWithDate(epochSeconds: number): string {
  return formatDateTime(epochSeconds);
}

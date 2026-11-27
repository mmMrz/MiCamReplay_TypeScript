export type ParsedByteRange =
  | { kind: "none" }
  | { kind: "range"; start: number; end: number }
  | { kind: "invalid" };

export function parseByteRange(
  rangeHeader: string | undefined,
  size: number,
): ParsedByteRange {
  if (!rangeHeader) {
    return { kind: "none" };
  }
  if (!Number.isSafeInteger(size) || size < 0) {
    return { kind: "invalid" };
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return { kind: "invalid" };
  }

  const [, startText, endText] = match;
  if (startText === undefined || endText === undefined) {
    return { kind: "invalid" };
  }
  if (!startText && !endText) {
    return { kind: "invalid" };
  }
  if (size === 0) {
    return { kind: "invalid" };
  }

  if (!startText) {
    const suffixLength = Number(endText);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) {
      return { kind: "invalid" };
    }
    return {
      kind: "range",
      start: Math.max(0, size - suffixLength),
      end: size - 1,
    };
  }

  const start = Number(startText);
  if (!Number.isSafeInteger(start) || start < 0 || start >= size) {
    return { kind: "invalid" };
  }

  const requestedEnd = endText ? Number(endText) : size - 1;
  if (
    !Number.isSafeInteger(requestedEnd) ||
    requestedEnd < start
  ) {
    return { kind: "invalid" };
  }

  return {
    kind: "range",
    start,
    end: Math.min(requestedEnd, size - 1),
  };
}

import { describe, expect, it } from "vitest";
import { parseByteRange } from "./range";

describe("parseByteRange", () => {
  it("returns none without a Range header", () => {
    expect(parseByteRange(undefined, 1000)).toEqual({ kind: "none" });
  });

  it("parses closed, open, and suffix ranges", () => {
    expect(parseByteRange("bytes=0-99", 1000)).toEqual({
      kind: "range",
      start: 0,
      end: 99,
    });
    expect(parseByteRange("bytes=900-", 1000)).toEqual({
      kind: "range",
      start: 900,
      end: 999,
    });
    expect(parseByteRange("bytes=-100", 1000)).toEqual({
      kind: "range",
      start: 900,
      end: 999,
    });
  });

  it("clamps end positions and rejects unsafe requests", () => {
    expect(parseByteRange("bytes=900-2000", 1000)).toEqual({
      kind: "range",
      start: 900,
      end: 999,
    });
    expect(parseByteRange("bytes=1000-", 1000)).toEqual({
      kind: "invalid",
    });
    expect(parseByteRange("bytes=20-10", 1000)).toEqual({
      kind: "invalid",
    });
    expect(parseByteRange("bytes=0-1,3-4", 1000)).toEqual({
      kind: "invalid",
    });
    expect(parseByteRange("bytes=-0", 1000)).toEqual({
      kind: "invalid",
    });
  });
});

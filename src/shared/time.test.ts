import { describe, expect, it } from "vitest";
import {
  datePartsToEpoch,
  formatHourId,
  formatTimeInHour,
  getUtc8Parts,
  parseHourId,
  parseJumpInput,
} from "./time";

describe("UTC+8 time helpers", () => {
  it("parses the sample hour and timestamp", () => {
    const hourStart = parseHourId("2026091500");
    expect(hourStart).toBe(1789401600);
    expect(getUtc8Parts(1789401650)).toMatchObject({
      year: 2026,
      month: 9,
      day: 15,
      hour: 0,
      minute: 0,
      second: 50,
    });
    expect(formatHourId(1789401650)).toBe("2026091500");
    expect(formatTimeInHour(1789401650, 1789401600)).toBe("00:00:50");
  });

  it("rejects invalid calendar and time values", () => {
    expect(
      datePartsToEpoch({
        year: 2026,
        month: 2,
        day: 30,
        hour: 0,
        minute: 0,
        second: 0,
      }),
    ).toBeNull();
    expect(parseJumpInput("24:00:00", 1789401600)).toBeNull();
    expect(parseJumpInput("2026-09-15 00:60:00", 1789401600)).toBeNull();
  });

  it("supports relative and absolute jump input", () => {
    expect(parseJumpInput("00:42:10", 1789401600)).toBe(1789404130);
    expect(
      parseJumpInput("2026-09-15 00:42:10", 1789401600),
    ).toBe(1789404130);
    expect(parseJumpInput("2026/09/15 00:42:10", 1789401600)).toBe(
      1789404130,
    );
  });
});

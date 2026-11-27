import { describe, expect, it } from "vitest";
import type { HourSummary } from "../../shared/contracts";
import {
  buildCalendarGrid,
  buildCalendarMonths,
} from "./calendar-model";

describe("calendar model", () => {
  it("groups hours by UTC+8 month and day, newest month first", () => {
    const hours: HourSummary[] = [
      { id: "2026091500", startEpoch: 1789401600, endEpoch: 1789405200 },
      { id: "2026091501", startEpoch: 1789405200, endEpoch: 1789408800 },
      { id: "2026100100", startEpoch: 1790784000, endEpoch: 1790787600 },
    ];

    const months = buildCalendarMonths(hours);
    expect(months.map((month) => month.key)).toEqual([
      "2026-10",
      "2026-09",
    ]);
    expect(
      months[1]?.days.find((day) => day.key === "2026-09-15")?.hours,
    ).toHaveLength(2);
  });

  it("builds a Monday-first grid with month-leading blanks", () => {
    const months = buildCalendarMonths([
      { id: "2026091500", startEpoch: 1789401600, endEpoch: 1789405200 },
    ]);
    const month = months[0];
    expect(month).toBeDefined();
    if (!month) {
      return;
    }

    const grid = buildCalendarGrid(month);
    expect(grid.length % 7).toBe(0);
    expect(grid[month.leadingBlankCount]?.key).toBe("2026-09-01");
  });
});

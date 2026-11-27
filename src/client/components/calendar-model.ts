import type { HourSummary } from "../../shared/contracts";
import { getUtc8Parts } from "../../shared/time";

export interface CalendarDay {
  key: string;
  dayNumber: number;
  hours: HourSummary[];
}

export interface CalendarMonth {
  key: string;
  label: string;
  year: number;
  month: number;
  leadingBlankCount: number;
  days: CalendarDay[];
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function createMonthDays(year: number, month: number): CalendarDay[] {
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return Array.from({ length: dayCount }, (_, index) => {
    const dayNumber = index + 1;
    return {
      key: `${year}-${pad(month)}-${pad(dayNumber)}`,
      dayNumber,
      hours: [],
    };
  });
}

export function buildCalendarMonths(
  hours: readonly HourSummary[],
): CalendarMonth[] {
  const months = new Map<string, CalendarMonth>();

  for (const hour of hours) {
    const parts = getUtc8Parts(hour.startEpoch);
    const monthKey = `${parts.year}-${pad(parts.month)}`;
    const dayKey = `${monthKey}-${pad(parts.day)}`;
    let month = months.get(monthKey);
    if (!month) {
      const firstWeekday = new Date(
        Date.UTC(parts.year, parts.month - 1, 1),
      ).getUTCDay();
      month = {
        key: monthKey,
        label: `${parts.year}年${parts.month}月`,
        year: parts.year,
        month: parts.month,
        leadingBlankCount: (firstWeekday + 6) % 7,
        days: createMonthDays(parts.year, parts.month),
      };
      months.set(monthKey, month);
    }
    const day = month.days.find((candidate) => candidate.key === dayKey);
    day?.hours.push(hour);
  }

  return [...months.values()]
    .map((month) => ({
      ...month,
      days: month.days.map((day) => ({
        ...day,
        hours: [...day.hours].sort(
          (left, right) => left.startEpoch - right.startEpoch,
        ),
      })),
    }))
    .sort((left, right) => right.key.localeCompare(left.key));
}

export function buildCalendarGrid(
  month: CalendarMonth,
): Array<CalendarDay | null> {
  const cells: Array<CalendarDay | null> = [
    ...Array<null>(month.leadingBlankCount).fill(null),
    ...month.days,
  ];
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

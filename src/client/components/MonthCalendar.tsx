import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  buildCalendarGrid,
  type CalendarDay,
  type CalendarMonth,
} from "./calendar-model";

interface MonthCalendarProps {
  month: CalendarMonth;
  activeDayKey: string | null;
  selectedDayKey: string | null;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onSelectDay: (day: CalendarDay) => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export function MonthCalendar({
  month,
  activeDayKey,
  selectedDayKey,
  canGoPrevious,
  canGoNext,
  onSelectDay,
  onPreviousMonth,
  onNextMonth,
}: MonthCalendarProps) {
  const cells = buildCalendarGrid(month);

  return (
    <div className="month-calendar">
      <div className="month-calendar__header">
        <button
          type="button"
          className="calendar-nav-button"
          onClick={onPreviousMonth}
          disabled={!canGoPrevious}
          aria-label="上一个月"
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        <strong>{month.label}</strong>
        <button
          type="button"
          className="calendar-nav-button"
          onClick={onNextMonth}
          disabled={!canGoNext}
          aria-label="下一个月"
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="month-calendar__weekdays" aria-hidden="true">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>

      <div className="month-calendar__grid">
        {cells.map((day, index) => {
          if (!day) {
            return (
              <span
                className="calendar-day calendar-day--blank"
                key={`blank-${index}`}
                aria-hidden="true"
              />
            );
          }

          const hourCount = day.hours.length;
          const isAvailable = hourCount > 0;
          const isActive = day.key === activeDayKey;
          const isSelected = day.key === selectedDayKey;

          return (
            <button
              type="button"
              className={[
                "calendar-day",
                isAvailable ? "calendar-day--available" : "",
                isActive ? "calendar-day--active" : "",
                isSelected ? "calendar-day--selected" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              key={day.key}
              disabled={!isAvailable}
              aria-label={`${month.year}年${month.month}月${day.dayNumber}日，${hourCount} 个小时录像`}
              aria-pressed={isSelected}
              onClick={() => onSelectDay(day)}
            >
              <span>{day.dayNumber}</span>
              {isAvailable ? (
                <small aria-hidden="true">{hourCount}</small>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

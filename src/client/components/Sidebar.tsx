import {
  Camera,
  CalendarDays,
  ChevronDown,
  ChevronsUp,
  Clock3,
  FolderOpen,
  LoaderCircle,
  MonitorPlay,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import type {
  CameraDeviceSummary,
  DeviceHoursResponse,
  SettingsResponse,
} from "../../shared/contracts";
import {
  formatDateLabel,
  formatHourRange,
} from "../../shared/time";
import { useEffect, useMemo, useState } from "react";
import {
  buildCalendarMonths,
  type CalendarDay,
} from "./calendar-model";
import { MonthCalendar } from "./MonthCalendar";

interface SidebarProps {
  appPhase: "loading" | "empty" | "ready" | "error";
  settings: SettingsResponse | null;
  devices: readonly CameraDeviceSummary[];
  selectedDeviceId: string | null;
  deviceHours: DeviceHoursResponse | null;
  devicePhase: "idle" | "loading" | "ready" | "error";
  deviceError: string | null;
  selectedHourId: string | null;
  onOpenFolder: () => void;
  onSelectDevice: (deviceId: string) => void;
  onSelectHour: (hourId: string) => void;
  onRefresh: () => void;
}

export function Sidebar({
  appPhase,
  settings,
  devices,
  selectedDeviceId,
  deviceHours,
  devicePhase,
  deviceError,
  selectedHourId,
  onOpenFolder,
  onSelectDevice,
  onSelectHour,
  onRefresh,
}: SidebarProps) {
  const [expandedMonthKey, setExpandedMonthKey] = useState<string | null>(
    null,
  );
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [expandedDayKey, setExpandedDayKey] = useState<string | null>(null);
  const calendarMonths = useMemo(
    () => buildCalendarMonths(deviceHours?.hours ?? []),
    [deviceHours],
  );
  const activeDayKey = selectedHourId
    ? `${selectedHourId.slice(0, 4)}-${selectedHourId.slice(4, 6)}-${selectedHourId.slice(6, 8)}`
    : null;
  const activeMonthKey = activeDayKey?.slice(0, 7) ?? null;

  useEffect(() => {
    if (activeMonthKey) {
      setExpandedMonthKey(activeMonthKey);
    }
  }, [activeMonthKey]);

  useEffect(() => {
    if (activeDayKey) {
      setSelectedDayKey(activeDayKey);
      setExpandedDayKey(activeDayKey);
    }
  }, [activeDayKey]);

  const toggleMonth = (monthKey: string) => {
    if (expandedMonthKey === monthKey) {
      setExpandedMonthKey(null);
      return;
    }
    setExpandedMonthKey(monthKey);
    if (monthKey === activeMonthKey) {
      setSelectedDayKey(activeDayKey);
      setExpandedDayKey(activeDayKey);
    } else {
      setSelectedDayKey(null);
      setExpandedDayKey(null);
    }
  };

  const selectDay = (day: CalendarDay) => {
    if (day.hours.length === 0) {
      return;
    }
    if (selectedDayKey === day.key) {
      setExpandedDayKey((current) =>
        current === day.key ? null : day.key,
      );
      return;
    }

    setSelectedDayKey(day.key);
    setExpandedDayKey(day.key);
    const latestHour = day.hours.at(-1);
    if (latestHour && latestHour.id !== selectedHourId) {
      onSelectHour(latestHour.id);
    }
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand__mark">
          <MonitorPlay size={21} aria-hidden="true" />
        </span>
        <span>
          <strong>MiCam Replay</strong>
          <small>本地录像回看</small>
        </span>
      </div>

      <section className="source-panel">
        <div className="sidebar__section-heading">
          <span>录像来源</span>
          <button
            type="button"
            className="text-button"
            onClick={onOpenFolder}
          >
            更改
          </button>
        </div>
        <button
          type="button"
          className="source-button"
          onClick={onOpenFolder}
          title={settings?.selectedPath ?? "尚未选择录像目录"}
        >
          <FolderOpen size={18} aria-hidden="true" />
          <span>
            <strong>
              {settings?.selectedPath
                ? settings.selectedPath.split(/[\\/]/).filter(Boolean).at(-1)
                : "选择录像目录"}
            </strong>
            <small>
              {settings?.selectedPath ?? "支持本地磁盘和 NAS 路径"}
            </small>
          </span>
        </button>
      </section>

      {appPhase === "ready" ? (
        <>
          <section className="device-panel">
            <div className="sidebar__section-heading">
              <span>摄像头</span>
              <span className="count-badge">{devices.length}</span>
            </div>
            <div className="device-list">
              {devices.map((device) => (
                <button
                  type="button"
                  className={`device-item ${device.id === selectedDeviceId ? "device-item--active" : ""}`}
                  key={device.id}
                  onClick={() => onSelectDevice(device.id)}
                >
                  <span className="device-item__icon">
                    <Camera size={17} aria-hidden="true" />
                  </span>
                  <span className="device-item__copy">
                    <strong>{device.name}</strong>
                    <small>{device.hourCount} 个小时录像</small>
                  </span>
                  <span className="device-item__status" aria-label="设备已就绪" />
                </button>
              ))}
            </div>
          </section>

          <section className="hours-panel">
            <div className="sidebar__section-heading">
              <span>录像时间</span>
              <button
                type="button"
                className="icon-button icon-button--ghost sidebar__refresh"
                onClick={onRefresh}
                aria-label="刷新录像列表"
                data-tooltip="刷新录像列表"
              >
                <RefreshCw size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="hour-scroll">
              {devicePhase === "loading" ? (
                <div className="sidebar-loading">
                  <LoaderCircle className="spin" size={18} aria-hidden="true" />
                  正在读取时间
                </div>
              ) : devicePhase === "error" ? (
                <div className="sidebar-error" role="alert">
                  <WifiOff size={18} aria-hidden="true" />
                  <span>{deviceError ?? "无法读取录像时间。"}</span>
                  <button
                    type="button"
                    className="text-button"
                    onClick={onRefresh}
                  >
                    重试
                  </button>
                </div>
              ) : calendarMonths.length === 0 ? (
                <div className="sidebar-empty">
                  <CalendarDays size={20} aria-hidden="true" />
                  这里还没有录像
                </div>
              ) : (
                calendarMonths.map((month, monthIndex) => {
                  const isMonthExpanded =
                    expandedMonthKey === month.key;
                  const monthHourCount = month.days.reduce(
                    (total, day) => total + day.hours.length,
                    0,
                  );
                  const expandedDay = month.days.find(
                    (day) => day.key === selectedDayKey,
                  );
                  const previousMonth = calendarMonths[monthIndex + 1];
                  const nextMonth = calendarMonths[monthIndex - 1];

                  return (
                    <div
                      className={`month-group ${
                        month.key === activeMonthKey
                          ? "month-group--active"
                          : ""
                      }`}
                      key={month.key}
                    >
                      <button
                        type="button"
                        className="month-group__header"
                        aria-expanded={isMonthExpanded}
                        aria-controls={`month-group-${month.key}`}
                        onClick={() => toggleMonth(month.key)}
                      >
                        <span className="month-group__label">
                          <CalendarDays size={15} aria-hidden="true" />
                          {month.label}
                        </span>
                        <span className="month-group__meta">
                          {monthHourCount} 小时
                          <ChevronDown
                            className={`month-group__chevron ${
                              isMonthExpanded
                                ? ""
                                : "month-group__chevron--collapsed"
                            }`}
                            size={14}
                            aria-hidden="true"
                          />
                        </span>
                      </button>

                      {isMonthExpanded ? (
                        <div
                          className="month-group__body"
                          id={`month-group-${month.key}`}
                        >
                          <MonthCalendar
                            month={month}
                            activeDayKey={activeDayKey}
                            selectedDayKey={selectedDayKey}
                            canGoPrevious={Boolean(previousMonth)}
                            canGoNext={Boolean(nextMonth)}
                            onSelectDay={selectDay}
                            onPreviousMonth={() => {
                              if (previousMonth) {
                                setExpandedMonthKey(previousMonth.key);
                                setSelectedDayKey(null);
                                setExpandedDayKey(null);
                              }
                            }}
                            onNextMonth={() => {
                              if (nextMonth) {
                                setExpandedMonthKey(nextMonth.key);
                                setSelectedDayKey(null);
                                setExpandedDayKey(null);
                              }
                            }}
                          />

                          {expandedDay ? (
                            <div className="day-panel">
                              <button
                                type="button"
                                className="day-panel__header"
                                aria-expanded={
                                  expandedDayKey === expandedDay.key
                                }
                                aria-controls={`day-panel-${expandedDay.key}`}
                                onClick={() =>
                                  setExpandedDayKey((current) =>
                                    current === expandedDay.key
                                      ? null
                                      : expandedDay.key,
                                  )
                                }
                              >
                                <span>
                                  {formatDateLabel(
                                    expandedDay.hours[0]?.startEpoch ?? 0,
                                  )}
                                </span>
                                <span className="day-panel__meta">
                                  {expandedDay.hours.length} 小时
                                  <ChevronDown
                                    className={`day-panel__chevron ${
                                      expandedDayKey === expandedDay.key
                                        ? ""
                                        : "day-panel__chevron--collapsed"
                                    }`}
                                    size={13}
                                    aria-hidden="true"
                                  />
                                </span>
                              </button>
                              {expandedDayKey === expandedDay.key ? (
                                <div
                                  className="day-panel__items"
                                  id={`day-panel-${expandedDay.key}`}
                                >
                                  {expandedDay.hours.map((hour) => (
                                    <button
                                      type="button"
                                      className={`hour-item ${
                                        hour.id === selectedHourId
                                          ? "hour-item--active"
                                          : ""
                                      }`}
                                      key={hour.id}
                                      onClick={() => onSelectHour(hour.id)}
                                    >
                                      <Clock3 size={15} aria-hidden="true" />
                                      <span>
                                        {formatHourRange(hour.startEpoch)}
                                      </span>
                                      <ChevronsUp
                                        className="hour-item__arrow"
                                        size={14}
                                        aria-hidden="true"
                                      />
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <div className="month-calendar__hint">
                              选择有录像的日期查看小时
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </>
      ) : null}

      <footer className="sidebar__footer">
        <span className="local-indicator" />
        仅在本机读取，不上传画面
      </footer>
    </aside>
  );
}

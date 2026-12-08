"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  IconCalendar,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
} from "./Icons";

export interface TactileDatePickerProps {
  mode?: "date" | "datetime";
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  clearable?: boolean;
  min?: string;
  max?: string;
  className?: string;
  style?: CSSProperties;
  align?: "start" | "end";
}

interface ParsedDate {
  year: number;
  month: number; // 0-11
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
}

interface FloatingPos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  placement: "bottom" | "top";
}

const MONTHS_FULL = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const WEEKDAYS_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseDateString(raw: string | undefined): ParsedDate | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 0;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  if (
    !Number.isFinite(year) ||
    month < 0 ||
    month > 11 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const probe = new Date(year, month, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day, hour, minute };
}

function formatDateValue(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  mode: "date" | "datetime",
): string {
  const datePart = `${year}-${pad2(month + 1)}-${pad2(day)}`;
  if (mode === "datetime") {
    return `${datePart}T${pad2(hour)}:${pad2(minute)}`;
  }
  return datePart;
}

function formatDisplayLabel(
  parsed: ParsedDate | null,
  mode: "date" | "datetime",
  placeholder: string,
): string {
  if (!parsed) return placeholder;
  const base = `${parsed.day} ${MONTHS_SHORT[parsed.month]} ${parsed.year}`;
  if (mode === "datetime") {
    return `${base}, ${pad2(parsed.hour)}:${pad2(parsed.minute)}`;
  }
  return base;
}

function toDayKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

interface CalendarCell {
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
  key: string;
}

function buildCalendarGrid(viewYear: number, viewMonth: number): CalendarCell[] {
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // Monday-first offset: Sun(0) -> 6, Mon(1) -> 0, ..., Sat(6) -> 5
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(viewYear, viewMonth, 1 - startOffset + i);
    const y = d.getFullYear();
    const m = d.getMonth();
    const day = d.getDate();
    cells.push({
      year: y,
      month: m,
      day,
      inCurrentMonth: y === viewYear && m === viewMonth,
      key: toDayKey(y, m, day),
    });
  }
  return cells;
}

function computeCalendarPosition(
  rect: DOMRect,
  align: "start" | "end",
  mode: "date" | "datetime",
): FloatingPos {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const gap = 6;
  const width = Math.min(292, vw - margin * 2);
  const estimatedHeight = mode === "datetime" ? 378 : 332;

  let left = align === "end" ? rect.right - width : rect.left;
  if (left + width > vw - margin) {
    left = Math.max(margin, rect.right - width);
  }
  if (left + width > vw - margin) {
    left = Math.max(margin, vw - width - margin);
  }
  if (left < margin) {
    left = margin;
  }

  const spaceBelow = vh - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openBelow = spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove;

  if (openBelow) {
    return {
      left,
      width,
      top: rect.bottom + gap,
      placement: "bottom",
    };
  }

  return {
    left,
    width,
    bottom: vh - rect.top + gap,
    placement: "top",
  };
}

export function TactileDatePicker({
  mode = "date",
  value,
  defaultValue,
  onChange,
  name,
  id,
  placeholder,
  ariaLabel,
  disabled = false,
  clearable = true,
  min,
  max,
  className,
  style,
  align = "start",
}: TactileDatePickerProps) {
  const reactId = useId();
  const dialogId = `tc-date-dialog-${reactId}`;

  const resolvedPlaceholder =
    placeholder ??
    (mode === "datetime" ? "Pilih tanggal & jam" : "Pilih tanggal");

  const isControlled = value !== undefined;
  const [uncontrolled, setUncontrolled] = useState<{
    seed: string | undefined;
    value: string;
  }>(() => ({
    seed: defaultValue,
    value: defaultValue ?? "",
  }));

  const currentValue = isControlled
    ? value
    : uncontrolled.seed === defaultValue
      ? uncontrolled.value
      : (defaultValue ?? "");

  const parsedCurrent = useMemo(
    () => parseDateString(currentValue),
    [currentValue],
  );

  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"days" | "months">("days");
  const [viewDate, setViewDate] = useState<{ year: number; month: number }>(
    () => {
      const p = parseDateString(currentValue);
      if (p) return { year: p.year, month: p.month };
      return { year: 2026, month: 0 };
    },
  );
  const viewYear = viewDate.year;
  const viewMonth = viewDate.month;
  const [hourDraft, setHourDraft] = useState("09");
  const [minuteDraft, setMinuteDraft] = useState("00");
  const [pos, setPos] = useState<FloatingPos | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const today = new Date();
  const todayKey = toDayKey(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  const minKey = useMemo(() => {
    const p = parseDateString(min);
    return p ? toDayKey(p.year, p.month, p.day) : null;
  }, [min]);

  const maxKey = useMemo(() => {
    const p = parseDateString(max);
    return p ? toDayKey(p.year, p.month, p.day) : null;
  }, [max]);

  const selectedKey = parsedCurrent
    ? toDayKey(parsedCurrent.year, parsedCurrent.month, parsedCurrent.day)
    : null;

  const calendarCells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth),
    [viewYear, viewMonth],
  );

  const closePicker = useCallback((restoreFocus = false) => {
    setOpen(false);
    setViewMode("days");
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const openPicker = useCallback(() => {
    if (disabled) return;
    const triggerEl = triggerRef.current;
    if (triggerEl) {
      const rect = triggerEl.getBoundingClientRect();
      setPos(computeCalendarPosition(rect, align, mode));
      const rdxRoot = triggerEl.closest(".rdx-root") as HTMLElement | null;
      setPortalTarget(rdxRoot ?? document.body);
    }
    const now = new Date();
    const base = parsedCurrent ?? {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
    };
    setViewDate({ year: base.year, month: base.month });
    setHourDraft(pad2(base.hour));
    setMinuteDraft(pad2(base.minute));
    setViewMode("days");
    setOpen(true);
  }, [disabled, align, mode, parsedCurrent]);

  const emitValue = useCallback(
    (nextVal: string) => {
      if (!isControlled) {
        setUncontrolled({ seed: defaultValue, value: nextVal });
      }
      onChange?.(nextVal);
    },
    [isControlled, defaultValue, onChange],
  );

  const isCellDisabled = useCallback(
    (key: string) => {
      if (minKey && key < minKey) return true;
      if (maxKey && key > maxKey) return true;
      return false;
    },
    [minKey, maxKey],
  );

  const handleSelectCell = useCallback(
    (cell: CalendarCell) => {
      if (isCellDisabled(cell.key)) return;
      const h = Math.max(0, Math.min(23, Number(hourDraft) || 0));
      const m = Math.max(0, Math.min(59, Number(minuteDraft) || 0));
      const next = formatDateValue(cell.year, cell.month, cell.day, h, m, mode);
      emitValue(next);
      setViewDate({ year: cell.year, month: cell.month });
      if (mode === "date") {
        closePicker(true);
      }
    },
    [isCellDisabled, hourDraft, minuteDraft, mode, emitValue, closePicker],
  );

  const commitTime = useCallback(
    (nextHour: number, nextMinute: number) => {
      const clampedH = ((nextHour % 24) + 24) % 24;
      const clampedM = ((nextMinute % 60) + 60) % 60;
      setHourDraft(pad2(clampedH));
      setMinuteDraft(pad2(clampedM));

      const now = new Date();
      const base = parsedCurrent ?? {
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
        hour: clampedH,
        minute: clampedM,
      };
      const next = formatDateValue(
        base.year,
        base.month,
        base.day,
        clampedH,
        clampedM,
        "datetime",
      );
      emitValue(next);
    },
    [parsedCurrent, emitValue],
  );

  const handleToday = useCallback(() => {
    const now = new Date();
    const key = toDayKey(now.getFullYear(), now.getMonth(), now.getDate());
    if (isCellDisabled(key)) return;
    setViewDate({ year: now.getFullYear(), month: now.getMonth() });
    setHourDraft(pad2(now.getHours()));
    setMinuteDraft(pad2(now.getMinutes()));
    const next = formatDateValue(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours(),
      now.getMinutes(),
      mode,
    );
    emitValue(next);
    if (mode === "date") {
      closePicker(true);
    }
  }, [isCellDisabled, mode, emitValue, closePicker]);

  const handleClear = useCallback(() => {
    emitValue("");
    closePicker(true);
  }, [emitValue, closePicker]);

  const shiftMonth = useCallback((delta: number) => {
    setViewDate((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }, []);

  // Reposition on viewport resize or ancestor scroll
  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = (event?: Event) => {
      if (
        event?.type === "scroll" &&
        event.target instanceof Node &&
        panelRef.current?.contains(event.target)
      ) {
        return;
      }
      const triggerEl = triggerRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      if (rect.bottom < -4 || rect.top > window.innerHeight + 4) {
        closePicker(false);
        return;
      }
      setPos(computeCalendarPosition(rect, align, mode));
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, align, mode, closePicker]);

  // Outside click and capture-phase Escape handling
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      closePicker(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closePicker(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, closePicker]);

  const handleTriggerKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled || open) return;
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  };

  const displayLabel = formatDisplayLabel(
    parsedCurrent,
    mode,
    resolvedPlaceholder,
  );
  const isPlaceholder = !parsedCurrent;

  const triggerInlineStyle: CSSProperties | undefined =
    style?.height !== undefined || style?.fontSize !== undefined
      ? {
          ...(style.height !== undefined ? { height: style.height } : {}),
          ...(style.fontSize !== undefined ? { fontSize: style.fontSize } : {}),
        }
      : undefined;

  const wrapperInlineStyle: CSSProperties | undefined = style
    ? {
        ...style,
        height: undefined,
      }
    : undefined;

  return (
    <div
      className={`tc-date-wrap${className ? ` ${className}` : ""}`}
      style={wrapperInlineStyle}
    >
      {name && <input type="hidden" name={name} value={currentValue} />}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={ariaLabel || resolvedPlaceholder}
        disabled={disabled}
        data-open={open ? "true" : undefined}
        data-placeholder={isPlaceholder ? "true" : undefined}
        className="tc-date-trigger"
        style={triggerInlineStyle}
        onClick={(e) => {
          e.preventDefault();
          if (open) {
            closePicker(false);
          } else {
            openPicker();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="tc-date-value tabular">{displayLabel}</span>
        <span className="tc-date-icon" aria-hidden="true">
          <IconCalendar size={14} />
        </span>
      </button>

      {open &&
        pos &&
        portalTarget &&
        createPortal(
          <div
            ref={panelRef}
            id={dialogId}
            role="dialog"
            aria-label={
              mode === "datetime"
                ? "Pilih tanggal dan waktu"
                : "Pilih tanggal"
            }
            className="tc-popover tc-date-panel"
            data-placement={pos.placement}
            style={{
              left: pos.left,
              width: pos.width,
              ...(pos.top !== undefined ? { top: pos.top } : {}),
              ...(pos.bottom !== undefined ? { bottom: pos.bottom } : {}),
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Header Navigation */}
            <div className="tc-date-head">
              <button
                type="button"
                className="tc-date-nav-btn"
                aria-label={
                  viewMode === "days" ? "Bulan sebelumnya" : "Tahun sebelumnya"
                }
                onClick={() => {
                  if (viewMode === "days") {
                    shiftMonth(-1);
                  } else {
                    setViewDate((prev) => ({ ...prev, year: prev.year - 1 }));
                  }
                }}
              >
                <IconChevronLeft size={15} />
              </button>

              <button
                type="button"
                className="tc-date-month-btn"
                aria-label={
                  viewMode === "days"
                    ? "Pilih bulan dan tahun"
                    : "Kembali ke kalender tanggal"
                }
                onClick={() =>
                  setViewMode((prev) => (prev === "days" ? "months" : "days"))
                }
              >
                <span className="tabular">
                  {viewMode === "days"
                    ? `${MONTHS_FULL[viewMonth]} ${viewYear}`
                    : `${viewYear}`}
                </span>
                <IconChevronDown
                  size={13}
                  style={{
                    transform:
                      viewMode === "months" ? "rotate(180deg)" : undefined,
                    transition: "transform 140ms ease-out",
                  }}
                />
              </button>

              <button
                type="button"
                className="tc-date-nav-btn"
                aria-label={
                  viewMode === "days" ? "Bulan berikutnya" : "Tahun berikutnya"
                }
                onClick={() => {
                  if (viewMode === "days") {
                    shiftMonth(1);
                  } else {
                    setViewDate((prev) => ({ ...prev, year: prev.year + 1 }));
                  }
                }}
              >
                <IconChevronRight size={15} />
              </button>
            </div>

            {viewMode === "days" ? (
              <>
                <div className="tc-date-weekdays" aria-hidden="true">
                  {WEEKDAYS_SHORT.map((wd) => (
                    <span key={wd} className="tc-date-weekday">
                      {wd}
                    </span>
                  ))}
                </div>

                <div className="tc-date-grid" role="grid">
                  {calendarCells.map((cell) => {
                    const isSelected = cell.key === selectedKey;
                    const isToday = cell.key === todayKey;
                    const cellDisabled = isCellDisabled(cell.key);
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        disabled={cellDisabled}
                        data-outside={!cell.inCurrentMonth ? "true" : undefined}
                        data-today={isToday ? "true" : undefined}
                        data-selected={isSelected ? "true" : undefined}
                        aria-pressed={isSelected}
                        aria-label={`${cell.day} ${MONTHS_FULL[cell.month]} ${cell.year}`}
                        className="tc-date-cell tabular"
                        onClick={() => handleSelectCell(cell)}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="tc-date-month-grid">
                {MONTHS_SHORT.map((mLabel, idx) => {
                  const isCurrentView = idx === viewMonth;
                  const isSelectedMonth =
                    parsedCurrent !== null &&
                    parsedCurrent.year === viewYear &&
                    parsedCurrent.month === idx;
                  return (
                    <button
                      key={mLabel}
                      type="button"
                      data-active={isCurrentView ? "true" : undefined}
                      data-selected={isSelectedMonth ? "true" : undefined}
                      className="tc-date-month-cell"
                      onClick={() => {
                        setViewDate((prev) => ({ ...prev, month: idx }));
                        setViewMode("days");
                      }}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {mode === "datetime" && (
              <div className="tc-date-time-row">
                <span className="tc-date-time-label">
                  <IconClock size={14} />
                  <span>Jam</span>
                </span>
                <div className="tc-date-time-inputs">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    aria-label="Jam"
                    className="tc-date-time-well tabular"
                    value={hourDraft}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setHourDraft(digits);
                      if (digits.length === 2) {
                        const n = Math.min(23, Number(digits));
                        commitTime(n, Number(minuteDraft) || 0);
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(0, Math.min(23, Number(hourDraft) || 0));
                      commitTime(n, Number(minuteDraft) || 0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        commitTime((Number(hourDraft) || 0) + 1, Number(minuteDraft) || 0);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        commitTime((Number(hourDraft) || 0) - 1, Number(minuteDraft) || 0);
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        const n = Math.max(0, Math.min(23, Number(hourDraft) || 0));
                        commitTime(n, Number(minuteDraft) || 0);
                        closePicker(true);
                      }
                    }}
                  />
                  <span className="tc-date-time-colon" aria-hidden="true">
                    :
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    aria-label="Menit"
                    className="tc-date-time-well tabular"
                    value={minuteDraft}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
                      setMinuteDraft(digits);
                      if (digits.length === 2) {
                        const n = Math.min(59, Number(digits));
                        commitTime(Number(hourDraft) || 0, n);
                      }
                    }}
                    onBlur={() => {
                      const n = Math.max(0, Math.min(59, Number(minuteDraft) || 0));
                      commitTime(Number(hourDraft) || 0, n);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp") {
                        e.preventDefault();
                        commitTime(Number(hourDraft) || 0, (Number(minuteDraft) || 0) + 1);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        commitTime(Number(hourDraft) || 0, (Number(minuteDraft) || 0) - 1);
                      } else if (e.key === "Enter") {
                        e.preventDefault();
                        const n = Math.max(0, Math.min(59, Number(minuteDraft) || 0));
                        commitTime(Number(hourDraft) || 0, n);
                        closePicker(true);
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <div className="tc-date-foot">
              <div className="tc-date-foot-left">
                <button
                  type="button"
                  className="tc-date-foot-btn"
                  onClick={handleToday}
                >
                  {mode === "datetime" ? "Sekarang" : "Hari ini"}
                </button>
                {clearable && currentValue && (
                  <button
                    type="button"
                    className="tc-date-foot-btn"
                    data-muted="true"
                    onClick={handleClear}
                  >
                    Hapus
                  </button>
                )}
              </div>

              {mode === "datetime" && (
                <button
                  type="button"
                  className="tc-date-done-btn"
                  onClick={() => closePicker(true)}
                >
                  Selesai
                </button>
              )}
            </div>
          </div>,
          portalTarget,
        )}
    </div>
  );
}

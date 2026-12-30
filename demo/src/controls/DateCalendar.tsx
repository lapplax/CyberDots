import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonthMatrix, isSameDay } from './datePresets';
import { useControlsT } from './i18n-bridge';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export interface DateCalendarProps {
  viewYear: number;
  viewMonth: number;
  onViewChange: (year: number, month: number) => void;
  selectedDate: Date | null;
  rangeStart?: Date | null;
  rangeEnd?: Date | null;
  onSelectDay: (day: Date) => void;
  disablePast?: boolean;
  timeValue: Date;
  onTimeChange: (hours: number, minutes: number, seconds: number) => void;
  timeLabel?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function clamp(n: number, min: number, max: number): number {
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function DateCalendar({
  viewYear,
  viewMonth,
  onViewChange,
  selectedDate,
  rangeStart,
  rangeEnd,
  onSelectDay,
  disablePast,
  timeValue,
  onTimeChange,
  timeLabel,
}: DateCalendarProps) {
  const { t } = useControlsT();
  const resolvedTimeLabel = timeLabel ?? t('calendar.timeLabel', '时间');
  const weekdays = WEEKDAYS.map((w, i) => t(`weekday.${i}`, w));
  const days = getMonthMatrix(viewYear, viewMonth);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  const prevMonth = () => {
    if (viewMonth === 0) onViewChange(viewYear - 1, 11);
    else onViewChange(viewYear, viewMonth - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) onViewChange(viewYear + 1, 0);
    else onViewChange(viewYear, viewMonth + 1);
  };

  const isInRange = (day: Date): boolean => {
    if (!rangeStart || !rangeEnd) return false;
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
    const s = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), rangeStart.getDate()).getTime();
    const e = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), rangeEnd.getDate()).getTime();
    const [min, max] = s <= e ? [s, e] : [e, s];
    return t > min && t < max;
  };

  return (
    <div className="flex flex-col gap-2 w-[252px] select-none">
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={prevMonth}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent text-[var(--cyberdots-text-secondary)] hover:bg-[var(--cyberdots-hover-surface)] hover:border-[var(--cyberdots-hover-border)]"
          aria-label={t('calendar.prevMonth', '上个月')}
        >
          <ChevronLeft size={15} />
        </button>
        <span className="text-sm font-semibold text-[var(--cyberdots-text-primary)]">
          {t('calendar.yearMonth', '{year} 年 {month} 月', { year: viewYear, month: pad2(viewMonth + 1) })}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent text-[var(--cyberdots-text-secondary)] hover:bg-[var(--cyberdots-hover-surface)] hover:border-[var(--cyberdots-hover-border)]"
          aria-label={t('calendar.nextMonth', '下个月')}
        >
          <ChevronRight size={15} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-[var(--cyberdots-text-muted)]">
        {weekdays.map((w, idx) => (
          <div key={idx} className="py-1 font-medium">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {days.map((day) => {
          const inMonth = day.getMonth() === viewMonth;
          const isToday = isSameDay(day, today);
          const isSelected = Boolean(
            (selectedDate && isSameDay(day, selectedDate)) ||
              (rangeStart && isSameDay(day, rangeStart)) ||
              (rangeEnd && isSameDay(day, rangeEnd)),
          );
          const inBetween = isInRange(day);
          const isDisabled = Boolean(disablePast && day < todayStart);

          let cls =
            'flex h-8 w-8 items-center justify-center rounded-md text-xs font-medium cyberdots-press cursor-pointer ';
          if (isDisabled) {
            cls += 'opacity-30 cursor-not-allowed text-[var(--cyberdots-text-muted)]';
          } else if (isSelected) {
            cls += 'cyberdots-select-pop bg-[var(--cyberdots-mtai-filled-bg)] text-[var(--cyberdots-mtai-filled-fg)] font-semibold';
          } else if (inBetween) {
            cls += 'bg-[var(--cyberdots-hover-surface)] text-[var(--cyberdots-text-primary)]';
          } else if (!inMonth) {
            cls += 'text-[var(--cyberdots-text-muted)] opacity-55 hover:bg-[var(--cyberdots-hover-surface)]';
          } else if (isToday) {
            cls +=
              'border border-[var(--cyberdots-border-strong)] text-[var(--cyberdots-text-primary)] font-semibold hover:bg-[var(--cyberdots-hover-surface)]';
          } else {
            cls += 'text-[var(--cyberdots-text-primary)] hover:bg-[var(--cyberdots-hover-surface)]';
          }

          return (
            <button
              key={day.toISOString()}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectDay(day)}
              className={cls}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[var(--cyberdots-border)] pt-2">
        <span className="text-xs text-[var(--cyberdots-text-muted)]">{resolvedTimeLabel}</span>
        <div className="flex items-center gap-1 font-mono text-xs">
          <input
            type="number"
            min={0}
            max={23}
            aria-label={t('calendar.hour', '时')}
            value={pad2(timeValue.getHours())}
            onChange={(e) => onTimeChange(clamp(Number(e.target.value), 0, 23), timeValue.getMinutes(), timeValue.getSeconds())}
            className="h-7 w-10 rounded-md border border-[var(--cyberdots-border)] bg-[var(--cyberdots-surface)] text-center text-xs text-[var(--cyberdots-text-primary)] focus:border-[var(--cyberdots-border-strong)] focus:outline-none"
          />
          <span>:</span>
          <input
            type="number"
            min={0}
            max={59}
            aria-label={t('calendar.minute', '分')}
            value={pad2(timeValue.getMinutes())}
            onChange={(e) => onTimeChange(timeValue.getHours(), clamp(Number(e.target.value), 0, 59), timeValue.getSeconds())}
            className="h-7 w-10 rounded-md border border-[var(--cyberdots-border)] bg-[var(--cyberdots-surface)] text-center text-xs text-[var(--cyberdots-text-primary)] focus:border-[var(--cyberdots-border-strong)] focus:outline-none"
          />
          <span>:</span>
          <input
            type="number"
            min={0}
            max={59}
            aria-label={t('calendar.second', '秒')}
            value={pad2(timeValue.getSeconds())}
            onChange={(e) => onTimeChange(timeValue.getHours(), timeValue.getMinutes(), clamp(Number(e.target.value), 0, 59))}
            className="h-7 w-10 rounded-md border border-[var(--cyberdots-border)] bg-[var(--cyberdots-surface)] text-center text-xs text-[var(--cyberdots-text-primary)] focus:border-[var(--cyberdots-border-strong)] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

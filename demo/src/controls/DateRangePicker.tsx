import { useMemo, useState } from 'react';
import { ActionIcon, Button, Popover } from '@mantine/core';
import { Calendar, X } from 'lucide-react';
import { DateCalendar } from './DateCalendar';
import { formatLocalDateTime, getDateRangePresets, parseDateTimeString } from './datePresets';
import { TimezoneTip, type TimezoneEntry } from './TimezoneTip';
import { useControlsT } from './i18n-bridge';

export interface DateRangePickerProps {
  label?: string;
  startValue: string;
  endValue: string;
  onChange: (start: string, end: string) => void;
  disabled?: boolean;
  clearable?: boolean;
  size?: 'xs' | 'sm' | 'md';
  w?: number | string;
  zones?: TimezoneEntry[];
  sourceTimezone?: string;
}

export function DateRangePicker({
  label,
  startValue,
  endValue,
  onChange,
  disabled,
  clearable = true,
  size = 'sm',
  w = 340,
  zones = [],
  sourceTimezone,
}: DateRangePickerProps) {
  const { locale, t } = useControlsT();
  const resolvedLabel = label === undefined ? t('range.label', '时间范围') : label;
  const [opened, setOpened] = useState(false);
  const [prevRange, setPrevRange] = useState(() => ({ startValue, endValue }));
  const [draftStart, setDraftStart] = useState(startValue);
  const [draftEnd, setDraftEnd] = useState(endValue);
  const [selectingEnd, setSelectingEnd] = useState(false);

  if (startValue !== prevRange.startValue || endValue !== prevRange.endValue) {
    setPrevRange({ startValue, endValue });
    setDraftStart(startValue);
    setDraftEnd(endValue);
  }

  const presets = useMemo(() => {
    void locale;
    return getDateRangePresets();
  }, [locale]);
  const startDate = useMemo(() => parseDateTimeString(draftStart), [draftStart]);
  const endDate = useMemo(() => parseDateTimeString(draftEnd), [draftEnd]);

  const initialView = startDate ?? new Date();
  const [viewYear, setViewYear] = useState(initialView.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialView.getMonth());

  const handleSelectDay = (day: Date) => {
    if (!selectingEnd) {
      const base = startDate ?? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0);
      const next = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        base.getHours(),
        base.getMinutes(),
        base.getSeconds(),
      );
      setDraftStart(formatLocalDateTime(next));
      setSelectingEnd(true);
    } else {
      const base = endDate ?? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59);
      const next = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        base.getHours(),
        base.getMinutes(),
        base.getSeconds(),
      );
      const nextStr = formatLocalDateTime(next);
      if (startDate && next < startDate) {
        setDraftStart(nextStr);
        setDraftEnd(draftStart);
      } else {
        setDraftEnd(nextStr);
      }
      setSelectingEnd(false);
    }
  };

  const handleTimeChange = (hours: number, minutes: number, seconds: number) => {
    if (!selectingEnd) {
      const base = startDate ?? new Date();
      setDraftStart(formatLocalDateTime(new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minutes, seconds)));
    } else {
      const base = endDate ?? new Date();
      setDraftEnd(formatLocalDateTime(new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minutes, seconds)));
    }
  };

  const handleConfirm = () => {
    onChange(draftStart, draftEnd);
    setOpened(false);
  };

  const handleClear = () => {
    setDraftStart('');
    setDraftEnd('');
    onChange('', '');
    setOpened(false);
  };

  const unsetText = t('range.unset', '未设置');
  const displayText =
    startValue || endValue
      ? `${startValue || unsetText} ~ ${endValue || unsetText}`
      : t('range.placeholder', '请选择时间范围');
  const heightClass = size === 'xs' ? 'h-[30px]' : size === 'md' ? 'h-[42px]' : 'h-[36px]';

  return (
    <div className="flex flex-col gap-1" style={{ width: w }}>
      {resolvedLabel && <span className="text-[13px] font-medium text-[var(--cyberdots-text-primary)]">{resolvedLabel}</span>}
      <Popover opened={opened} onChange={setOpened} position="bottom-start" shadow="md" radius="md" withinPortal>
        <Popover.Target>
          <div
            key={`${startValue}|${endValue}`}
            role="button"
            tabIndex={disabled ? -1 : 0}
            onClick={() => {
              if (!disabled) setOpened((o) => !o);
            }}
            onKeyDown={(e) => {
              if (!disabled && (e.key === 'Enter' || e.key === ' ')) setOpened((o) => !o);
            }}
            className={`flex ${heightClass} cursor-pointer items-center justify-between gap-2 rounded-md border border-[var(--cyberdots-border)] bg-[var(--cyberdots-surface)] px-2.5 text-xs cyberdots-press hover:border-[var(--cyberdots-hover-border)] ${startValue || endValue ? 'cyberdots-trigger-flash' : ''} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Calendar size={14} className="shrink-0 text-[var(--cyberdots-text-muted)]" />
              <span
                className={`truncate font-mono ${startValue || endValue ? 'text-[var(--cyberdots-text-primary)]' : 'text-[var(--cyberdots-text-muted)]'}`}
              >
                {displayText}
              </span>
            </div>
            {clearable && (startValue || endValue) && !disabled && (
              <ActionIcon
                variant="subtle"
                size="xs"
                color="gray"
                aria-label={t('range.clear', '清除时间范围')}
                onClick={(e) => {
                  e.stopPropagation();
                  handleClear();
                }}
              >
                <X size={13} />
              </ActionIcon>
            )}
          </div>
        </Popover.Target>
        <Popover.Dropdown p={0} className="overflow-hidden border-[var(--cyberdots-border)] bg-[var(--cyberdots-surface)]">
          {zones.length > 0 && (
            <TimezoneTip
              value={draftStart || draftEnd ? [draftStart, draftEnd] : null}
              zones={zones}
              sourceTimezone={sourceTimezone}
            />
          )}
          <div className="flex">
            <div className="flex w-[108px] flex-col gap-0.5 border-r border-[var(--cyberdots-border)] p-2 max-h-[360px] overflow-y-auto">
              {presets.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => {
                    setDraftStart(preset.start);
                    setDraftEnd(preset.end);
                    const p = parseDateTimeString(preset.start);
                    if (p) {
                      setViewYear(p.getFullYear());
                      setViewMonth(p.getMonth());
                    }
                    onChange(preset.start, preset.end);
                    setOpened(false);
                  }}
                  className="cursor-pointer rounded-md px-2 py-1 text-left text-xs text-[var(--cyberdots-text-secondary)] hover:bg-[var(--cyberdots-hover-surface)] hover:text-[var(--cyberdots-text-primary)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 p-3">
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectingEnd(false)}
                  className={`cursor-pointer rounded-md border px-2 py-1 font-mono ${!selectingEnd ? 'border-[var(--cyberdots-border-strong)] bg-[var(--cyberdots-hover-surface)] text-[var(--cyberdots-text-primary)] font-semibold' : 'border-[var(--cyberdots-border)] text-[var(--cyberdots-text-muted)]'}`}
                >
                  {draftStart || t('range.startTime', '开始时间')}
                </button>
                <span className="text-[var(--cyberdots-text-muted)]">~</span>
                <button
                  type="button"
                  onClick={() => setSelectingEnd(true)}
                  className={`cursor-pointer rounded-md border px-2 py-1 font-mono ${selectingEnd ? 'border-[var(--cyberdots-border-strong)] bg-[var(--cyberdots-hover-surface)] text-[var(--cyberdots-text-primary)] font-semibold' : 'border-[var(--cyberdots-border)] text-[var(--cyberdots-text-muted)]'}`}
                >
                  {draftEnd || t('range.endTime', '结束时间')}
                </button>
              </div>
              <DateCalendar
                viewYear={viewYear}
                viewMonth={viewMonth}
                onViewChange={(y, m) => {
                  setViewYear(y);
                  setViewMonth(m);
                }}
                selectedDate={null}
                rangeStart={startDate}
                rangeEnd={endDate}
                onSelectDay={handleSelectDay}
                timeValue={selectingEnd ? (endDate ?? new Date()) : (startDate ?? new Date())}
                onTimeChange={handleTimeChange}
                timeLabel={selectingEnd ? t('range.endTime', '结束时间') : t('range.startTime', '开始时间')}
              />
              <div className="flex items-center justify-end gap-2 border-t border-[var(--cyberdots-border)] pt-2">
                <Button size="xs" variant="default" onClick={() => setOpened(false)}>
                  {t('range.cancel', '取消')}
                </Button>
                <Button size="xs" onClick={handleConfirm}>
                  {t('range.confirm', '确定')}
                </Button>
              </div>
            </div>
          </div>
        </Popover.Dropdown>
      </Popover>
    </div>
  );
}

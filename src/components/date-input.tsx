'use client';

import { useEffect, useId, useRef, useSyncExternalStore, type ComponentProps } from 'react';
import { CalendarDays } from 'lucide-react';
import { dateLabel, parseDateInput } from '@/lib/period';

type Props = Omit<
  ComponentProps<'input'>,
  'type' | 'onChange' | 'value' | 'defaultValue' | 'min' | 'max'
> & {
  label?: string;
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  compact?: boolean;
  onDateChange?: (value: string) => void;
};

const touchPointerQuery = '(any-pointer: coarse)';

function subscribeTouchPointer(onChange: () => void) {
  const query = window.matchMedia(touchPointerQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

const hasTouchPointer = () => window.matchMedia(touchPointerQuery).matches;
const serverHasTouchPointer = () => false;

function validationMessage(value: string, date: string | null, min?: string, max?: string) {
  if (!value) return '';
  if (!date) return 'Nhập ngày hợp lệ theo dạng dd/mm/yyyy.';
  if (min && date < min) return 'Chọn ngày từ ' + dateLabel(min) + ' trở đi.';
  if (max && date > max) return 'Chọn ngày đến ' + dateLabel(max) + '.';
  return '';
}

export function DateInput({
  label,
  value,
  defaultValue,
  min,
  max,
  compact = false,
  onDateChange,
  id,
  disabled,
  readOnly,
  ...props
}: Props) {
  const fieldId = useId();
  const dateId = id ?? fieldId;
  const text = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const directPicker = useSyncExternalStore(subscribeTouchPointer, hasTouchPointer, serverHasTouchPointer);

  useEffect(() => {
    const input = text.current;
    if (input)
      input.setCustomValidity(
        validationMessage(input.value, parseDateInput(input.value), min, max),
      );
  }, [value, defaultValue, min, max]);

  function update(raw: string) {
    const input = text.current;
    if (!input) return;
    const date = parseDateInput(raw);
    const display = date ? dateLabel(date) : raw;
    if (input.value !== display) input.value = display;
    input.setCustomValidity(validationMessage(display, date, min, max));
    onDateChange?.(date ?? raw);
  }

  function syncPicker() {
    const calendar = picker.current;
    if (!calendar) return;
    const date = parseDateInput(text.current?.value ?? '') ?? '';
    if (calendar.value !== date) calendar.value = date;
  }

  function openPicker() {
    const calendar = picker.current;
    if (!calendar || disabled || readOnly) return;
    syncPicker();
    if (directPicker || typeof calendar.showPicker !== 'function') {
      calendar.focus({ preventScroll: true });
    }
    if (typeof calendar.showPicker === 'function') calendar.showPicker();
    else calendar.click();
  }

  return (
    <span className="date-field">
      {label && <label htmlFor={dateId}>{label}</label>}
      <span className="date-input">
        <input
          {...props}
          id={dateId}
          ref={text}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/yyyy"
          value={value === undefined ? undefined : dateLabel(value)}
          defaultValue={defaultValue === undefined ? undefined : dateLabel(defaultValue)}
          disabled={disabled}
          readOnly={readOnly}
          aria-keyshortcuts="Alt+ArrowDown"
          onChange={(event) => update(event.currentTarget.value)}
          onKeyDown={(event) => {
            props.onKeyDown?.(event);
            if (!event.defaultPrevented && event.altKey && event.key === 'ArrowDown') {
              event.preventDefault();
              openPicker();
            }
          }}
        />
        <button
          type="button"
          className="date-picker-toggle"
          tabIndex={compact || directPicker ? -1 : undefined}
          disabled={disabled || readOnly}
          aria-label="Mở lịch"
          aria-hidden={directPicker || undefined}
          onClick={openPicker}
        >
          <CalendarDays size={16} aria-hidden="true" />
        </button>
        <input
          ref={picker}
          form={dateId + '-calendar-only'}
          type="date"
          min={min}
          max={max}
          tabIndex={directPicker && !compact ? undefined : -1}
          aria-hidden={!directPicker}
          aria-label="Mở lịch"
          disabled={disabled || readOnly}
          className="date-picker-native"
          onPointerDown={syncPicker}
          onFocus={syncPicker}
          onChange={(event) => {
            update(event.currentTarget.value);
            if (!directPicker) text.current?.focus({ preventScroll: true });
          }}
        />
      </span>
    </span>
  );
}

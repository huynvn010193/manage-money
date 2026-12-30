'use client';

import { useEffect, useId, useRef, type ComponentProps } from 'react';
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

  function openPicker() {
    const calendar = picker.current;
    if (!calendar || disabled || readOnly) return;
    calendar.value = parseDateInput(text.current?.value ?? '') ?? '';
    if (typeof calendar.showPicker === 'function') calendar.showPicker();
    else {
      calendar.focus();
      calendar.click();
    }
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
        <input
          ref={picker}
          form={dateId + '-calendar-only'}
          type="date"
          min={min}
          max={max}
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled || readOnly}
          className="date-picker-native"
          onChange={(event) => {
            update(event.currentTarget.value);
            text.current?.focus({ preventScroll: true });
          }}
        />
        <button
          type="button"
          className="date-picker-toggle"
          tabIndex={compact ? -1 : undefined}
          disabled={disabled || readOnly}
          aria-label="Mở lịch"
          onClick={openPicker}
        >
          <CalendarDays size={16} aria-hidden="true" />
        </button>
      </span>
    </span>
  );
}

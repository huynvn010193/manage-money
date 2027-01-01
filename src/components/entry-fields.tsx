import { Fragment } from 'react';
import { Star } from 'lucide-react';
import { kinds, type Field, type Line, type Account } from '@/lib/book';
import { formatVndInput } from '@/lib/period';
import { DateInput } from './date-input';
import { Button } from './ui/button';
import { TableCell } from './ui/table';

export const labels = {
  date: 'Ngày',
  title: 'Nội dung',
  amount: 'Số tiền (đ)',
  kind: 'Loại',
  account: 'Tài khoản',
  group: 'Nhóm',
  note: 'Ghi chú',
  destination: 'Tài khoản nhận',
};
export const fields: Field[] = ['date', 'title', 'amount', 'kind', 'account', 'group', 'note'];

type Props = {
  value: Line;
  accounts: Account[];
  onChange: (next: Line) => void;
  error?: Field;
  min?: string;
  max?: string;
  pending: boolean;
  mobile?: boolean;
};
export function EntryFields({
  value,
  accounts,
  onChange,
  error,
  min,
  max,
  mobile,
  pending,
}: Props) {
  function field(key: Field) {
    const attrs = {
      'aria-label': labels[key],
      'data-field': key,
      'aria-invalid': error === key,
      value: value[key],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const raw = e.target.value;
        onChange({ ...value, [key]: key === 'amount' ? formatVndInput(raw) : raw });
      },
    };
    switch (key) {
      case 'date':
        return (
          <DateInput
            key="date"
            label={mobile ? labels.date : undefined}
            aria-label={mobile ? undefined : labels.date}
            data-field="date"
            aria-invalid={error === 'date'}
            value={value.date}
            onDateChange={(date) => onChange({ ...value, date })}
            min={min}
            max={max}
            compact={!mobile}
            readOnly={pending}
          />
        );
      case 'amount':
        return (
          <input
            readOnly={pending}
            {...attrs}
            inputMode="numeric"
            placeholder="0"
            maxLength={22}
            className="text-right font-medium"
          />
        );
      case 'kind':
        return (
          <select disabled={pending} {...attrs}>
            {Object.entries(kinds).map(([k, n]) => (
              <option value={k} key={k}>
                {n}
              </option>
            ))}
          </select>
        );
      case 'account':
      case 'destination':
        return (
          <select disabled={pending} {...attrs}>
            <option value="">Chọn tài khoản</option>
            {accounts
              .filter(
                (a) =>
                  (!a.archived || a.id === value[key]) &&
                  (key !== 'destination' || a.id !== value.account),
              )
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.archived ? ' · Đã ngừng' : ''}
                </option>
              ))}
          </select>
        );
      case 'group':
        return (
          <input
            readOnly={pending}
            {...attrs}
            list={value.kind === 'expense' ? 'groups-expense' : 'groups-income'}
            maxLength={80}
            placeholder="Chọn hoặc nhập"
          />
        );
      default:
        return (
          <input
            readOnly={pending}
            {...attrs}
            maxLength={key === 'title' ? 240 : 500}
            placeholder={key === 'title' ? 'Nhập nội dung…' : 'Ghi chú'}
          />
        );
    }
  }
  return fields.map((f) => {
    const key = f === 'group' && value.kind === 'transfer' ? 'destination' : f;
    if (mobile && key === 'date') return field(key);
    if (mobile && key === 'amount' && value.kind === 'expense') {
      return (
        <Fragment key={key}>
          <label>{labels[key]}{field(key)}</label>
          <Button
            type="button"
            variant="outline"
            className="expense-highlight-toggle h-11 justify-start"
            aria-pressed={Boolean(value.highlighted)}
            disabled={pending}
            onClick={() => onChange({ ...value, highlighted: !value.highlighted })}
          >
            <Star aria-hidden="true" />
            Đánh dấu nổi bật
          </Button>
        </Fragment>
      );
    }
    return mobile ? (
      <label key={key}>
        {labels[key]}
        {field(key)}
      </label>
    ) : (
      <TableCell key={key}>{field(key)}</TableCell>
    );
  });
}

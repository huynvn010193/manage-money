export function vietnamDate(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function nextMonth(label: string) {
  const [year, month] = label.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}

export function nextDay(isoDate: string) {
  const date = new Date(isoDate);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;

export function dateValid(value: string) {
  if (!isoDate.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function dateLabel(value: string) {
  const date = isoDate.exec(value);
  return date ? date[3] + '/' + date[2] + '/' + date[1] : value;
}

export function parseDateInput(value: string): string | null {
  const raw = value.trim();
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(raw);
  const date = parts
    ? parts[3] + '-' + parts[2].padStart(2, '0') + '-' + parts[1].padStart(2, '0')
    : raw;
  return dateValid(date) ? date : null;
}

export function openingBalance(input: string) {
  const value = input.trim();
  if (!value) return null;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value)) {
    throw new Error('Nhập số tiền nguyên, ví dụ 1.500.000.');
  }
  const n = Number(value.replaceAll('.', ''));
  if (!Number.isSafeInteger(n)) throw new Error('Số tiền vượt giới hạn.');
  return n;
}

export function formatVndInput(value: string) {
  if (!/^[\d.]*$/.test(value)) return value;
  return value.replaceAll('.', '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export const vnd = (n: number | null) => (n === null ? '—' : n.toLocaleString('vi-VN') + ' đ');

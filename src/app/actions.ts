'use server';

import { changeBook, previewAccountDeletion } from '@/lib/book-store';
import { InputError, type Request } from '@/lib/book';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { openPeriod } from '@/lib/ledger';
import { allowsBookRequest } from '@/lib/request-access';
import { openingBalance } from '@/lib/period';
import { archivePeriod, archivePreview, periodReports, reconcileView } from '@/lib/report-store';
import type { SummaryInput } from '@/lib/report';

export async function beginPeriod(_: string, form: FormData) {
  if (!allowsBookRequest(await headers(), true)) return 'Yêu cầu phải đến từ địa chỉ của sổ thu chi.';
  const id = String(form.get('previous') ?? '');
  if (id && !/^[a-f0-9]{24}$/.test(id)) return 'Mã kỳ không hợp lệ.';
  let opening;
  try {
    opening = openingBalance(String(form.get('opening') ?? ''));
  } catch {
    return 'Nhập số tiền nguyên, ví dụ 1.500.000 đ, hoặc để trống.';
  }
  try {
    await openPeriod(id, opening);
  } catch {
    return 'Chưa thể mở kỳ. Kiểm tra kết nối và quyền ghi MongoDB rồi thử lại.';
  }
  redirect('/');
}

export async function writeBook(request: Request) {
  if (!allowsBookRequest(await headers(), true))
    return { error: 'Yêu cầu phải đến từ địa chỉ của sổ thu chi.' } as const;
  try {
    return { book: await changeBook(request) } as const;
  } catch (e) {
    if (e instanceof InputError) return { error: e.message, field: e.field } as const;
    if (e instanceof Error && 'code' in e && e.code === 11000)
      return {
        error: 'Tên tài khoản đã tồn tại. Vui lòng kiểm tra lại.',
      } as const;
    return {
      error: 'Chưa xác nhận được kết quả lưu. Kiểm tra kết nối và thử lại.',
    } as const;
  }
}

async function reportAction<T>(operation: () => Promise<T>) {
  if (!allowsBookRequest(await headers(), true))
    return { error: 'Yêu cầu phải đến từ địa chỉ của sổ thu chi.' } as const;
  try {
    return { data: await operation() } as const;
  } catch (error) {
    return {
      error:
        error instanceof InputError
          ? error.message
          : 'Chưa hoàn thành thao tác. Kiểm tra kết nối rồi thử lại.',
    } as const;
  }
}

export async function readReconciliation(period: string, date?: string) {
  return reportAction(() => reconcileView(period, date));
}
export async function readAccountDeletion(id: string) {
  return reportAction(() => previewAccountDeletion(id));
}
export async function readReports(period: string) {
  return reportAction(() => periodReports(period));
}
export async function previewArchive(period: string) {
  return reportAction(() => archivePreview(period));
}
export async function confirmArchive(
  period: string,
  revision: number,
  key: string,
  values: SummaryInput,
) {
  return reportAction(async () => {
    await archivePeriod(period, revision, key, values);
    return true;
  });
}

'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ChartColumn, ChevronDown, X } from 'lucide-react';
import { confirmArchive, previewArchive, readReports } from '@/app/actions';
import { dateLabel, vnd } from '@/lib/period';
import {
  summaryFields,
  type ArchivePreview,
  type PeriodReportRow,
  type Reports,
  type SummaryInput,
} from '@/lib/report';
import { Button } from './ui/button';
import { ResponsiveDialog } from './ui/responsive-dialog';
import { ExportExcelButton } from './export-excel-button';

const monthText = (month: string) => month.split('-').reverse().join('/');
const fields = [['total_expense', 'Tổng chi'], ...summaryFields] as const;
const signed = (amount: number | null) =>
  amount !== null && amount > 0 ? '+' + vnd(amount) : vnd(amount);

export function PeriodReports({ openRef, period, pending, savingsToken }: {
  openRef?: Ref<() => void>;
  period: string;
  pending: boolean;
  savingsToken?: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const [reports, setReports] = useState<Reports | null>(null);
  const [selected, setSelected] = useState(period);
  const [preview, setPreview] = useState<ArchivePreview | null>(null);
  const [values, setValues] = useState<SummaryInput>({
    discrepancy: '',
    future_fuel: '',
    electricity: '',
    water: '',
    incidental: '',
  });
  const [requestKey, setRequestKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const lock = useRef(false);

  useEffect(() => {
    if (preview) cancel.current?.focus();
  }, [preview]);

  async function load(id: string) {
    setLoading(true);
    setError('');
    try {
      const result = await readReports(id, savingsToken);
      if (!result.data) {
        setError(result.error ?? 'Không đọc được bảng thống kê.');
        return;
      }
      setSelected(id);
      setReports(result.data);
    } catch {
      setError('Không đọc được bảng thống kê. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }
  async function showArchive(id: string) {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const result = await previewArchive(id);
      if (!result.data) {
        setError(result.error ?? 'Không xem trước được dữ liệu.');
        return;
      }
      setPreview(result.data);
      setValues({
        discrepancy: '',
        future_fuel: '',
        electricity: '',
        water: '',
        incidental: '',
      });
      setRequestKey(crypto.randomUUID());
    } catch {
      setError('Không xem trước được dữ liệu. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }
  async function archive() {
    if (!preview || lock.current) return;
    lock.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await confirmArchive(preview.id, preview.revision, requestKey, values);
      if (!result.data) {
        setError(result.error ?? 'Chưa xác nhận được kết quả xóa.');
        return;
      }
      setNotice('Đã xóa chi tiết kỳ ' + monthText(preview.month) + ' và giữ tổng hợp.');
      setPreview(null);
      await load(preview.id);
      router.refresh();
    } catch {
      setError('Chưa xác nhận được kết quả. Bạn có thể thử lại cùng yêu cầu.');
    } finally {
      lock.current = false;
      setLoading(false);
    }
  }

  function actions(row: PeriodReportRow) {
    return (
      <div className="period-actions">
        {row.status === 'summary_only' ? (
          <>
            <span>Chỉ còn tổng hợp</span>
            <ExportExcelButton period={row.id} month={row.month} />
          </>
        ) : (
          <Button
            variant="ghost"
            type="button"
            disabled={loading}
            aria-label={'Xem kỳ ' + monthText(row.month)}
            onClick={() => {
              setNotice('');
              void load(row.id);
            }}
          >
            Chi tiết
          </Button>
        )}
        {row.archiveAllowed && (
          <Button
            variant="ghost"
            type="button"
            disabled={loading}
            className="text-destructive"
            aria-label={'Xóa chi tiết kỳ ' + monthText(row.month)}
            onClick={() => void showArchive(row.id)}
          >
            Xóa chi tiết kỳ
          </Button>
        )}
      </div>
    );
  }

  const active = reports?.rows.find((row) => row.id === selected);
  const detail = reports?.selected;
  function open() {
    setPreview(null);
    setNotice('');
    modal.current?.showModal();
    void load(period);
  }
  useImperativeHandle(openRef, () => open);

  return (
    <>
      <button
        className="finance-summary"
        aria-haspopup="dialog"
        type="button"
        disabled={pending}
        onClick={open}
      >
        <ChartColumn size={21} aria-hidden="true" />
        <span>
          <span>Thống kê</span>
          <b>Xem các kỳ</b>
        </span>
      </button>
      <ResponsiveDialog
        ref={modal}
        className="book-dialog finance-dialog report-dialog statistics-dialog"
        aria-labelledby="stats-title"
        onCancel={(event) => {
          if (loading || preview) event.preventDefault();
          if (preview && !loading) {
            setPreview(null);
            setError('');
          }
        }}
      >
        <div className="finance-heading mobile-dialog-heading">
          {preview && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Quay lại"
              disabled={loading}
              onClick={() => {
                setPreview(null);
                setError('');
              }}
            >
              <ArrowLeft />
            </Button>
          )}
          <h2 id="stats-title">
            {preview ? 'Xóa chi tiết kỳ ' + monthText(preview.month) : 'Thống kê theo kỳ'}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Đóng"
            disabled={loading}
            onClick={() => modal.current?.close()}
          >
            <X />
          </Button>
        </div>
        {loading && (
          <p role="status" className="mt-3">
            Đang xử lý…
          </p>
        )}
        {notice && (
          <p role="status" className="mt-3 text-primary">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3">
            {error}
          </p>
        )}
        {preview ? (
          <form className="archive-preview" onSubmit={(e) => e.preventDefault()}>
            <p>
              Kỳ này có {preview.transactions} giao dịch, {preview.plans} dự tính và{' '}
              {preview.reconciliations} lần đối soát. Xác nhận sẽ xóa vĩnh viễn các chi tiết đó và
              giữ một dòng tổng hợp.
            </p>
            <dl className="plan-numbers">
              <div>
                <dt>Kỳ</dt>
                <dd>{monthText(preview.month)}</dd>
              </div>
              <div>
                <dt>Tổng chi</dt>
                <dd>{vnd(preview.amount)}</dd>
              </div>
            </dl>
            <fieldset disabled={loading}>
              {summaryFields.map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    inputMode={key === 'discrepancy' ? 'text' : 'numeric'}
                    placeholder="Chưa có số liệu"
                    value={values[key]}
                    maxLength={22}
                    onChange={(e) => setValues({ ...values, [key]: e.target.value })}
                  />
                </label>
              ))}
            </fieldset>
            {preview.suggested !== null && (
              <Button
                type="button"
                variant="outline"
                className="mt-3"
                disabled={loading}
                onClick={() =>
                  setValues({
                    ...values,
                    discrepancy: String(preview.suggested),
                  })
                }
              >
                Dùng chênh lệch ngày {dateLabel(preview.suggestedDate!)} ·{' '}
                {signed(preview.suggested)}
              </Button>
            )}
            <p className="report-muted mt-3">
              Ô trống hiển thị “—”. Nhập 0 nếu số liệu thực tế bằng 0.
            </p>
            <div className="archive-actions">
              <Button
                ref={cancel}
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => {
                  setPreview(null);
                  setError('');
                }}
              >
                Hủy
              </Button>
              <Button
                type="button"
                className="archive-confirm"
                disabled={loading}
                onClick={() => void archive()}
              >
                Xóa chi tiết và giữ tổng hợp
              </Button>
            </div>
          </form>
        ) : (
          reports && (
            <>
              <p className="plan-available my-3 report-pair">
                <span>Tổng chi các kỳ</span>
                <strong>{vnd(reports.totalExpense)}</strong>
              </p>
              <div className="desktop-only report-table">
                <table>
                  <thead>
                    <tr>
                      <th>Kỳ</th>
                      {fields.map(([key, label]) => (
                        <th key={key}>{label}</th>
                      ))}
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.rows.map((row) => (
                      <tr key={row.id} className={row.id === selected ? 'summary-selected' : ''}>
                        <th scope="row">
                          {monthText(row.month)}
                          {row.status === 'open' && <small>Đang mở</small>}
                        </th>
                        {fields.map(([key]) => (
                          <td key={key}>
                            {key === 'discrepancy'
                              ? signed(row.summary[key])
                              : vnd(row.summary[key])}
                          </td>
                        ))}
                        <td>{actions(row)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="phone-only">
                {reports.rows.map((row) => (
                  <details className="finance-item" key={row.id}>
                    <summary className="report-pair">
                      <b>
                        {monthText(row.month)}
                        {row.status === 'open' ? ' · Đang mở' : ''}
                      </b>
                      <strong className="period-mobile-total">
                        {vnd(row.summary.total_expense)}
                        <ChevronDown size={16} aria-hidden="true" />
                      </strong>
                    </summary>
                    {summaryFields.map(([key, label]) => (
                      <div key={key} className="report-pair">
                        <span>{label}</span>
                        <b>
                          {key === 'discrepancy' ? signed(row.summary[key]) : vnd(row.summary[key])}
                        </b>
                      </div>
                    ))}
                    {actions(row)}
                  </details>
                ))}
              </div>
              {active && detail && (
                <section className="report-section">
                  <div className="report-pair">
                    <h3>Kỳ {monthText(active.month)}</h3>
                    <Link
                      href={'/?ky=' + active.month}
                      className="text-primary underline"
                      onClick={() => modal.current?.close()}
                    >
                      Mở sổ kỳ này
                    </Link>
                  </div>
                  <dl className="plan-numbers">
                    {(
                      [
                        ['Tổng thu', detail.income],
                        ['Tổng chi', detail.expense],
                        ['Thu trừ chi', detail.income - detail.expense],
                        ['F2 đầu kỳ', detail.opening],
                        ['Còn theo bảng', detail.expected],
                        ['Lưu động đầu kỳ theo sổ', detail.liquidStart],
                        ['Lưu động cuối kỳ theo sổ', detail.liquidEnd],
                        ['Tiết kiệm', detail.savings],
                        ['Phải thu', detail.receivable],
                        ['Phải trả', detail.payable],
                        ['Dự tính', detail.plans.planned],
                        ['Chi đã liên kết', detail.plans.paid],
                        ['Dự tính còn lại', detail.plans.remaining],
                        ['Vượt dự tính', detail.plans.over],
                      ] as const
                    ).filter(([label, value]) => label !== 'Tiết kiệm' || value !== null).map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>
                          {label === 'Tổng thu' || label === 'Tổng chi' ? (
                            <Link
                              href={
                                '/?ky=' +
                                active.month +
                                '&loai=' +
                                (label === 'Tổng thu' ? 'income' : 'expense')
                              }
                              className="text-primary underline"
                              onClick={() => modal.current?.close()}
                            >
                              {vnd(value)}
                            </Link>
                          ) : (
                            vnd(value)
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {detail.latest && (
                    <p className="report-pair">
                      <span>Đối soát ngày {dateLabel(detail.latest.date)}</span>
                      <b>
                        {detail.latest.stale
                          ? 'Cần kiểm tra lại'
                          : signed(detail.latest.difference)}
                      </b>
                    </p>
                  )}
                  <Button asChild variant="outline" className="mt-3 min-h-11 sm:min-h-10">
                    <Link href={'/thong-ke/chi-theo-nhom/' + detail.id} prefetch={false}>
                      Chi theo nhóm <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                </section>
              )}
              <p className="report-muted mt-3">
                Các số thu, số dư và chi tiết chỉ có ở kỳ còn sổ. Dấu “—” là chưa có số liệu.
              </p>
            </>
          )
        )}
      </ResponsiveDialog>
    </>
  );
}

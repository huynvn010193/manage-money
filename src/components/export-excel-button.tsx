'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from './ui/button';

export function ExportExcelButton({ period, fullReport = false }: { period: string; fullReport?: boolean }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch('/api/xuat-excel/' + period + (fullReport ? '?mau=bao-cao-tong' : ''));
      const filename = response.headers.get('content-disposition')?.match(/^attachment; filename="([^"]+)"$/)?.[1];
      if (!response.ok || !filename) {
        throw new Error('Excel unavailable');
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-1">
      <Button
        type="button"
        variant="outline"
        className="min-h-10 sm:min-h-9"
        disabled={loading}
        onClick={() => void download()}
      >
        <Download aria-hidden="true" />
        {loading ? 'Đang xuất…' : fullReport ? 'Xuất báo cáo tổng' : 'Xuất Excel'}
      </Button>
      {error && <p role="alert" className="text-xs text-destructive">Chưa tải được Excel. Hãy thử lại.</p>}
    </div>
  );
}

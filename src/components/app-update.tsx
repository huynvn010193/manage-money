'use client';

import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import { Button } from './ui/button';

const checkInterval = 60_000;

export function AppUpdate({ release }: { release: string }) {
  const [available, setAvailable] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let request: AbortController | undefined;

    async function check() {
      if (request || document.visibilityState !== 'visible' || !navigator.onLine) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch('/api/app-release', {
          cache: 'no-store',
          credentials: 'omit',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && typeof data?.release === 'string' && data.release) {
          setAvailable(data.release === release ? null : data.release);
        }
      } catch {
        // Keep the last known update available and retry on the next check.
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
      }
    }

    void check();
    const interval = window.setInterval(check, checkInterval);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', check);
    return () => {
      request?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      window.removeEventListener('pageshow', check);
    };
  }, [release]);

  if (!available || available === dismissed) return null;

  function update() {
    if (document.querySelector('[data-app-update="saving"]')) {
      setNotice('Đang lưu dữ liệu. Hãy thử lại sau khi lưu xong.');
      return;
    }
    if (document.querySelector('[data-app-update="editing"]')) {
      setNotice('Hãy lưu hoặc hủy phần đang nhập trước khi cập nhật.');
      return;
    }
    window.location.reload();
  }

  return (
    <div className="wrap pt-3">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted px-3 py-2">
        <div role="status" className="flex min-w-0 flex-1 items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium">Có bản cập nhật mới</p>
            {notice && <p className="mt-1 text-pretty text-muted-foreground">{notice}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" className="h-9 bg-white max-sm:min-h-11" onClick={update}>
            Cập nhật ngay
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 max-sm:size-11"
            aria-label="Đóng thông báo cập nhật"
            onClick={() => {
              setDismissed(available);
              setNotice('');
            }}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

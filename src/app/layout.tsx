import type { Metadata, Viewport } from 'next';
import { AppUpdate } from '@/components/app-update';
import { appRelease } from '@/lib/app-release';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sổ thu chi | Manage-money',
  description: 'Sổ thu chi cá nhân theo kỳ.',
  appleWebApp: {
    capable: true,
    title: 'Manage-money',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  themeColor: '#f6f7f8',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        {appRelease && <AppUpdate release={appRelease} />}
        {children}
      </body>
    </html>
  );
}

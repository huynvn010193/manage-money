import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Sổ thu chi | Manage-money',
  description: 'Sổ thu chi cá nhân theo kỳ.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}

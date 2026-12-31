import Link from 'next/link';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'Onboarding Case Reviewer' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-baseline justify-between px-4 py-3">
            <Link href="/" className="text-lg font-semibold">
              Onboarding Case Reviewer
            </Link>
            <span className="text-xs text-slate-500">Synthetic data only</span>
          </div>
        </header>
        <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}

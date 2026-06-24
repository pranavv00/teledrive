import type { Metadata } from 'next';
import { ThemeProvider } from 'next-themes';

import './globals.css';
import { Providers } from '@/components/providers';

export const metadata: Metadata = {
  title: 'TeleDrive — Cloud Storage Powered by Telegram',
  description:
    'Transform your Telegram into a Google Drive-like experience. Upload, organize, and share files using unlimited Telegram cloud storage.',
  keywords: ['cloud storage', 'telegram', 'file sharing', 'drive', 'teledrive'],
  openGraph: {
    title: 'TeleDrive',
    description: 'Cloud Storage Powered by Telegram',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <Providers>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/Providers';


export const metadata: Metadata = {
  title: 'Radhika Jewellers — Gold Loan ERP',
  description: 'Gold Loan & Pledge Management System — Owner Desk',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full bg-gray-50 font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

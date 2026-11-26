import React, { Suspense } from 'react';
import { FirmHeader } from '@/components/shared/ShopRates';
import { Sidebar } from '@/components/shared/Sidebar';

import { TelemetryProvider } from '@/components/shared/TelemetryProvider';

export default function ShellLayout({ children }: { children: React.ReactNode }) {
    return (
        <TelemetryProvider>
            <div className="flex h-screen overflow-hidden">
                <Suspense fallback={<aside className="w-64 min-h-screen bg-white border-r border-gray-200" />}>
                    <Sidebar />
                </Suspense>
                <div className="flex min-w-0 flex-1 flex-col">
                    <FirmHeader />
                    <main className="min-h-0 flex-1 overflow-auto custom-scrollbar">
                    {children}
                </main>
                </div>
            </div>
        </TelemetryProvider>
    );
}

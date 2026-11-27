'use client';

import React, { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import { Sidebar, SidebarProvider } from '@/components/shared/Sidebar';

export function ShellChrome({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isFocusedDesk = pathname === '/loans/new';

    if (isFocusedDesk) {
        return <main className="h-screen w-screen overflow-hidden bg-slate-100">{children}</main>;
    }

    return (
        <SidebarProvider>
            <div className="flex h-screen overflow-hidden">
                <Suspense fallback={<aside className="min-h-screen w-[60px] border-r border-gray-200 bg-white" />}>
                    <Sidebar />
                </Suspense>
                <div className="flex min-w-0 flex-1 flex-col">
                    <main className="min-h-0 flex-1 overflow-auto custom-scrollbar">
                        {children}
                    </main>
                </div>
            </div>
        </SidebarProvider>
    );
}

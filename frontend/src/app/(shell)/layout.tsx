import React from 'react';
import { TelemetryProvider } from '@/components/shared/TelemetryProvider';
import { ShellChrome } from '@/components/shared/ShellChrome';

export default function ShellLayout({ children }: { children: React.ReactNode }) {
    return (
        <TelemetryProvider>
            <ShellChrome>{children}</ShellChrome>
        </TelemetryProvider>
    );
}

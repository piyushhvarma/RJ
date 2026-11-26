'use client';

import { useQuery } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
import { ShopRatesForm } from '@/components/shared/ShopRates';
import { apiFetch } from '@/lib/api/client';
import { getActiveBook } from '@/lib/auth/session';

type BookStatus = {
    connected: boolean;
    uploadedAt: string | null;
    error: string | null;
};

export default function SettingsPage() {
    const activeBook = getActiveBook();
    const backups = useQuery({
        queryKey: ['owner-backup-status'],
        queryFn: () => apiFetch<{ cloudConfigured: boolean; book1: BookStatus; book2: BookStatus }>('/backup/status'),
        refetchInterval: 15000,
    });

    return (
        <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
            <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl border border-amber-500/20 bg-amber-500/10 text-amber-700">
                    <Settings className="size-5" />
                </div>
                <div>
                    <h1 className="text-2xl font-semibold text-slate-950">Firm settings</h1>
                    <p className="text-sm text-slate-500">Rates, storage and recovery for the two owner accounts</p>
                </div>
            </div>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Firm in use</p>
                <p className="mt-1 text-xl font-semibold text-slate-950">
                    {activeBook === 'book1' ? 'VARMA' : 'xyz'}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                    {activeBook === 'book1' ? 'Primary ledger stored on this PC.' : 'Separate ledger stored on the paired pendrive.'}
                </p>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
                <ShopRatesForm />

                <section className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="font-semibold text-slate-950">Backup status</h2>
                    <p className="mb-4 mt-1 text-sm text-slate-600">
                        Checks for changes every minute while the ERP is running and keeps one dated recovery point per day.
                    </p>
                    {backups.isLoading && <p className="text-sm text-slate-500">Checking backups…</p>}
                    {backups.isError && <p role="alert" className="text-sm text-red-700">Could not read backup status.</p>}
                    {backups.data && !backups.data.cloudConfigured && (
                        <p role="alert" className="mb-3 rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                            Online backup needs access to the private Cloudflare bucket.
                        </p>
                    )}
                    {(['book1', 'book2'] as const).map(book => {
                        const status = backups.data?.[book];
                        if (!status) return null;
                        return (
                            <div key={book} className="border-t border-slate-100 py-3 text-sm">
                                <div className="flex items-center justify-between gap-3">
                                    <strong>{book === 'book1' ? 'VARMA · PC' : 'xyz · Pendrive'}</strong>
                                    <span className={status.connected ? 'text-emerald-700' : 'text-amber-800'}>
                                        {status.connected ? 'Connected' : 'Disconnected'}
                                    </span>
                                </div>
                                <p className="mt-1 text-slate-600">
                                    {status.uploadedAt
                                        ? 'Last confirmed online copy: ' + new Date(status.uploadedAt).toLocaleString('en-IN')
                                        : 'Awaiting a confirmed online copy'}
                                </p>
                                {status.error && <p className="mt-1 text-amber-800">{status.error}</p>}
                            </div>
                        );
                    })}
                </section>
            </div>
        </div>
    );
}

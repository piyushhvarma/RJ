'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api/client';
import { getActiveBook } from '@/lib/auth/session';

const metals = { '24K': 'Gold 24K', '22K': 'Gold 22K', '20K': 'Gold 20K', '18K': 'Gold 18K', '92.5%': 'Silver 92.5%' };
type Rates = { rates: Record<string, number>; updatedAt: string | null };
export function useShopRates() {
    return useQuery({ queryKey: ['shop-rates', getActiveBook()], queryFn: () => apiFetch<Rates>('/appraisals/shop-rates') });
}

export function FirmHeader() {
    const { data, isError } = useShopRates();
    return <header className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-slate-200 bg-white px-5 py-2 text-xs text-slate-600">
        <span>Firm <strong className="ml-1 text-slate-950" suppressHydrationWarning>{getActiveBook() === 'book1' ? 'VARMA' : 'xyz'}</strong></span>
        {(['22K', '92.5%'] as const).map(key => <Link key={key} href="/settings" className="hover:underline">
            {metals[key]} <strong className="ml-1 font-medium text-slate-900">{data?.rates[key] ? '₹' + data.rates[key].toLocaleString('en-IN') + '/g' : isError ? 'Unavailable' : data ? 'Set rate' : '…'}</strong>
        </Link>)}
        {data?.updatedAt && <span>Shop rates · {new Date(data.updatedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}</span>}
    </header>;
}

export function ShopRatesForm() {
    const query = useShopRates();
    const client = useQueryClient();
    const [draft, setDraft] = useState<Record<string, string>>({});
    const save = useMutation({
        mutationFn: (rates: Record<string, number>) => apiFetch('/appraisals/shop-rates', { method: 'POST', body: JSON.stringify(rates) }),
        onSuccess: async () => { await client.invalidateQueries({ queryKey: ['shop-rates'] }); setDraft({}); },
    });
    return <form className="space-y-3 rounded-xl border bg-white p-5" onSubmit={event => {
        event.preventDefault();
        const rates = { ...query.data?.rates };
        for (const [key, value] of Object.entries(draft)) {
            if (value) rates[key] = Number(value);
            else delete rates[key];
        }
        save.mutate(rates);
    }}>
        <h2 className="font-semibold">Shop rates per gram</h2>
        {Object.entries(metals).map(([key, label]) => <label key={key} className="flex items-center justify-between gap-2 text-sm">
            {label}<input className="w-28 rounded border p-1.5" type="number" min="0.01" step="0.01" value={draft[key] ?? query.data?.rates[key] ?? ''}
                onChange={e => { save.reset(); setDraft({ ...draft, [key]: e.target.value }); }} />
        </label>)}
        {query.isError && <p role="alert">Unable to load the firm’s rates.</p>}
        {save.isError && <p role="alert">{save.error.message}</p>}
        {save.isSuccess && <p role="status">Rates saved.</p>}
        <button disabled={!query.data || save.isPending || !Object.keys(draft).length} className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50">Save rates</button>
    </form>;
}

'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, X } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';
import { getActiveBook } from '@/lib/auth/session';

const marketMetals = {
    '24K': 'Gold 24K (Market)',
    '22K': 'Gold 22K (Market)',
    '20K': 'Gold 20K (Market)',
    '18K': 'Gold 18K (Market)',
    '92.5%': 'Silver 92.5% (Market)',
};

export type ShopRatesData = { rates: Record<string, number>; updatedAt: string | null };

export function useShopRates() {
    return useQuery({
        queryKey: ['shop-rates', getActiveBook()],
        queryFn: () => apiFetch<ShopRatesData>('/appraisals/shop-rates'),
    });
}

export function useSaveShopRates() {
    const client = useQueryClient();
    return useMutation({
        mutationFn: (rates: Record<string, number>) =>
            apiFetch('/appraisals/shop-rates', { method: 'POST', body: JSON.stringify(rates) }),
        onSuccess: async () => {
            await client.invalidateQueries({ queryKey: ['shop-rates'] });
        },
    });
}

export function InlineLoanRatePill({
    rateKey,
    label,
    unit = '/g',
    variant = 'default',
}: {
    rateKey: 'LOAN_GOLD' | 'LOAN_SILVER';
    label: string;
    unit?: '/g' | '/100g';
    variant?: 'gold' | 'silver' | 'default';
}) {
    const { data, isError } = useShopRates();
    const save = useSaveShopRates();
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');

    const current = data?.rates[rateKey];

    const startEdit = () => {
        setDraft(current ? String(current) : '');
        setEditing(true);
    };

    const commit = () => {
        const num = Number(draft);
        if (!Number.isFinite(num) || num <= 0) return;
        const nextRates = { ...(data?.rates ?? {}), [rateKey]: num };
        save.mutate(nextRates, {
            onSuccess: () => setEditing(false),
        });
    };

    if (editing) {
        return (
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    commit();
                }}
                className="flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2 py-0.5 shadow-xs"
            >
                <span className="text-[10px] font-semibold uppercase text-slate-500">{label}</span>
                <span className="text-xs font-bold text-slate-400">₹</span>
                <input
                    autoFocus
                    type="number"
                    min="1"
                    step="1"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditing(false);
                    }}
                    placeholder={unit === '/100g' ? 'Rate/100g' : 'Rate/g'}
                    className="!min-h-0 h-6 w-20 bg-transparent font-mono text-xs font-bold text-slate-900 focus:outline-none"
                />
                <button
                    type="submit"
                    disabled={save.isPending}
                    title="Save rate"
                    className="rounded p-0.5 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                >
                    <Check className="h-3.5 w-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => setEditing(false)}
                    title="Cancel"
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                    <X className="h-3.5 w-3.5" />
                </button>
            </form>
        );
    }

    const pillStyle =
        variant === 'gold'
            ? 'border-amber-200 bg-amber-50 text-amber-950 hover:border-amber-400'
            : variant === 'silver'
                ? 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-400'
                : 'border-transparent hover:border-slate-200 hover:bg-slate-50 text-slate-900';

    return (
        <button
            type="button"
            onClick={startEdit}
            title={`Click to set ${label} rate per gram`}
            className={`group flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-left transition ${pillStyle}`}
        >
            <span className="text-[10px] font-semibold uppercase text-slate-500">{label}</span>
            <strong className="font-mono text-xs font-bold">
                {current
                    ? `₹${current.toLocaleString('en-IN')}${unit}`
                    : isError
                        ? 'Unavailable'
                        : data
                            ? 'Set rate'
                            : '…'}
            </strong>
            <Pencil className="h-3 w-3 opacity-40 transition group-hover:opacity-100" />
        </button>
    );
}

export function FirmHeader() {
    const { data } = useShopRates();
    return (
        <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-white px-5 py-1.5 text-xs text-slate-600">
            <span>
                Firm{' '}
                <strong className="ml-1 text-slate-950" suppressHydrationWarning>
                    {getActiveBook() === 'book1' ? 'VARMA' : 'xyz'}
                </strong>
            </span>
            <InlineLoanRatePill rateKey="LOAN_GOLD" label="Gold Loan" unit="/g" />
            <InlineLoanRatePill rateKey="LOAN_SILVER" label="Silver Loan" unit="/100g" />
            {data?.updatedAt && (
                <span className="text-slate-400">
                    Updated ·{' '}
                    {new Date(data.updatedAt).toLocaleDateString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                    })}
                </span>
            )}
        </header>
    );
}

export function ShopRatesForm() {
    const query = useShopRates();
    const save = useSaveShopRates();
    const [draft, setDraft] = useState<Record<string, string>>({});
    return (
        <form
            className="space-y-3 rounded-xl border bg-white p-5"
            onSubmit={(event) => {
                event.preventDefault();
                const rates = { ...query.data?.rates };
                for (const [key, value] of Object.entries(draft)) {
                    if (value) rates[key] = Number(value);
                    else delete rates[key];
                }
                save.mutate(rates, { onSuccess: () => setDraft({}) });
            }}
        >
            <div>
                <h2 className="font-semibold text-slate-900">Market gold &amp; silver rates (Risk factor)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                    Actual market rates used to flag loans exceeding real metal value. Loan lending rates (per gram) can be edited directly in the top navbar.
                </p>
            </div>
            {Object.entries(marketMetals).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-2 text-sm">
                    {label}
                    <input
                        className="w-28 rounded border p-1.5 font-mono"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={draft[key] ?? query.data?.rates[key] ?? ''}
                        onChange={(e) => {
                            save.reset();
                            setDraft({ ...draft, [key]: e.target.value });
                        }}
                    />
                </label>
            ))}
            {query.isError && <p role="alert">Unable to load the firm’s rates.</p>}
            {save.isError && <p role="alert">{save.error.message}</p>}
            {save.isSuccess && <p role="status">Rates saved.</p>}
            <button
                disabled={!query.data || save.isPending || !Object.keys(draft).length}
                className="rounded bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-50"
            >
                Save market rates
            </button>
        </form>
    );
}

'use client';

/**
 * Payment receipt form.
 * Client-side validation: the four components must sum to `amount` before submit is allowed.
 */

import * as React from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AlertTriangle,
    ArrowLeft,
    Banknote,
    Building2,
    CheckCircle2,
    CreditCard,
    Smartphone,
    Sparkles,
} from 'lucide-react';
import { createPaymentSchema, type CreatePaymentDto } from '@/lib/schemas';
import { createPayment } from '@/lib/api/payments';
import { getSettlementQuote } from '@/lib/api/interest';

const inputCls =
    'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none disabled:opacity-60';

function fmt(n: number) {
    return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MODES = [
    { value: 'CASH', label: 'Cash', icon: Banknote },
    { value: 'UPI', label: 'UPI', icon: Smartphone },
    { value: 'BANK_TRANSFER', label: 'Bank', icon: Building2 },
    { value: 'OTHER', label: 'Other', icon: CreditCard },
] as const;

export default function NewPaymentPage() {
    return (
        <React.Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading payment desk…</div>}>
            <NewPaymentPageContent />
        </React.Suspense>
    );
}

function NewPaymentPageContent() {
    const searchParams = useSearchParams();
    const initialLoanId = searchParams.get('loanId') ?? '';
    const router = useRouter();
    const qc = useQueryClient();
    const [serverError, setServerError] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        control,
        setValue,
        formState: { errors, isSubmitting },
    } = useForm<CreatePaymentDto>({
        resolver: zodResolver(createPaymentSchema),
        defaultValues: {
            loanId: initialLoanId,
            mode: 'CASH',
            principalComponent: 0,
            interestComponent: 0,
            penaltyComponent: 0,
            otherCharges: 0,
        },
    });

    const loanId = useWatch({ control, name: 'loanId' });
    const mode = useWatch({ control, name: 'mode' });

    const { data: quote, isLoading: quoteLoading } = useQuery({
        queryKey: ['settlement-quote', loanId],
        queryFn: () => getSettlementQuote(loanId),
        enabled: !!loanId && loanId.length > 3,
    });

    const [amount, principal, interest, penalty, other] = useWatch({
        control,
        name: ['amount', 'principalComponent', 'interestComponent', 'penaltyComponent', 'otherCharges'],
    });

    const validAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
    const safePrincipal = Number.isFinite(principal) ? principal : 0;
    const safeInterest = Number.isFinite(interest) ? interest : 0;
    const safePenalty = Number.isFinite(penalty) ? penalty : 0;
    const safeOther = Number.isFinite(other) ? other : 0;

    const componentSum = safePrincipal + safeInterest + safePenalty + safeOther;
    const sumMatchesTotal = validAmount > 0 && Math.abs(componentSum - validAmount) < 0.01;
    const remainingPrincipal = quote ? Math.max(0, quote.principalOutstanding - safePrincipal) : null;

    const handlePayInterestOnly = () => {
        if (!quote) return;
        const interestAmt = quote.interestDue;
        const penaltyAmt = quote.penaltyDue;
        const otherAmt = quote.otherChargesDue;
        const total = Math.round((interestAmt + penaltyAmt + otherAmt) * 100) / 100;

        setValue('amount', total, { shouldValidate: true });
        setValue('principalComponent', 0, { shouldValidate: true });
        setValue('interestComponent', interestAmt, { shouldValidate: true });
        setValue('penaltyComponent', penaltyAmt, { shouldValidate: true });
        setValue('otherCharges', otherAmt, { shouldValidate: true });
    };

    const handleFullSettlement = () => {
        if (!quote) return;
        setValue('amount', quote.totalDue, { shouldValidate: true });
        setValue('principalComponent', quote.principalOutstanding, { shouldValidate: true });
        setValue('interestComponent', quote.interestDue, { shouldValidate: true });
        setValue('penaltyComponent', quote.penaltyDue, { shouldValidate: true });
        setValue('otherCharges', quote.otherChargesDue, { shouldValidate: true });
    };

    const handleAutoAllocate = () => {
        if (!quote || validAmount <= 0) return;
        let rem = validAmount;

        const otherAlloc = Math.min(rem, quote.otherChargesDue);
        rem -= otherAlloc;

        const penaltyAlloc = Math.min(rem, quote.penaltyDue);
        rem -= penaltyAlloc;

        const interestAlloc = Math.min(rem, quote.interestDue);
        rem -= interestAlloc;

        const principalAlloc = Math.min(rem, quote.principalOutstanding);
        rem -= principalAlloc;

        setValue('otherCharges', Math.round(otherAlloc * 100) / 100, { shouldValidate: true });
        setValue('penaltyComponent', Math.round(penaltyAlloc * 100) / 100, { shouldValidate: true });
        setValue('interestComponent', Math.round(interestAlloc * 100) / 100, { shouldValidate: true });
        setValue('principalComponent', Math.round(principalAlloc * 100) / 100, { shouldValidate: true });
    };

    const mutation = useMutation({
        mutationFn: (data: CreatePaymentDto) => createPayment(data as Record<string, unknown>),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['loan'] });
            qc.invalidateQueries({ queryKey: ['payments'] });
            qc.invalidateQueries({ queryKey: ['settlement-quote'] });
            router.push(`/loans/${loanId}`);
        },
        onError: (err: Error) => setServerError(err.message),
    });

    return (
        <div className="mx-auto max-w-5xl p-4 lg:p-6">
            <div className="mb-4 flex items-center justify-between">
                <div>
                    <Link
                        href={loanId ? `/loans/${loanId}` : '/loans'}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Loan
                    </Link>
                    <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-950">Receive Payment</h1>
                </div>
            </div>

            <form
                onSubmit={handleSubmit((data) => {
                    setServerError(null);
                    mutation.mutate(data);
                })}
                className="grid grid-cols-1 gap-5 lg:grid-cols-12"
            >
                {/* Left: Main Entry */}
                <div className="space-y-4 lg:col-span-7">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Loan No. *
                                </label>
                                <input
                                    type="text"
                                    placeholder="GL-2026-000001"
                                    className={`${inputCls} font-mono font-semibold`}
                                    disabled={isSubmitting}
                                    {...register('loanId')}
                                />
                                {errors.loanId && <p className="mt-1 text-xs text-rose-600">{errors.loanId.message}</p>}
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Payment Mode *
                                </label>
                                <div className="grid grid-cols-4 gap-1.5">
                                    {MODES.map((m) => {
                                        const Icon = m.icon;
                                        const active = mode === m.value;
                                        return (
                                            <button
                                                key={m.value}
                                                type="button"
                                                onClick={() => setValue('mode', m.value, { shouldValidate: true })}
                                                className={`flex h-[38px] items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition ${
                                                    active
                                                        ? 'border-slate-900 bg-slate-900 text-white'
                                                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                                }`}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
                                                {m.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                {errors.mode && <p className="mt-1 text-xs text-rose-600">{errors.mode.message}</p>}
                            </div>
                        </div>

                        {(mode === 'UPI' || mode === 'BANK_TRANSFER') && (
                            <div>
                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Transaction Ref / UPI ID
                                </label>
                                <input
                                    type="text"
                                    placeholder="UTR / Reference number"
                                    className={inputCls}
                                    disabled={isSubmitting}
                                    {...register('transactionRef')}
                                />
                            </div>
                        )}

                        <div className="border-t border-slate-100 pt-4">
                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Total Amount (₹) *
                            </label>
                            <div className="relative">
                                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-amber-700">₹</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    placeholder="0.00"
                                    className="w-full rounded-xl border border-amber-300 bg-amber-50/40 py-2.5 pl-8 pr-4 font-mono text-lg font-bold text-slate-950 focus:border-amber-500 focus:bg-white focus:outline-none"
                                    disabled={isSubmitting}
                                    {...register('amount', { valueAsNumber: true })}
                                />
                            </div>
                            {errors.amount && <p className="mt-1 text-xs text-rose-600">{errors.amount.message}</p>}

                            {quote && (
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={handlePayInterestOnly}
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                                    >
                                        Interest Only ({fmt(quote.interestDue + quote.penaltyDue + quote.otherChargesDue)})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleFullSettlement}
                                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                                    >
                                        Full Settlement ({fmt(quote.totalDue)})
                                    </button>
                                    {validAmount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleAutoAllocate}
                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                                        >
                                            <Sparkles className="h-3 w-3" /> Auto-Allocate
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Allocation Breakdown */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                            <h2 className="text-sm font-bold text-slate-900">Allocation breakdown</h2>
                            <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    validAmount === 0
                                        ? 'bg-slate-100 text-slate-600'
                                        : sumMatchesTotal
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : 'bg-rose-100 text-rose-800'
                                }`}
                            >
                                {sumMatchesTotal && <CheckCircle2 className="h-3.5 w-3.5" />}
                                {validAmount === 0
                                    ? `Total: ${fmt(componentSum)}`
                                    : sumMatchesTotal
                                        ? 'Balanced'
                                        : `Diff: ${fmt(Math.abs(componentSum - validAmount))}`}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            {[
                                { label: 'Principal', field: 'principalComponent' as const },
                                { label: 'Interest', field: 'interestComponent' as const },
                                { label: 'Penalty', field: 'penaltyComponent' as const },
                                { label: 'Other', field: 'otherCharges' as const },
                            ].map(({ label, field }) => (
                                <div key={field}>
                                    <label className="mb-1 block text-xs font-medium text-slate-600">{label} (₹)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        defaultValue={0}
                                        className={`${inputCls} font-mono`}
                                        disabled={isSubmitting}
                                        {...register(field, { valueAsNumber: true })}
                                    />
                                </div>
                            ))}
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">Notes (optional)</label>
                            <input
                                type="text"
                                placeholder="Receipt remarks…"
                                className={inputCls}
                                disabled={isSubmitting}
                                {...register('notes')}
                            />
                        </div>

                        {serverError && (
                            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                                <p className="text-xs font-medium text-rose-800">{serverError}</p>
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
                            <Link
                                href={loanId ? `/loans/${loanId}` : '/loans'}
                                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel
                            </Link>
                            <button
                                type="submit"
                                disabled={isSubmitting || (validAmount > 0 && !sumMatchesTotal)}
                                className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSubmitting ? 'Recording…' : 'Record Payment'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Right: Payoff Summary */}
                <div className="lg:col-span-5">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Current Loan Payoff
                            </p>
                            {quoteLoading ? (
                                <div className="mt-2 h-8 w-36 animate-pulse rounded bg-slate-100" />
                            ) : quote ? (
                                <>
                                    <p className="mt-1 font-mono text-2xl font-bold text-slate-950">
                                        {fmt(quote.totalDue)}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {quote.daysElapsed} days elapsed · {quote.interestRate}% p.a.
                                    </p>
                                </>
                            ) : (
                                <p className="mt-2 text-sm text-slate-400">Enter a loan number to view payoff.</p>
                            )}
                        </div>

                        {quote && (
                            <>
                                <div className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
                                    <div className="flex items-center justify-between py-2.5">
                                        <span className="text-slate-500">Principal balance</span>
                                        <span className="font-mono font-semibold text-slate-900">{fmt(quote.principalOutstanding)}</span>
                                    </div>
                                    <div className="flex items-center justify-between py-2.5">
                                        <span className="text-slate-500">Interest due</span>
                                        <span className="font-mono font-semibold text-amber-700">{fmt(quote.interestDue)}</span>
                                    </div>
                                    <div className="flex items-center justify-between py-2.5">
                                        <span className="text-slate-500">Penalty due</span>
                                        <span className={`font-mono font-semibold ${quote.penaltyDue > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                                            {fmt(quote.penaltyDue)}
                                        </span>
                                    </div>
                                    {quote.otherChargesDue > 0 && (
                                        <div className="flex items-center justify-between py-2.5">
                                            <span className="text-slate-500">Other charges</span>
                                            <span className="font-mono font-semibold text-slate-900">{fmt(quote.otherChargesDue)}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-semibold text-slate-600">Principal after payment</span>
                                        <span className="font-mono text-sm font-bold text-slate-950">
                                            {fmt(remainingPrincipal ?? quote.principalOutstanding)}
                                        </span>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </form>
        </div>
    );
}

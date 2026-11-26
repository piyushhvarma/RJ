'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import { Camera, ChevronDown, CreditCard, Gem, PencilLine, Printer, UnlockKeyhole } from 'lucide-react';
import type { Loan } from '@/lib/api/types';
import type { SettlementQuote } from '@/lib/api/interest';
import { getActiveBook } from '@/lib/auth/session';
import { LoanStatusBadge } from '@/components/shared/StatusBadge';
import { getPledgeAgreementPdfUrl } from '@/lib/api/documents';

function money(value?: number | null, decimals = 0) {
    if (value == null) return '—';
    return `₹${value.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}`;
}

function shortDate(value?: string | null) {
    return value ? format(new Date(value), 'dd-MM-yy') : '—';
}

function duration(days?: number) {
    if (days == null) return '—';
    const years = Math.floor(days / 365);
    const months = Math.floor((days % 365) / 30);
    const remainingDays = days % 30;
    return `${years}Y ${months}M ${remainingDays}D`;
}

function fineWeight(netWeight: number, fineness?: number) {
    if (!fineness) return netWeight;
    const ratio = fineness > 1 ? fineness / 1000 : fineness;
    return netWeight * ratio;
}

type Props = {
    loan: Loan;
    quote?: SettlementQuote;
    outstanding: number;
    totalPaid: number;
    onUpdate: () => void;
};

export function LoanCounterSheet({ loan, quote, outstanding, totalPaid, onUpdate }: Props) {
    const firm = getActiveBook() === 'book1' ? 'VARMA' : 'xyz';
    const items = loan.jewelleryItems ?? [];
    const payments = loan.payments ?? [];
    const valuation = items.reduce((sum, item) => sum + item.valuation, 0);
    const netWeight = items.reduce((sum, item) => sum + item.netWeight, 0);
    const settlement = quote?.totalDue ?? outstanding;
    const accruedInterest = quote?.interestDue ?? 0;
    const cover = loan.principalAmount && valuation
        ? ((valuation / loan.principalAmount) * 100).toFixed(0)
        : null;
    const canCollect = ['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status);
    const canRelease = ['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status);

    return (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
                        <Gem className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active loan</p>
                        <Link href={`/customers/${loan.customerId}`} className="block truncate text-base font-semibold text-slate-950 hover:text-amber-700">
                            {loan.customer?.fullName ?? 'Customer'}
                            {loan.customer?.mobile ? <span className="ml-2 font-normal text-slate-500">{loan.customer.mobile}</span> : null}
                        </Link>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <LoanStatusBadge status={loan.status} maturityDate={loan.maturityDate} />
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Serial no.</p>
                        <p className="font-mono text-sm font-bold text-slate-900">{loan.legacyPledgeNo || '—'}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-right">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Loan no.</p>
                        <p className="font-mono text-sm font-bold text-slate-900">{loan.loanCode}</p>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 md:grid-cols-4 xl:grid-cols-8">
                {[
                    ['Principal', money(loan.principalAmount)],
                    ['ROI', loan.interestRate ? `${loan.interestRate}%` : '—'],
                    ['Firm', firm],
                    ['Interest', loan.interestType?.replaceAll('_', ' ') ?? '—'],
                    ['Start date', shortDate(loan.sanctionedDate)],
                    ['End date', shortDate(loan.maturityDate)],
                    ['Interest due', money(accruedInterest)],
                    ['Duration', duration(quote?.daysElapsed)],
                ].map(([label, value]) => (
                    <div key={label} className="min-w-0 px-3 py-3">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900" title={value}>{value}</p>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-2 border-y border-slate-200 bg-slate-50 md:grid-cols-5">
                {[
                    ['Outstanding', money(outstanding)],
                    ['Total payoff', money(settlement)],
                    ['Valuation', money(valuation)],
                    ['Valuation cover', cover ? `${cover}%` : '—'],
                    ['Collected', money(totalPaid)],
                ].map(([label, value], index) => (
                    <div key={label} className={`px-4 py-3 ${index === 1 ? 'bg-blue-50' : ''} ${index === 2 ? 'bg-amber-50' : ''}`}>
                        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
                        <p className={`mt-0.5 text-base font-bold ${index === 1 ? 'text-blue-800' : index === 2 ? 'text-amber-700' : 'text-slate-950'}`}>{value}</p>
                    </div>
                ))}
            </div>

            <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                    <thead className="bg-slate-700 text-xs uppercase tracking-wide text-white">
                        <tr>
                            <th className="px-3 py-2 font-semibold">S.No</th>
                            <th className="px-3 py-2 font-semibold">Unit</th>
                            <th className="px-3 py-2 font-semibold">Item</th>
                            <th className="px-3 py-2 font-semibold">Qty</th>
                            <th className="px-3 py-2 font-semibold">Gross wt.</th>
                            <th className="px-3 py-2 font-semibold">Purity</th>
                            <th className="px-3 py-2 font-semibold">Fine wt.</th>
                            <th className="px-3 py-2 text-right font-semibold">Valuation</th>
                            <th className="px-3 py-2 text-center font-semibold"><Camera className="mx-auto h-4 w-4" /></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {items.length ? items.map((item, index) => (
                            <tr key={item.id} className="hover:bg-amber-50/40">
                                <td className="px-3 py-2 text-slate-500">{index + 1}</td>
                                <td className="px-3 py-2 font-medium text-slate-700">{item.category}</td>
                                <td className="px-3 py-2 font-semibold text-slate-900">{item.description || item.itemCode}</td>
                                <td className="px-3 py-2 text-slate-600">1</td>
                                <td className="px-3 py-2 text-slate-600">{item.grossWeight.toFixed(2)} g</td>
                                <td className="px-3 py-2 text-slate-600">{item.purityKarat}</td>
                                <td className="px-3 py-2 text-slate-600">{fineWeight(item.netWeight, item.fineness).toFixed(2)} g</td>
                                <td className="px-3 py-2 text-right font-semibold text-slate-900">{money(item.valuation)}</td>
                                <td className="px-3 py-2 text-center">
                                    {item.photos?.[0]?.fileUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={item.photos[0].fileUrl} alt="" className="mx-auto h-8 w-8 rounded-md border border-slate-200 object-cover" />
                                    ) : <span className="text-slate-300">—</span>}
                                </td>
                            </tr>
                        )) : (
                            <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-slate-400">No pledged ornaments recorded.</td></tr>
                        )}
                    </tbody>
                    <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                        <tr>
                            <td colSpan={5} className="px-3 py-2">{items.length} item{items.length === 1 ? '' : 's'}</td>
                            <td className="px-3 py-2">Net wt.</td>
                            <td className="px-3 py-2">{netWeight.toFixed(2)} g</td>
                            <td className="px-3 py-2 text-right">{money(valuation)}</td>
                            <td />
                        </tr>
                    </tfoot>
                </table>
            </div>

            <div className="border-t border-slate-200">
                <div className="grid grid-cols-[1fr_1fr_1fr_1fr] bg-slate-100 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <span>Deposit date</span><span>Principal</span><span>Interest</span><span className="text-right">Total</span>
                </div>
                {payments.length ? payments.slice(-3).map(payment => (
                    <div key={payment.id} className="grid grid-cols-[1fr_1fr_1fr_1fr] border-t border-slate-100 px-3 py-2 text-sm text-slate-700">
                        <span>{shortDate(payment.paymentDate)}</span>
                        <span>{money(payment.principalComponent)}</span>
                        <span>{money(payment.interestComponent + payment.penaltyComponent)}</span>
                        <span className="text-right font-semibold text-slate-950">{money(payment.amount)}</span>
                    </div>
                )) : <p className="px-3 py-3 text-sm text-slate-400">No collections recorded yet.</p>}
                <div className="grid grid-cols-2 bg-blue-950 px-4 py-2.5 text-sm font-bold text-white">
                    <span>Pending amount</span>
                    <span className="text-right">{money(settlement)}</span>
                </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-slate-200 border-t border-slate-200 sm:grid-cols-5">
                <a href="#loan-records" className="inline-flex items-center justify-center gap-2 bg-amber-500 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-600">
                    More <ChevronDown className="h-4 w-4" />
                </a>
                <a href={getPledgeAgreementPdfUrl(loan.id)} target="_blank" rel="noopener noreferrer" className="hidden items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 sm:inline-flex">
                    <Printer className="h-4 w-4" /> Print agreement
                </a>
                <button onClick={onUpdate} type="button" className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                    <PencilLine className="h-4 w-4" /> Update / Renew
                </button>
                {canCollect ? (
                    <Link href={`/payments/new?loanId=${loan.id}`} className="hidden items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 sm:inline-flex">
                        <CreditCard className="h-4 w-4" /> Receive payment
                    </Link>
                ) : <span className="hidden sm:block" />}
                {canRelease ? (
                    <Link href={`/closures/${loan.id}`} className="hidden items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 sm:inline-flex">
                        <UnlockKeyhole className="h-4 w-4" /> Release
                    </Link>
                ) : <span className="hidden sm:block" />}
            </div>
        </section>
    );
}

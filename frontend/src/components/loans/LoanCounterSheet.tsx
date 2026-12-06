'use client';

import { mediaUrl } from '@/lib/api/client';

import { useState } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Calendar,
    Camera,
    Check,
    ChevronDown,
    CreditCard,
    Gem,
    Pencil,
    PencilLine,
    Phone,
    Printer,
    ShieldCheck,
    UnlockKeyhole,
    X,
} from 'lucide-react';
import type { Loan } from '@/lib/api/types';
import type { SettlementQuote } from '@/lib/api/interest';
import { updateLoanBox } from '@/lib/api/loans';
import { getActiveBook } from '@/lib/auth/session';
import { LoanStatusBadge } from '@/components/shared/StatusBadge';
import {
    getPledgeAgreementPdfUrl,
    getPaymentReceiptPdfUrl,
    getRenewalReceiptPdfUrl,
    getRenewalReleasePdfUrl,
} from '@/lib/api/documents';
import { formatExactLoanDuration } from '@/lib/utils';

function money(value?: number | null, decimals = 0) {
    if (value == null) return '—';
    return `₹${value.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    })}`;
}

function shortDate(value?: string | null) {
    return value ? format(new Date(value), 'dd MMM yyyy') : '—';
}

function shortDateTime(value?: string | null) {
    return value ? format(new Date(value), 'dd MMM yyyy, hh:mm a') : '—';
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
    const ratio = fineness > 100 ? fineness / 1000 : fineness > 1 ? fineness / 100 : fineness;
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
    const qc = useQueryClient();
    const currentBox = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label || 'Box 1';
    const [editingBox, setEditingBox] = useState(false);
    const [boxDraft, setBoxDraft] = useState(currentBox);
    const saveBox = useMutation({
        mutationFn: (nextBox: string) => updateLoanBox(loan.id, nextBox),
        onSuccess: async () => {
            await qc.invalidateQueries({ queryKey: ['loan'] });
            setEditingBox(false);
        },
    });
    const firm = getActiveBook() === 'book1' ? 'VARMA' : 'xyz';
    const items = loan.jewelleryItems ?? [];
    const payments = loan.payments ?? [];
    const valuation = items.reduce((sum, item) => sum + item.valuation, 0);
    const netWeight = items.reduce((sum, item) => sum + item.netWeight, 0);
    const totalFine = items.reduce((sum, item) => sum + fineWeight(item.netWeight, item.fineness), 0);
    const settlement = quote?.totalDue ?? outstanding;
    const accruedInterest = quote?.interestDue ?? 0;
    const cover = loan.principalAmount && valuation
        ? ((valuation / loan.principalAmount) * 100).toFixed(0)
        : null;
    const canCollect = ['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status);
    const canRelease = ['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status);
    const elapsedDuration = formatExactLoanDuration(loan.sanctionedDate || loan.createdAt);
    const ledgerEntries = loan.ledgerEntries ?? [];
    const disbursementEntries = ledgerEntries.filter((e) => e.type === 'DISBURSEMENT');
    const firstDisbursementId = disbursementEntries[0]?.id;
    const hasRenewalOrTopup =
        disbursementEntries.length > 1 ||
        (loan.documents ?? []).some((d) => d.type === 'RENEWAL');
    const recentActivity = [...ledgerEntries]
        .filter((e) => e.type === 'DISBURSEMENT' || e.type === 'PAYMENT' || e.type === 'REVERSAL')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 8);

    return (
        <div className="space-y-4">
            {/* Header & Primary Actions */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                        <Link
                            href={`/customers/${loan.customerId}`}
                            className="truncate text-xl font-bold tracking-tight text-slate-950 hover:text-amber-700"
                        >
                            {loan.customer?.fullName ?? 'Customer'}
                        </Link>
                        <LoanStatusBadge status={loan.status} maturityDate={loan.maturityDate} />
                        {editingBox ? (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    if (boxDraft.trim()) saveBox.mutate(boxDraft.trim());
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 px-2 py-0.5"
                            >
                                <input
                                    autoFocus
                                    type="text"
                                    value={boxDraft}
                                    onChange={(e) => setBoxDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') setEditingBox(false);
                                    }}
                                    placeholder="Box 1"
                                    className="h-6 w-20 bg-white rounded border border-amber-300 px-1.5 font-mono text-xs font-bold text-amber-950 focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    disabled={saveBox.isPending}
                                    title="Save box number"
                                    className="rounded p-0.5 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                    <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingBox(false)}
                                    title="Cancel"
                                    className="rounded p-0.5 text-slate-500 hover:bg-slate-200"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </form>
                        ) : (
                            <button
                                type="button"
                                onClick={() => {
                                    setBoxDraft(currentBox);
                                    setEditingBox(true);
                                }}
                                title="Click to change box number"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-mono text-sm font-extrabold text-amber-950 transition hover:bg-amber-200"
                            >
                                {currentBox}
                                <Pencil className="h-3 w-3 opacity-60" />
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={getPledgeAgreementPdfUrl(loan.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                            <Printer className="h-3.5 w-3.5 text-slate-400" /> Print
                        </a>
                        <button
                            onClick={onUpdate}
                            type="button"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                            <PencilLine className="h-3.5 w-3.5 text-slate-400" /> Renew / Extra Money
                        </button>
                        {canCollect && (
                            <Link
                                href={`/payments/new?loanId=${loan.loanCode || loan.id}`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                            >
                                <CreditCard className="h-3.5 w-3.5" /> Receive payment
                            </Link>
                        )}
                        {canRelease && (
                            <Link
                                href={`/closures/${loan.loanCode || loan.id}`}
                                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                            >
                                <UnlockKeyhole className="h-3.5 w-3.5" /> Release
                            </Link>
                        )}
                    </div>
                </div>

                {/* Clean 4-Stat Strip */}
                <div className="mt-5 grid grid-cols-2 gap-y-4 divide-x divide-slate-100 border-t border-slate-100 pt-4 sm:grid-cols-4">
                    <div className="pr-4">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Principal</p>
                        <p className="mt-0.5 font-mono text-xl font-bold text-slate-950">{money(loan.principalAmount)}</p>
                    </div>
                    <div className="px-4">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Total payoff</p>
                        <p className="mt-0.5 font-mono text-xl font-bold text-slate-950">{money(settlement)}</p>
                        {accruedInterest > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">Includes {money(accruedInterest)} interest</p>
                        )}
                    </div>
                    <div className="px-4">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Collected</p>
                        <p className="mt-0.5 font-mono text-xl font-bold text-slate-950">{money(totalPaid)}</p>
                    </div>
                    <div className="pl-4">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Duration</p>
                        <p className="mt-0.5 text-lg font-bold text-amber-800">{elapsedDuration}</p>
                    </div>
                </div>
            </section>

            {/* Pledged Ornaments */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-bold text-slate-900">Pledged jewellery</h2>
                    <span className="text-xs font-medium text-slate-500">
                        {items.length} item{items.length === 1 ? '' : 's'} · Net wt {netWeight.toFixed(2)} g
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-sm">
                        <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">Serial No.</th>
                                <th className="px-4 py-2.5">Date</th>
                                <th className="px-4 py-2.5">Ornament</th>
                                <th className="px-4 py-2.5 text-right">Gross wt</th>
                                <th className="px-4 py-2.5 text-right">Net wt</th>
                                <th className="px-4 py-2.5 text-right">Amount</th>
                                <th className="px-4 py-2.5">Phone number</th>
                                <th className="px-4 py-2.5 text-center"><Camera className="mx-auto h-3.5 w-3.5" /></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {items.length ? items.map((item) => (
                                <tr key={item.id} className="transition hover:bg-slate-50/70">
                                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">{loan.legacyPledgeNo || loan.loanCode}</td>
                                    <td className="px-4 py-2.5 text-slate-600">{shortDate(loan.sanctionedDate)}</td>
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{item.description || item.itemCode}</td>
                                    <td className="px-4 py-2.5 text-right font-mono text-slate-600">{item.grossWeight.toFixed(2)} g</td>
                                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">{item.netWeight.toFixed(2)} g</td>
                                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">{money(loan.principalAmount)}</td>
                                    <td className="px-4 py-2.5 font-mono text-slate-600">{loan.customer?.mobile || '—'}</td>
                                    <td className="px-4 py-2.5 text-center">
                                        {item.photos?.[0]?.fileUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={mediaUrl(item.photos[0].fileUrl)} alt="" className="mx-auto h-8 w-8 rounded-lg border border-slate-200 object-cover" />
                                        ) : <span className="text-slate-300">—</span>}
                                    </td>
                                </tr>
                            )) : (
                                <tr><td colSpan={8} className="px-4 py-6 text-center text-sm text-slate-400">No pledged ornaments recorded.</td></tr>
                            )}
                        </tbody>
                        {items.length >= 2 && (
                            <tfoot className="border-t border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-700">
                                <tr>
                                    <td colSpan={4} className="px-4 py-2.5">Total</td>
                                    <td className="px-4 py-2.5 text-right font-mono text-slate-900">{netWeight.toFixed(2)} g</td>
                                    <td colSpan={3} />
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </section>

            {/* Recent Activity & Collections */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-bold text-slate-900">Recent activity &amp; collections</h2>
                    <div className="flex flex-wrap items-center gap-3">
                        {hasRenewalOrTopup && (
                            <a
                                href={getRenewalReceiptPdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                            >
                                <Printer className="h-3.5 w-3.5" /> Latest Renewal / Extra Money PDF
                            </a>
                        )}
                        <span className="font-mono text-xs font-semibold text-slate-700">
                            Pending payoff: <span className="text-blue-700">{money(settlement)}</span>
                        </span>
                    </div>
                </div>
                {recentActivity.length ? (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-left text-sm">
                            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                <tr>
                                    <th className="px-5 py-2">Date</th>
                                    <th className="px-4 py-2">Activity</th>
                                    <th className="px-4 py-2 text-right">Amount</th>
                                    <th className="px-4 py-2 text-right">Principal After</th>
                                    <th className="px-5 py-2 text-right">PDF</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700">
                                {recentActivity.map((entry) => {
                                    const isTopupDisbursement =
                                        entry.type === 'DISBURSEMENT' &&
                                        (entry.id !== firstDisbursementId ||
                                            Boolean(entry.reason?.toLowerCase().includes('top-up')));
                                    const matchedPayment = entry.relatedPaymentId
                                        ? payments.find((p) => p.id === entry.relatedPaymentId)
                                        : undefined;
                                    const isRenewalPayment =
                                        entry.type === 'PAYMENT' &&
                                        Boolean(entry.reason?.toLowerCase().includes('renewal'));

                                    let badgeLabel = 'Collection';
                                    let badgeClass = 'bg-emerald-100 text-emerald-800';
                                    let detailText = entry.reason || 'Payment received';

                                    if (isTopupDisbursement) {
                                        badgeLabel = entry.reason?.toLowerCase().includes('renewal')
                                            ? 'Renew + Extra Money'
                                            : 'Extra Money';
                                        badgeClass = 'bg-amber-100 text-amber-800';
                                        detailText = entry.reason || 'Additional money disbursed';
                                    } else if (entry.type === 'DISBURSEMENT') {
                                        badgeLabel = 'Initial Loan';
                                        badgeClass = 'bg-slate-100 text-slate-700';
                                        detailText = entry.reason || 'Initial loan disbursement';
                                    } else if (entry.type === 'REVERSAL') {
                                        badgeLabel = 'Reversal';
                                        badgeClass = 'bg-rose-100 text-rose-800';
                                    } else if (isRenewalPayment) {
                                        badgeLabel = 'Loan Renewal';
                                        badgeClass = 'bg-sky-100 text-sky-800';
                                        if (matchedPayment) {
                                            detailText =
                                                matchedPayment.principalComponent > 0
                                                    ? `Interest ${money(matchedPayment.interestComponent)} + Principal ${money(matchedPayment.principalComponent)}`
                                                    : `Interest ${money(matchedPayment.interestComponent)} paid`;
                                        }
                                    } else if (matchedPayment) {
                                        detailText = `Principal ${money(matchedPayment.principalComponent)} · Interest ${money(matchedPayment.interestComponent + matchedPayment.penaltyComponent)}`;
                                    }

                                    const pdfHref = isTopupDisbursement || isRenewalPayment
                                        ? getRenewalReceiptPdfUrl(loan.id, entry.id)
                                        : entry.type === 'DISBURSEMENT'
                                          ? getPledgeAgreementPdfUrl(loan.id)
                                          : entry.relatedPaymentId
                                            ? getPaymentReceiptPdfUrl(entry.relatedPaymentId)
                                            : null;

                                    const pdfLabel = isTopupDisbursement
                                        ? 'Slip PDF'
                                        : isRenewalPayment
                                          ? 'Renewal PDF'
                                          : entry.type === 'DISBURSEMENT'
                                            ? 'Agreement'
                                            : 'Receipt';

                                    return (
                                        <tr key={entry.id} className="hover:bg-slate-50/70">
                                            <td className="px-5 py-2.5 text-slate-600 whitespace-nowrap">
                                                {shortDateTime(entry.createdAt)}
                                            </td>
                                            <td className="px-4 py-2.5">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeClass}`}>
                                                        {badgeLabel}
                                                    </span>
                                                    <span className="text-xs text-slate-600">{detailText}</span>
                                                </div>
                                            </td>
                                            <td className={`px-4 py-2.5 text-right font-mono font-semibold whitespace-nowrap ${
                                                entry.type === 'DISBURSEMENT' ? 'text-amber-700' : 'text-emerald-700'
                                            }`}>
                                                {entry.type === 'DISBURSEMENT' ? `+${money(entry.amount)}` : money(entry.amount)}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-950 whitespace-nowrap">
                                                {money(entry.balanceAfter)}
                                            </td>
                                            <td className="px-5 py-2.5 text-right whitespace-nowrap">
                                                {isRenewalPayment ? (
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <a
                                                            href={getRenewalReleasePdfUrl(loan.id, entry.id)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                                                        >
                                                            <Printer className="h-3 w-3 text-amber-700" />
                                                            Release Bill
                                                        </a>
                                                        <a
                                                            href={getPledgeAgreementPdfUrl(loan.id)}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:border-slate-400"
                                                        >
                                                            <Printer className="h-3 w-3 text-slate-500" />
                                                            Ledger Bill
                                                        </a>
                                                    </div>
                                                ) : pdfHref ? (
                                                    <a
                                                        href={pdfHref}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-amber-400 hover:bg-amber-50 hover:text-amber-800"
                                                    >
                                                        <Printer className="h-3 w-3 text-amber-600" />
                                                        {pdfLabel}
                                                    </a>
                                                ) : (
                                                    <span className="text-slate-300">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p className="px-5 py-4 text-sm text-slate-400">No activity recorded yet.</p>
                )}
            </section>
        </div>
    );
}

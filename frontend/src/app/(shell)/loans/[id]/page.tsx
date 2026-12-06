'use client';

import { mediaUrl } from '@/lib/api/client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getLoan } from '@/lib/api/loans';
import { addJewelleryPhoto } from '@/lib/api/jewellery';
import { LoanStatusBadge, PacketStatusBadge, AppraisalStatusBadge } from '@/components/shared/StatusBadge';
import { RoleGate } from '@/components/shared/RoleGate';
import { PhotoCaptureModal } from '@/components/shared/PhotoCaptureModal';
import { ArrowLeft, Package, CreditCard, Gem, FileText, Camera, Maximize2, X, Printer, FileCheck2, ExternalLink, Calculator, ChevronDown, ChevronUp, Coins } from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { getSettlementQuote } from '@/lib/api/interest';
import {
    getPledgeAgreementPdfUrl,
    getJewelleryAnnexurePdfUrl,
    getPaymentReceiptPdfUrl,
    getClosureReceiptPdfUrl,
    getRenewalReceiptPdfUrl,
} from '@/lib/api/documents';
import { TopUpRenewalModal } from '@/components/loans/TopUpRenewalModal';
import { LoanCounterSheet } from '@/components/loans/LoanCounterSheet';

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-baseline justify-between py-2 border-b border-gray-50 last:border-0">
            <span className="text-sm text-gray-500">{label}</span>
            <span className="text-sm font-medium text-gray-900">{value}</span>
        </div>
    );
}

function fmt(n?: number | null) {
    if (n == null) return '—';
    return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
}

export default function LoanProfilePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const qc = useQueryClient();
    const [activeItemForPhoto, setActiveItemForPhoto] = useState<{ id: string; code: string } | null>(null);
    const [enlargedPhoto, setEnlargedPhoto] = useState<{ url: string; title: string; angle?: string } | null>(null);
    const [showEpochs, setShowEpochs] = useState(false);
    const [isTopUpModalOpen, setIsTopUpModalOpen] = useState(false);

    const { data: loan, isLoading, error } = useQuery({
        queryKey: ['loan', id],
        queryFn: () => getLoan(id),
    });

    const { data: quote } = useQuery({
        queryKey: ['settlement-quote', loan?.id],
        queryFn: () => getSettlementQuote(loan!.id),
        enabled: !!loan && loan.status !== 'DRAFT',
    });

    useEffect(() => {
        if (loan?.loanCode && id !== loan.loanCode) {
            router.replace(`/loans/${loan.loanCode}`);
        }
    }, [loan?.loanCode, id, router]);

    if (isLoading) {
        return (
            <div className="p-8 space-y-4">
                <div className="h-8 w-48 rounded-lg bg-gray-200 animate-pulse" />
                <div className="h-64 rounded-xl bg-gray-100 animate-pulse" />
            </div>
        );
    }
    if (error || !loan) {
        return (
            <div className="p-8">
                <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                    {(error as Error)?.message ?? 'Loan not found'}
                </div>
            </div>
        );
    }

    // Derive outstanding from ledger
    const outstanding = loan.ledgerEntries?.length
        ? loan.ledgerEntries[loan.ledgerEntries.length - 1].balanceAfter
        : loan.principalAmount ?? 0;

    const latestAppraisal = loan.appraisals?.at(-1);
    const totalPaid = loan.payments?.reduce((sum, p) => sum + p.amount, 0) ?? 0;

    return (
        <div className="mx-auto max-w-[1480px] space-y-4 p-4 lg:p-6">
            <Link
                href="/loans"
                className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 group"
            >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                All Loans
            </Link>

            <LoanCounterSheet
                loan={loan}
                quote={quote}
                outstanding={outstanding}
                totalPaid={totalPaid}
                onUpdate={() => setIsTopUpModalOpen(true)}
            />

            {/* Header */}
            <div className="hidden">
                <div className="flex items-start justify-between">
                    <div>
                        <div className="flex items-center gap-3">
                            <div><p className="text-xs text-gray-500">Loan number</p><h1 className="font-mono text-lg font-semibold">{loan.loanCode}</h1></div>
                            <div className="border-l pl-3"><p className="text-xs text-gray-500">Serial number</p><p className="font-mono text-lg font-semibold">{loan.legacyPledgeNo || '—'}</p></div>
                            <LoanStatusBadge status={loan.status} maturityDate={loan.maturityDate} />
                        </div>
                        {loan.customer && (
                            <Link
                                href={`/customers/${loan.customerId}`}
                                className="text-sm text-amber-600 hover:text-amber-700 mt-1 block"
                            >
                                {loan.customer.fullName} · {loan.customer.mobile}
                            </Link>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <a
                            href={getPledgeAgreementPdfUrl(loan.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs sm:text-sm font-semibold text-amber-900 hover:bg-amber-100 transition-colors inline-flex items-center gap-1.5"
                            title="Print Pledge Agreement (Pawn Ticket)"
                        >
                            <Printer className="w-4 h-4 text-amber-700" />
                            <span>Print Agreement</span>
                        </a>
                        <RoleGate roles={['OWNER', 'MANAGER', 'CASHIER']}>
                            {(loan.status === 'ACTIVE' || loan.status === 'OVERDUE') && (
                                <button
                                    onClick={() => setIsTopUpModalOpen(true)}
                                    className="rounded-lg bg-gradient-to-r from-amber-600 to-amber-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:from-amber-700 hover:to-amber-800 transition-all inline-flex items-center gap-1.5"
                                    title="Process Top-Up or Loan Renewal"
                                >
                                    <Coins className="w-4 h-4" />
                                    <span>Top-Up / Renew</span>
                                </button>
                            )}
                        </RoleGate>
                        <RoleGate roles={['OWNER', 'MANAGER']}>
                            {(loan.status === 'DRAFT' || loan.status === 'APPROVED') && (
                                <Link
                                    href={`/loans/${loan.loanCode || loan.id}/disburse`}
                                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 transition-colors"
                                >
                                    Disburse Loan
                                </Link>
                            )}
                            {loan.status === 'ACTIVE' && (
                                <Link
                                    href={`/closures/${loan.loanCode || loan.id}`}
                                    className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 transition-colors"
                                >
                                    Close Loan
                                </Link>
                            )}
                        </RoleGate>
                    </div>
                </div>

                <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[
                        { label: 'Principal', value: fmt(loan.principalAmount) },
                        { label: 'Outstanding', value: fmt(outstanding) },
                        { label: 'Total Paid', value: fmt(totalPaid) },
                        { label: 'Interest Rate', value: loan.interestRate ? `${loan.interestRate}% (${loan.interestType})` : '—' },
                    ].map(({ label, value }) => (
                        <div key={label} className="rounded-lg bg-gray-50 px-4 py-3">
                            <p className="text-xs text-gray-500">{label}</p>
                            <p className="text-base font-semibold text-gray-900 mt-0.5">{value}</p>
                        </div>
                    ))}
                </div>

                <div className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-x-8 pt-4 border-t border-gray-100">
                    <InfoRow label="Sanctioned" value={loan.sanctionedDate ? format(new Date(loan.sanctionedDate), 'd MMM yyyy') : '—'} />
                    <InfoRow label="Maturity" value={loan.maturityDate ? format(new Date(loan.maturityDate), 'd MMM yyyy') : '—'} />
                    <InfoRow label="Processing Charges" value={fmt(loan.processingCharges)} />
                </div>
            </div>

            {/* Real-time Settlement & Interest Engine Status */}
            {loan.status !== 'DRAFT' && quote && (
                <div className="hidden">
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-amber-200/60">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-amber-600 flex items-center justify-center text-white shadow-xs">
                                <Calculator className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-base font-bold text-gray-900">Interest Accrual & Settlement Quote</h2>
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300/60">
                                        Reducing Balance
                                    </span>
                                    {quote.isOverdue && (
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                                            {quote.overdueDays}d Overdue
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    {quote.daysElapsed} active calendar days · {quote.interestRate}% p.a. ({quote.monthlyInterestRate}% p.m. simple)
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <Link
                                href={`/payments/new?loanId=${loan.loanCode || loan.id}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 shadow-xs transition-colors"
                            >
                                <CreditCard className="w-3.5 h-3.5" />
                                Receive Payment
                            </Link>
                            {loan.status === 'ACTIVE' && (
                                <Link
                                    href={`/closures/${loan.loanCode || loan.id}`}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-600 text-amber-800 text-xs font-semibold hover:bg-amber-100/60 transition-colors"
                                >
                                    Settle & Close
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Breakdown metrics */}
                    <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
                        <div className="bg-white/80 backdrop-blur rounded-xl p-3.5 border border-amber-100 shadow-2xs">
                            <p className="text-xs text-gray-500 font-medium">Principal Balance</p>
                            <p className="text-lg font-bold text-gray-900 mt-1">{fmt(quote.principalOutstanding)}</p>
                        </div>
                        <div className="bg-white/80 backdrop-blur rounded-xl p-3.5 border border-amber-100 shadow-2xs">
                            <p className="text-xs text-gray-500 font-medium">Net Interest Due</p>
                            <p className="text-lg font-bold text-amber-700 mt-1">{fmt(quote.interestDue)}</p>
                            <p className="text-[10px] text-gray-600 mt-0.5 font-medium">
                                Accrued {fmt(quote.totalInterestAccrued)} (Paid {fmt(quote.totalInterestPaid)})
                            </p>
                        </div>
                        <div className="bg-white/80 backdrop-blur rounded-xl p-3.5 border border-amber-100 shadow-2xs">
                            <p className="text-xs text-gray-500 font-medium">Overdue Penalty</p>
                            <p className={`text-lg font-bold mt-1 ${quote.penaltyDue > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                                {fmt(quote.penaltyDue)}
                            </p>
                            <p className="text-[10px] text-gray-600 mt-0.5 font-medium">
                                {quote.penaltyDue > 0 ? `${quote.penaltyRate}% p.a. on overdue days` : 'No penalty charges'}
                            </p>
                        </div>
                        <div className="bg-gradient-to-br from-amber-600 to-amber-700 text-white rounded-xl p-3.5 shadow-sm">
                            <p className="text-xs text-amber-100 font-medium">Total Settlement Payoff</p>
                            <p className="text-xl font-extrabold mt-1">{fmt(quote.totalDue)}</p>
                            <p className="text-[10px] text-amber-200 mt-0.5 font-medium">Full payoff as of today</p>
                        </div>
                    </div>

                    {/* Accrual Epochs Drawer Toggle */}
                    {quote.epochs?.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-amber-200/50">
                            <button
                                onClick={() => setShowEpochs(v => !v)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 hover:text-amber-950 transition-colors"
                            >
                                <span>{showEpochs ? 'Hide' : 'View'} Reducing Balance Calculation Periods ({quote.epochs.length})</span>
                                {showEpochs ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>

                            {showEpochs && (
                                <div className="mt-3 overflow-x-auto rounded-xl border border-amber-200/70 bg-white">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-amber-50/70 text-gray-600 border-b border-amber-200/50 font-medium">
                                            <tr>
                                                <th className="px-3 py-2">Period</th>
                                                <th className="px-3 py-2">Days</th>
                                                <th className="px-3 py-2">Active Principal</th>
                                                <th className="px-3 py-2">Annual Rate</th>
                                                <th className="px-3 py-2 text-right">Accrued Interest</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-gray-700">
                                            {quote.epochs.map((ep, idx) => (
                                                <tr key={idx} className="hover:bg-amber-50/20">
                                                    <td className="px-3 py-2 font-mono text-[11px]">
                                                        {format(new Date(ep.from), 'd MMM yyyy')} → {format(new Date(ep.to), 'd MMM yyyy')}
                                                    </td>
                                                    <td className="px-3 py-2">{ep.days} days</td>
                                                    <td className="px-3 py-2 font-semibold">{fmt(ep.principal)}</td>
                                                    <td className="px-3 py-2">{ep.annualRate}%</td>
                                                    <td className="px-3 py-2 text-right font-semibold text-amber-700">
                                                        {fmt(ep.accruedInterest)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            <details id="loan-records" className="rounded-2xl border border-slate-200 bg-white shadow-xs open:pb-5">
                <summary className="cursor-pointer list-none px-5 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 rounded-2xl">
                    Photos, paperwork, packet &amp; full payment history
                </summary>
                <div className="space-y-4 px-5 pt-2">
                    {/* Quick Paperwork, Appraisal & Packet Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <a
                                href={getPledgeAgreementPdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                            >
                                <Printer className="w-3.5 h-3.5" /> Pledge Agreement PDF
                            </a>
                            <a
                                href={getJewelleryAnnexurePdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                                <FileCheck2 className="w-3.5 h-3.5 text-slate-500" /> Jewellery Annexure PDF
                            </a>
                            {((loan.documents ?? []).some((d) => d.type === 'RENEWAL') ||
                                (loan.ledgerEntries ?? []).filter((e) => e.type === 'DISBURSEMENT').length > 1) && (
                                <a
                                    href={getRenewalReceiptPdfUrl(loan.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                                >
                                    <Printer className="w-3.5 h-3.5 text-amber-600" /> Renewal / Extra Money PDF
                                </a>
                            )}
                            {loan.status === 'CLOSED' && (
                                <a
                                    href={getClosureReceiptPdfUrl(loan.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
                                >
                                    <Printer className="w-3.5 h-3.5" /> Closure Voucher PDF
                                </a>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            {latestAppraisal && (
                                <span className="inline-flex items-center gap-1.5">
                                    <AppraisalStatusBadge status={latestAppraisal.status} />
                                    {latestAppraisal.goldRateValue ? (
                                        <span className="font-mono text-slate-500">₹{latestAppraisal.goldRateValue.toLocaleString('en-IN')}/g</span>
                                    ) : null}
                                </span>
                            )}
                            {loan.packet && (
                                <Link
                                    href={`/packets/${loan.packet.id}`}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono font-semibold text-slate-700 hover:border-amber-300 hover:text-amber-800"
                                >
                                    <Package className="w-3.5 h-3.5 text-slate-400" />
                                    {loan.packet.packetCode}
                                    {loan.packet.storageLocation?.locker ? ` · ${loan.packet.storageLocation.locker}` : ''}
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Ornament Photos & Add Item */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <Camera className="w-4 h-4 text-slate-500" /> Ornament photos
                                </h2>
                                <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER']}>
                                    <Link
                                        href={`/jewellery/new?loanId=${loan.loanCode || loan.id}`}
                                        className="text-xs font-semibold text-amber-700 hover:text-amber-800"
                                    >
                                        + Add Item
                                    </Link>
                                </RoleGate>
                            </div>
                            {!loan.jewelleryItems?.length ? (
                                <p className="text-sm text-slate-400">No jewellery items added yet.</p>
                            ) : (
                                <div className="space-y-2.5">
                                    {loan.jewelleryItems.map(item => (
                                        <div key={item.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-slate-900 truncate">{item.description || item.itemCode}</p>
                                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                                    {item.photos && item.photos.length > 0 ? (
                                                        item.photos.map((photo) => (
                                                            <div
                                                                key={photo.id}
                                                                onClick={() => setEnlargedPhoto({
                                                                    url: mediaUrl(photo.fileUrl),
                                                                    title: item.description || item.itemCode,
                                                                    angle: photo.angle
                                                                })}
                                                                className="group relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 bg-black cursor-pointer hover:border-amber-400 transition-all"
                                                            >
                                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                <img
                                                                    src={mediaUrl(photo.fileUrl)}
                                                                    alt={photo.angle}
                                                                    className="w-full h-full object-cover"
                                                                />
                                                            </div>
                                                        ))
                                                    ) : (
                                                        <span className="text-xs text-slate-400">No photos</span>
                                                    )}
                                                </div>
                                            </div>
                                            <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER', 'STAFF']}>
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveItemForPhoto({ id: item.id, code: item.itemCode })}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-amber-400 text-slate-700 text-xs font-semibold transition-colors"
                                                >
                                                    <Camera className="w-3.5 h-3.5" /> Add Photo
                                                </button>
                                            </RoleGate>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Complete Payment History */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <CreditCard className="w-4 h-4" /> Payments
                    </h2>
                    <RoleGate roles={['OWNER', 'MANAGER', 'CASHIER']}>
                        {['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status) && (
                            <Link
                                href={`/payments/new?loanId=${loan.loanCode || loan.id}`}
                                className="text-sm font-medium text-amber-600 hover:text-amber-700"
                            >
                                + Receive Payment
                            </Link>
                        )}
                    </RoleGate>
                </div>
                {!loan.payments?.length ? (
                    <p className="text-sm text-gray-400">No payments recorded.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead>
                                <tr className="border-b border-gray-100 text-left">
                                    <th className="pb-2 font-medium text-gray-500 pr-4">Date</th>
                                    <th className="pb-2 font-medium text-gray-500 pr-4">Receipt</th>
                                    <th className="pb-2 font-medium text-gray-500 pr-4">Mode</th>
                                    <th className="pb-2 font-medium text-gray-500 pr-4 text-right">Amount</th>
                                    <th className="pb-2 font-medium text-gray-500 text-right pr-4">Principal</th>
                                    <th className="pb-2 font-medium text-gray-500 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {loan.payments.map(p => (
                                    <tr key={p.id}>
                                        <td className="py-2 pr-4 text-gray-600">{format(new Date(p.paymentDate), 'd MMM yyyy')}</td>
                                        <td className="py-2 pr-4 text-gray-700 font-mono text-xs">{p.receiptNumber}</td>
                                        <td className="py-2 pr-4 text-gray-600">{p.mode}</td>
                                        <td className="py-2 pr-4 text-gray-900 font-semibold text-right">{fmt(p.amount)}</td>
                                        <td className="py-2 pr-4 text-gray-600 text-right">{fmt(p.principalComponent)}</td>
                                        <td className="py-2 text-right">
                                            <a
                                                href={getPaymentReceiptPdfUrl(p.id)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                title="Print Official Counter Receipt"
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gray-200 hover:border-amber-400 hover:bg-amber-50 text-gray-600 hover:text-amber-800 text-xs font-semibold transition-colors"
                                            >
                                                <Printer className="w-3 h-3 text-amber-600" />
                                                <span>Receipt</span>
                                            </a>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                        </div>
                    </div>
                </div>
            </details>

            {/* Photo Capture Modal for Jewellery */}
            <PhotoCaptureModal
                isOpen={!!activeItemForPhoto}
                onClose={() => setActiveItemForPhoto(null)}
                title={`Add Photo: ${activeItemForPhoto?.code}`}
                subtitle="Take a live photo of the pledged piece or upload high-res image."
                showAngleSelect={true}
                defaultAngle="front"
                captureTarget="jewellery"
                onConfirm={async (fileUrl, angle) => {
                    if (activeItemForPhoto) {
                        await addJewelleryPhoto(activeItemForPhoto.id, {
                            angle: angle ?? 'front',
                            fileUrl,
                        });
                        qc.invalidateQueries({ queryKey: ['loan', id] });
                    }
                }}
            />

            {/* Lightbox Enlarged Viewer Modal */}
            {enlargedPhoto && (
                <div
                    onClick={() => setEnlargedPhoto(null)}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-w-3xl max-h-[85vh] bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center justify-center p-2"
                    >
                        <button
                            onClick={() => setEnlargedPhoto(null)}
                            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center z-10"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={enlargedPhoto.url}
                            alt={enlargedPhoto.title}
                            className="max-h-[75vh] max-w-full object-contain rounded-xl"
                        />
                        <div className="text-center pt-2 pb-1 text-white text-xs">
                            <span className="font-bold">{enlargedPhoto.title}</span>
                            {enlargedPhoto.angle && (
                                <span className="ml-2 px-2 py-0.5 rounded bg-white/20 uppercase font-mono text-[10px]">
                                    {enlargedPhoto.angle}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Top-Up & Loan Renewal Counter Modal */}
            {loan && (
                <TopUpRenewalModal
                    isOpen={isTopUpModalOpen}
                    onClose={() => setIsTopUpModalOpen(false)}
                    loan={loan}
                />
            )}
        </div>
    );
}

'use client';

import { use, useState } from 'react';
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
        queryKey: ['settlement-quote', id],
        queryFn: () => getSettlementQuote(id),
        enabled: !!loan && loan.status !== 'DRAFT',
    });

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
                            title="Print Pledge Agreement (Girvi Pawn Ticket)"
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
                                    href={`/loans/${loan.id}/disburse`}
                                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 transition-colors"
                                >
                                    Disburse Loan
                                </Link>
                            )}
                            {loan.status === 'ACTIVE' && (
                                <Link
                                    href={`/closures/${loan.id}`}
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
                                href={`/payments/new?loanId=${loan.id}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 shadow-xs transition-colors"
                            >
                                <CreditCard className="w-3.5 h-3.5" />
                                Receive Payment
                            </Link>
                            {loan.status === 'ACTIVE' && (
                                <Link
                                    href={`/closures/${loan.id}`}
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

            <details id="loan-records" className="rounded-xl border border-slate-200 bg-white open:pb-5">
                <summary className="cursor-pointer list-none px-5 py-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                    More records: appraisal, packet, paperwork and complete payment history
                </summary>
                <div className="space-y-6 px-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Jewellery */}
                <div className="bg-white rounded-xl border border-gray-200 p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                            <Gem className="w-4 h-4" /> Collateral
                        </h2>
                        <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER']}>
                            <Link
                                href={`/jewellery/new?loanId=${loan.id}`}
                                className="text-sm font-medium text-amber-600 hover:text-amber-700"
                            >
                                + Add Item
                            </Link>
                        </RoleGate>
                    </div>
                    {!loan.jewelleryItems?.length ? (
                        <p className="text-sm text-gray-400">No jewellery items added yet.</p>
                    ) : (
                        <div className="space-y-3">
                            {loan.jewelleryItems.map(item => (
                                <div key={item.id} className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 space-y-3">
                                    <div className="flex items-start justify-between">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-bold text-gray-900">{item.itemCode}</p>
                                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                                                    {item.category}
                                                </span>
                                            </div>
                                            <p className="text-xs text-gray-500 mt-0.5">{item.description}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-bold text-gray-900">{fmt(item.valuation)}</p>
                                            <p className="text-xs text-gray-500">{item.netWeight}g · {item.purityKarat}</p>
                                        </div>
                                    </div>

                                    {/* Item Photo Gallery & Add Photo Trigger */}
                                    <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                                        {item.photos && item.photos.length > 0 ? (
                                            item.photos.map((photo) => (
                                                <div
                                                    key={photo.id}
                                                    onClick={() => setEnlargedPhoto({
                                                        url: photo.fileUrl,
                                                        title: `${item.itemCode} (${item.category})`,
                                                        angle: photo.angle
                                                    })}
                                                    className="group relative w-14 h-14 rounded-lg overflow-hidden border border-gray-200 bg-black cursor-pointer shadow-xs hover:border-amber-400 transition-all flex items-center justify-center flex-shrink-0"
                                                >
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={photo.fileUrl}
                                                        alt={photo.angle}
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                                    />
                                                    <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[8px] text-center font-medium capitalize truncate py-0.5">
                                                        {photo.angle}
                                                    </span>
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                                        <Maximize2 className="w-3 h-3" />
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <span className="text-xs text-gray-400 italic">No item photos attached</span>
                                        )}

                                        <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER', 'STAFF']}>
                                            <button
                                                type="button"
                                                onClick={() => setActiveItemForPhoto({ id: item.id, code: item.itemCode })}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-amber-300 hover:border-amber-500 bg-amber-50/60 hover:bg-amber-100 text-amber-700 text-xs font-bold transition-colors ml-auto"
                                            >
                                                <Camera className="w-3.5 h-3.5" />
                                                + Add Photo
                                            </button>
                                        </RoleGate>
                                    </div>
                                </div>
                            ))}
                            <div className="text-right text-xs font-semibold text-gray-600 pt-1">
                                Total weight: {loan.jewelleryItems.reduce((s, i) => s + i.netWeight, 0).toFixed(2)}g net ·{' '}
                                Total value: {fmt(loan.jewelleryItems.reduce((s, i) => s + i.valuation, 0))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Appraisal + Packet */}
                <div className="space-y-4">
                    <div className="bg-white rounded-xl border border-gray-200 p-6">
                        <h2 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
                            <FileText className="w-4 h-4" /> Appraisal
                        </h2>
                        {!latestAppraisal ? (
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-gray-400">No appraisal yet.</p>
                                <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER']}>
                                    <Link
                                        href={`/jewellery/appraisals/new?loanId=${loan.id}`}
                                        className="text-sm font-medium text-amber-600 hover:text-amber-700"
                                    >
                                        Create Appraisal
                                    </Link>
                                </RoleGate>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <AppraisalStatusBadge status={latestAppraisal.status} />
                                    <p className="text-xs text-gray-500">{format(new Date(latestAppraisal.createdAt), 'd MMM yyyy')}</p>
                                </div>
                                {latestAppraisal.goldRateValue && (
                                    <p className="text-sm text-gray-600">
                                        Gold rate: ₹{latestAppraisal.goldRateValue.toLocaleString('en-IN')}/g ({latestAppraisal.goldRateSource})
                                    </p>
                                )}
                                <RoleGate roles={['OWNER', 'MANAGER', 'APPRAISER']}>
                                    <div className="flex gap-2 pt-2">
                                        {latestAppraisal.status === 'DRAFT' && (
                                            <Link
                                                href={`/jewellery/appraisals/${latestAppraisal.id}/confirm`}
                                                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
                                            >
                                                Confirm Appraisal
                                            </Link>
                                        )}
                                        <RoleGate roles={['OWNER', 'MANAGER']}>
                                            {latestAppraisal.status === 'APPRAISER_CONFIRMED' && (
                                                <Link
                                                    href={`/jewellery/appraisals/${latestAppraisal.id}/approve`}
                                                    className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 transition-colors"
                                                >
                                                    Approve & Lock
                                                </Link>
                                            )}
                                        </RoleGate>
                                    </div>
                                </RoleGate>
                            </div>
                        )}
                    </div>

                    <div className="bg-white rounded-xl border border-gray-200 p-6">
                        <h2 className="text-base font-semibold text-gray-900 mb-3 flex items-center gap-2">
                            <Package className="w-4 h-4" /> Packet
                        </h2>
                        {!loan.packet ? (
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-gray-400">No packet created yet.</p>
                                <RoleGate roles={['OWNER', 'MANAGER', 'STAFF']}>
                                    <Link
                                        href={`/packets/new?loanId=${loan.id}`}
                                        className="text-sm font-medium text-amber-600 hover:text-amber-700"
                                    >
                                        Create Packet
                                    </Link>
                                </RoleGate>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-semibold text-gray-900">{loan.packet.packetCode}</p>
                                    <PacketStatusBadge status={loan.packet.status} />
                                </div>
                                {loan.packet.storageLocation && (
                                    <p className="text-sm text-gray-600">📍 {loan.packet.storageLocation.label}</p>
                                )}
                                <Link
                                    href={`/packets/${loan.packet.id}`}
                                    className="text-sm text-amber-600 hover:text-amber-700"
                                >
                                    View packet details →
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Paperwork & Legal Documents */}
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                            <FileCheck2 className="w-5 h-5 text-amber-600" /> Paperwork & Physical Documents
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Jewellery annexures and printable receipts for the firm records
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Pledge Agreement Card */}
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-4 flex flex-col justify-between space-y-3">
                        <div>
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-amber-900">Pawn Ticket / Girvi Pawti</span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800">
                                    Official Agreement
                                </span>
                            </div>
                            <h3 className="text-sm font-bold text-gray-900 mt-1">Pledge Agreement PDF</h3>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Statutory gold pledge contract with interest terms, borrower declaration, and dual signatures.
                            </p>
                        </div>
                        <div className="pt-2 border-t border-amber-100/80 flex items-center gap-2">
                            <a
                                href={getPledgeAgreementPdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition-colors"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print Agreement
                            </a>
                            <a
                                href={getPledgeAgreementPdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-medium transition-colors"
                            >
                                <ExternalLink className="w-3 h-3 text-gray-500" />
                                View
                            </a>
                        </div>
                    </div>

                    {/* Jewellery Annexure Card */}
                    <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4 flex flex-col justify-between space-y-3">
                        <div>
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold uppercase tracking-wider text-gray-700">Schedule A</span>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-gray-200 text-gray-800">
                                    Collateral List
                                </span>
                            </div>
                            <h3 className="text-sm font-bold text-gray-900 mt-1">Jewellery Annexure PDF</h3>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Detailed ornament list with gross/net weights, purity karat, hallmark stamps, and photos.
                            </p>
                        </div>
                        <div className="pt-2 border-t border-gray-200/80 flex items-center gap-2">
                            <a
                                href={getJewelleryAnnexurePdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-900 text-white text-xs font-semibold shadow-xs transition-colors"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                Print Schedule
                            </a>
                            <a
                                href={getJewelleryAnnexurePdfUrl(loan.id)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-white text-gray-700 text-xs font-medium transition-colors"
                            >
                                <ExternalLink className="w-3 h-3 text-gray-500" />
                                View
                            </a>
                        </div>
                    </div>

                    {/* Closure / Release Voucher Card (if closed) */}
                    {loan.status === 'CLOSED' && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 flex flex-col justify-between space-y-3">
                            <div>
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-900">Gold Release</span>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                        Settlement
                                    </span>
                                </div>
                                <h3 className="text-sm font-bold text-emerald-950 mt-1">Closure Voucher PDF</h3>
                                <p className="text-xs text-emerald-700 mt-0.5">
                                    Permanent release receipt acknowledging physical packet handover and zero outstanding.
                                </p>
                            </div>
                            <div className="pt-2 border-t border-emerald-100 flex items-center gap-2">
                                <a
                                    href={getClosureReceiptPdfUrl(loan.id)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-xs transition-colors"
                                >
                                    <Printer className="w-3.5 h-3.5" />
                                    Print Release Voucher
                                </a>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Payments */}
            <div className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <CreditCard className="w-4 h-4" /> Payments
                    </h2>
                    <RoleGate roles={['OWNER', 'MANAGER', 'CASHIER']}>
                        {['ACTIVE', 'OVERDUE', 'NOTICE'].includes(loan.status) && (
                            <Link
                                href={`/payments/new?loanId=${loan.id}`}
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

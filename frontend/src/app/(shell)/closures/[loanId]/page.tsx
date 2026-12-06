'use client';

import { mediaUrl } from '@/lib/api/client';

import * as React from 'react';
import { use, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
    AlertTriangle,
    ArrowLeft,
    Banknote,
    Building2,
    Camera,
    CheckCircle2,
    Fingerprint,
    Gem,
    Package,
    Printer,
    RefreshCw,
    Smartphone,
    UnlockKeyhole,
} from 'lucide-react';
import { getLoan, getClosureChecklist, closeLoan } from '@/lib/api/loans';
import { verifyBiometric } from '@/lib/api/biometric';
import { createPayment } from '@/lib/api/payments';
import { retrievePacket } from '@/lib/api/packets';
import { getClosureReceiptPdfUrl } from '@/lib/api/documents';
import { getSettlementQuote } from '@/lib/api/interest';
import { LoanStatusBadge } from '@/components/shared/StatusBadge';
import { SignaturePad } from '@/components/shared/SignaturePad';
import { PhotoCaptureModal } from '@/components/shared/PhotoCaptureModal';
import { formatExactLoanDuration } from '@/lib/utils';

function fmt(n?: number | null) {
    if (n == null) return '—';
    return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const PAY_MODES = [
    { value: 'CASH', label: 'Cash', icon: Banknote },
    { value: 'UPI', label: 'UPI', icon: Smartphone },
    { value: 'BANK_TRANSFER', label: 'Bank', icon: Building2 },
] as const;

export default function LoanClosurePage({ params }: { params: Promise<{ loanId: string }> }) {
    const { loanId } = use(params);
    const qc = useQueryClient();

    const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER'>('CASH');
    const [transactionRef, setTransactionRef] = useState('');
    const [isPaying, setIsPaying] = useState(false);
    const [isRetrieving, setIsRetrieving] = useState(false);
    const [isVerifyingBio, setIsVerifyingBio] = useState(false);
    const [bioResult, setBioResult] = useState<string | null>(null);
    const [ownerOverride, setOwnerOverride] = useState(false);
    const [jewelleryVerified, setJewelleryVerified] = useState(false);
    const [releaseSignature, setReleaseSignature] = useState<string | null>(null);
    const [releasePhoto, setReleasePhoto] = useState<string | null>(null);
    const [isPhotoOpen, setIsPhotoOpen] = useState(false);
    const [closureNotes, setClosureNotes] = useState('');
    const [isClosing, setIsClosing] = useState(false);
    const [closedSuccess, setClosedSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const { data: loan, isLoading } = useQuery({
        queryKey: ['loan', loanId],
        queryFn: () => getLoan(loanId),
    });

    const { data: checklist, refetch: refetchChecklist } = useQuery({
        queryKey: ['closure-checklist', loan?.id || loanId],
        queryFn: () => getClosureChecklist(loan?.id || loanId),
        enabled: !!(loan?.id || loanId),
    });

    const { data: quote } = useQuery({
        queryKey: ['settlement-quote', loan?.id || loanId],
        queryFn: () => getSettlementQuote(loan?.id || loanId),
        enabled: !!(loan?.id || loanId) && loan?.status !== 'CLOSED',
    });

    const refreshAll = async () => {
        await Promise.all([
            qc.invalidateQueries({ queryKey: ['loan'] }),
            qc.invalidateQueries({ queryKey: ['loans'] }),
            qc.invalidateQueries({ queryKey: ['closure-checklist'] }),
            qc.invalidateQueries({ queryKey: ['settlement-quote'] }),
        ]);
        await refetchChecklist();
    };

    const handleSettleBalance = async () => {
        if (!loan || !quote) return;
        setError(null);
        setIsPaying(true);
        try {
            await createPayment({
                loanId: loan.id,
                amount: quote.totalDue,
                mode: paymentMode,
                principalComponent: quote.principalOutstanding,
                interestComponent: quote.interestDue,
                penaltyComponent: quote.penaltyDue,
                otherCharges: quote.otherChargesDue,
                transactionRef: transactionRef.trim() || undefined,
                notes: 'Final settlement at loan closure',
            });
            await refreshAll();
        } catch (e: any) {
            setError(e?.message || 'Failed to record final settlement');
        } finally {
            setIsPaying(false);
        }
    };

    const handleRetrievePacket = async () => {
        if (!loan?.packet?.id) return;
        setError(null);
        setIsRetrieving(true);
        try {
            await retrievePacket(loan.packet.id, 'Retrieved from vault for loan closure');
            await refreshAll();
        } catch (e: any) {
            setError(e?.message || 'Failed to retrieve packet');
        } finally {
            setIsRetrieving(false);
        }
    };

    const handleBiometricVerify = async () => {
        if (!loan?.customer?.id) return;
        setError(null);
        setIsVerifyingBio(true);
        try {
            const res = await verifyBiometric(loan.customer.id, loan.id);
            setBioResult(res.result);
            await refreshAll();
        } catch (e: any) {
            setError(e?.message || 'Biometric verification failed');
        } finally {
            setIsVerifyingBio(false);
        }
    };

    const handleCloseLoan = async () => {
        if (!loan) return;
        setError(null);
        setIsClosing(true);
        try {
            await closeLoan(loan.id, {
                verifiedJewelleryCount: true,
                customerSignatureUrl: releaseSignature || undefined,
                customerPhotoUrl: releasePhoto || undefined,
                notes: closureNotes.trim() || 'Full loan closure and gold handover',
                biometricOverrideReason:
                    !checklist?.biometricVerified && ownerOverride
                        ? 'Owner-confirmed customer identity at counter'
                        : undefined,
            });
            await refreshAll();
            setClosedSuccess(true);
        } catch (e: any) {
            setError(e?.message || 'Failed to close loan');
        } finally {
            setIsClosing(false);
        }
    };

    if (isLoading) {
        return (
            <div className="mx-auto max-w-5xl p-6">
                <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
            </div>
        );
    }

    if (!loan) {
        return (
            <div className="mx-auto max-w-5xl p-6 text-sm text-rose-700">
                Loan not found.
            </div>
        );
    }

    const backHref = `/loans/${loan.loanCode || loan.id}`;
    const boxLabel = loan.packet?.storageLocation?.locker || loan.packet?.storageLocation?.label;
    const isSettled = checklist?.isSettled ?? false;
    const packetRetrieved = checklist?.packetRetrieved ?? false;
    const identityOk = Boolean(checklist?.biometricVerified || bioResult === 'MATCH' || ownerOverride);
    const canFinalize = isSettled && packetRetrieved && identityOk && jewelleryVerified && Boolean(releaseSignature) && loan.status !== 'CLOSED';
    const items = loan.jewelleryItems ?? [];
    const totalNetWt = items.reduce((s, i) => s + i.netWeight, 0);

    if (closedSuccess || loan.status === 'CLOSED') {
        return (
            <div className="mx-auto max-w-2xl p-6">
                <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs space-y-5">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="h-9 w-9" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-slate-950">Loan Closed &amp; Gold Released</h1>
                        <p className="mt-1 text-sm text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">{loan.loanCode}</span> · {loan.customer?.fullName}
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm space-y-2">
                        <div className="flex justify-between">
                            <span className="text-slate-500">Status</span>
                            <span className="font-semibold text-emerald-700">CLOSED · ZERO BALANCE</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-slate-500">Ornaments Released</span>
                            <span className="font-semibold text-slate-900">{items.length} item(s) · {totalNetWt.toFixed(2)} g</span>
                        </div>
                        {loan.packet && (
                            <div className="flex justify-between">
                                <span className="text-slate-500">Packet</span>
                                <span className="font-mono font-semibold text-slate-900">{loan.packet.packetCode}</span>
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap justify-center gap-3">
                        <a
                            href={getClosureReceiptPdfUrl(loan.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700"
                        >
                            <Printer className="h-4 w-4" /> Print Closure Report (PDF)
                        </a>
                        <Link
                            href={backHref}
                            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            Back to Loan
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-5xl p-4 lg:p-6 space-y-4">
            {/* Clean Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <Link
                        href={backHref}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Loan
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <h1 className="text-xl font-bold tracking-tight text-slate-950">Close Loan &amp; Release Gold</h1>
                        <LoanStatusBadge status={loan.status} maturityDate={loan.maturityDate} />
                        {boxLabel && (
                            <span className="rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-0.5 font-mono text-xs font-extrabold text-amber-950">
                                {boxLabel}
                            </span>
                        )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">{loan.loanCode}</span>
                        {' · '}
                        {loan.customer?.fullName}
                        {loan.customer?.mobile ? ` (${loan.customer.mobile})` : ''}
                        {' · '}
                        Duration: <span className="font-semibold text-amber-800">{formatExactLoanDuration(loan.sanctionedDate || loan.createdAt)}</span>
                    </p>
                </div>
            </div>

            {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{error}</span>
                </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Left Column: 3 Pre-Release Checks */}
                <div className="space-y-4 lg:col-span-7">
                    {/* 1. Final Settlement */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-950">1. Final Settlement</h2>
                            {isSettled ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Zero Balance
                                </span>
                            ) : (
                                <span className="font-mono text-sm font-bold text-rose-700">
                                    Due: {fmt(quote?.totalDue ?? checklist?.outstandingPrincipal)}
                                </span>
                            )}
                        </div>

                        {!isSettled && quote && (
                            <div className="space-y-3 border-t border-slate-100 pt-3">
                                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                                    <div>
                                        <span className="block text-slate-500">Principal</span>
                                        <span className="font-mono font-bold text-slate-900">{fmt(quote.principalOutstanding)}</span>
                                    </div>
                                    <div>
                                        <span className="block text-slate-500">Interest</span>
                                        <span className="font-mono font-bold text-amber-700">{fmt(quote.interestDue)}</span>
                                    </div>
                                    <div>
                                        <span className="block text-slate-500">Penalty</span>
                                        <span className="font-mono font-bold text-slate-900">{fmt(quote.penaltyDue)}</span>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {PAY_MODES.map((m) => {
                                        const Icon = m.icon;
                                        const active = paymentMode === m.value;
                                        return (
                                            <button
                                                key={m.value}
                                                type="button"
                                                onClick={() => setPaymentMode(m.value)}
                                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                                                    active
                                                        ? 'border-slate-900 bg-slate-900 text-white'
                                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                }`}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
                                                {m.label}
                                            </button>
                                        );
                                    })}

                                    {(paymentMode === 'UPI' || paymentMode === 'BANK_TRANSFER') && (
                                        <input
                                            type="text"
                                            value={transactionRef}
                                            onChange={(e) => setTransactionRef(e.target.value)}
                                            placeholder="UTR / Ref No."
                                            className="h-8 flex-1 min-w-[140px] rounded-lg border border-slate-200 px-2.5 text-xs focus:border-amber-500 focus:outline-none"
                                        />
                                    )}

                                    <button
                                        type="button"
                                        disabled={isPaying}
                                        onClick={handleSettleBalance}
                                        className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                        {isPaying ? 'Recording…' : `Settle ${fmt(quote.totalDue)}`}
                                    </button>
                                </div>
                            </div>
                        )}
                    </section>

                    {/* 2. Retrieve Vault Packet */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-bold text-slate-950">2. Safe Vault Packet</h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {loan.packet ? (
                                        <>
                                            <span className="font-mono font-semibold text-slate-700">{loan.packet.packetCode}</span>
                                            {boxLabel ? ` · ${boxLabel}` : ''}
                                        </>
                                    ) : 'No packet linked'}
                                </p>
                            </div>
                            {packetRetrieved ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Retrieved
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    disabled={isRetrieving || !loan.packet}
                                    onClick={handleRetrievePacket}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                                >
                                    <Package className="h-3.5 w-3.5" />
                                    {isRetrieving ? 'Retrieving…' : 'Mark Packet Retrieved'}
                                </button>
                            )}
                        </div>
                    </section>

                    {/* 3. Customer Identity & Jewellery Check */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-bold text-slate-950">3. Identity &amp; Ornament Check</h2>
                            {identityOk && jewelleryVerified && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                                </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                            {checklist?.biometricVerified || bioResult === 'MATCH' ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                                    <Fingerprint className="h-3.5 w-3.5" /> Biometric Verified
                                </span>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        disabled={isVerifyingBio}
                                        onClick={handleBiometricVerify}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                    >
                                        <Fingerprint className="h-3.5 w-3.5 text-blue-600" />
                                        {isVerifyingBio ? 'Scanning…' : 'Verify Biometric'}
                                    </button>
                                    <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={ownerOverride}
                                            onChange={(e) => setOwnerOverride(e.target.checked)}
                                            className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                                        />
                                        Owner confirmed identity at counter
                                    </label>
                                </>
                            )}
                        </div>

                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 space-y-2">
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                <span className="inline-flex items-center gap-1.5">
                                    <Gem className="h-3.5 w-3.5 text-amber-600" />
                                    Ornaments to Release ({items.length})
                                </span>
                                <span className="font-mono">{totalNetWt.toFixed(2)} g net</span>
                            </div>
                            <div className="space-y-1 text-xs text-slate-600">
                                {items.map((item) => (
                                    <div key={item.id} className="flex justify-between">
                                        <span>{item.description || item.itemCode}</span>
                                        <span className="font-mono">{item.netWeight.toFixed(2)} g</span>
                                    </div>
                                ))}
                            </div>
                            <label className="mt-2 flex items-center gap-2 border-t border-slate-200/80 pt-2 text-xs font-semibold text-slate-800 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={jewelleryVerified}
                                    onChange={(e) => setJewelleryVerified(e.target.checked)}
                                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                Physical ornaments &amp; weights verified for handover
                            </label>
                        </div>
                    </section>
                </div>

                {/* Right Column: Signature, Photo, Release Summary & CTA */}
                <div className="space-y-4 lg:col-span-5">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <h2 className="text-sm font-bold text-slate-950">Release Confirmation &amp; Summary</h2>

                        <div className="divide-y divide-slate-100 text-sm">
                            <div className="flex justify-between py-2">
                                <span className="text-slate-500">Sanctioned Date</span>
                                <span className="font-medium text-slate-900">
                                    {format(new Date(loan.sanctionedDate || loan.createdAt), 'dd MMM yyyy')}
                                </span>
                            </div>
                            <div className="flex justify-between py-2">
                                <span className="text-slate-500">Outstanding</span>
                                <span className={`font-mono font-bold ${isSettled ? 'text-emerald-700' : 'text-rose-700'}`}>
                                    {fmt(checklist?.outstandingPrincipal ?? 0)}
                                </span>
                            </div>
                            <div className="flex justify-between py-2">
                                <span className="text-slate-500">Packet Status</span>
                                <span className="font-semibold text-slate-900">{checklist?.packetStatus || '—'}</span>
                            </div>
                            <div className="flex justify-between py-2">
                                <span className="text-slate-500">Identity</span>
                                <span className={`font-semibold ${identityOk ? 'text-emerald-700' : 'text-amber-700'}`}>
                                    {identityOk ? 'Confirmed' : 'Pending'}
                                </span>
                            </div>
                        </div>

                        {/* Stored signature reference for visual match + Release Photo */}
                        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                            <div className="flex items-center gap-3">
                                {releasePhoto ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={releasePhoto}
                                        alt="Release customer photo"
                                        className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                                    />
                                ) : (
                                    <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                                        <Camera className="h-4 w-4" />
                                    </div>
                                )}
                                <div>
                                    <p className="text-xs font-semibold text-slate-900">Release Photo</p>
                                    <p className="text-[11px] text-slate-500">
                                        {releasePhoto ? 'Photo captured for closure report' : 'Optional handover snapshot'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsPhotoOpen(true)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                                {releasePhoto ? 'Retake' : 'Capture'}
                            </button>
                        </div>

                        {loan.customer?.signatureUrl && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                                <p className="mb-1 text-[11px] font-semibold text-slate-500">Signature on file (match below)</p>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={mediaUrl(loan.customer.signatureUrl)}
                                    alt="Signature on file"
                                    className="h-12 w-full rounded bg-white object-contain border border-slate-100"
                                />
                            </div>
                        )}

                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                            <SignaturePad
                                value={releaseSignature}
                                onChange={setReleaseSignature}
                                label="Customer Handover Signature *"
                                height={90}
                            />
                        </div>

                        <div>
                            <label className="mb-1 block text-xs font-medium text-slate-600">Closure Notes (Optional)</label>
                            <input
                                type="text"
                                value={closureNotes}
                                onChange={(e) => setClosureNotes(e.target.value)}
                                placeholder="Handover remarks…"
                                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                            />
                        </div>

                        <button
                            type="button"
                            disabled={!canFinalize || isClosing}
                            onClick={handleCloseLoan}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isClosing ? (
                                <>
                                    <RefreshCw className="h-4 w-4 animate-spin" />
                                    Closing Loan…
                                </>
                            ) : (
                                <>
                                    <UnlockKeyhole className="h-4 w-4" />
                                    Close Loan &amp; Release Gold
                                </>
                            )}
                        </button>

                        {!canFinalize && (
                            <p className="text-center text-[11px] text-slate-500">
                                Complete settlement, packet retrieval, identity, ornament check, and customer signature to release.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            <PhotoCaptureModal
                isOpen={isPhotoOpen}
                onClose={() => setIsPhotoOpen(false)}
                onConfirm={(base64) => {
                    setReleasePhoto(base64);
                    setIsPhotoOpen(false);
                }}
                title="Customer Release Photo"
                captureTarget="customer"
            />
        </div>
    );
}

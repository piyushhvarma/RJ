'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Coins,
    RefreshCw,
    Camera,
    CheckCircle2,
    Printer,
    AlertTriangle,
    X,
    Sparkles,
    Banknote,
    Smartphone,
    Building2,
} from 'lucide-react';
import { getSettlementQuote } from '@/lib/api/interest';
import { topupLoan, type TopUpMode, type TopUpResponse } from '@/lib/api/loans';
import { getRenewalReceiptPdfUrl, getRenewalReleasePdfUrl, getPledgeAgreementPdfUrl } from '@/lib/api/documents';
import { PhotoCaptureModal } from '@/components/shared/PhotoCaptureModal';
import { SignaturePad } from '@/components/shared/SignaturePad';

interface TopUpRenewalModalProps {
    isOpen: boolean;
    onClose: () => void;
    loan: any;
    onSuccess?: () => void;
}

function fmt(n?: number | null) {
    if (n == null) return '—';
    return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

const DISBURSE_MODES = [
    { value: 'CASH', label: 'Cash', icon: Banknote },
    { value: 'UPI', label: 'UPI', icon: Smartphone },
    { value: 'BANK_TRANSFER', label: 'Bank', icon: Building2 },
] as const;

export function TopUpRenewalModal({
    isOpen,
    onClose,
    loan,
    onSuccess,
}: TopUpRenewalModalProps) {
    const qc = useQueryClient();

    const { data: quote, isLoading: isQuoteLoading } = useQuery({
        queryKey: ['settlement-quote', loan?.id],
        queryFn: () => getSettlementQuote(loan.id),
        enabled: isOpen && !!loan?.id,
    });

    const [mode, setMode] = useState<TopUpMode>('RENEW_INTEREST_ONLY');
    const [topupAmount, setTopupAmount] = useState<number>(2000);
    const [principalPaid, setPrincipalPaid] = useState<number>(0);
    const [netInHand, setNetInHand] = useState<number>(1100);
    const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER'>('CASH');
    const [notes, setNotes] = useState<string>('');

    const [customerPhoto, setCustomerPhoto] = useState<string | null>(null);
    const [customerSignature, setCustomerSignature] = useState<string | null>(null);
    const [biometricVerified, setBiometricVerified] = useState<boolean>(true);
    const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);

    const [completedResult, setCompletedResult] = useState<TopUpResponse | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const currentPrincipal = loan?.principalAmount || 0;
    const interestAccrued = quote?.interestDue ?? Math.round(currentPrincipal * 0.03 * 3);
    const isPaymentRenewal = mode === 'RENEW_INTEREST_ONLY' || mode === 'RENEW_PARTIAL_PRINCIPAL';

    const totalValuation = useMemo(() => {
        return (loan?.jewelleryItems || []).reduce((acc: number, item: any) => acc + (item.valuation || 0), 0);
    }, [loan]);

    const maxLtvAmount = totalValuation > 0 ? Math.round(totalValuation * 0.75) : currentPrincipal * 1.5;
    const newPrincipal =
        mode === 'RENEW_INTEREST_ONLY'
            ? currentPrincipal
            : mode === 'RENEW_PARTIAL_PRINCIPAL'
              ? Math.max(0, currentPrincipal - (principalPaid || 0))
              : currentPrincipal + (topupAmount || 0);
    const isLtvExceeded = !isPaymentRenewal && totalValuation > 0 && newPrincipal > maxLtvAmount;
    const totalToCollect =
        mode === 'RENEW_INTEREST_ONLY'
            ? interestAccrued
            : mode === 'RENEW_PARTIAL_PRINCIPAL'
              ? interestAccrued + (principalPaid || 0)
              : 0;

    const handleTopupChange = (val: number) => {
        setTopupAmount(val);
        if (mode === 'RENEW_WITH_INTEREST_DEDUCTED') {
            setNetInHand(Math.max(0, val - interestAccrued));
        } else {
            setNetInHand(val);
        }
    };

    const handleNetInHandChange = (val: number) => {
        setNetInHand(val);
        if (mode === 'RENEW_WITH_INTEREST_DEDUCTED') {
            setTopupAmount(val + interestAccrued);
        } else {
            setTopupAmount(val);
        }
    };

    const handleModeSwitch = (newMode: TopUpMode) => {
        setMode(newMode);
        setErrorMsg(null);
        if (newMode === 'RENEW_PARTIAL_PRINCIPAL' && principalPaid <= 0) {
            setPrincipalPaid(Math.round(currentPrincipal / 2));
        } else if (newMode === 'RENEW_WITH_INTEREST_DEDUCTED') {
            setNetInHand(Math.max(0, topupAmount - interestAccrued));
        } else if (newMode === 'DIRECT_TOPUP') {
            setNetInHand(topupAmount);
        }
    };

    useEffect(() => {
        if (isOpen) {
            setCustomerPhoto(null);
            setCustomerSignature(null);
            setCompletedResult(null);
            setErrorMsg(null);
            setPrincipalPaid(Math.round((loan?.principalAmount || 0) / 2));
        }
    }, [isOpen, loan?.principalAmount]);

    useEffect(() => {
        if (quote?.interestDue != null && mode === 'RENEW_WITH_INTEREST_DEDUCTED') {
            setNetInHand(Math.max(0, topupAmount - quote.interestDue));
        }
    }, [quote?.interestDue, mode, topupAmount]);

    const mutation = useMutation({
        mutationFn: () =>
            topupLoan(loan.id, {
                mode,
                topupAmount: isPaymentRenewal ? 0 : topupAmount,
                principalPaid: mode === 'RENEW_PARTIAL_PRINCIPAL' ? principalPaid : 0,
                interestDeducted: mode === 'DIRECT_TOPUP' ? 0 : interestAccrued,
                netDisbursed: isPaymentRenewal ? 0 : netInHand,
                paymentMode,
                notes,
                customerPhotoUrl: customerPhoto || undefined,
                customerSignatureUrl: customerSignature || undefined,
                biometricVerified: isPaymentRenewal ? biometricVerified : undefined,
            }),
        onSuccess: (res) => {
            setCompletedResult(res);
            qc.invalidateQueries({ queryKey: ['loan'] });
            qc.invalidateQueries({ queryKey: ['loans'] });
            qc.invalidateQueries({ queryKey: ['settlement-quote'] });
            if (res.summary.mode !== 'DIRECT_TOPUP') {
                window.open(getRenewalReleasePdfUrl(loan.id), '_blank', 'noopener,noreferrer');
                window.open(getPledgeAgreementPdfUrl(loan.id), '_blank', 'noopener,noreferrer');
            } else {
                window.open(getRenewalReceiptPdfUrl(loan.id), '_blank', 'noopener,noreferrer');
            }
            onSuccess?.();
        },
        onError: (err: any) => {
            setErrorMsg(err.message || 'Failed to process renewal / extra money');
        },
    });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
            <div className="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                {/* Clean Header + Inline Key Stats */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-3.5">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                            <Coins className="h-5 w-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold tracking-tight text-slate-950">Renew / Extra Money</h2>
                            <p className="text-xs text-slate-500">
                                <span className="font-mono font-semibold text-slate-700">{loan?.loanCode}</span> · {loan?.customer?.fullName}
                            </p>
                        </div>
                    </div>

                    <div className="hidden items-center gap-2 md:flex">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-right">
                            <span className="block text-[10px] font-medium uppercase text-slate-400">Principal</span>
                            <span className="font-mono text-xs font-bold text-slate-900">{fmt(currentPrincipal)}</span>
                        </div>
                        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-right">
                            <span className="block text-[10px] font-medium uppercase text-amber-700">Interest</span>
                            <span className="font-mono text-xs font-bold text-amber-900">
                                {isQuoteLoading ? '…' : fmt(interestAccrued)}
                            </span>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-right">
                            <span className="block text-[10px] font-medium uppercase text-slate-400">Gold Value</span>
                            <span className="font-mono text-xs font-bold text-slate-900">{fmt(totalValuation)}</span>
                        </div>
                        <div className={`rounded-lg border px-2.5 py-1 text-right ${isLtvExceeded ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50'}`}>
                            <span className={`block text-[10px] font-medium uppercase ${isLtvExceeded ? 'text-rose-700' : 'text-emerald-700'}`}>75% Limit</span>
                            <span className={`font-mono text-xs font-bold ${isLtvExceeded ? 'text-rose-900' : 'text-emerald-900'}`}>{fmt(maxLtvAmount)}</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="max-h-[84vh] overflow-y-auto p-5">
                    {completedResult ? (
                        <div className="mx-auto max-w-lg py-4 text-center space-y-4">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                                <CheckCircle2 className="h-8 w-8" />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-slate-950">
                                    {completedResult.summary.mode === 'RENEW_INTEREST_ONLY'
                                        ? 'Loan Renewed (Interest Paid)'
                                        : completedResult.summary.mode === 'RENEW_PARTIAL_PRINCIPAL'
                                          ? 'Loan Renewed (Interest & Partial Principal Paid)'
                                          : completedResult.summary.mode === 'RENEW_WITH_INTEREST_DEDUCTED'
                                            ? 'Loan Renewed with Extra Money'
                                            : 'Direct Extra Money Disbursed'}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    {completedResult.summary.mode === 'DIRECT_TOPUP'
                                        ? 'Principal updated. Original pledge date retained; collateral remains in vault.'
                                        : 'Start date reset to today. Collateral remains pledged in vault.'}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-left space-y-2 text-sm">
                                <div className="flex justify-between text-slate-600">
                                    <span>Previous Principal</span>
                                    <span className="font-mono font-semibold text-slate-900">{fmt(completedResult.summary.previousPrincipal)}</span>
                                </div>
                                {completedResult.summary.topupAmount > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Extra Money Added</span>
                                        <span className="font-mono font-semibold">+{fmt(completedResult.summary.topupAmount)}</span>
                                    </div>
                                )}
                                {(completedResult.summary.principalPaid ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Principal Paid</span>
                                        <span className="font-mono font-semibold">-{fmt(completedResult.summary.principalPaid)}</span>
                                    </div>
                                )}
                                {completedResult.summary.interestDeducted > 0 && (
                                    <div className="flex justify-between text-amber-700">
                                        <span>
                                            {completedResult.summary.mode === 'RENEW_WITH_INTEREST_DEDUCTED'
                                                ? 'Interest Deducted'
                                                : 'Interest Paid'}
                                        </span>
                                        <span className="font-mono font-semibold">
                                            {completedResult.summary.mode === 'RENEW_WITH_INTEREST_DEDUCTED' ? '-' : ''}
                                            {fmt(completedResult.summary.interestDeducted)}
                                        </span>
                                    </div>
                                )}
                                {completedResult.summary.mode === 'RENEW_INTEREST_ONLY' ||
                                completedResult.summary.mode === 'RENEW_PARTIAL_PRINCIPAL' ? (
                                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-950">
                                        <span>Total Collected</span>
                                        <span className="font-mono text-base text-emerald-700">
                                            {fmt((completedResult.summary.interestDeducted || 0) + (completedResult.summary.principalPaid || 0))}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-950">
                                        <span>Net Cash Handed Over</span>
                                        <span className="font-mono text-base text-emerald-700">{fmt(completedResult.summary.netDisbursed)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between font-bold text-slate-950">
                                    <span>New Principal</span>
                                    <span className="font-mono text-base">{fmt(completedResult.summary.newPrincipal)}</span>
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-center gap-2.5">
                                {completedResult.summary.mode !== 'DIRECT_TOPUP' ? (
                                    <>
                                        <a
                                            href={getRenewalReleasePdfUrl(loan.id)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                                        >
                                            <Printer className="h-4 w-4" /> Print Release Bill (Renew)
                                        </a>
                                        <a
                                            href={getPledgeAgreementPdfUrl(loan.id)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                                        >
                                            <Printer className="h-4 w-4" /> Print New Pledge / Ledger Bill
                                        </a>
                                        <a
                                            href={getRenewalReceiptPdfUrl(loan.id)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            <Printer className="h-4 w-4" /> Renewal Receipt
                                        </a>
                                    </>
                                ) : (
                                    <a
                                        href={getRenewalReceiptPdfUrl(loan.id)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                                    >
                                        <Printer className="h-4 w-4" /> Print Extra Money Slip
                                    </a>
                                )}
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                            {/* Left Column: Mode + Calculator + Payment */}
                            <div className="space-y-4 lg:col-span-7">
                                {/* Mode Selector */}
                                <div className="grid grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => handleModeSwitch('RENEW_INTEREST_ONLY')}
                                        className={`rounded-xl border-2 p-3 text-left transition ${
                                            mode === 'RENEW_INTEREST_ONLY'
                                                ? 'border-emerald-500 bg-emerald-50/50'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                                <Sparkles className="h-3 w-3" /> Renew · Interest Only
                                            </span>
                                            {mode === 'RENEW_INTEREST_ONLY' && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                                        </div>
                                        <p className="mt-1.5 text-sm font-bold text-slate-950">Pay Interest & Reset Date</p>
                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                            Collect {fmt(interestAccrued)} interest · Same principal ({fmt(currentPrincipal)})
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleModeSwitch('RENEW_PARTIAL_PRINCIPAL')}
                                        className={`rounded-xl border-2 p-3 text-left transition ${
                                            mode === 'RENEW_PARTIAL_PRINCIPAL'
                                                ? 'border-sky-500 bg-sky-50/50'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                                Renew · Reduce Principal
                                            </span>
                                            {mode === 'RENEW_PARTIAL_PRINCIPAL' && <CheckCircle2 className="h-4 w-4 text-sky-600" />}
                                        </div>
                                        <p className="mt-1.5 text-sm font-bold text-slate-950">Part Principal + Interest</p>
                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                            Collect full interest + part principal · New date & lower principal
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleModeSwitch('RENEW_WITH_INTEREST_DEDUCTED')}
                                        className={`rounded-xl border-2 p-3 text-left transition ${
                                            mode === 'RENEW_WITH_INTEREST_DEDUCTED'
                                                ? 'border-indigo-500 bg-indigo-50/50'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                                                Renew + Top-Up
                                            </span>
                                            {mode === 'RENEW_WITH_INTEREST_DEDUCTED' && <CheckCircle2 className="h-4 w-4 text-indigo-600" />}
                                        </div>
                                        <p className="mt-1.5 text-sm font-bold text-slate-950">Renew with Extra Money</p>
                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                            Deduct {fmt(interestAccrued)} interest · Reset date to Today
                                        </p>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleModeSwitch('DIRECT_TOPUP')}
                                        className={`rounded-xl border-2 p-3 text-left transition ${
                                            mode === 'DIRECT_TOPUP'
                                                ? 'border-amber-500 bg-amber-50/50'
                                                : 'border-slate-200 bg-white hover:border-slate-300'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                Keep Original Date
                                            </span>
                                            {mode === 'DIRECT_TOPUP' && <CheckCircle2 className="h-4 w-4 text-amber-600" />}
                                        </div>
                                        <p className="mt-1.5 text-sm font-bold text-slate-950">Direct Extra Money</p>
                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                            No deduction · Original pledge date stays
                                        </p>
                                    </button>
                                </div>

                                {/* Calculator */}
                                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                                    {mode === 'RENEW_INTEREST_ONLY' ? (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div className="rounded-lg border border-emerald-200 bg-white p-3">
                                                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                    Interest to Collect
                                                </span>
                                                <span className="mt-1 block font-mono text-lg font-bold text-emerald-700">
                                                    {fmt(interestAccrued)}
                                                </span>
                                                <span className="mt-0.5 block text-[11px] text-slate-500">
                                                    Clears accrued interest & resets start date to Today
                                                </span>
                                            </div>
                                            <div className="rounded-lg border border-slate-200 bg-white p-3">
                                                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                    Principal (Unchanged)
                                                </span>
                                                <span className="mt-1 block font-mono text-lg font-bold text-slate-900">
                                                    {fmt(currentPrincipal)}
                                                </span>
                                                <span className="mt-0.5 block text-[11px] text-slate-500">
                                                    New 12-month tenure starts from Today
                                                </span>
                                            </div>
                                        </div>
                                    ) : mode === 'RENEW_PARTIAL_PRINCIPAL' ? (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <div className="mb-1 flex items-center justify-between">
                                                    <label className="text-xs font-semibold text-slate-700">
                                                        Principal Paid Now (₹)
                                                    </label>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPrincipalPaid(Math.round(currentPrincipal / 2))}
                                                        className="text-[11px] font-semibold text-sky-700 hover:underline"
                                                    >
                                                        Half ({fmt(Math.round(currentPrincipal / 2))})
                                                    </button>
                                                </div>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">₹</span>
                                                    <input
                                                        type="number"
                                                        min={100}
                                                        max={Math.max(100, currentPrincipal - 1)}
                                                        step={100}
                                                        value={principalPaid || ''}
                                                        onChange={(e) => setPrincipalPaid(Number(e.target.value))}
                                                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-base font-bold text-slate-950 focus:border-sky-500 focus:outline-none"
                                                    />
                                                </div>
                                                <p className="mt-1 text-[11px] text-slate-500">
                                                    New principal: <span className="font-mono font-semibold text-slate-800">{fmt(newPrincipal)}</span>
                                                </p>
                                            </div>

                                            <div className="rounded-lg border border-sky-200 bg-white p-3">
                                                <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                    Full Interest + Part Principal
                                                </span>
                                                <span className="mt-1 block font-mono text-lg font-bold text-sky-700">
                                                    {fmt(totalToCollect)}
                                                </span>
                                                <span className="mt-0.5 block text-[11px] text-slate-500">
                                                    Interest {fmt(interestAccrued)} + Principal {fmt(principalPaid)} · Date resets Today
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                    Extra Money to Add (₹)
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">₹</span>
                                                    <input
                                                        type="number"
                                                        min={100}
                                                        step={100}
                                                        value={topupAmount || ''}
                                                        onChange={(e) => handleTopupChange(Number(e.target.value))}
                                                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-base font-bold text-slate-950 focus:border-amber-500 focus:outline-none"
                                                    />
                                                </div>
                                                <p className="mt-1 text-[11px] text-slate-500">
                                                    New principal: <span className="font-mono font-semibold text-slate-800">{fmt(newPrincipal)}</span>
                                                </p>
                                            </div>

                                            <div>
                                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                                    Cash in Hand (₹)
                                                </label>
                                                <div className="relative">
                                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">₹</span>
                                                    <input
                                                        type="number"
                                                        min={100}
                                                        step={100}
                                                        value={netInHand || ''}
                                                        onChange={(e) => handleNetInHandChange(Number(e.target.value))}
                                                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-base font-bold text-emerald-700 focus:border-emerald-500 focus:outline-none"
                                                    />
                                                </div>
                                                <p className="mt-1 text-[11px] text-slate-500">
                                                    {mode === 'RENEW_WITH_INTEREST_DEDUCTED'
                                                        ? `After ${fmt(interestAccrued)} interest deduction`
                                                        : 'Full amount handed over'}
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {isLtvExceeded && (
                                        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                                            <span>
                                                New principal ({fmt(newPrincipal)}) exceeds 75% limit ({fmt(maxLtvAmount)}).
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {/* Payment Mode & Notes */}
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <label className="mb-1 block text-xs font-semibold text-slate-600">Payment Mode</label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {DISBURSE_MODES.map((m) => {
                                                const Icon = m.icon;
                                                const active = paymentMode === m.value;
                                                return (
                                                    <button
                                                        key={m.value}
                                                        type="button"
                                                        onClick={() => setPaymentMode(m.value)}
                                                        className={`flex h-9 items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition ${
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
                                        </div>
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-xs font-semibold text-slate-600">Notes (Optional)</label>
                                        <input
                                            type="text"
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                            placeholder="Reason or remark…"
                                            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Right Column: Photo, Signature & Confirm */}
                            <div className="flex flex-col justify-between space-y-3 lg:col-span-5">
                                <div className="space-y-3">
                                    {/* Photo */}
                                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
                                        <div className="flex items-center gap-3">
                                            {customerPhoto ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={customerPhoto}
                                                    alt="Customer"
                                                    className="h-12 w-12 rounded-lg border border-slate-200 object-cover"
                                                />
                                            ) : (
                                                <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-slate-400">
                                                    <Camera className="h-4 w-4" />
                                                </div>
                                            )}
                                            <div>
                                                <p className="text-xs font-semibold text-slate-900">
                                                    Customer Photo <span className="text-rose-600">*</span>
                                                </p>
                                                <p className="text-[11px] text-slate-500">
                                                    {customerPhoto ? 'Fresh photo captured' : 'Required for every extra money'}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsPhotoModalOpen(true)}
                                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            {customerPhoto ? 'Retake' : 'Capture'}
                                        </button>
                                    </div>

                                    {/* Signature */}
                                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                                        <SignaturePad
                                            value={customerSignature}
                                            onChange={setCustomerSignature}
                                            label="Customer Signature *"
                                            height={88}
                                        />
                                    </div>

                                    {isPaymentRenewal && (
                                        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                                            <div>
                                                <span className="block text-xs font-semibold text-slate-900">
                                                    Biometric Verified
                                                </span>
                                                <span className="block text-[11px] text-slate-500">
                                                    Prints BIOMETRIC VERIFIED on the Renewal Gold Release Bill
                                                </span>
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={biometricVerified}
                                                onChange={(e) => setBiometricVerified(e.target.checked)}
                                                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                                            />
                                        </label>
                                    )}
                                </div>

                                {(!customerPhoto || !customerSignature) && (
                                    <p className="text-[11px] font-medium text-amber-800">
                                        Capture a fresh customer photo and signature before disbursing.
                                    </p>
                                )}

                                {errorMsg && (
                                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                                        {errorMsg}
                                    </div>
                                )}

                                {/* Action Summary */}
                                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-medium text-slate-600">
                                            {isPaymentRenewal ? 'Total to Collect' : 'Net Cash to Disburse'}
                                        </span>
                                        <span className="font-mono text-lg font-bold text-emerald-700">
                                            {isPaymentRenewal ? fmt(totalToCollect) : fmt(netInHand)}
                                        </span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="flex-1 rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            disabled={
                                                mutation.isPending ||
                                                (mode === 'RENEW_PARTIAL_PRINCIPAL' &&
                                                    (principalPaid <= 0 || principalPaid >= currentPrincipal)) ||
                                                (!isPaymentRenewal && topupAmount <= 0)
                                            }
                                            onClick={() => {
                                                if (!customerPhoto && !customerSignature) {
                                                    setErrorMsg('Please capture a fresh Customer Photo and Customer Signature first.');
                                                    return;
                                                }
                                                if (!customerPhoto) {
                                                    setErrorMsg('Please capture a fresh Customer Photo first.');
                                                    return;
                                                }
                                                if (!customerSignature) {
                                                    setErrorMsg('Please capture Customer Signature first.');
                                                    return;
                                                }
                                                setErrorMsg(null);
                                                mutation.mutate();
                                            }}
                                            className="inline-flex flex-[2] items-center justify-center gap-1.5 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                                        >
                                            {mutation.isPending ? (
                                                <>
                                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                                    Processing…
                                                </>
                                            ) : (
                                                <>
                                                    <Coins className="h-3.5 w-3.5" />
                                                    {isPaymentRenewal
                                                        ? `Renew & Collect ${fmt(totalToCollect)}`
                                                        : `Disburse ${fmt(netInHand)}`}
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <PhotoCaptureModal
                isOpen={isPhotoModalOpen}
                onClose={() => setIsPhotoModalOpen(false)}
                onConfirm={(base64) => {
                    setCustomerPhoto(base64);
                    setIsPhotoModalOpen(false);
                }}
                title="Customer Live Photo Verification"
                captureTarget="customer"
            />
        </div>
    );
}

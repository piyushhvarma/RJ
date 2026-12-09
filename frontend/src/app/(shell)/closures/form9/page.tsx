'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getCustomers } from '@/lib/api/customers';
import { getLoans, getClosureChecklist, settleAndReleaseForm9 } from '@/lib/api/loans';
import { getSettlementQuote } from '@/lib/api/interest';
import { retrievePacket } from '@/lib/api/packets';
import type { Customer, Loan } from '@/lib/api/types';
import {
    Search,
    Printer,
    Save,
    RotateCcw,
    X,
    CheckCircle2,
    Calendar,
    Coins,
    Gem,
    ArrowLeft,
    Clock,
    FileText,
    Percent,
    User,
    Check,
    Layers,
    Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { format, differenceInDays } from 'date-fns';

function fmtINR(n?: number | null) {
    if (n == null) return '0.00';
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function calculateTenureText(fromStr?: string, toStr?: string) {
    if (!fromStr || !toStr) return '0 Months 0 Days';
    const from = new Date(fromStr);
    const to = new Date(toStr);
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || to < from) return '0 Months 0 Days';

    let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
    let tempFrom = new Date(from);
    tempFrom.setMonth(tempFrom.getMonth() + months);

    if (tempFrom > to) {
        months--;
        tempFrom = new Date(from);
        tempFrom.setMonth(tempFrom.getMonth() + months);
    }

    const days = Math.floor((to.getTime() - tempFrom.getTime()) / (1000 * 60 * 60 * 24));
    return `${months} Months ${days} Days`;
}

export default function Form9PledgeReturnPage() {
    const qc = useQueryClient();
    const printRef = useRef<HTMLDivElement>(null);

    // Filter & Search states
    const [searchRefNo, setSearchRefNo] = useState('');
    const [customerSearch, setCustomerSearch] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

    // Form inputs matching Photo 1
    const [paymentMode, setPaymentMode] = useState<'CASH' | 'BANK_TRANSFER' | 'UPI'>('CASH');
    const [voucherNo, setVoucherNo] = useState(`2627_${Math.floor(1000 + Math.random() * 9000)}`);
    const [receiptNo, setReceiptNo] = useState(`REC-${Date.now().toString().slice(-5)}`);
    const [returnDate, setReturnDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [interestRatePm, setInterestRatePm] = useState<number>(2.0);
    const [customInterest, setCustomInterest] = useState<number | ''>('');
    const [notes, setNotes] = useState('');
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
    const [settledResult, setSettledResult] = useState<any>(null);

    // 1. Fetch all customers sorted alphabetically for the right-hand list
    const { data: customerData, isLoading: isLoadingCustomers } = useQuery({
        queryKey: ['form9-customers', customerSearch],
        queryFn: () => getCustomers({ q: customerSearch || undefined, limit: 100, sortBy: 'fullName', sortOrder: 'asc' }),
    });

    const customers: Customer[] = customerData?.items ?? [];

    // 2. Fetch active loans (for customer or all if ref searched)
    const { data: loanData, isLoading: isLoadingLoans } = useQuery({
        queryKey: ['form9-loans', selectedCustomerId, searchRefNo],
        queryFn: () =>
            getLoans({
                status: 'ACTIVE',
                customerId: selectedCustomerId || undefined,
                q: searchRefNo || undefined,
                limit: 50,
            }),
    });

    const activeLoans: any[] = loanData?.items ?? [];

    // Auto-select loan if only 1 matches or first loan
    useEffect(() => {
        if (activeLoans.length > 0 && !selectedLoanId) {
            setSelectedLoanId(activeLoans[0].id);
        } else if (activeLoans.length === 0) {
            setSelectedLoanId(null);
        }
    }, [activeLoans, selectedLoanId]);

    const selectedLoan = activeLoans.find((l) => l.id === selectedLoanId);

    // Start from the loan's own rate (stored per year). The owner can still change it.
    useEffect(() => {
        if (selectedLoan?.interestRate) setInterestRatePm(Math.round((selectedLoan.interestRate / 12) * 100) / 100);
    }, [selectedLoan?.id, selectedLoan?.interestRate]);
    const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || selectedLoan?.customer;

    // Derived dates & durations
    const sanctionedDateStr = selectedLoan?.sanctionedDate
        ? format(new Date(selectedLoan.sanctionedDate), 'yyyy-MM-dd')
        : selectedLoan?.createdAt
        ? format(new Date(selectedLoan.createdAt), 'yyyy-MM-dd')
        : returnDate;

    const tenureText = useMemo(() => {
        return calculateTenureText(sanctionedDateStr, returnDate);
    }, [sanctionedDateStr, returnDate]);

    // Financial calculations
    const checklist = useQuery({
        queryKey: ['closure-checklist', selectedLoanId],
        queryFn: () => getClosureChecklist(selectedLoanId!),
        enabled: Boolean(selectedLoanId),
    });
    const principalAmount = checklist.data?.outstandingPrincipal ?? 0;
    // The app's own figure for this date: counts each principal change and subtracts interest already paid.
    const quote = useQuery({
        queryKey: ['form9-quote', selectedLoanId, returnDate],
        queryFn: () => getSettlementQuote(selectedLoanId!, returnDate),
        enabled: Boolean(selectedLoanId),
    });
    const retrieve = useMutation({
        mutationFn: () => retrievePacket(selectedLoan!.packet!.id, 'Form 9 release'),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['closure-checklist', selectedLoanId] }),
    });
    const [verifiedLoan, setVerifiedLoan] = useState<string | null>(null);
    const [override, setOverride] = useState({ loanId: '', reason: '' });
    const reason = override.loanId === selectedLoanId ? override.reason.trim() : '';


    // Auto-calculate interest based on months/days
    const calculatedInterest = useMemo(() => {
        if (!principalAmount) return 0;
        if (customInterest !== '') return Number(customInterest);

        // Start from the app's figure; a changed % p.m. scales it.
        const loanRatePm = selectedLoan?.interestRate ? Math.round((selectedLoan.interestRate / 12) * 100) / 100 : 0;
        if (quote.data && loanRatePm > 0) {
            return Math.round(quote.data.interestDue * (interestRatePm / loanRatePm));
        }

        const from = new Date(sanctionedDateStr);
        const to = new Date(returnDate);
        const days = Math.max(1, differenceInDays(to, from));
        const months = days / 30;
        const interest = (principalAmount * (interestRatePm / 100)) * months;
        return Math.round(interest);
    }, [principalAmount, customInterest, sanctionedDateStr, returnDate, interestRatePm, quote.data, selectedLoan?.interestRate]);

    const totalAmount = principalAmount + calculatedInterest;

    // Collateral Ornaments aggregated
    const items: any[] = selectedLoan?.jewelleryItems || [];
    const totalQty = items.length || 1;
    // The loan list carries no ornaments, so take the weights from the closure checklist.
    const totalGrossWt = checklist.data?.totalGrossWeight ?? items.reduce((s: number, i: any) => s + (i.grossWeight || 0), 0);
    const totalNetWt = checklist.data?.totalNetWeight ?? items.reduce((s: number, i: any) => s + (i.netWeight || 0), 0);
    const totalValuation = items.reduce((s: number, i: any) => s + (i.valuation || 0), 0);
    const itemsDescription = items.map((i: any) => i.description || i.category).join(', ') || 'Gold Ornaments';
    const avgFineness = items.length > 0 ? (items[0].fineness || 80.0) : 80.0;
    const totalFineWt = Math.round((totalNetWt * (avgFineness / 100)) * 1000) / 1000;

    // Settle mutation
    const settleMutation = useMutation({
        mutationFn: settleAndReleaseForm9,
        onSuccess: (data) => {
            setSettledResult(data);
            setVerifiedLoan(null);
            setOverride({ loanId: '', reason: '' });
            qc.invalidateQueries({ queryKey: ['form9-loans'] });
            qc.invalidateQueries({ queryKey: ['customers'] });
            qc.invalidateQueries({ queryKey: ['loans'] });
            qc.invalidateQueries({ queryKey: ['closures-queue'] });
            setIsPrintModalOpen(true);
        },
    });

    const handleSaveAndRelease = () => {
        if (!selectedLoanId) {
            alert('Please select a pledge loan to return/release!');
            return;
        }

        settleMutation.mutate({
            loanId: selectedLoanId,
            verifiedJewelleryCount: verifiedLoan === selectedLoanId,
            biometricOverrideReason: reason || undefined,
            principalRefund: principalAmount,
            interestRefund: calculatedInterest,
            paymentMode: paymentMode,
            receiptNo: receiptNo,
            notes: notes || `Form 9 return receipt processed: ${tenureText}`,
            returnDate: returnDate,
        });
    };

    return (
        <div className="min-h-screen bg-slate-100/90 text-gray-900 pb-16 font-sans">
            {/* Top Legacy Banner */}
            <header className="bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 text-white shadow-md border-b border-blue-900 px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link
                        href="/dashboard"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                        title="Back to Dashboard"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </Link>
                    <div>
                        <h1 className="text-sm font-bold tracking-wider flex items-center gap-2">
                            <FileText className="w-4 h-4 text-amber-300" />
                            PLEDGE RETURN RECEIPT FORM NO. 9 (RULE 16)
                        </h1>
                        <p className="text-[11px] text-blue-200">
                            Maharashtra Money Lenders Act • Full Principal & Interest Settlement with Gold Release
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="bg-blue-950/80 px-2.5 py-1 rounded border border-blue-400/30 text-amber-300 font-bold">
                        Voucher: {voucherNo}
                    </span>
                    <span className="bg-blue-950/80 px-2.5 py-1 rounded border border-blue-400/30 text-emerald-300">
                        Date: {format(new Date(returnDate), 'dd/MM/yy')}
                    </span>
                </div>
            </header>

            {/* Main 2-Column Split Workspace */}
            <main className="max-w-[1520px] mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* ──── LEFT PANEL (8.5 COLS): FORM 9 INPUTS & ORNAMENT RELEASE ──── */}
                <div className="lg:col-span-8 space-y-4">
                    {/* TOP SEARCH & ACCOUNT SUMMARY BAR */}
                    <div className="bg-white rounded-xl border border-gray-300 p-3.5 shadow-sm space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                            {/* Search By Dealer / Ref */}
                            <div className="sm:col-span-6 flex flex-col gap-1.5">
                                <div className="flex items-center gap-2">
                                    <label className="w-36 text-gray-700 font-semibold shrink-0">
                                        Search By Ref No:
                                    </label>
                                    <div className="relative flex-1">
                                        <input
                                            type="text"
                                            value={searchRefNo}
                                            onChange={(e) => setSearchRefNo(e.target.value)}
                                            placeholder="e.g. 2627_1572 or GL-..."
                                            className="w-full px-2.5 py-1.5 rounded border border-gray-300 bg-gray-50 focus:bg-white focus:border-blue-600 focus:outline-none font-mono text-xs"
                                        />
                                        {searchRefNo && (
                                            <button
                                                onClick={() => setSearchRefNo('')}
                                                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <label className="w-36 text-gray-700 font-semibold shrink-0">Cash / Bank:</label>
                                    <select
                                        value={paymentMode}
                                        onChange={(e) => setPaymentMode(e.target.value as any)}
                                        className="w-full px-2 py-1.5 rounded border border-gray-300 bg-white focus:border-blue-600 focus:outline-none font-bold text-xs"
                                    >
                                        <option value="CASH">Cash</option>
                                        <option value="BANK_TRANSFER">Bank Transfer (IMPS/NEFT)</option>
                                        <option value="UPI">UPI / QR Code</option>
                                    </select>
                                </div>
                            </div>

                            {/* Summary Financial Box */}
                            <div className="sm:col-span-6 bg-blue-50/80 rounded-lg p-2.5 border border-blue-200 flex flex-col justify-between">
                                <div className="text-[11px] font-semibold text-blue-900 border-b border-blue-200 pb-1 flex justify-between">
                                    <span>PLEDGE DESCRIPTION:</span>
                                    <span className="font-bold text-blue-950 truncate max-w-[200px]">
                                        {itemsDescription}
                                    </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 text-center mt-2">
                                    <div>
                                        <span className="text-[10px] text-gray-500 uppercase block">Loan Amount</span>
                                        <span className="font-mono font-bold text-gray-900 text-sm">
                                            ₹{fmtINR(principalAmount)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-[10px] text-gray-500 uppercase block">Received Int</span>
                                        <span className="font-mono font-bold text-emerald-700 text-sm">
                                            ₹{fmtINR(calculatedInterest)}
                                        </span>
                                    </div>
                                    <div className="bg-blue-600 text-white rounded p-1">
                                        <span className="text-[10px] text-blue-100 uppercase block font-semibold">
                                            Total Amount
                                        </span>
                                        <span className="font-mono font-extrabold text-sm text-yellow-300">
                                            ₹{fmtINR(totalAmount)}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Customer & Voucher Info Row */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-gray-200 text-xs">
                            <div className="sm:col-span-2">
                                <label className="text-gray-500 text-[11px] block font-semibold">Voucher No</label>
                                <input
                                    type="text"
                                    value={voucherNo}
                                    onChange={(e) => setVoucherNo(e.target.value)}
                                    className="w-full px-2 py-1 rounded border border-gray-300 font-mono font-bold bg-gray-50"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-gray-500 text-[11px] block font-semibold">Receipt No</label>
                                <input
                                    type="text"
                                    value={receiptNo}
                                    onChange={(e) => setReceiptNo(e.target.value)}
                                    className="w-full px-2 py-1 rounded border border-gray-300 font-mono font-bold"
                                />
                            </div>
                            <div className="sm:col-span-4">
                                <label className="text-gray-500 text-[11px] block font-semibold">Borrower Name</label>
                                <input
                                    type="text"
                                    readOnly
                                    value={selectedCustomer ? `${selectedCustomer.fullName} (${selectedCustomer.customerCode})` : '— Select borrower from right column —'}
                                    className="w-full px-2 py-1 rounded border border-blue-300 bg-amber-50/50 font-bold text-gray-900"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-gray-500 text-[11px] block font-semibold">Settlement Date</label>
                                <input
                                    type="date"
                                    value={returnDate}
                                    onChange={(e) => setReturnDate(e.target.value)}
                                    className="w-full px-2 py-1 rounded border border-gray-300 font-mono"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-gray-500 text-[11px] block font-semibold">Int Rate % p.m.</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={interestRatePm}
                                    onChange={(e) => setInterestRatePm(parseFloat(e.target.value) || 0)}
                                    className="w-full px-2 py-1 rounded border border-gray-300 font-mono font-bold"
                                />
                            </div>
                        </div>
                    </div>

                    {/* PLEDGES OF SELECTED CUSTOMER TABLE */}
                    <div className="bg-white rounded-xl border border-gray-300 shadow-sm overflow-hidden">
                        <div className="bg-slate-100 px-3 py-2 border-b border-gray-300 flex items-center justify-between text-xs font-bold text-gray-800">
                            <span className="flex items-center gap-1.5">
                                <Coins className="w-4 h-4 text-amber-600" />
                                {selectedCustomerId ? `Active Pledges of ${selectedCustomer?.fullName ?? 'Customer'}` : 'Active Pledges'}
                            </span>
                            <span className="text-[11px] font-normal text-gray-500">
                                Click row to select for Form 9 return
                            </span>
                        </div>
                        <div className="max-h-48 overflow-y-auto">
                            <table className="w-full text-left text-xs divide-y divide-gray-200">
                                <thead className="bg-gray-50 text-[11px] font-semibold text-gray-600 uppercase tracking-wider sticky top-0">
                                    <tr>
                                        <th className="px-3 py-2">Select</th>
                                        <th className="px-3 py-2 font-mono">PNo / Loan Code</th>
                                        <th className="px-3 py-2 font-mono">Ref P No</th>
                                        <th className="px-3 py-2">Pledgers Name</th>
                                        <th className="px-3 py-2">Dt</th>
                                        <th className="px-3 py-2 text-right">Loan Amt</th>
                                        <th className="px-3 py-2">Pledge Type / Ornaments</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 bg-white">
                                    {isLoadingLoans ? (
                                        <tr>
                                            <td colSpan={7} className="px-3 py-6 text-center text-gray-400">
                                                Loading active pledges...
                                            </td>
                                        </tr>
                                    ) : activeLoans.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-3 py-6 text-center text-gray-400">
                                                No active pledges found for this customer.
                                            </td>
                                        </tr>
                                    ) : (
                                        activeLoans.map((loan) => {
                                            const isSelected = loan.id === selectedLoanId;
                                            const lItems = (loan.jewelleryItems || []).map((i: any) => i.description || i.category).join(', ');
                                            const dt = loan.sanctionedDate
                                                ? format(new Date(loan.sanctionedDate), 'dd/MM/yy')
                                                : format(new Date(loan.createdAt), 'dd/MM/yy');

                                            return (
                                                <tr
                                                    key={loan.id}
                                                    onClick={() => setSelectedLoanId(loan.id)}
                                                    className={`cursor-pointer transition-colors ${
                                                        isSelected
                                                            ? 'bg-blue-600 text-white font-medium hover:bg-blue-700'
                                                            : 'hover:bg-blue-50 text-gray-800'
                                                    }`}
                                                >
                                                    <td className="px-3 py-2">
                                                        <input
                                                            type="radio"
                                                            checked={isSelected}
                                                            onChange={() => setSelectedLoanId(loan.id)}
                                                            className="cursor-pointer"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 font-mono font-bold">
                                                        {loan.loanCode}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono">
                                                        {loan.legacyPledgeNo || '—'}
                                                    </td>
                                                    <td className="px-3 py-2 font-semibold">
                                                        {loan.customer?.fullName}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono">{dt}</td>
                                                    <td className={`px-3 py-2 text-right font-mono font-bold ${isSelected ? 'text-yellow-300' : 'text-gray-900'}`}>
                                                        ₹{fmtINR(loan.principalAmount)}
                                                    </td>
                                                    <td className="px-3 py-2 truncate max-w-[200px]">
                                                        {lItems || 'Gold Ornaments'}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* BOTTOM DURATION CALCULATION & ORNAMENT RELEASE SPECIFICATIONS */}
                    <div className="bg-white rounded-xl border border-gray-300 p-4 shadow-sm space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
                            <div className="sm:col-span-3">
                                <label className="text-gray-600 text-[11px] block font-semibold">From Date</label>
                                <input
                                    type="date"
                                    readOnly
                                    value={sanctionedDateStr}
                                    className="w-full px-2 py-1.5 rounded border border-gray-300 bg-gray-50 font-mono text-xs font-bold"
                                />
                            </div>
                            <div className="sm:col-span-3">
                                <label className="text-gray-600 text-[11px] block font-semibold">To Date</label>
                                <input
                                    type="date"
                                    value={returnDate}
                                    onChange={(e) => setReturnDate(e.target.value)}
                                    className="w-full px-2 py-1.5 rounded border border-gray-300 font-mono text-xs font-bold"
                                />
                            </div>
                            <div className="sm:col-span-6 bg-amber-50 rounded-lg p-2 border border-amber-300 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-700" />
                                    <span className="text-[11px] font-bold text-amber-900 uppercase">
                                        Calculated Duration:
                                    </span>
                                </div>
                                <span className="font-mono font-extrabold text-sm text-amber-950">
                                    {tenureText}
                                </span>
                            </div>
                        </div>

                        {/* Financial Inputs & Adjustments */}
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs pt-3 border-t border-gray-200">
                            <div>
                                <label className="text-gray-600 text-[11px] block font-semibold">
                                    Refunding Rs (Principal)
                                </label>
                                <input
                                    type="text"
                                    readOnly
                                    value={`₹${fmtINR(principalAmount)}`}
                                    className="w-full px-2 py-1.5 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-gray-900"
                                />
                            </div>
                            <div>
                                <label className="text-gray-600 text-[11px] block font-semibold">
                                    Interest Rs (Auto / Custom)
                                </label>
                                <input
                                    type="number"
                                    value={customInterest !== '' ? customInterest : calculatedInterest}
                                    onChange={(e) => setCustomInterest(e.target.value === '' ? '' : parseFloat(e.target.value))}
                                    className="w-full px-2 py-1.5 rounded border border-gray-300 font-mono font-bold text-emerald-800"
                                />
                            </div>
                            <div>
                                <label className="text-gray-600 text-[11px] block font-semibold">Total Amount</label>
                                <input
                                    type="text"
                                    readOnly
                                    value={`₹${fmtINR(totalAmount)}`}
                                    className="w-full px-2 py-1.5 rounded border border-blue-400 bg-blue-50/70 font-mono font-extrabold text-blue-900"
                                />
                            </div>
                            <div>
                                <label className="text-gray-600 text-[11px] block font-semibold">Remarks / Notes</label>
                                <input
                                    type="text"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="e.g. Counter settled in full"
                                    className="w-full px-2 py-1.5 rounded border border-gray-300 text-xs"
                                />
                            </div>
                        </div>

                        {/* Refunding Items Description Table (Photo 1 exact layout) */}
                        <div className="pt-2 border-t border-gray-200">
                            <label className="text-gray-700 text-xs font-bold block mb-1.5">
                                Refunding Items Description:
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs">
                                <div className="sm:col-span-2">
                                    <span className="text-[10px] text-gray-500 uppercase block">Description</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={itemsDescription}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-semibold"
                                    />
                                </div>
                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block">Quantity</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={totalQty}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-center"
                                    />
                                </div>
                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block">Gross Wt</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={`${totalGrossWt.toFixed(3)}g`}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-center"
                                    />
                                </div>
                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block">Est Wt / Net</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={`${totalNetWt.toFixed(3)}g`}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-center text-amber-900"
                                    />
                                </div>
                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block">Fine %</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={`${avgFineness.toFixed(2)}%`}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-center"
                                    />
                                </div>
                                <div>
                                    <span className="text-[10px] text-gray-500 uppercase block">Fine Wt</span>
                                    <input
                                        type="text"
                                        readOnly
                                        value={`${totalFineWt.toFixed(3)}g`}
                                        className="w-full px-2 py-1 rounded border border-gray-300 bg-gray-50 font-mono font-bold text-center text-emerald-800"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {selectedLoan && <div className="space-y-3 rounded-xl border bg-white p-4 text-sm">
                        {selectedLoan.packet && !checklist.data?.packetRetrieved &&
                            <button type="button" className="block underline" disabled={retrieve.isPending} onClick={() => retrieve.mutate()}>
                                {retrieve.isPending ? 'Retrieving packet…' : 'Retrieve the packet before release'}
                            </button>}
                        {retrieve.error && <p role="alert">{retrieve.error.message}</p>}
                        <label className="block"><input type="checkbox" checked={verifiedLoan === selectedLoanId}
                            onChange={event => setVerifiedLoan(event.target.checked ? selectedLoanId : null)} /> I checked the jewellery count and weights against the appraisal.</label>
                        {!checklist.data?.biometricVerified && <label className="block">How did you verify the borrower’s identity?
                            <input className="mt-1 w-full rounded border p-2" value={override.loanId === selectedLoanId ? override.reason : ''}
                                onChange={event => setOverride({loanId: selectedLoan.id, reason: event.target.value})} />
                        </label>}
                        {(checklist.error || settleMutation.error) && <p role="alert">{(checklist.error || settleMutation.error)?.message}</p>}
                    </div>}
                    {/* ACTION BUTTON BAR */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-gray-300 shadow-sm">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={handleSaveAndRelease}
                                disabled={settleMutation.isPending || !checklist.data?.packetRetrieved || verifiedLoan !== selectedLoanId || (!checklist.data.biometricVerified && !reason)}
                                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs shadow-sm transition disabled:opacity-50"
                            >
                                <Save className="w-4 h-4" />
                                {settleMutation.isPending ? 'Processing Release...' : 'Save & Release Gold'}
                            </button>

                            <button
                                type="button"
                                onClick={() => { setSettledResult(null); setIsPrintModalOpen(true); }}
                                disabled={!selectedLoanId}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs shadow-xs transition"
                            >
                                <Printer className="w-4 h-4 text-gray-600" />
                                Print Form 9
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setCustomInterest('');
                                    setNotes('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-600 font-semibold text-xs transition"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Clear
                            </button>
                        </div>

                        <Link
                            href="/dashboard"
                            className="inline-flex items-center gap-1 px-4 py-2.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 font-bold text-xs transition"
                        >
                            Exit
                        </Link>
                    </div>
                </div>

                {/* ──── RIGHT PANEL (3.5 COLS): PERSISTENT CUSTOMER COLUMN ──── */}
                <div className="lg:col-span-4 bg-white rounded-xl border border-gray-300 shadow-sm flex flex-col h-[780px]">
                    {/* Header with Search */}
                    <div className="p-3 border-b border-gray-200 bg-slate-50 space-y-2 shrink-0">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-gray-800 uppercase flex items-center gap-1.5">
                                <User className="w-4 h-4 text-blue-700" />
                                Customer Directory (A-Z)
                            </span>
                            <span className="text-[11px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold">
                                {customers.length} Accounts
                            </span>
                        </div>
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={customerSearch}
                                onChange={(e) => setCustomerSearch(e.target.value)}
                                placeholder="Search by name / mobile / ref..."
                                className="w-full pl-8 pr-7 py-1.5 rounded border border-gray-300 text-xs focus:outline-none focus:border-blue-600 bg-white"
                            />
                            {customerSearch && (
                                <button
                                    onClick={() => setCustomerSearch('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Scrollable Customer List */}
                    <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
                        {isLoadingCustomers ? (
                            <div className="p-6 text-center text-xs text-gray-400">Loading customer master list...</div>
                        ) : customers.length === 0 ? (
                            <div className="p-6 text-center text-xs text-gray-400">No customers found.</div>
                        ) : (
                            customers.map((c) => {
                                const isSelected = c.id === selectedCustomerId;
                                const isNil = c.isNil ?? (c.activeLoansCount === 0);

                                return (
                                    <div
                                        key={c.id}
                                        onClick={() => {
                                            setSelectedCustomerId(c.id);
                                            setSelectedLoanId(null); // auto-pick customer's active loan
                                        }}
                                        className={`px-3 py-2 cursor-pointer transition-colors text-xs flex items-center justify-between ${
                                            isSelected
                                                ? 'bg-blue-600 text-white font-bold'
                                                : 'hover:bg-blue-50 text-gray-800'
                                        }`}
                                    >
                                        <div className="truncate pr-2">
                                            <p className="truncate text-xs font-semibold">{c.fullName}</p>
                                            <p className={`text-[10px] mt-0.5 truncate ${isSelected ? 'text-blue-100' : 'text-gray-500'}`}>
                                                {c.mobile || 'No mobile'} • {c.customerCode}
                                            </p>
                                        </div>

                                        <div className="shrink-0 text-right">
                                            {isNil ? (
                                                <span
                                                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                        isSelected
                                                            ? 'bg-emerald-500 text-white'
                                                            : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                    }`}
                                                >
                                                    NIL
                                                </span>
                                            ) : (
                                                <span
                                                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                        isSelected
                                                            ? 'bg-yellow-300 text-blue-950 font-mono'
                                                            : 'bg-amber-100 text-amber-900 border border-amber-200 font-mono'
                                                    }`}
                                                >
                                                    ₹{fmtINR(c.activeBalance)}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </main>

            {/* ──── PRINT / PREVIEW MODAL (FORM NO 9 OFFICIAL RECEIPT) ──── */}
            {isPrintModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-gray-300 overflow-hidden">
                        <div className="bg-slate-100 px-4 py-3 border-b border-gray-300 flex items-center justify-between">
                            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                                <Printer className="w-4 h-4 text-blue-600" />
                                Official Print Preview: Form No. 9 (Rule 16)
                            </h3>
                            <button
                                onClick={() => setIsPrintModalOpen(false)}
                                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Receipt printable container */}
                        <div ref={printRef} className="p-6 space-y-4 text-xs font-mono text-gray-900">
                            <div className="text-center border-b pb-3 space-y-1">
                                <h2 className="text-base font-bold uppercase tracking-wider font-sans">
                                    Radhika Jewellers
                                </h2>
                                <p className="text-[11px] text-gray-600">Saraf Bazar, Main Road • Phone: 9876543210</p>
                                <p className="text-[11px] font-bold uppercase text-blue-800">
                                    PLEDGE RETURN RECEIPT FORM NO 9 (RULE 16)
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs">
                                <div>
                                    <span className="text-gray-500">Receipt No:</span>{' '}
                                    <strong>{settledResult?.receiptNumber || receiptNo}</strong>
                                </div>
                                <div className="text-right">
                                    <span className="text-gray-500">Date:</span>{' '}
                                    <strong>{format(new Date(returnDate), 'dd/MM/yyyy')}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-500">Borrower:</span>{' '}
                                    <strong>{settledResult?.customerName || selectedCustomer?.fullName}</strong>
                                </div>
                                <div className="text-right">
                                    <span className="text-gray-500">Ref P No:</span>{' '}
                                    <strong>{settledResult?.legacyPledgeNo || settledResult?.loanCode || selectedLoan?.legacyPledgeNo || selectedLoan?.loanCode}</strong>
                                </div>
                            </div>

                            <div className="border border-gray-300 rounded p-3 space-y-1.5 bg-gray-50">
                                <div className="flex justify-between">
                                    <span>Pledged Date:</span>
                                    <span>{format(new Date(sanctionedDateStr), 'dd/MM/yyyy')}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span>Tenure Elapsed:</span>
                                    <span>{tenureText}</span>
                                </div>
                                <div className="flex justify-between font-bold">
                                    <span>Principal Loan Amount:</span>
                                    <span>₹{fmtINR(settledResult?.principalRefund ?? principalAmount)}</span>
                                </div>
                                <div className="flex justify-between font-bold text-emerald-800">
                                    <span>Interest Paid:</span>
                                    <span>₹{fmtINR(settledResult?.interestRefund ?? calculatedInterest)}</span>
                                </div>
                                <div className="flex justify-between font-extrabold text-sm border-t border-gray-300 pt-1 text-blue-900">
                                    <span>Total Settled:</span>
                                    <span>₹{fmtINR(settledResult?.totalAmount ?? totalAmount)}</span>
                                </div>
                            </div>

                            <div className="border border-gray-300 rounded p-3 space-y-1">
                                <p className="font-bold text-[11px] text-gray-700">Released Ornaments:</p>
                                <p className="text-xs">{itemsDescription}</p>
                                <p className="text-[11px] text-gray-600">
                                    Qty: {totalQty} • Gross: {totalGrossWt.toFixed(3)}g • Net: {totalNetWt.toFixed(3)}g • Fine: {totalFineWt.toFixed(3)}g
                                </p>
                            </div>

                            <div className="pt-8 grid grid-cols-2 gap-4 text-center text-[11px]">
                                <div className="border-t border-gray-400 pt-1">Borrower Signature</div>
                                <div className="border-t border-gray-400 pt-1">Radhika Jewellers (Authorised Signatory)</div>
                            </div>
                        </div>

                        <div className="bg-slate-100 p-3 border-t border-gray-300 flex justify-end gap-2">
                            <button
                                onClick={() => window.print()}
                                className="px-4 py-2 bg-blue-700 text-white rounded-lg font-bold text-xs hover:bg-blue-800 transition flex items-center gap-1.5"
                            >
                                <Printer className="w-4 h-4" /> Print Document
                            </button>
                            <button
                                onClick={() => setIsPrintModalOpen(false)}
                                className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg font-semibold text-xs hover:bg-gray-50 transition"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

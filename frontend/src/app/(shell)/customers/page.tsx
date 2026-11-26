'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { getCustomers, getCustomer } from '@/lib/api/customers';
import type { Customer, Loan } from '@/lib/api/types';
import { EditCustomerModal } from '@/components/shared/EditCustomerModal';
import {
    Search,
    Plus,
    User,
    Phone,
    MapPin,
    Edit3,
    Printer,
    Coins,
    RotateCcw,
    CheckCircle2,
    Clock,
    XCircle,
    ArrowUpRight,
    FileText,
    History,
    Sparkles,
    Landmark,
    Filter,
    X,
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';

function fmtINR(n?: number | null) {
    if (n == null) return '0.00';
    return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CustomersPage() {
    const router = useRouter();
    const ledgerPrintRef = useRef<HTMLDivElement>(null);

    // Filter states
    const [searchTerm, setSearchTerm] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE_DUE' | 'NIL'>('ALL');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

    // Debounce search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchTerm);
        }, 200);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    // 1. Fetch Customers sorted A-Z with statusFilter
    const { data: customerData, isLoading: isLoadingList } = useQuery({
        queryKey: ['customers-master', debouncedSearch, statusFilter],
        queryFn: () =>
            getCustomers({
                q: debouncedSearch || undefined,
                limit: 100,
                sortBy: 'fullName',
                sortOrder: 'asc',
                statusFilter: statusFilter,
            }),
        staleTime: 10000,
    });

    const customers: Customer[] = customerData?.items ?? [];
    const totalCount = customerData?.total ?? 0;

    // Auto-select first customer if none selected
    useEffect(() => {
        if (customers.length > 0 && !selectedCustomerId) {
            setSelectedCustomerId(customers[0].id);
        }
    }, [customers, selectedCustomerId]);

    // 2. Fetch full detail & loan history of selected customer
    const { data: selectedCustomer, isLoading: isLoadingCustomer } = useQuery({
        queryKey: ['customer-detail', selectedCustomerId],
        queryFn: () => (selectedCustomerId ? getCustomer(selectedCustomerId) : null),
        enabled: Boolean(selectedCustomerId),
    });

    const loans: Loan[] = selectedCustomer?.loans ?? [];
    const activeLoans = loans.filter((l) => l.status === 'ACTIVE' || l.status === 'OVERDUE');
    const closedLoans = loans.filter((l) => l.status === 'CLOSED');
    const totalActiveBalance = activeLoans.reduce((sum, l) => sum + (l.principalAmount || 0), 0);
    const isCustomerNil = activeLoans.length === 0;

    return (
        <div className="min-h-screen bg-slate-100 text-gray-900 pb-16 font-sans">
            {/* Top Legacy Banner */}
            <header className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white shadow-md border-b border-blue-900 px-5 py-3 flex items-center justify-between">
                <div>
                    <h1 className="text-base font-bold tracking-wide flex items-center gap-2">
                        <FileText className="w-5 h-5 text-amber-400" />
                        (Jsoft) SELECT ACCOUNT / CUSTOMER LEDGER (KHATA DESK)
                    </h1>
                    <p className="text-xs text-blue-200">
                        Alphabetical Borrower Master • Lifetime Transaction Records • NIL Balance (Chukta) Accounts
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <Link
                        href="/customers/new"
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition"
                    >
                        <Plus className="w-4 h-4" /> Add New Customer
                    </Link>
                </div>
            </header>

            {/* Main 2-Column Split Master Ledger Workspace */}
            <main className="max-w-[1540px] mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* ──── LEFT PANEL (8 COLS): SELECT ACCOUNT & FULL HISTORICAL LEDGER ──── */}
                <div className="lg:col-span-8 space-y-4">
                    {/* Select Account Bar (Photo 5 Exact Design) */}
                    <div className="bg-white rounded-xl border border-gray-300 p-4 shadow-sm space-y-3">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                            <label className="text-xs font-bold text-red-600 uppercase shrink-0">
                                Select Account:
                            </label>
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    value={selectedCustomer ? `${selectedCustomer.fullName} — ${selectedCustomer.customerCode}` : 'Select an account from the right column'}
                                    readOnly
                                    className="w-full px-3 py-2 rounded-lg border border-gray-300 font-bold text-sm bg-gray-50 text-gray-900"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsPrintModalOpen(true)}
                                disabled={!selectedCustomer}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs shadow-sm transition disabled:opacity-50"
                            >
                                <Printer className="w-4 h-4" /> Show Ledger
                            </button>

                            <Link
                                href={selectedCustomer ? `/loans/new?customerId=${selectedCustomer.id}` : '/loans/new'}
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm transition"
                            >
                                <RotateCcw className="w-4 h-4" /> Renew / New Pledge
                            </Link>
                        </div>
                    </div>

                    {/* Selected Account Profile & Balance Banner */}
                    {selectedCustomer && (
                        <div className="bg-white rounded-xl border border-gray-300 p-5 shadow-sm space-y-4">
                            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 border border-amber-300 flex items-center justify-center font-bold text-amber-900 text-xl overflow-hidden shadow-xs shrink-0">
                                        {selectedCustomer.photoUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={selectedCustomer.photoUrl}
                                                alt={selectedCustomer.fullName}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            selectedCustomer.fullName.charAt(0)
                                        )}
                                    </div>
                                    <div>
                                        <div className="flex items-center gap-2.5 flex-wrap">
                                            <h2 className="text-lg font-bold text-gray-950">
                                                {selectedCustomer.fullName}
                                            </h2>
                                            <span className="font-mono text-xs font-semibold bg-gray-100 text-gray-700 px-2 py-0.5 rounded border border-gray-200">
                                                {selectedCustomer.customerCode}
                                            </span>
                                        </div>
                                        <p className="text-xs text-gray-600 mt-1">
                                            S/o or W/o: <strong className="text-gray-800">{selectedCustomer.guardianName || '—'}</strong> • Mobile: <strong className="font-mono text-gray-800">{selectedCustomer.mobile || '—'}</strong> • City: <strong className="text-gray-800">{selectedCustomer.city || '—'}</strong>
                                        </p>
                                    </div>
                                </div>

                                {/* Status / Balance Pill */}
                                <div className="text-right">
                                    {isCustomerNil ? (
                                        <div className="inline-flex flex-col items-end">
                                            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5">
                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                                NIL BALANCE (CHUKTA)
                                            </span>
                                            <span className="text-[11px] text-gray-500 mt-0.5">
                                                All previous loans settled • ₹0.00 Outstanding
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="inline-flex flex-col items-end">
                                            <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 font-mono">
                                                ACTIVE DUE: ₹{fmtINR(totalActiveBalance)}
                                            </span>
                                            <span className="text-[11px] text-gray-500 mt-0.5">
                                                {activeLoans.length} Active {activeLoans.length === 1 ? 'Pledge' : 'Pledges'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Summary Stat Tiles */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div className="bg-slate-50 p-3 rounded-lg border border-gray-200">
                                    <span className="text-gray-500 text-[11px] block">Customer Since</span>
                                    <span className="font-bold text-gray-900 font-mono">
                                        {format(new Date(selectedCustomer.createdAt), 'dd/MM/yyyy')}
                                    </span>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg border border-gray-200">
                                    <span className="text-gray-500 text-[11px] block">Total Lifetime Loans</span>
                                    <span className="font-bold text-gray-900 font-mono">
                                        {loans.length} Pledges
                                    </span>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg border border-gray-200">
                                    <span className="text-gray-500 text-[11px] block">Active Outstanding</span>
                                    <span className={`font-mono font-bold ${isCustomerNil ? 'text-emerald-700' : 'text-amber-800'}`}>
                                        {isCustomerNil ? '₹0.00 (NIL)' : `₹${fmtINR(totalActiveBalance)}`}
                                    </span>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg border border-gray-200">
                                    <span className="text-gray-500 text-[11px] block">Settled (Chukta) Pledges</span>
                                    <span className="font-bold text-emerald-700 font-mono">
                                        {closedLoans.length} Loans Closed
                                    </span>
                                </div>
                            </div>

                            {/* LIFETIME TRANSACTION HISTORY / LEDGER TABLE */}
                            <div className="space-y-3 pt-2">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5">
                                        <History className="w-4 h-4 text-blue-700" />
                                        Complete Statement of Account / Pledges
                                    </h3>
                                    <button
                                        onClick={() => setEditingCustomer(selectedCustomer)}
                                        className="text-xs text-blue-700 hover:underline font-semibold flex items-center gap-1"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                                    </button>
                                </div>

                                <div className="rounded-xl border border-gray-300 overflow-hidden shadow-xs">
                                    <table className="w-full text-left text-xs divide-y divide-gray-200">
                                        <thead className="bg-slate-50 text-[11px] font-bold text-gray-600 uppercase tracking-wider">
                                            <tr>
                                                <th className="px-3 py-2.5">Date</th>
                                                <th className="px-3 py-2.5 font-mono">PNo / Ref No</th>
                                                <th className="px-3 py-2.5">Description / Ornaments</th>
                                                <th className="px-3 py-2.5 text-right">Loan Principal</th>
                                                <th className="px-3 py-2.5 text-center">Status</th>
                                                <th className="px-3 py-2.5 text-right">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {loans.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="px-3 py-8 text-center text-gray-400">
                                                        No transaction records found for this customer.
                                                    </td>
                                                </tr>
                                            ) : (
                                                loans.map((loan) => {
                                                    const isClosed = loan.status === 'CLOSED';
                                                    const lDate = loan.sanctionedDate || loan.createdAt;
                                                    const itemsDesc = (loan.jewelleryItems || []).map((i) => i.description || i.category).join(', ');

                                                    return (
                                                        <tr key={loan.id} className="hover:bg-slate-50 transition-colors">
                                                            <td className="px-3 py-2.5 font-mono font-medium text-gray-700">
                                                                {format(new Date(lDate), 'dd/MM/yyyy')}
                                                            </td>
                                                            <td className="px-3 py-2.5 font-mono font-bold text-gray-900">
                                                                {loan.legacyPledgeNo || loan.loanCode}
                                                            </td>
                                                            <td className="px-3 py-2.5 truncate max-w-[240px] text-gray-800">
                                                                {itemsDesc || 'Gold Ornaments'}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right font-mono font-bold text-gray-900">
                                                                ₹{fmtINR(loan.principalAmount)}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-center">
                                                                {isClosed ? (
                                                                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                                        CHUKTA (NIL)
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                                                                        ACTIVE
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-3 py-2.5 text-right">
                                                                <Link
                                                                    href={`/loans/${loan.id}`}
                                                                    className="text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline"
                                                                >
                                                                    View Details →
                                                                </Link>
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* ──── RIGHT PANEL (4 COLS): ALPHABETICALLY SORTED ACCOUNTS (PHOTO 5) ──── */}
                <div className="lg:col-span-4 bg-white rounded-xl border border-gray-300 shadow-sm flex flex-col h-[780px]">
                    {/* Header with Search and Filter Tabs */}
                    <div className="p-3 border-b border-gray-200 bg-slate-50 space-y-2.5 shrink-0">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-gray-900 uppercase flex items-center gap-1.5">
                                <User className="w-4 h-4 text-blue-700" />
                                All Accounts ({totalCount})
                            </span>
                            <span className="text-[10px] font-semibold text-gray-500">Sorted A to Z</span>
                        </div>

                        {/* Search Bar */}
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Type borrower name (e.g. Abdul, Piyush)..."
                                className="w-full pl-8 pr-7 py-1.5 rounded border border-gray-300 text-xs focus:outline-none focus:border-blue-600 bg-white"
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Filter Tabs: ALL, ACTIVE, NIL */}
                        <div className="flex items-center gap-1 border-t border-gray-200 pt-2 text-[11px]">
                            <button
                                type="button"
                                onClick={() => setStatusFilter('ALL')}
                                className={`flex-1 py-1 rounded text-center font-bold transition-colors ${
                                    statusFilter === 'ALL'
                                        ? 'bg-blue-700 text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                All
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('ACTIVE_DUE')}
                                className={`flex-1 py-1 rounded text-center font-bold transition-colors ${
                                    statusFilter === 'ACTIVE_DUE'
                                        ? 'bg-amber-600 text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                Active
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter('NIL')}
                                className={`flex-1 py-1 rounded text-center font-bold transition-colors ${
                                    statusFilter === 'NIL'
                                        ? 'bg-emerald-700 text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                NIL (Chukta)
                            </button>
                        </div>
                    </div>

                    {/* Scrollable Master List */}
                    <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
                        {isLoadingList ? (
                            <div className="p-6 text-center text-xs text-gray-400">Loading customer accounts...</div>
                        ) : customers.length === 0 ? (
                            <div className="p-6 text-center text-xs text-gray-400">No accounts match your filter.</div>
                        ) : (
                            customers.map((c) => {
                                const isSelected = c.id === selectedCustomerId;
                                const isNil = c.isNil ?? (c.activeLoansCount === 0);

                                return (
                                    <div
                                        key={c.id}
                                        onClick={() => setSelectedCustomerId(c.id)}
                                        className={`px-3 py-2 cursor-pointer transition-colors text-xs flex items-center justify-between ${
                                            isSelected
                                                ? 'bg-blue-700 text-white font-bold'
                                                : 'hover:bg-blue-50 text-gray-800'
                                        }`}
                                    >
                                        <div className="truncate pr-2">
                                            <p className="truncate text-xs font-semibold">{c.fullName}</p>
                                            <p className={`text-[10px] mt-0.5 truncate ${isSelected ? 'text-blue-100' : 'text-gray-500'}`}>
                                                {c.customerCode} • {c.mobile || 'No mobile'}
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

            {/* ──── PRINT STATEMENT MODAL ──── */}
            {isPrintModalOpen && selectedCustomer && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-gray-300 overflow-hidden">
                        <div className="bg-slate-100 px-4 py-3 border-b border-gray-300 flex items-center justify-between">
                            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
                                <Printer className="w-4 h-4 text-blue-600" />
                                Official Statement of Account (Khata Pawti)
                            </h3>
                            <button
                                onClick={() => setIsPrintModalOpen(false)}
                                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div ref={ledgerPrintRef} className="p-6 space-y-4 text-xs font-mono text-gray-900">
                            <div className="text-center border-b pb-3 space-y-1">
                                <h2 className="text-base font-bold uppercase tracking-wider font-sans">
                                    Radhika Jewellers
                                </h2>
                                <p className="text-[11px] text-gray-600">Saraf Bazar, Main Road • Phone: 9876543210</p>
                                <p className="text-[11px] font-bold uppercase text-blue-800">
                                    CUSTOMER ACCOUNT LEDGER STATEMENT (KHATA)
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-2 text-xs border-b pb-2">
                                <div>
                                    <span className="text-gray-500">Account:</span>{' '}
                                    <strong>{selectedCustomer.fullName}</strong>
                                </div>
                                <div className="text-right">
                                    <span className="text-gray-500">Customer ID:</span>{' '}
                                    <strong>{selectedCustomer.customerCode}</strong>
                                </div>
                                <div>
                                    <span className="text-gray-500">Guardian:</span>{' '}
                                    <strong>{selectedCustomer.guardianName || '—'}</strong>
                                </div>
                                <div className="text-right">
                                    <span className="text-gray-500">Mobile:</span>{' '}
                                    <strong>{selectedCustomer.mobile || '—'}</strong>
                                </div>
                            </div>

                            <table className="w-full text-left text-xs divide-y divide-gray-200">
                                <thead>
                                    <tr className="font-bold text-gray-600">
                                        <th className="py-1">Date</th>
                                        <th className="py-1">Pledge Ref</th>
                                        <th className="py-1">Ornaments</th>
                                        <th className="py-1 text-right">Loan Amount</th>
                                        <th className="py-1 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {loans.map((l) => (
                                        <tr key={l.id}>
                                            <td className="py-1">{format(new Date(l.sanctionedDate || l.createdAt), 'dd/MM/yy')}</td>
                                            <td className="py-1 font-bold">{l.legacyPledgeNo || l.loanCode}</td>
                                            <td className="py-1">{(l.jewelleryItems || []).map((i) => i.description || i.category).join(', ')}</td>
                                            <td className="py-1 text-right font-bold">₹{fmtINR(l.principalAmount)}</td>
                                            <td className="py-1 text-right font-bold">{l.status === 'CLOSED' ? 'NIL (Chukta)' : 'ACTIVE'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="border-t pt-2 flex justify-between font-bold text-sm">
                                <span>Current Outstanding Balance:</span>
                                <span className={isCustomerNil ? 'text-emerald-700' : 'text-amber-800'}>
                                    {isCustomerNil ? 'NIL (₹0.00)' : `₹${fmtINR(totalActiveBalance)}`}
                                </span>
                            </div>
                        </div>

                        <div className="bg-slate-100 p-3 border-t border-gray-300 flex justify-end gap-2">
                            <button
                                onClick={() => window.print()}
                                className="px-4 py-2 bg-blue-700 text-white rounded-lg font-bold text-xs hover:bg-blue-800 transition flex items-center gap-1.5"
                            >
                                <Printer className="w-4 h-4" /> Print Statement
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

            {/* Edit Customer Modal */}
            {editingCustomer && (
                <EditCustomerModal
                    isOpen={true}
                    customer={editingCustomer}
                    onClose={() => setEditingCustomer(null)}
                />
            )}
        </div>
    );
}

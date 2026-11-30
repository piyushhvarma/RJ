'use client';

import { mediaUrl } from '@/lib/api/client';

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
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
    const searchBoxRef = useRef<HTMLDivElement>(null);

    // Close search dropdown on outside click
    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
                setIsSearchOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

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
        <div className="mx-auto max-w-[1480px] space-y-4 p-4 lg:p-6">
            {/* Header */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-950 tracking-tight flex items-center gap-2.5">
                        <User className="w-6 h-6 text-amber-600" />
                        <span>Customers</span>
                    </h1>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Search any customer to view their profile, active balance, and lifetime pledges
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {selectedCustomerId && (
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedCustomerId(null);
                                setSearchTerm('');
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                            All Customers ({totalCount})
                        </button>
                    )}
                    <Link
                        href="/customers/new"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-700"
                    >
                        <Plus className="w-4 h-4" /> Add New Customer
                    </Link>
                </div>
            </header>

            {/* Universal Search Bar + Filter Pills */}
            <section ref={searchBoxRef} className="relative z-20">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs flex flex-col md:flex-row md:items-center gap-2.5">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchTerm}
                            onFocus={() => setIsSearchOpen(true)}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setIsSearchOpen(true);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && customers.length > 0) {
                                    setSelectedCustomerId(customers[0].id);
                                    setIsSearchOpen(false);
                                } else if (e.key === 'Escape') {
                                    setIsSearchOpen(false);
                                }
                            }}
                            placeholder="Search customer by name, mobile number, or customer code (e.g. CUS-2026-000003)…"
                            className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs shrink-0">
                        <button
                            type="button"
                            onClick={() => setStatusFilter('ALL')}
                            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                                statusFilter === 'ALL'
                                    ? 'bg-slate-900 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            All
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter('ACTIVE_DUE')}
                            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                                statusFilter === 'ACTIVE_DUE'
                                    ? 'bg-amber-600 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            Active
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter('NIL')}
                            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                                statusFilter === 'NIL'
                                    ? 'bg-emerald-700 text-white shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            NIL (Settled)
                        </button>
                    </div>
                </div>

                {/* Live Search Dropdown when a customer is already open */}
                {isSearchOpen && selectedCustomerId && (
                    <div className="absolute left-0 right-0 mt-1.5 rounded-2xl border border-slate-200 bg-white shadow-xl max-h-80 overflow-y-auto divide-y divide-slate-100">
                        {isLoadingList ? (
                            <div className="p-4 text-center text-xs text-slate-400">Searching customers…</div>
                        ) : customers.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400">No customers match &ldquo;{searchTerm}&rdquo;.</div>
                        ) : (
                            customers.slice(0, 12).map((c) => {
                                const isNil = c.isNil ?? (c.activeLoansCount === 0);
                                return (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedCustomerId(c.id);
                                            setIsSearchOpen(false);
                                        }}
                                        className="w-full px-4 py-2.5 text-left hover:bg-amber-50/60 transition flex items-center justify-between gap-3"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-xs font-bold text-amber-900 shrink-0 overflow-hidden">
                                                {c.photoUrl ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img src={mediaUrl(c.photoUrl)} alt={c.fullName} className="w-full h-full object-cover" />
                                                ) : (
                                                    c.fullName.charAt(0).toUpperCase()
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-slate-950 truncate">{c.fullName}</p>
                                                <p className="text-[11px] font-mono text-slate-500 truncate">
                                                    {c.customerCode} • {c.mobile || 'No mobile'}{c.city ? ` • ${c.city}` : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="shrink-0">
                                            {isNil ? (
                                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                    NIL
                                                </span>
                                            ) : (
                                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200 font-mono tabular-nums">
                                                    ₹{fmtINR(c.activeBalance)}
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                )}
            </section>

            {/* Full-Width Content: Selected Customer Ledger OR Directory Grid */}
            <main>
                {selectedCustomerId ? (
                    isLoadingCustomer && !selectedCustomer ? (
                        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400 shadow-xs">
                            Loading customer ledger…
                        </div>
                    ) : !selectedCustomer ? null : (
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
                            {/* Profile & Primary Actions Header */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-14 h-14 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center font-bold text-amber-900 text-xl overflow-hidden shrink-0">
                                        {selectedCustomer.photoUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={mediaUrl(selectedCustomer.photoUrl)}
                                                alt={selectedCustomer.fullName}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            selectedCustomer.fullName.charAt(0).toUpperCase()
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <Link
                                                href={`/customers/${selectedCustomer.id}`}
                                                className="text-xl font-bold tracking-tight text-slate-950 hover:text-amber-700 truncate"
                                            >
                                                {selectedCustomer.fullName}
                                            </Link>
                                            <span className="font-mono text-xs font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                                                {selectedCustomer.customerCode}
                                            </span>
                                            {isCustomerNil ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                    NIL (Settled)
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                                                    Due: ₹{fmtINR(totalActiveBalance)}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                            <span>S/o or W/o: <strong className="text-slate-700">{selectedCustomer.guardianName || '—'}</strong></span>
                                            <span>Mobile: <strong className="font-mono text-slate-700">{selectedCustomer.mobile || '—'}</strong></span>
                                            <span>Village / City: <strong className="text-slate-700">{selectedCustomer.city || '—'}</strong></span>
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setIsPrintModalOpen(true)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                                    >
                                        <Printer className="w-3.5 h-3.5 text-slate-400" /> Ledger Statement
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setEditingCustomer(selectedCustomer)}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                                    >
                                        <Edit3 className="w-3.5 h-3.5 text-slate-400" /> Edit Profile
                                    </button>
                                    <Link
                                        href={`/loans/new?customerId=${selectedCustomer.id}`}
                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> New Pledge
                                    </Link>
                                </div>
                            </div>

                            {/* Clean 4-Stat Strip */}
                            <div className="grid grid-cols-2 gap-y-3 divide-x divide-slate-100 border-t border-slate-100 pt-4 sm:grid-cols-4">
                                <div className="pr-4">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Customer Since</p>
                                    <p className="mt-0.5 font-mono text-base font-bold text-slate-900">
                                        {format(new Date(selectedCustomer.createdAt), 'dd MMM yyyy')}
                                    </p>
                                </div>
                                <div className="px-4">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Lifetime Pledges</p>
                                    <p className="mt-0.5 font-mono text-base font-bold text-slate-900">
                                        {loans.length} {loans.length === 1 ? 'Pledge' : 'Pledges'}
                                    </p>
                                </div>
                                <div className="px-4">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Active Outstanding</p>
                                    <p className={`mt-0.5 font-mono text-base font-bold tabular-nums ${isCustomerNil ? 'text-emerald-700' : 'text-amber-800'}`}>
                                        {isCustomerNil ? '₹0.00 (NIL)' : `₹${fmtINR(totalActiveBalance)}`}
                                    </p>
                                </div>
                                <div className="pl-4">
                                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Settled Pledges</p>
                                    <p className="mt-0.5 font-mono text-base font-bold text-emerald-700">
                                        {closedLoans.length} Closed
                                    </p>
                                </div>
                            </div>

                            {/* LIFETIME TRANSACTION HISTORY / LEDGER TABLE */}
                            <div className="space-y-2.5 pt-1">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                                        <History className="w-4 h-4 text-amber-600" />
                                        Statement of Account / Pledges
                                    </h3>
                                    <Link
                                        href={`/customers/${selectedCustomer.id}`}
                                        className="text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline inline-flex items-center gap-1"
                                    >
                                        Full Profile <ArrowUpRight className="w-3.5 h-3.5" />
                                    </Link>
                                </div>

                                <div className="rounded-xl border border-slate-200 overflow-hidden">
                                    <table className="w-full text-left text-xs divide-y divide-slate-200">
                                        <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                            <tr>
                                                <th className="px-4 py-2.5">Date</th>
                                                <th className="px-4 py-2.5">Pledge / Ref No</th>
                                                <th className="px-4 py-2.5">Ornaments</th>
                                                <th className="px-4 py-2.5 text-right">Principal</th>
                                                <th className="px-4 py-2.5 text-center">Status</th>
                                                <th className="px-4 py-2.5 text-right">Action</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 bg-white">
                                            {loans.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                                        No pledge records found for this customer.
                                                    </td>
                                                </tr>
                                            ) : (
                                                loans.map((loan) => {
                                                    const isClosed = loan.status === 'CLOSED';
                                                    const lDate = loan.sanctionedDate || loan.createdAt;
                                                    const itemsDesc = (loan.jewelleryItems || []).map((i) => i.description || i.category).join(', ');

                                                    return (
                                                        <tr key={loan.id} className="hover:bg-amber-50/30 transition-colors">
                                                            <td className="px-4 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                                                                {format(new Date(lDate), 'dd MMM yyyy')}
                                                            </td>
                                                            <td className="px-4 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                                                                {loan.legacyPledgeNo || loan.loanCode}
                                                            </td>
                                                            <td className="px-4 py-2.5 truncate max-w-[320px] text-slate-700">
                                                                {itemsDesc || 'Gold Ornaments'}
                                                            </td>
                                                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-slate-950 whitespace-nowrap">
                                                                ₹{fmtINR(loan.principalAmount)}
                                                            </td>
                                                            <td className="px-4 py-2.5 text-center whitespace-nowrap">
                                                                {isClosed ? (
                                                                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                                        SETTLED (NIL)
                                                                    </span>
                                                                ) : (
                                                                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
                                                                        ACTIVE
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                                <Link
                                                                    href={`/loans/${loan.loanCode || loan.id}`}
                                                                    className="text-xs font-semibold text-amber-700 hover:text-amber-900 hover:underline"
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
                    )
                ) : (
                    /* Directory Table when no customer is pinned yet */
                    <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                            <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                                Customer Directory ({totalCount})
                            </span>
                            <span className="text-[11px] text-slate-400">Click any row to open customer ledger</span>
                        </div>
                        {isLoadingList ? (
                            <div className="p-8 text-center text-xs text-slate-400">Loading customers…</div>
                        ) : customers.length === 0 ? (
                            <div className="p-8 text-center text-xs text-slate-400">No customers match your search.</div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs divide-y divide-slate-200">
                                    <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                                        <tr>
                                            <th className="px-4 py-2.5">Customer</th>
                                            <th className="px-4 py-2.5">Code</th>
                                            <th className="px-4 py-2.5">Mobile</th>
                                            <th className="px-4 py-2.5">City / Village</th>
                                            <th className="px-4 py-2.5 text-right">Active Balance</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {customers.map((c) => {
                                            const isNil = c.isNil ?? (c.activeLoansCount === 0);
                                            return (
                                                <tr
                                                    key={c.id}
                                                    onClick={() => setSelectedCustomerId(c.id)}
                                                    className="cursor-pointer hover:bg-amber-50/40 transition-colors"
                                                >
                                                    <td className="px-4 py-2.5">
                                                        <div className="flex items-center gap-2.5">
                                                            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-xs font-bold text-amber-900 shrink-0 overflow-hidden">
                                                                {c.photoUrl ? (
                                                                    // eslint-disable-next-line @next/next/no-img-element
                                                                    <img src={mediaUrl(c.photoUrl)} alt={c.fullName} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    c.fullName.charAt(0).toUpperCase()
                                                                )}
                                                            </div>
                                                            <span className="font-semibold text-slate-950">{c.fullName}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2.5 font-mono text-slate-600">{c.customerCode}</td>
                                                    <td className="px-4 py-2.5 font-mono text-slate-700">{c.mobile || '—'}</td>
                                                    <td className="px-4 py-2.5 text-slate-600">{c.city || '—'}</td>
                                                    <td className="px-4 py-2.5 text-right">
                                                        {isNil ? (
                                                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                                NIL
                                                            </span>
                                                        ) : (
                                                            <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200 font-mono tabular-nums">
                                                                ₹{fmtINR(c.activeBalance)}
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </main>

            {/* ──── PRINT STATEMENT MODAL ──── */}
            {isPrintModalOpen && selectedCustomer && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden">
                        <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                                <Printer className="w-4 h-4 text-amber-600" />
                                Official Statement of Account
                            </h3>
                            <button
                                onClick={() => setIsPrintModalOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div ref={ledgerPrintRef} className="p-6 space-y-4 text-xs font-mono text-slate-900">
                            <div className="text-center border-b border-slate-200 pb-3 space-y-1">
                                <h2 className="text-base font-bold uppercase tracking-wider font-sans">
                                    Radhika Jewellers
                                </h2>
                                <p className="text-[11px] font-bold uppercase text-amber-800">
                                    CUSTOMER ACCOUNT LEDGER STATEMENT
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
                                            <td className="py-1 text-right font-bold">{l.status === 'CLOSED' ? 'NIL (Settled)' : 'ACTIVE'}</td>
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

                        <div className="bg-slate-50 p-3 border-t border-slate-200 flex justify-end gap-2">
                            <button
                                onClick={() => window.print()}
                                className="px-4 py-2 bg-slate-900 text-white rounded-lg font-semibold text-xs hover:bg-slate-800 transition flex items-center gap-1.5"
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

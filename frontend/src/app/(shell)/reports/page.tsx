'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    getDailyOperationsReport,
    recordDailyCashReconciliation,
    recordPhysicalInventoryReconciliation,
    getFinancialPortfolioReport,
    getPeriodicTrendsReport,
    getCustodyReport,
    getCustomerReport,
    getStaffAccountabilityReport,
    downloadReport, saveCsv, csvRow,
    getCashBookReport,
    getCapitalRegisterReport,
} from '@/lib/api/reports';
import {
    FileText,
    TrendingUp,
    ShieldCheck,
    Coins,
    Users,
    CreditCard,
    Printer,
    Download,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    Scale,
    Gem,
    PieChart,
    BarChart3,
    Sparkles,
    ArrowUpRight,
    Vault,
    AlertTriangle,
    Clock,
    DollarSign,
    Box,
    Layers,
    UserCheck,
    ShieldAlert,
    Check,
    CalendarRange,
    Calendar,
    BookOpen,
    Landmark,
    Receipt,
    ChevronRight,
} from 'lucide-react';
import { format } from 'date-fns';

type TierTab =
    | 'form7_rokad'
    | 'form13_bhandwal'
    | 'tier1_daily'
    | 'tier_trends'
    | 'tier2_financial'
    | 'tier3_custody'
    | 'tier4_customers'
    | 'tier5_staff';

function fmtINR(n?: number | null) {
    if (n == null) return '—';
    const abs = Math.round(Math.abs(n)).toLocaleString('en-IN');
    return n < 0 ? `-₹${abs}` : `₹${abs}`;
}

function fmtINRDec(n?: number | null) {
    if (n == null) return '—';
    const abs = Math.abs(n).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return n < 0 ? `-₹${abs}` : `₹${abs}`;
}

function fmtCr(n?: number | null) {
    if (n == null) return '—';
    if (n >= 10000000) {
        return `₹${(n / 10000000).toFixed(2)} Cr`;
    }
    if (n >= 100000) {
        return `₹${(n / 100000).toFixed(2)} L`;
    }
    return fmtINR(n);
}

function fmtWeight(grams?: number | null) {
    if (grams == null) return '—';
    if (grams >= 1000) {
        return `${(grams / 1000).toFixed(2)} kg`;
    }
    return `${grams.toFixed(2)} g`;
}

const VALID_TABS: TierTab[] = [
    'form7_rokad',
    'form13_bhandwal',
    'tier1_daily',
    'tier_trends',
    'tier2_financial',
    'tier3_custody',
    'tier4_customers',
    'tier5_staff',
];

function ReportsPageContent() {
    const qc = useQueryClient();
    const router = useRouter();
    const searchParams = useSearchParams();
    const tabParam = searchParams.get('tab') as TierTab | null;
    const [activeTab, setActiveTabState] = useState<TierTab>(() =>
        tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'tier1_daily',
    );

    useEffect(() => {
        if (tabParam && VALID_TABS.includes(tabParam) && tabParam !== activeTab) {
            setActiveTabState(tabParam);
        }
    }, [tabParam, activeTab]);

    const setActiveTab = (tab: TierTab) => {
        setActiveTabState(tab);
        router.replace(`/reports?tab=${tab}`, { scroll: false });
    };

    // Cash reconciliation local form state
    const [openingCashInput, setOpeningCashInput] = useState<number>(100000);
    const [physicalCashInput, setPhysicalCashInput] = useState<string>('');
    const [cashReconNotes, setCashReconNotes] = useState<string>('');
    const [reconSuccessMsg, setReconSuccessMsg] = useState<string | null>(null);

    // Vault inventory reconciliation local form state
    const [physicalPacketsInput, setPhysicalPacketsInput] = useState<string>('');
    const [vaultAuditSuccessMsg, setVaultAuditSuccessMsg] = useState<string | null>(null);

    // Periodic Trends Filter State
    const [trendGroupBy, setTrendGroupBy] = useState<'day' | 'month' | 'year'>('month');
    const [trendStartDate, setTrendStartDate] = useState<string>('');
    const [trendEndDate, setTrendEndDate] = useState<string>('');
    const [trendPreset, setTrendPreset] = useState<string>('last12m');

    const applyDatePreset = (preset: string) => {
        setTrendPreset(preset);
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;

        if (preset === 'last7d') {
            setTrendGroupBy('day');
            const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            setTrendStartDate(format(d, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'last30d') {
            setTrendGroupBy('day');
            const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            setTrendStartDate(format(d, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'thisMonth') {
            setTrendGroupBy('day');
            const start = new Date(now.getFullYear(), now.getMonth(), 1);
            setTrendStartDate(format(start, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'last6m') {
            setTrendGroupBy('month');
            const d = new Date(now.getFullYear(), now.getMonth() - 5, 1);
            setTrendStartDate(format(d, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'last12m') {
            setTrendGroupBy('month');
            const d = new Date(now.getFullYear() - 1, now.getMonth() + 1, 1);
            setTrendStartDate(format(d, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'thisYear') {
            setTrendGroupBy('month');
            const start = new Date(now.getFullYear(), 0, 1);
            setTrendStartDate(format(start, 'yyyy-MM-dd'));
            setTrendEndDate(todayStr);
        } else if (preset === 'allYears') {
            setTrendGroupBy('year');
            setTrendStartDate('');
            setTrendEndDate('');
        } else if (preset === 'all') {
            setTrendStartDate('');
            setTrendEndDate('');
        }
    };

    // ── Queries for all Tiers ──
    const dailyQ = useQuery({
        queryKey: ['report-daily'],
        queryFn: () => getDailyOperationsReport(),
        staleTime: 30000,
    });

    const periodicTrendsQ = useQuery({
        queryKey: ['report-periodic-trends', trendGroupBy, trendStartDate, trendEndDate],
        queryFn: () =>
            getPeriodicTrendsReport({
                groupBy: trendGroupBy,
                startDate: trendStartDate || undefined,
                endDate: trendEndDate || undefined,
            }),
        staleTime: 60000,
        enabled: activeTab === 'tier_trends' || activeTab === 'tier2_financial',
    });

    const financialQ = useQuery({
        queryKey: ['report-financial'],
        queryFn: () => getFinancialPortfolioReport(),
        staleTime: 60000,
        enabled: activeTab === 'tier2_financial',
    });

    const custodyQ = useQuery({
        queryKey: ['report-custody'],
        queryFn: () => getCustodyReport(),
        staleTime: 60000,
        enabled: activeTab === 'tier3_custody',
    });

    const customerQ = useQuery({
        queryKey: ['report-customers'],
        queryFn: () => getCustomerReport(),
        staleTime: 60000,
        enabled: activeTab === 'tier4_customers',
    });

    const staffQ = useQuery({
        queryKey: ['report-staff'],
        queryFn: () => getStaffAccountabilityReport(),
        staleTime: 60000,
        enabled: activeTab === 'tier5_staff',
    });

    // ── Form 7 Pledge Rokad (Cash Book) State & Query ──
    const [rokadSelectedDate, setRokadSelectedDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
    const [rokadStartDate, setRokadStartDate] = useState<string>('');
    const [rokadEndDate, setRokadEndDate] = useState<string>('');
    const [rokadSearch, setRokadSearch] = useState<string>('');

    const shiftRokadDate = (days: number) => {
        const base = rokadSelectedDate ? new Date(`${rokadSelectedDate}T00:00:00`) : new Date();
        base.setDate(base.getDate() + days);
        setRokadSelectedDate(format(base, 'yyyy-MM-dd'));
        setRokadStartDate('');
        setRokadEndDate('');
    };

    const rokadQ = useQuery({
        queryKey: ['cash-book', rokadSelectedDate, rokadStartDate, rokadEndDate],
        queryFn: () =>
            getCashBookReport({
                date: rokadStartDate || rokadEndDate ? undefined : rokadSelectedDate,
                startDate: rokadStartDate || undefined,
                endDate: rokadEndDate || undefined,
            }),
        staleTime: 30000,
        enabled: activeTab === 'form7_rokad',
    });

    // ── Form 13 Capital Account Register State & Query ──
    const [bhandwalOpeningBalance, setBhandwalOpeningBalance] = useState<number>(20050700);
    const [bhandwalStartDate, setBhandwalStartDate] = useState<string>('');
    const [bhandwalEndDate, setBhandwalEndDate] = useState<string>('');

    const bhandwalQ = useQuery({
        queryKey: ['capital-register', bhandwalStartDate, bhandwalEndDate, bhandwalOpeningBalance],
        queryFn: () =>
            getCapitalRegisterReport({
                startDate: bhandwalStartDate || undefined,
                endDate: bhandwalEndDate || undefined,
                openingBalance: bhandwalOpeningBalance,
            }),
        staleTime: 30000,
        enabled: activeTab === 'form13_bhandwal',
    });

    // ── Mutations ──
    const cashReconMutation = useMutation({
        mutationFn: (data: { openingCash: number; actualPhysicalCash: number; notes?: string }) =>
            recordDailyCashReconciliation(data),
        onSuccess: (res: any) => {
            qc.invalidateQueries({ queryKey: ['report-daily'] });
            setReconSuccessMsg(
                res.result === 'MATCH'
                    ? '✓ Cash reconciled: Physical till matches system closing balance exactly!'
                    : `⚠️ Variance logged: ₹${Math.abs(res.variance)} difference flagged for audit!`
            );
            setTimeout(() => setReconSuccessMsg(null), 6000);
        },
    });

    const vaultReconMutation = useMutation({
        mutationFn: (data: { actualPhysicalPackets: number; notes?: string }) =>
            recordPhysicalInventoryReconciliation(data),
        onSuccess: (res: any) => {
            qc.invalidateQueries({ queryKey: ['report-daily'] });
            qc.invalidateQueries({ queryKey: ['report-custody'] });
            setVaultAuditSuccessMsg(
                res.result === 'MATCH'
                    ? '✓ Vault physical audit verified with database records!'
                    : `🚨 Variance logged: ${Math.abs(res.variance)} packet discrepancy flagged as critical exception!`
            );
            setTimeout(() => setVaultAuditSuccessMsg(null), 6000);
        },
    });

    const isRefreshing =
        rokadQ.isFetching ||
        bhandwalQ.isFetching ||
        dailyQ.isFetching ||
        periodicTrendsQ.isFetching ||
        financialQ.isFetching ||
        custodyQ.isFetching ||
        customerQ.isFetching ||
        staffQ.isFetching;

    const handleRefreshCurrent = () => {
        if (activeTab === 'form7_rokad') rokadQ.refetch();
        if (activeTab === 'form13_bhandwal') bhandwalQ.refetch();
        if (activeTab === 'tier1_daily') dailyQ.refetch();
        if (activeTab === 'tier_trends') periodicTrendsQ.refetch();
        if (activeTab === 'tier2_financial') financialQ.refetch();
        if (activeTab === 'tier3_custody') custodyQ.refetch();
        if (activeTab === 'tier4_customers') customerQ.refetch();
        if (activeTab === 'tier5_staff') staffQ.refetch();
    };

    const [exportError, setExportError] = useState('');
    const handleExport = async (key: string) => {
        setExportError('');
        try {
            if (activeTab === 'form7_rokad') {
                if (!rokadQ.data) throw new Error('Wait for the cash book to load.');
                const rows = rokadQ.data.rows.map(r => csvRow([r.dateFormatted,r.account,r.refPNo,r.description,r.interest,r.debit,r.credit]));
                saveCsv([csvRow(['Date','Account','Serial number','Description','Interest','Debit','Credit']), ...rows].join('\r\n'), 'cash-book');
            } else if (activeTab === 'form13_bhandwal') {
                if (!bhandwalQ.data) throw new Error('Wait for the capital register to load.');
                const rows = bhandwalQ.data.rows.map(r => csvRow([r.dateFormatted,r.pledgedAmount,r.refundAmount,r.currentBalance]));
                saveCsv([csvRow(['Date','Pledged','Refunded','Capital balance']), ...rows].join('\r\n'), 'capital-register');
            } else {
                await downloadReport(key, key === 'periodic-trends' ? { groupBy: trendGroupBy, startDate: trendStartDate, endDate: trendEndDate } : undefined);
            }
        } catch (error) { setExportError((error as Error).message); }
    };

    const currentExportKey =
        activeTab === 'tier1_daily'
            ? 'daily-operations'
            : activeTab === 'tier_trends'
            ? 'periodic-trends'
            : activeTab === 'tier2_financial'
            ? 'financial-portfolio'
            : activeTab === 'tier3_custody'
            ? 'custody'
            : activeTab === 'tier4_customers'
            ? 'customers'
            : 'staff';

    return (
        <div className="space-y-6 max-w-7xl mx-auto print:p-0 print:space-y-4">
            {exportError && <p role="alert">{exportError}</p>}
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2.5">
                        <BarChart3 className="w-7 h-7 text-amber-600" />
                        <span>Shop reports</span>
                    </h1>
                    <p className="text-sm text-gray-500 mt-1.5 flex flex-wrap items-center gap-2">
                        <a
                            href="/reports/registers"
                            className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                            Detailed Registers <ChevronRight className="w-3.5 h-3.5" />
                        </a>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                            <Clock className="w-3 h-3 text-slate-500" />
                            Live As-Of: {format(new Date(), 'dd MMM yyyy, HH:mm')}
                        </span>
                    </p>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                        onClick={handleRefreshCurrent}
                        disabled={isRefreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 shadow-2xs"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-amber-600' : ''}`} />
                        <span>{isRefreshing ? 'Refreshing…' : 'Refresh'}</span>
                    </button>

                    <button
                        onClick={() => handleExport(currentExportKey)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 shadow-2xs transition-colors"
                        title="Download CSV export with audit headers"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                    </button>

                    <button
                        onClick={() => typeof window !== 'undefined' && window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-2xs"
                    >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Print</span>
                    </button>
                </div>
            </div>

            {/* Tier Tabs */}
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-1.5 print:hidden">
                <button
                    onClick={() => setActiveTab('form7_rokad')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'form7_rokad'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white hover:text-slate-900 font-medium'
                    }`}
                >
                    <BookOpen className={`w-3.5 h-3.5 ${activeTab === 'form7_rokad' ? 'text-amber-400' : 'text-amber-600'}`} />
                    <span>Daily Cash Book (Form 7)</span>
                </button>
                <button
                    onClick={() => setActiveTab('form13_bhandwal')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'form13_bhandwal'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white hover:text-slate-900 font-medium'
                    }`}
                >
                    <Landmark className={`w-3.5 h-3.5 ${activeTab === 'form13_bhandwal' ? 'text-amber-400' : 'text-amber-600'}`} />
                    <span>Capital Register (Form 13)</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier1_daily')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier1_daily'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Daily Operations</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier_trends')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier_trends'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span>Lending &amp; Releases</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier2_financial')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier2_financial'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Financial &amp; Portfolio</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier3_custody')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier3_custody'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <Vault className="w-3.5 h-3.5" />
                    <span>Vault Custody</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier4_customers')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier4_customers'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <Users className="w-3.5 h-3.5" />
                    <span>Customers &amp; Risk</span>
                </button>
                <button
                    onClick={() => setActiveTab('tier5_staff')}
                    className={`rounded-lg px-3 py-2 text-xs transition-all flex items-center gap-1.5 ${
                        activeTab === 'tier5_staff'
                            ? 'bg-slate-900 text-white font-bold shadow-xs'
                            : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 font-medium'
                    }`}
                >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Owner Activity</span>
                </button>
            </div>

            {/* ════════════════════════════════════════════════════════════════════════════════
                FORM 7: PLEDGE ROKAD / CASH BOOK (RULE 18) - PHOTO 3
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'form7_rokad' && (() => {
                const allRows = rokadQ.data?.rows ?? [];
                const q = rokadSearch.trim().toLowerCase();
                const filteredRows = q
                    ? allRows.filter(
                          (r) =>
                              (r.account || '').toLowerCase().includes(q) ||
                              (r.refPNo || '').toLowerCase().includes(q) ||
                              (r.description || '').toLowerCase().includes(q),
                      )
                    : allRows;
                const totalCredit = rokadQ.data?.grandTotals?.credit ?? 0;
                const totalInterest = rokadQ.data?.grandTotals?.interest ?? 0;
                const principalRecovered = Math.max(0, totalCredit - totalInterest);
                const isRangeMode = Boolean(rokadStartDate && rokadEndDate);

                return (
                <div className="space-y-4">
                    {/* Statutory Print-Only Header */}
                    <div className="hidden print:block border-b-2 border-black pb-2 mb-3 text-center">
                        <h2 className="text-lg font-bold tracking-wide">RADHIKA JEWELLERS</h2>
                        <p className="text-xs font-semibold">
                            FORM NO. 7 (RULE 18) — DAILY CASH BOOK
                        </p>
                        <p className="text-[11px] text-gray-700 mt-0.5">
                            {isRangeMode ? `Period: ${rokadStartDate} to ${rokadEndDate}` : `Date: ${rokadSelectedDate}`} • Printed: {format(new Date(), 'dd MMM yyyy, hh:mm a')}
                        </p>
                    </div>

                    {/* Header Banner */}
                    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row items-start lg:items-end justify-between gap-3 print:hidden">
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-base font-bold text-slate-950">
                                    Daily Cash Book · Form No. 7 (Rule 18)
                                </h2>
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    Statutory Register
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                                Radhika Jewellers • Exact Ledger Disbursements, Extra Money &amp; Recoveries
                            </p>
                        </div>

                        {/* Date Filter Strip */}
                        <div className="flex items-end gap-1.5 flex-wrap">
                            <button
                                type="button"
                                onClick={() => shiftRokadDate(-1)}
                                title="Previous day"
                                className="h-8 px-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                            >
                                ← Prev
                            </button>
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                                    {isRangeMode ? 'Single Day' : 'Selected Date'}
                                </label>
                                <input
                                    type="date"
                                    value={rokadSelectedDate}
                                    onChange={(e) => {
                                        setRokadSelectedDate(e.target.value);
                                        setRokadStartDate('');
                                        setRokadEndDate('');
                                    }}
                                    className="h-8 px-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-900"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => shiftRokadDate(1)}
                                title="Next day"
                                className="h-8 px-2.5 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                            >
                                Next →
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setRokadSelectedDate(format(new Date(), 'yyyy-MM-dd'));
                                    setRokadStartDate('');
                                    setRokadEndDate('');
                                }}
                                className="h-8 px-3 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
                            >
                                Today
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const now = new Date();
                                    const start = new Date(now.getFullYear(), now.getMonth(), 1);
                                    setRokadStartDate(format(start, 'yyyy-MM-dd'));
                                    setRokadEndDate(format(now, 'yyyy-MM-dd'));
                                }}
                                className={`h-8 px-3 rounded-lg border text-xs font-semibold ${
                                    isRangeMode
                                        ? 'border-amber-400 bg-amber-50 text-amber-900'
                                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                This Month
                            </button>
                            <button
                                type="button"
                                onClick={() => typeof window !== 'undefined' && window.print()}
                                className="h-8 px-3 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
                            >
                                <Printer className="w-3.5 h-3.5" /> Print Form 7
                            </button>
                        </div>
                    </div>

                    {/* Summary Metric Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-white p-4 rounded-xl border border-slate-200 border-l-4 border-l-rose-500 shadow-xs">
                            <span className="text-[11px] font-bold text-rose-700 uppercase">Debit (Outflow)</span>
                            <p className="text-xl font-bold font-mono tabular-nums text-rose-600 mt-1">
                                {fmtINRDec(rokadQ.data?.grandTotals?.debit)}
                            </p>
                            <span className="text-[11px] text-slate-500">Loans &amp; Extra Money Disbursed</span>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 border-l-4 border-l-emerald-500 shadow-xs">
                            <span className="text-[11px] font-bold text-emerald-800 uppercase">Credit (Inflow)</span>
                            <p className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                                {fmtINRDec(totalCredit)}
                            </p>
                            <span className="text-[11px] text-slate-500">
                                Principal {fmtINRDec(principalRecovered)} + Interest {fmtINRDec(totalInterest)}
                            </span>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 border-l-4 border-l-amber-500 shadow-xs">
                            <span className="text-[11px] font-bold text-amber-800 uppercase">Interest Collected</span>
                            <p className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                                {fmtINRDec(totalInterest)}
                            </p>
                            <span className="text-[11px] text-slate-500">Total Interest Received</span>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-slate-200 border-l-4 border-l-slate-700 shadow-xs">
                            <span className="text-[11px] font-bold text-slate-700 uppercase">Net Day Movement</span>
                            <p className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                                (rokadQ.data?.grandTotals?.netBalance || 0) >= 0 ? 'text-emerald-700' : 'text-rose-600'
                            }`}>
                                {fmtINRDec(rokadQ.data?.grandTotals?.netBalance)}
                            </p>
                            <span className="text-[11px] text-slate-500">Credit − Debit (Transferred to Capital)</span>
                        </div>
                    </div>

                    {/* Daily Entries Table */}
                    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Receipt className="w-4 h-4 text-amber-600" />
                                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                                    Day Entries
                                </h3>
                                <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-mono font-semibold text-slate-600">
                                    {filteredRows.length}{q ? ` / ${allRows.length}` : ''} rows
                                </span>
                            </div>
                            <input
                                type="text"
                                value={rokadSearch}
                                onChange={(e) => setRokadSearch(e.target.value)}
                                placeholder="Filter party or P.No…"
                                className="h-7 w-48 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none print:hidden"
                            />
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                                        <th className="py-2.5 px-4 w-36">Date &amp; Time</th>
                                        <th className="py-2.5 px-4 min-w-[200px]">Account / Party</th>
                                        <th className="py-2.5 px-4 w-28">Ref P No</th>
                                        <th className="py-2.5 px-4 w-36">Description</th>
                                        <th className="py-2.5 px-4 w-28">Loan Date</th>
                                        <th className="py-2.5 px-4 w-28 text-right">Interest (₹)</th>
                                        <th className="py-2.5 px-4 w-32 text-right">Debit (₹)</th>
                                        <th className="py-2.5 px-4 w-32 text-right">Credit (₹)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {rokadQ.isLoading ? (
                                        <tr>
                                            <td colSpan={8} className="py-8 text-center text-slate-400">
                                                Loading Form 7 Rokad data…
                                            </td>
                                        </tr>
                                    ) : filteredRows.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-8 text-center text-slate-400">
                                                {q ? 'No matching entries for your filter.' : 'No cash book entries found for the selected period.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredRows.map((r, i) => (
                                            <tr key={r.id || i} className="hover:bg-amber-50/30 transition-colors">
                                                <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                                                    <div>{r.dateFormatted || r.date}</div>
                                                    {r.rawTimestamp ? (
                                                        <div className="text-[10px] text-slate-400">
                                                            {format(new Date(r.rawTimestamp), 'hh:mm a')}
                                                        </div>
                                                    ) : null}
                                                </td>
                                                <td className="py-2.5 px-4">
                                                    {r.customerId ? (
                                                        <a
                                                            href={`/customers/${r.customerId}`}
                                                            className="font-bold text-slate-900 hover:text-amber-700 hover:underline"
                                                        >
                                                            {r.account}
                                                        </a>
                                                    ) : (
                                                        <span className="font-bold text-slate-900">{r.account}</span>
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-4 font-mono font-bold text-amber-900">
                                                    {r.loanCode ? (
                                                        <a
                                                            href={`/loans/${r.loanCode}`}
                                                            className="hover:underline"
                                                        >
                                                            {r.refPNo || r.loanCode}
                                                        </a>
                                                    ) : (
                                                        r.refPNo || '—'
                                                    )}
                                                </td>
                                                <td className="py-2.5 px-4 whitespace-nowrap">
                                                    <span className={`inline-flex whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold ${
                                                        r.description.includes('Pledge') || r.description.includes('Extra') || r.description.includes('Top-Up')
                                                            ? 'bg-rose-100 text-rose-800'
                                                            : r.description.includes('Int')
                                                            ? 'bg-amber-100 text-amber-900'
                                                            : 'bg-emerald-100 text-emerald-800'
                                                    }`}>
                                                        {r.description}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 px-4 font-mono text-slate-500">{r.loanDate || '—'}</td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-900">
                                                    {r.interest > 0 ? fmtINRDec(r.interest) : '—'}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-rose-600">
                                                    {r.debit > 0 ? fmtINRDec(r.debit) : '—'}
                                                </td>
                                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                                                    {r.credit > 0 ? fmtINRDec(r.credit) : '—'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                <tfoot>
                                    <tr className="bg-amber-50/70 font-bold border-t-2 border-amber-300 text-xs">
                                        <td colSpan={5} className="py-3 px-4 text-slate-900">
                                            DAILY TOTALS
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-950">
                                            {fmtINRDec(totalInterest)}
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-700">
                                            {fmtINRDec(rokadQ.data?.grandTotals?.debit)}
                                        </td>
                                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-800">
                                            {fmtINRDec(totalCredit)}
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
                );
            })()}

            {/* ════════════════════════════════════════════════════════════════════════════════
                FORM 13: THE CAPITAL ACCOUNT REGISTER (RULE 19)
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'form13_bhandwal' && (
                <div className="space-y-4">
                    {/* Header Banner */}
                    <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
                        <div>
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-bold text-gray-950">
                                    The Capital Account Register Form No 13 (Rule 19)
                                </h2>
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    Rule 19 Statutory
                                </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5">
                                Radhika Jewellers • Statutory Store Capital, Advances, Disbursals &amp; Recoveries
                            </p>
                        </div>

                        <div className="flex items-center gap-3">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase">
                                    Opening Capital (₹)
                                </label>
                                <input
                                    type="number"
                                    value={bhandwalOpeningBalance}
                                    onChange={(e) => setBhandwalOpeningBalance(Number(e.target.value) || 0)}
                                    className="px-2.5 py-1.5 bg-gray-50 border border-gray-300 rounded-lg text-xs font-mono font-bold text-gray-900 w-36"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => typeof window !== 'undefined' && window.print()}
                                className="mt-4 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-2xs flex items-center gap-1.5"
                            >
                                <Printer className="w-3.5 h-3.5" /> Print Form 13 Register
                            </button>
                        </div>
                    </div>

                    {/* Capital Metrics (Photo 4 Style) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs">
                            <span className="text-[11px] font-bold text-gray-500 uppercase">Opening Balance</span>
                            <p className="text-xl font-bold font-mono text-gray-900 mt-1">
                                {fmtINR(bhandwalQ.data?.openingBalance)}
                            </p>
                            <span className="text-[10px] text-gray-400">Statutory Base</span>
                        </div>
                        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs">
                            <span className="text-[11px] font-bold text-rose-700 uppercase">Total Pledged Outflow</span>
                            <p className="text-xl font-bold font-mono text-rose-600 mt-1">
                                {fmtINR(bhandwalQ.data?.totalPledged)}
                            </p>
                            <span className="text-[10px] text-gray-400">Debited to Capital</span>
                        </div>
                        <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs">
                            <span className="text-[11px] font-bold text-emerald-800 uppercase">Total Recovered Inflow</span>
                            <p className="text-xl font-bold font-mono text-emerald-700 mt-1">
                                {fmtINR(bhandwalQ.data?.totalRefunded)}
                            </p>
                            <span className="text-[10px] text-gray-400">Credited to Capital</span>
                        </div>
                        <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-300 shadow-xs">
                            <span className="text-[11px] font-bold text-amber-900 uppercase">Current Capital Balance</span>
                            <p className="text-xl font-black font-mono text-amber-950 mt-1">
                                {fmtINR(bhandwalQ.data?.closingBalance)}
                            </p>
                            <span className="text-[10px] text-amber-700 font-bold">Closing Capital</span>
                        </div>
                    </div>

                    {/* Register Table Matching Photo 4 */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="px-4 py-2.5 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Landmark className="w-4 h-4 text-amber-600" />
                                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wide">
                                    The Capital Account Register Records
                                </h3>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-100 text-gray-700 font-bold border-b border-gray-200 uppercase tracking-wider text-[10px]">
                                        <th className="py-2.5 px-3 w-12 text-center">Sr.</th>
                                        <th className="py-2.5 px-3 w-36">Date</th>
                                        <th className="py-2.5 px-3 text-right">Pledged Amount (Debit)</th>
                                        <th className="py-2.5 px-3 text-right">Refund Amount (Credit)</th>
                                        <th className="py-2.5 px-3 text-right">Net Daily Movement</th>
                                        <th className="py-2.5 px-3 text-right font-bold text-gray-900">Running Capital Balance</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {bhandwalQ.isLoading ? (
                                        <tr>
                                            <td colSpan={6} className="py-8 text-center text-gray-400">
                                                Loading Capital Register…
                                            </td>
                                        </tr>
                                    ) : bhandwalQ.data?.rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="py-8 text-center text-gray-400">
                                                No capital movements recorded yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        bhandwalQ.data?.rows.map((row, idx) => {
                                            const netDaily = (row.refundAmount || 0) - (row.pledgedAmount || 0);
                                            return (
                                                <tr key={idx} className="hover:bg-amber-50/30 transition-colors">
                                                    <td className="py-2 px-3 text-center text-gray-400 font-mono">{idx + 1}</td>
                                                    <td className="py-2 px-3 font-mono font-bold text-gray-800">{row.dateFormatted || row.date}</td>
                                                    <td className="py-2 px-3 text-right font-mono font-bold text-rose-600">
                                                        {row.pledgedAmount > 0 ? fmtINR(row.pledgedAmount) : '—'}
                                                    </td>
                                                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                                                        {row.refundAmount > 0 ? fmtINR(row.refundAmount) : '—'}
                                                    </td>
                                                    <td className={`py-2 px-3 text-right font-mono ${
                                                        netDaily >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                                    }`}>
                                                        {netDaily >= 0 ? '+' : ''}{fmtINR(netDaily)}
                                                    </td>
                                                    <td className="py-2 px-3 text-right font-mono font-bold text-gray-950 bg-slate-50/60">
                                                        {fmtINR(row.currentBalance)}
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

            {/* ════════════════════════════════════════════════════════════════════════════════
                TIER 1: DAILY OPERATIONS
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier1_daily' && (
                <div className="space-y-5">
                    {/* Top Operational Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                Disbursed Today
                            </span>
                            <p className="font-mono text-xl font-bold text-slate-950 mt-1 tabular-nums">
                                {fmtINR(dailyQ.data?.summary.newLoans.amount)}
                            </p>
                            <span className="text-[11px] text-slate-500">
                                {dailyQ.data?.summary.newLoans.count ?? 0} new loan{dailyQ.data?.summary.newLoans.count === 1 ? '' : 's'}
                            </span>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                Collections Today
                            </span>
                            <p className="font-mono text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                                {fmtINRDec(dailyQ.data?.summary.paymentsReceived.totalAmount)}
                            </p>
                            <span className="text-[11px] text-slate-500">
                                {dailyQ.data?.summary.paymentsReceived.count ?? 0} payment{dailyQ.data?.summary.paymentsReceived.count === 1 ? '' : 's'}
                            </span>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                Loans Closed Today
                            </span>
                            <p className="font-mono text-xl font-bold text-slate-950 mt-1 tabular-nums">
                                {fmtINR(dailyQ.data?.summary.loansClosed.principalAmount)}
                            </p>
                            <span className="text-[11px] text-slate-500">
                                {dailyQ.data?.summary.loansClosed.count ?? 0} closed &amp; settled
                            </span>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                Packets Vaulted
                            </span>
                            <p className="font-mono text-xl font-bold text-amber-800 mt-1 tabular-nums">
                                {dailyQ.data?.summary.packetsStored ?? 0}
                            </p>
                            <span className="text-[11px] text-slate-500">Deposited today</span>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                                Packets Handed Over
                            </span>
                            <p className="font-mono text-xl font-bold text-indigo-800 mt-1 tabular-nums">
                                {dailyQ.data?.summary.packetsReleased ?? 0}
                            </p>
                            <span className="text-[11px] text-slate-500">Released today</span>
                        </div>
                    </div>

                    {/* Interest Earned Today: Realized vs Unrealized */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="flex items-center gap-2 mb-3.5">
                            <Coins className="w-4 h-4 text-amber-600" />
                            <h3 className="text-sm font-bold text-slate-900">
                                Today&apos;s Interest Metrics
                            </h3>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200/80">
                                <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                                    Realized Interest (Collected)
                                </span>
                                <p className="font-mono text-2xl font-bold text-emerald-700 mt-1.5 tabular-nums">
                                    {fmtINRDec(dailyQ.data?.interestToday.realized)}
                                </p>
                                <p className="text-xs text-slate-600 mt-1">
                                    Actual interest collected via completed payments today.
                                </p>
                            </div>

                            <div className="p-4 rounded-xl bg-indigo-50/40 border border-indigo-200/80">
                                <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider">
                                    Unrealized Accrued Interest (1-Day Book)
                                </span>
                                <p className="font-mono text-2xl font-bold text-indigo-700 mt-1.5 tabular-nums">
                                    {fmtINRDec(dailyQ.data?.interestToday.unrealizedEstimated)}
                                </p>
                                <p className="text-xs text-slate-600 mt-1">
                                    Estimated 1-day interest accrued across active loans, not yet collected.
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Daily Cash Reconciliation Section */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <DollarSign className="w-4 h-4 text-emerald-600" />
                                    <span>Daily Cash Reconciliation</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Opening Float + Collections − Disbursements = Expected Closing
                                </p>
                            </div>
                            {dailyQ.data?.cashReconciliation.lastVariance != null && (
                                <span
                                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                                        Math.abs(dailyQ.data.cashReconciliation.lastVariance) < 1.0
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                            : 'bg-rose-50 border-rose-300 text-rose-700'
                                    }`}
                                >
                                    {Math.abs(dailyQ.data.cashReconciliation.lastVariance) < 1.0
                                        ? '✓ Till Balanced'
                                        : `⚠️ Variance: ${fmtINR(dailyQ.data.cashReconciliation.lastVariance)} (Variance)`}
                                </span>
                            )}
                        </div>

                        {reconSuccessMsg && (
                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                                {reconSuccessMsg}
                            </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50/80 p-3.5 rounded-lg border border-gray-200/80 text-xs">
                            <div>
                                <p className="text-gray-500">Opening Float</p>
                                <p className="font-bold text-gray-900 mt-0.5">
                                    {fmtINR(dailyQ.data?.cashReconciliation.openingCash)}
                                </p>
                            </div>
                            <div>
                                <p className="text-gray-500">Cash In (+)</p>
                                <p className="font-bold text-emerald-700 mt-0.5">
                                    +{fmtINR(dailyQ.data?.cashReconciliation.cashCollections)}
                                </p>
                            </div>
                            <div>
                                <p className="text-gray-500">Cash Out (−)</p>
                                <p className="font-bold text-rose-700 mt-0.5">
                                    −{fmtINR(dailyQ.data?.cashReconciliation.cashDisbursements)}
                                </p>
                            </div>
                            <div className="border-l border-gray-200 pl-3">
                                <p className="text-gray-700 font-semibold">Expected Closing</p>
                                <p className="font-extrabold text-base text-gray-900 mt-0.5">
                                    {fmtINR(dailyQ.data?.cashReconciliation.expectedClosingCash)}
                                </p>
                            </div>
                        </div>

                        {/* Physical Count Entry Box */}
                        <div className="rounded-lg p-4 bg-amber-50/50 border border-amber-200">
                            <p className="text-xs font-bold text-amber-900 uppercase tracking-wide mb-2 flex items-center gap-1.5">
                                <span>End of Day Counter Cash Count</span>
                                <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-medium">Counter Audit</span>
                            </p>
                            <div className="flex flex-col sm:flex-row items-center gap-3">
                                <div className="w-full sm:w-64">
                                    <label className="block text-[11px] text-gray-600 mb-1">Physical Cash Count ₹ *</label>
                                    <input
                                        type="number"
                                        placeholder="e.g. 102500"
                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                        value={physicalCashInput}
                                        onChange={(e) => setPhysicalCashInput(e.target.value)}
                                    />
                                </div>
                                <div className="w-full sm:flex-1">
                                    <label className="block text-[11px] text-gray-600 mb-1">Counter Audit Notes (Optional)</label>
                                    <input
                                        type="text"
                                        placeholder="Drawer denomination count verified by owner..."
                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                        value={cashReconNotes}
                                        onChange={(e) => setCashReconNotes(e.target.value)}
                                    />
                                </div>
                                <button
                                    onClick={() => {
                                        const count = parseFloat(physicalCashInput);
                                        if (isNaN(count)) return;
                                        cashReconMutation.mutate({
                                            openingCash: dailyQ.data?.cashReconciliation.openingCash ?? 100000,
                                            actualPhysicalCash: count,
                                            notes: cashReconNotes,
                                        });
                                    }}
                                    disabled={!physicalCashInput || cashReconMutation.isPending}
                                    className="w-full sm:w-auto mt-4 sm:mt-0 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs disabled:opacity-50 transition-colors whitespace-nowrap"
                                >
                                    {cashReconMutation.isPending ? 'Verifying…' : 'Record & Reconcile'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Overdue Buckets Aging & Due Soon */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Overdue Aging Matrix */}
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                                <AlertTriangle className="w-4 h-4 text-rose-600" />
                                <span>Overdue Portfolio Aging</span>
                            </h3>
                            <div className="space-y-2">
                                {[
                                    { key: 'b1_7', data: dailyQ.data?.overdueBuckets.b1_7, color: 'text-amber-700 bg-amber-50 border-amber-200' },
                                    { key: 'b8_30', data: dailyQ.data?.overdueBuckets.b8_30, color: 'text-orange-700 bg-orange-50 border-orange-200' },
                                    { key: 'b31_90', data: dailyQ.data?.overdueBuckets.b31_90, color: 'text-red-700 bg-red-50 border-red-200' },
                                    { key: 'b90Plus', data: dailyQ.data?.overdueBuckets.b90Plus, color: 'text-purple-700 bg-purple-50 border-purple-200' },
                                ].map((b) => (
                                    <div key={b.key} className="flex items-center justify-between p-2.5 rounded-lg border border-gray-100 bg-gray-50/50">
                                        <div className="flex items-center gap-2">
                                            <span className={`px-2 py-0.5 rounded text-xs font-bold border ${b.color}`}>
                                                {b.data?.label}
                                            </span>
                                            <span className="text-xs text-gray-600">
                                                {b.data?.count ?? 0} overdue loan{(b.data?.count ?? 0) === 1 ? '' : 's'}
                                            </span>
                                        </div>
                                        <span className="text-xs font-bold text-gray-900">
                                            {fmtINR(b.data?.exposure)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Due Today / Due Soon */}
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs flex flex-col justify-between">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                                    <Clock className="w-4 h-4 text-blue-600" />
                                    <span>Loans Maturing & Due Soon</span>
                                </h3>
                                <div className="grid grid-cols-3 gap-3 mb-4">
                                    <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 text-center">
                                        <p className="text-[11px] font-semibold text-blue-800">Due Today</p>
                                        <p className="text-lg font-bold text-blue-900 mt-0.5">
                                            {dailyQ.data?.dueLoans.dueToday.length ?? 0}
                                        </p>
                                    </div>
                                    <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 text-center">
                                        <p className="text-[11px] font-semibold text-indigo-800">In 3 Days (3 Din)</p>
                                        <p className="text-lg font-bold text-indigo-900 mt-0.5">
                                            {dailyQ.data?.dueLoans.due3Days.length ?? 0}
                                        </p>
                                    </div>
                                    <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-center">
                                        <p className="text-[11px] font-semibold text-amber-800">In 7 Days (7 Din)</p>
                                        <p className="text-lg font-bold text-amber-900 mt-0.5">
                                            {dailyQ.data?.dueLoans.due7Days.length ?? 0}
                                        </p>
                                    </div>
                                </div>
                            </div>
                            <div className="text-[11px] text-gray-500 bg-gray-50 p-2.5 rounded-lg border border-gray-200">
                                Automated SMS reminders are queued for all loans maturing within 7 days.
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════════════════════════════════════════════════
                PERIODIC CASH FLOW & RELEASES (BY DAY / MONTH / YEAR)
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier_trends' && (
                <div className="space-y-5">
                    {/* Controls & Filters Card */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-xs space-y-3.5">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                    <CalendarRange className="w-5 h-5 text-amber-600" />
                                    <span>Capital & Cash Flow Breakdown</span>
                                </h2>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Date-wise calculation of capital lent, principal repayments, interest collected, and collateral released.
                                </p>
                            </div>

                            {/* Granularity Toggle Buttons (Day / Month / Year) */}
                            <div className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 p-1">
                                <button
                                    onClick={() => setTrendGroupBy('day')}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                                        trendGroupBy === 'day'
                                            ? 'bg-amber-600 text-white shadow-xs'
                                            : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                >
                                    Daily
                                </button>
                                <button
                                    onClick={() => setTrendGroupBy('month')}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                                        trendGroupBy === 'month'
                                            ? 'bg-amber-600 text-white shadow-xs'
                                            : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                >
                                    Monthly
                                </button>
                                <button
                                    onClick={() => setTrendGroupBy('year')}
                                    className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all ${
                                        trendGroupBy === 'year'
                                            ? 'bg-amber-600 text-white shadow-xs'
                                            : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                >
                                    Annual
                                </button>
                            </div>
                        </div>

                        {/* Quick Presets & Custom Date Range */}
                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-gray-100">
                            {/* Preset Buttons */}
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="text-gray-400 font-medium mr-1 text-[11px]">Period:</span>
                                {[
                                    { id: 'last7d', label: 'Last 7 Days' },
                                    { id: 'last30d', label: 'Last 30 Days' },
                                    { id: 'thisMonth', label: 'This Month' },
                                    { id: 'last6m', label: 'Last 6 Months' },
                                    { id: 'last12m', label: 'Last 12 Months' },
                                    { id: 'thisYear', label: 'This Year' },
                                    { id: 'allYears', label: 'All Years' },
                                ].map((p) => (
                                    <button
                                        key={p.id}
                                        onClick={() => applyDatePreset(p.id)}
                                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                                            trendPreset === p.id
                                                ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                                                : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100'
                                        }`}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>

                            {/* Custom Date Pickers */}
                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-1.5 text-xs text-gray-600">
                                    <Calendar className="w-3.5 h-3.5 text-gray-400" />
                                    <span>From:</span>
                                    <input
                                        type="date"
                                        className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                                        value={trendStartDate}
                                        onChange={(e) => {
                                            setTrendStartDate(e.target.value);
                                            setTrendPreset('custom');
                                        }}
                                    />
                                    <span>To:</span>
                                    <input
                                        type="date"
                                        className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-800 focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                                        value={trendEndDate}
                                        onChange={(e) => {
                                            setTrendEndDate(e.target.value);
                                            setTrendPreset('custom');
                                        }}
                                    />
                                </div>
                                {(trendStartDate || trendEndDate) && (
                                    <button
                                        onClick={() => {
                                            setTrendStartDate('');
                                            setTrendEndDate('');
                                            setTrendPreset('all');
                                        }}
                                        className="text-xs text-gray-500 hover:text-gray-800 underline px-1"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Summary KPI Cards for Selected View */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        {/* Capital Lent (Karz Diya) */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-gray-600">Capital Lent</span>
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Capital Lent</span>
                            </div>
                            <p className="text-xl font-bold text-amber-900 mt-1.5">
                                {fmtCr(periodicTrendsQ.data?.summary.totalCapitalLent)}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {periodicTrendsQ.data?.summary.totalLoansDisbursed.toLocaleString('en-IN') ?? 0} loans disbursed
                            </p>
                        </div>

                        {/* Principal Repaid (Mool Dhan Aaya) */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-gray-600">Principal Repaid</span>
                                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">Principal Repaid</span>
                            </div>
                            <p className="text-xl font-bold text-emerald-700 mt-1.5">
                                +{fmtCr(periodicTrendsQ.data?.summary.totalPrincipalRepaid)}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {periodicTrendsQ.data?.summary.totalPaymentsCount.toLocaleString('en-IN') ?? 0} repayments
                            </p>
                        </div>

                        {/* Interest Realized (Vyaj Aaya) */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-gray-600">Interest Collected</span>
                                <span className="text-[10px] font-bold text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">Interest Realized</span>
                            </div>
                            <p className="text-xl font-bold text-blue-700 mt-1.5">
                                +{fmtCr(periodicTrendsQ.data?.summary.totalInterestCollected)}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                +{fmtINR(periodicTrendsQ.data?.summary.totalPenaltiesAndFees)} fees & penalties
                            </p>
                        </div>

                        {/* Amount Released / Loans Closed (Girvi Chhutayi) */}
                        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-gray-600">Collateral Released</span>
                                <span className="text-[10px] font-bold text-purple-800 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200">Released</span>
                            </div>
                            <p className="text-xl font-bold text-purple-800 mt-1.5">
                                {fmtCr(periodicTrendsQ.data?.summary.totalReleasedPrincipal)}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {periodicTrendsQ.data?.summary.totalLoansClosed.toLocaleString('en-IN') ?? 0} loans closed • {fmtWeight(periodicTrendsQ.data?.summary.totalNetWeightReleased)}
                            </p>
                        </div>

                        {/* Net Cash Flow (Net Cash) */}
                        <div
                            className={`p-4 rounded-xl border shadow-xs ${
                                (periodicTrendsQ.data?.summary.totalNetCashFlow ?? 0) >= 0
                                    ? 'bg-emerald-50/40 border-emerald-200'
                                    : 'bg-rose-50/40 border-rose-200'
                            }`}
                        >
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-gray-700">Net Cash Flow</span>
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                    (periodicTrendsQ.data?.summary.totalNetCashFlow ?? 0) >= 0
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                        : 'bg-rose-100 text-rose-800 border-rose-300'
                                }`}>
                                    Net Cash
                                </span>
                            </div>
                            <p
                                className={`text-xl font-bold mt-1.5 ${
                                    (periodicTrendsQ.data?.summary.totalNetCashFlow ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                            >
                                {(periodicTrendsQ.data?.summary.totalNetCashFlow ?? 0) >= 0 ? '+' : ''}
                                {fmtCr(periodicTrendsQ.data?.summary.totalNetCashFlow)}
                            </p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                Inflow minus Capital Lent
                            </p>
                        </div>
                    </div>

                    {/* Comparative Visual Timeline Chart (Top periods) */}
                    {periodicTrendsQ.data && periodicTrendsQ.data.rows.length > 0 && (
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
                                    <BarChart3 className="w-4 h-4 text-amber-600" />
                                    <span>Lending vs Cash Inflow vs Released Capital</span>
                                </h3>
                                <div className="flex items-center gap-3 text-[11px]">
                                    <span className="flex items-center gap-1 text-amber-800">
                                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block"></span>
                                        <span>Capital Lent</span>
                                    </span>
                                    <span className="flex items-center gap-1 text-emerald-800">
                                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                                        <span>Cash Inflow</span>
                                    </span>
                                    <span className="flex items-center gap-1 text-purple-800">
                                        <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block"></span>
                                        <span>Released</span>
                                    </span>
                                </div>
                            </div>

                            {/* Bar list */}
                            <div className="space-y-3 pt-2">
                                {periodicTrendsQ.data.rows.slice(0, 10).map((r) => {
                                    const maxVal = Math.max(
                                        ...periodicTrendsQ.data!.rows.slice(0, 10).map((x) =>
                                            Math.max(x.capitalLent, x.totalCashReceived, x.releasedPrincipal, 1)
                                        )
                                    );
                                    const lentPct = Math.min(100, Math.round((r.capitalLent / maxVal) * 100));
                                    const inPct = Math.min(100, Math.round((r.totalCashReceived / maxVal) * 100));
                                    const relPct = Math.min(100, Math.round((r.releasedPrincipal / maxVal) * 100));

                                    return (
                                        <div key={r.period} className="space-y-1 text-xs">
                                            <div className="flex justify-between items-center text-[11px] font-semibold text-gray-700">
                                                <span className="font-bold text-gray-900">{r.period}</span>
                                                <div className="flex items-center gap-3">
                                                    <span className="text-amber-700">Lent: {fmtCr(r.capitalLent)}</span>
                                                    <span className="text-emerald-700">Inflow: {fmtCr(r.totalCashReceived)}</span>
                                                    <span className="text-purple-700">Released: {fmtCr(r.releasedPrincipal)}</span>
                                                    <span className={r.netCashFlow >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                                                        Net: {r.netCashFlow >= 0 ? '+' : ''}{fmtCr(r.netCashFlow)}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 gap-1">
                                                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden flex gap-0.5">
                                                    <div
                                                        style={{ width: `${lentPct}%` }}
                                                        className="bg-amber-500 h-full rounded-full transition-all"
                                                        title={`Capital Lent: ${fmtINR(r.capitalLent)}`}
                                                    />
                                                </div>
                                                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden flex gap-0.5">
                                                    <div
                                                        style={{ width: `${inPct}%` }}
                                                        className="bg-emerald-500 h-full rounded-full transition-all"
                                                        title={`Total Inflow: ${fmtINR(r.totalCashReceived)}`}
                                                    />
                                                </div>
                                                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden flex gap-0.5">
                                                    <div
                                                        style={{ width: `${relPct}%` }}
                                                        className="bg-purple-500 h-full rounded-full transition-all"
                                                        title={`Principal Released: ${fmtINR(r.releasedPrincipal)}`}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Detailed Data Table */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between flex-wrap gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900">
                                    Granular Period Ledger
                                </h3>
                                <p className="text-xs text-gray-500">
                                    Exact calculation of loans disbursed, repayments, interest realized, and collateral released ({periodicTrendsQ.data?.rows.length ?? 0} {trendGroupBy} intervals)
                                </p>
                            </div>
                            <button
                                onClick={() => handleExport('periodic-trends')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors"
                            >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export CSV</span>
                            </button>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-gray-50/80 text-gray-600 font-semibold border-b border-gray-200">
                                    <tr>
                                        <th className="py-3 px-3.5">Period</th>
                                        <th className="py-3 px-3.5 text-right text-amber-900">Capital Lent (₹)</th>
                                        <th className="py-3 px-3.5 text-right text-emerald-900">Principal Repaid (₹)</th>
                                        <th className="py-3 px-3.5 text-right text-blue-900">Interest (₹)</th>
                                        <th className="py-3 px-3.5 text-right text-gray-700">Fees / Penalty (₹)</th>
                                        <th className="py-3 px-3.5 text-right font-bold text-gray-900">Total Inflow (₹)</th>
                                        <th className="py-3 px-3.5 text-right text-purple-900">Released</th>
                                        <th className="py-3 px-3.5 text-right font-bold">Net Cash (₹)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 text-gray-800">
                                    {periodicTrendsQ.isLoading ? (
                                        <tr>
                                            <td colSpan={8} className="py-12 text-center text-gray-400">
                                                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-600" />
                                                <span>Calculating periodic breakdown from ledger…</span>
                                            </td>
                                        </tr>
                                    ) : !periodicTrendsQ.data || periodicTrendsQ.data.rows.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-12 text-center text-gray-400">
                                                No transaction activity recorded in the selected period.
                                            </td>
                                        </tr>
                                    ) : (
                                        periodicTrendsQ.data.rows.map((r, idx) => (
                                            <tr key={r.period} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40 hover:bg-gray-50'}>
                                                <td className="py-3 px-3.5 font-bold text-gray-900 whitespace-nowrap">
                                                    {r.period}
                                                </td>
                                                <td className="py-3 px-3.5 text-right">
                                                    <span className="font-bold text-amber-900">{fmtINR(r.capitalLent)}</span>
                                                    <span className="block text-[10px] text-gray-500">{r.loansDisbursedCount} loans</span>
                                                </td>
                                                <td className="py-3 px-3.5 text-right">
                                                    <span className="font-semibold text-emerald-700">+{fmtINR(r.principalRepaid)}</span>
                                                    <span className="block text-[10px] text-gray-500">{r.paymentsCount} pymts</span>
                                                </td>
                                                <td className="py-3 px-3.5 text-right">
                                                    <span className="font-semibold text-blue-700">+{fmtINR(r.interestCollected)}</span>
                                                </td>
                                                <td className="py-3 px-3.5 text-right text-gray-600">
                                                    {r.penaltiesAndFees > 0 ? `+${fmtINR(r.penaltiesAndFees)}` : '—'}
                                                </td>
                                                <td className="py-3 px-3.5 text-right font-bold text-gray-900">
                                                    +{fmtINR(r.totalCashReceived)}
                                                </td>
                                                <td className="py-3 px-3.5 text-right">
                                                    <span className="font-bold text-purple-900">{fmtINR(r.releasedPrincipal)}</span>
                                                    <span className="block text-[10px] text-gray-500">
                                                        {r.loansClosedCount} closed • {fmtWeight(r.netWeightReleased)} ({r.itemsReleasedCount} pcs)
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3.5 text-right font-extrabold whitespace-nowrap">
                                                    <span
                                                        className={`inline-block px-2 py-0.5 rounded text-xs ${
                                                            r.netCashFlow >= 0
                                                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                                : 'bg-rose-100 text-rose-800 border border-rose-200'
                                                        }`}
                                                    >
                                                        {r.netCashFlow >= 0 ? '+' : ''}{fmtINR(r.netCashFlow)}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                {periodicTrendsQ.data && periodicTrendsQ.data.rows.length > 0 && (
                                    <tfoot className="bg-gray-100/90 font-bold border-t-2 border-gray-300 text-gray-900">
                                        <tr>
                                            <td className="py-3.5 px-3.5 uppercase tracking-wide">
                                                TOTAL ({periodicTrendsQ.data.rows.length} {trendGroupBy}s)
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-amber-900">
                                                <div>{fmtINR(periodicTrendsQ.data.summary.totalCapitalLent)}</div>
                                                <div className="text-[10px] font-normal text-gray-600">{periodicTrendsQ.data.summary.totalLoansDisbursed} loans</div>
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-emerald-900">
                                                <div>+{fmtINR(periodicTrendsQ.data.summary.totalPrincipalRepaid)}</div>
                                                <div className="text-[10px] font-normal text-gray-600">{periodicTrendsQ.data.summary.totalPaymentsCount} pymts</div>
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-blue-900">
                                                +{fmtINR(periodicTrendsQ.data.summary.totalInterestCollected)}
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-gray-800">
                                                +{fmtINR(periodicTrendsQ.data.summary.totalPenaltiesAndFees)}
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-gray-950 font-black">
                                                +{fmtINR(periodicTrendsQ.data.summary.totalCashReceived)}
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right text-purple-950">
                                                <div>{fmtINR(periodicTrendsQ.data.summary.totalReleasedPrincipal)}</div>
                                                <div className="text-[10px] font-normal text-gray-600">
                                                    {periodicTrendsQ.data.summary.totalLoansClosed} closed • {fmtWeight(periodicTrendsQ.data.summary.totalNetWeightReleased)}
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-3.5 text-right font-black">
                                                <span
                                                    className={`inline-block px-2.5 py-1 rounded text-xs ${
                                                        periodicTrendsQ.data.summary.totalNetCashFlow >= 0
                                                            ? 'bg-emerald-200 text-emerald-900'
                                                            : 'bg-rose-200 text-rose-900'
                                                    }`}
                                                >
                                                    {periodicTrendsQ.data.summary.totalNetCashFlow >= 0 ? '+' : ''}{fmtINR(periodicTrendsQ.data.summary.totalNetCashFlow)}
                                                </span>
                                            </td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════════════════════════════════════════════════
                TIER 2: FINANCIAL & PORTFOLIO
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier2_financial' && (
                <div className="space-y-5">
                    {/* Granular Breakdown Quick Navigation Banner */}
                    <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                        <div>
                            <p className="text-xs font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                                <CalendarRange className="w-4 h-4 text-amber-700" />
                                <span>Day-by-Day, Month-by-Month Calculations</span>
                            </p>
                            <p className="text-xs text-gray-600 mt-0.5">
                                Calculate how much money was disbursed, repaid, and released across custom date filters.
                            </p>
                        </div>
                        <button
                            onClick={() => setActiveTab('tier_trends')}
                            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs whitespace-nowrap transition-colors flex items-center gap-1.5 self-start sm:self-auto"
                        >
                            <span>Open Day / Month / Year View</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Realized vs Unrealized Interest Banner */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="bg-white p-5 rounded-xl border border-emerald-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-emerald-800 uppercase tracking-wider">
                                    Realized Interest Collected
                                </span>
                                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">
                                    Realized
                                </span>
                            </div>
                            <p className="text-2xl font-black text-emerald-700 mt-2">
                                {fmtCr(financialQ.data?.interest.totalRealizedCollected)}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Exact collected interest from ledger receipts. True cash realized in hand.
                            </p>
                        </div>

                        <div className="bg-white p-5 rounded-xl border border-indigo-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-indigo-800 uppercase tracking-wider">
                                    Unrealized Accrued Interest
                                </span>
                                <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-1.5 py-0.5 rounded">
                                    Accrued
                                </span>
                            </div>
                            <p className="text-2xl font-black text-indigo-700 mt-2">
                                {fmtCr(financialQ.data?.interest.totalUnrealizedAccruedActiveBook)}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Total uncollected interest accrued across live active loans as of today.
                            </p>
                        </div>

                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-gray-700 uppercase tracking-wider">
                                    Live Active Loan Book
                                </span>
                                <span className="text-[10px] bg-gray-100 text-gray-700 font-bold px-1.5 py-0.5 rounded">
                                    Active Principal
                                </span>
                            </div>
                            <p className="text-2xl font-black text-gray-900 mt-2">
                                {fmtCr(financialQ.data?.interest.activePrincipalBook)}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                                Total outstanding principal currently lent out across active pledges.
                            </p>
                        </div>
                    </div>

                    {/* Capital Flow & Liquidity */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                <DollarSign className="w-4 h-4 text-amber-600" />
                                <span>Capital Flow & Liquidity</span>
                            </h3>
                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Total Capital Disbursed</span>
                                    <span className="font-bold text-gray-900">{fmtCr(financialQ.data?.capitalSummary.capitalLent.amount)}</span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Capital Recovered</span>
                                    <span className="font-bold text-emerald-700">+{fmtCr(financialQ.data?.capitalSummary.capitalReceived.amount)}</span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Realized Interest Collected</span>
                                    <span className="font-bold text-emerald-700">+{fmtCr(financialQ.data?.interest.totalRealizedCollected)}</span>
                                </div>
                                <div className="flex justify-between py-2 font-bold text-sm bg-gray-50 px-2.5 rounded">
                                    <span>Net Operational Cash Flow</span>
                                    <span className={(financialQ.data?.capitalSummary.netCashFlow ?? 0) >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                                        {fmtCr(financialQ.data?.capitalSummary.netCashFlow)}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Lending Profit & Loss */}
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                                    <span>Lending Profit & Loss</span>
                                </h3>
                                <span className="text-[10px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-mono">
                                    Operating Margin
                                </span>
                            </div>
                            <div className="space-y-2 text-xs">
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Realized Interest Income</span>
                                    <span className="font-bold text-emerald-700">+{fmtCr(financialQ.data?.profitAndLoss.realizedInterestIncome)}</span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Overdue Penalties & Fees</span>
                                    <span className="font-bold text-emerald-700">+{fmtCr(financialQ.data?.profitAndLoss.feesAndPenalties)}</span>
                                </div>
                                <div className="flex justify-between py-1.5 border-b border-gray-100">
                                    <span className="text-gray-500">Bad Debt Write-Offs (Khatte Me Gaya / Shortfall)</span>
                                    <span className="font-bold text-rose-700">−{fmtINR(financialQ.data?.profitAndLoss.badDebtWriteOffs)}</span>
                                </div>
                                <div className="flex justify-between py-2 font-bold text-sm bg-emerald-50 text-emerald-900 px-2.5 rounded border border-emerald-200">
                                    <span>Net Lending Profit</span>
                                    <span>{fmtCr(financialQ.data?.profitAndLoss.netLendingProfit)}</span>
                                </div>
                            </div>
                            <p className="text-[11px] text-gray-400 italic">
                                * {financialQ.data?.profitAndLoss.disclaimer}
                            </p>
                        </div>
                    </div>

                    {/* Loan-to-Value (LTV) Risk Distribution */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                                    <span>Loan-to-Value (LTV) Risk Distribution (Suraksha Margin)</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Regulatory risk bands based on pledged gold collateral valuation
                                </p>
                            </div>
                            <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full font-semibold">
                                RBI Guideline Threshold: 75%
                            </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                            <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/50">
                                <span className="font-bold text-emerald-800">{financialQ.data?.ltvDistribution.under50.label}</span>
                                <p className="text-lg font-bold text-emerald-900 mt-1">
                                    {financialQ.data?.ltvDistribution.under50.count ?? 0} loans
                                </p>
                                <p className="text-gray-500 mt-0.5">{fmtCr(financialQ.data?.ltvDistribution.under50.principal)}</p>
                            </div>

                            <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/50">
                                <span className="font-bold text-blue-800">{financialQ.data?.ltvDistribution.b50_75.label}</span>
                                <p className="text-lg font-bold text-blue-900 mt-1">
                                    {financialQ.data?.ltvDistribution.b50_75.count ?? 0} loans
                                </p>
                                <p className="text-gray-500 mt-0.5">{fmtCr(financialQ.data?.ltvDistribution.b50_75.principal)}</p>
                            </div>

                            <div className="p-3.5 rounded-lg border border-amber-300 bg-amber-50">
                                <span className="font-bold text-amber-800">{financialQ.data?.ltvDistribution.b75_85.label}</span>
                                <p className="text-lg font-bold text-amber-900 mt-1">
                                    {financialQ.data?.ltvDistribution.b75_85.count ?? 0} loans
                                </p>
                                <p className="text-gray-500 mt-0.5">{fmtCr(financialQ.data?.ltvDistribution.b75_85.principal)}</p>
                            </div>

                            <div className="p-3.5 rounded-lg border border-rose-300 bg-rose-50">
                                <span className="font-bold text-rose-800">{financialQ.data?.ltvDistribution.above85.label}</span>
                                <p className="text-lg font-bold text-rose-900 mt-1">
                                    {financialQ.data?.ltvDistribution.above85.count ?? 0} loans
                                </p>
                                <p className="text-gray-500 mt-0.5">{fmtCr(financialQ.data?.ltvDistribution.above85.principal)}</p>
                            </div>
                        </div>
                    </div>

                    {/* Monthly Trends & Cash Flow Table */}
                    <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between flex-wrap gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <BarChart3 className="w-4 h-4 text-amber-600" />
                                    <span>Trailing 12-Month Performance & Capital Trends</span>
                                </h3>
                                <p className="text-xs text-gray-500">
                                    Historical breakdown of capital lent, principal repaid, collected interest, and closed loans
                                </p>
                            </div>
                            <button
                                onClick={() => setActiveTab('tier_trends')}
                                className="text-xs text-amber-700 hover:text-amber-800 font-bold underline flex items-center gap-1"
                            >
                                <span>Switch to Granular Day / Month / Year View →</span>
                            </button>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200">
                                    <tr>
                                        <th className="py-2.5 px-3.5">Month</th>
                                        <th className="py-2.5 px-3.5 text-right text-amber-900">Capital Lent (₹)</th>
                                        <th className="py-2.5 px-3.5 text-right text-emerald-900">Principal Repaid (₹)</th>
                                        <th className="py-2.5 px-3.5 text-right text-blue-900">Interest (₹)</th>
                                        <th className="py-2.5 px-3.5 text-right text-purple-900">Released (₹)</th>
                                        <th className="py-2.5 px-3.5 text-right font-bold">Net Cash (₹)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 text-gray-800">
                                    {financialQ.data?.monthlyTrends?.map((m) => (
                                        <tr key={m.month} className="hover:bg-gray-50/60">
                                            <td className="py-2.5 px-3.5 font-bold text-gray-900">{m.month}</td>
                                            <td className="py-2.5 px-3.5 text-right text-amber-900 font-semibold">{fmtINR(m.capitalDisbursed)}</td>
                                            <td className="py-2.5 px-3.5 text-right text-emerald-700 font-semibold">+{fmtINR(m.principalReceived)}</td>
                                            <td className="py-2.5 px-3.5 text-right text-blue-700 font-semibold">+{fmtINR(m.collectedInterest)}</td>
                                            <td className="py-2.5 px-3.5 text-right text-purple-900 font-semibold">{fmtINR(m.releasedPrincipal)}</td>
                                            <td className="py-2.5 px-3.5 text-right font-bold">
                                                <span className={`px-2 py-0.5 rounded text-xs ${(m.netCashFlow ?? 0) >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                                                    {(m.netCashFlow ?? 0) >= 0 ? '+' : ''}{fmtINR(m.netCashFlow)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════════════════════════════════════════════════
                TIER 3: GOLD/SILVER & CUSTODY
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier3_custody' && (
                <div className="space-y-5">
                    {/* Collateral Market Value vs Loan Exposure (Margin of Safety) */}
                    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <Scale className="w-5 h-5 text-amber-700" />
                                    <span>Collateral Value vs Total Book Exposure</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Live spot rate benchmark: Gold ₹{custodyQ.data?.marginOfSafety.goldSpotRateUsed}/g, Silver ₹{custodyQ.data?.marginOfSafety.silverSpotRateUsed}/g
                                </p>
                            </div>
                            <div className="px-3 py-1.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs border border-emerald-300 shadow-xs flex items-center gap-1.5 self-start sm:self-auto">
                                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                                <span>Margin of Safety: {custodyQ.data?.marginOfSafety.safetyMarginPercent}% (Suraksha Margin)</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                            <div className="bg-white p-3.5 rounded-lg border border-amber-200">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Gold Pledged (Net)</span>
                                    <span className="text-[10px] text-amber-800 bg-amber-50 px-1 py-0.5 rounded font-bold">Vault Gold</span>
                                </div>
                                <p className="font-extrabold text-lg text-amber-900 mt-1">
                                    {fmtWeight(custodyQ.data?.goldPledged.netWeight)}
                                </p>
                                <p className="text-gray-400 text-[11px] mt-0.5">{custodyQ.data?.goldPledged.count} items</p>
                            </div>

                            <div className="bg-white p-3.5 rounded-lg border border-slate-200">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Silver Pledged (Net)</span>
                                    <span className="text-[10px] text-slate-800 bg-slate-50 px-1 py-0.5 rounded font-bold">Vault Silver</span>
                                </div>
                                <p className="font-extrabold text-lg text-slate-800 mt-1">
                                    {fmtWeight(custodyQ.data?.silverPledged.netWeight)}
                                </p>
                                <p className="text-gray-400 text-[11px] mt-0.5">{custodyQ.data?.silverPledged.count} items</p>
                            </div>

                            <div className="bg-white p-3.5 rounded-lg border border-emerald-200">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Collateral Market Value</span>
                                    <span className="text-[10px] text-emerald-800 bg-emerald-50 px-1 py-0.5 rounded font-bold">Bazar Bhav</span>
                                </div>
                                <p className="font-extrabold text-lg text-emerald-700 mt-1">
                                    {fmtCr(custodyQ.data?.marginOfSafety.totalCollateralMarketValue)}
                                </p>
                                <p className="text-gray-400 text-[11px] mt-0.5">Market liquid value</p>
                            </div>

                            <div className="bg-white p-3.5 rounded-lg border border-rose-200">
                                <div className="flex items-center justify-between">
                                    <span className="text-gray-500">Outstanding Principal</span>
                                    <span className="text-[10px] text-rose-800 bg-rose-50 px-1 py-0.5 rounded font-bold">Total Exposure</span>
                                </div>
                                <p className="font-extrabold text-lg text-rose-700 mt-1">
                                    {fmtCr(custodyQ.data?.marginOfSafety.totalExposurePrincipal)}
                                </p>
                                <p className="text-gray-400 text-[11px] mt-0.5">Active book debt</p>
                            </div>
                        </div>
                    </div>

                    {/* Physical Inventory Vault Walk Reconciliation */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <Vault className="w-4 h-4 text-amber-700" />
                                    <span>Physical Vault Inventory Reconciliation</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Compare database expected packets against physical packet count. Mismatches flag critical exceptions.
                                </p>
                            </div>
                            {custodyQ.data?.physicalReconciliation.variance !== 0 ? (
                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 border border-rose-300 text-rose-700">
                                    🚨 Packet Variance: {custodyQ.data?.physicalReconciliation.variance} (Variance)
                                </span>
                            ) : (
                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 border border-emerald-300 text-emerald-700">
                                    ✓ Vault Packets Verified
                                </span>
                            )}
                        </div>

                        {vaultAuditSuccessMsg && (
                            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                                {vaultAuditSuccessMsg}
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-center gap-3 bg-gray-50/80 p-3.5 rounded-lg border border-gray-200">
                            <div className="text-xs sm:w-60">
                                <p className="text-gray-500">Expected Packets</p>
                                <p className="text-lg font-extrabold text-gray-900 mt-0.5">
                                    {custodyQ.data?.boxes.totalPacketsInVault ?? 0} packets
                                </p>
                            </div>
                            <div className="w-full sm:w-64">
                                <input
                                    type="number"
                                    placeholder="Enter physical count..."
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                    value={physicalPacketsInput}
                                    onChange={(e) => setPhysicalPacketsInput(e.target.value)}
                                />
                            </div>
                            <button
                                onClick={() => {
                                    const count = parseInt(physicalPacketsInput, 10);
                                    if (isNaN(count)) return;
                                    vaultReconMutation.mutate({ actualPhysicalPackets: count });
                                }}
                                disabled={!physicalPacketsInput || vaultReconMutation.isPending}
                                className="w-full sm:w-auto px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold shadow-xs disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                                {vaultReconMutation.isPending ? 'Verifying…' : 'Verify Vault'}
                            </button>
                        </div>
                    </div>

                    {/* 100-Box Occupancy Matrix */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <Box className="w-4 h-4 text-amber-600" />
                                    <span>Vault 100-Box Occupancy Matrix</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Real-time custody density across all 100 physical boxes (RefDocNo % 100 storage rule)
                                </p>
                            </div>
                            <div className="flex items-center gap-3 text-xs">
                                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> 1–20 (Normal)</span>
                                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> 21–30 (Busy)</span>
                                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> &gt;30 (Overloaded)</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-96 overflow-y-auto p-1 border rounded-lg border-gray-100 bg-gray-50/50">
                            {custodyQ.data?.boxes.occupancy.map((b) => (
                                <div
                                    key={b.box}
                                    className={`p-2 rounded text-center border transition-all hover:scale-105 ${
                                        b.status === 'OVERLOADED'
                                            ? 'bg-rose-100 border-rose-300 text-rose-900 font-extrabold shadow-xs'
                                            : b.status === 'BUSY'
                                            ? 'bg-amber-100 border-amber-300 text-amber-900 font-bold'
                                            : b.packetCount > 0
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-medium'
                                            : 'bg-white border-gray-200 text-gray-400'
                                    }`}
                                >
                                    <p className="text-[10px] font-mono leading-none">Box {b.box}</p>
                                    <p className="text-xs font-bold mt-1">{b.packetCount}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════════════════════════════════════════════════
                TIER 4: CUSTOMERS
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier4_customers' && (
                <div className="space-y-5">
                    {/* Top Customer KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <span>Total Borrowers Acquired</span>
                                <span className="text-[10px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded font-bold">Total Customers</span>
                            </div>
                            <p className="text-2xl font-bold text-gray-900 mt-1">
                                {customerQ.data?.acquisition.totalCustomers.toLocaleString('en-IN') ?? 0}
                            </p>
                            <span className="text-xs text-emerald-700 font-semibold mt-1 inline-block">
                                {customerQ.data?.acquisition.kycVerifiedRate}% KYC Verified
                            </span>
                        </div>

                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <span>Missing Mobile Numbers</span>
                                <span className="text-[10px] bg-amber-50 text-amber-800 px-1.5 py-0.5 rounded font-bold">Bina Mobile</span>
                            </div>
                            <p className="text-2xl font-bold text-amber-700 mt-1">
                                {customerQ.data?.kycMissingTracker.missingMobileCount ?? 0}
                            </p>
                            <span className="text-xs text-gray-500 mt-1 inline-block">
                                {customerQ.data?.kycMissingTracker.missingMobilePercent}% of customer base
                            </span>
                        </div>

                        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-gray-500">
                                <span>Missing KYC Documents</span>
                                <span className="text-[10px] bg-rose-50 text-rose-800 px-1.5 py-0.5 rounded font-bold">Adhoora KYC</span>
                            </div>
                            <p className="text-2xl font-bold text-rose-700 mt-1">
                                {customerQ.data?.kycMissingTracker.missingKycDocsCount ?? 0}
                            </p>
                            <span className="text-xs text-gray-500 mt-1 inline-block">
                                {customerQ.data?.kycMissingTracker.missingKycDocsPercent}% pending document upload
                            </span>
                        </div>
                    </div>

                    {/* Top 10 Borrowers (Concentration Risk) */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <Users className="w-4 h-4 text-amber-600" />
                                    <span>Top Borrowers (Concentration Risk)</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Highest outstanding debt exposure across active pledge loans
                                </p>
                            </div>
                            <span className="text-xs text-gray-500">Ranked by Outstanding Principal</span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50 text-gray-600 uppercase border-y border-gray-200 font-semibold">
                                    <tr>
                                        <th className="py-2.5 px-3">Rank</th>
                                        <th className="py-2.5 px-3">Customer</th>
                                        <th className="py-2.5 px-3">Mobile</th>
                                        <th className="py-2.5 px-3">KYC</th>
                                        <th className="py-2.5 px-3 text-center">Active Loans</th>
                                        <th className="py-2.5 px-3 text-right">Outstanding Principal</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {customerQ.data?.topBorrowers.map((b, idx) => (
                                        <tr key={b.id} className="hover:bg-amber-50/40">
                                            <td className="py-2.5 px-3 font-bold text-gray-500">#{idx + 1}</td>
                                            <td className="py-2.5 px-3">
                                                <p className="font-bold text-gray-900">{b.fullName}</p>
                                                <p className="text-[10px] text-gray-400 font-mono">{b.customerCode}</p>
                                            </td>
                                            <td className="py-2.5 px-3 font-mono text-gray-600">{b.mobile || '—'}</td>
                                            <td className="py-2.5 px-3">
                                                <span
                                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                        b.kycStatus === 'VERIFIED'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-amber-100 text-amber-800'
                                                    }`}
                                                >
                                                    {b.kycStatus}
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-bold">{b.activeLoansCount}</td>
                                            <td className="py-2.5 px-3 text-right font-extrabold text-amber-900">
                                                {fmtINR(b.activeExposure)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ════════════════════════════════════════════════════════════════════════════════
                OWNER ACTIVITY
               ════════════════════════════════════════════════════════════════════════════════ */}
            {activeTab === 'tier5_staff' && (
                <div className="space-y-5">
                    {/* Owner collections breakdown */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <CreditCard className="w-4 h-4 text-emerald-600" />
                                    <span>Collection Summary</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Total receipts and mode breakdown recorded by the owner
                                </p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50 text-gray-600 uppercase border-y border-gray-200 font-semibold">
                                    <tr>
                                        <th className="py-2.5 px-3">Recorded by</th>
                                        <th className="py-2.5 px-3">Account type</th>
                                        <th className="py-2.5 px-3 text-center">Receipts (Raseed)</th>
                                        <th className="py-2.5 px-3 text-right">Cash (₹)</th>
                                        <th className="py-2.5 px-3 text-right">UPI (₹)</th>
                                        <th className="py-2.5 px-3 text-right">Bank Transfer (₹)</th>
                                        <th className="py-2.5 px-3 text-right font-bold">Total Collected (₹)</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {staffQ.data?.cashierCollections.map((c) => (
                                        <tr key={c.cashierId} className="hover:bg-gray-50">
                                            <td className="py-2.5 px-3 font-bold text-gray-900">{c.cashierName}</td>
                                            <td className="py-2.5 px-3">
                                                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-700">
                                                    {c.role}
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-center font-semibold">{c.receiptsCount}</td>
                                            <td className="py-2.5 px-3 text-right text-emerald-700">{fmtINR(c.modes.CASH)}</td>
                                            <td className="py-2.5 px-3 text-right text-blue-700">{fmtINR(c.modes.UPI)}</td>
                                            <td className="py-2.5 px-3 text-right text-indigo-700">{fmtINR(c.modes.BANK_TRANSFER)}</td>
                                            <td className="py-2.5 px-3 text-right font-extrabold text-gray-900">{fmtINR(c.totalCollected)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Exceptions & Sensitive Overrides Report */}
                    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-xs">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                    <ShieldAlert className="w-4 h-4 text-amber-600" />
                                    <span>Exceptions & Sensitive Overrides Audit (Vishesh Chhoot & Overrides)</span>
                                </h3>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Biometric fallbacks and concessions confirmed by the owner
                                </p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-gray-50 text-gray-600 uppercase border-y border-gray-200 font-semibold">
                                    <tr>
                                        <th className="py-2.5 px-3">Date & Time</th>
                                        <th className="py-2.5 px-3">Type</th>
                                        <th className="py-2.5 px-3">Borrower</th>
                                        <th className="py-2.5 px-3">Authorized By</th>
                                        <th className="py-2.5 px-3">Reason / Audit Trail</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {staffQ.data?.exceptionsAndOverrides.map((e) => (
                                        <tr key={e.id} className="hover:bg-amber-50/30">
                                            <td className="py-2.5 px-3 text-gray-500 font-mono">
                                                {format(new Date(e.timestamp), 'dd MMM yyyy, HH:mm')}
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                                                    {e.type}
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3">
                                                <span className="font-semibold text-gray-900">{e.customerName}</span>
                                                <span className="text-[10px] text-gray-400 font-mono ml-1.5">({e.customerCode})</span>
                                            </td>
                                            <td className="py-2.5 px-3 text-gray-600 font-mono">{e.authorizedById}</td>
                                            <td className="py-2.5 px-3 text-gray-700 italic">{e.reason}</td>
                                        </tr>
                                    ))}
                                    {(!staffQ.data?.exceptionsAndOverrides || staffQ.data.exceptionsAndOverrides.length === 0) && (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-gray-400 italic">
                                                No manual overrides recorded in this period.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function ReportsPage() {
    return (
        <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading reports…</div>}>
            <ReportsPageContent />
        </Suspense>
    );
}

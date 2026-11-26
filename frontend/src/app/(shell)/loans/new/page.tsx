"use client";

import * as React from "react";
import { useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  UserPlus,
  X,
  Check,
  AlertCircle,
  Plus,
  Trash2,
  Printer,
  RotateCcw,
  Coins,
  Gem,
  ArrowRight,
  Phone,
  MapPin,
  ExternalLink,
  Lock,
  Unlock,
  User,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { LendingLimit } from "@/components/loans/LendingLimit";

import { getCustomers } from "@/lib/api/customers";
import {
  counterOriginateLoan,
  type CounterJewelleryItemDto,
  type CounterOriginationResponse,
} from "@/lib/api/loans";
import { getPledgeAgreementPdfUrl } from "@/lib/api/documents";
import type { Customer } from "@/lib/api/types";

// Standard Karat / Purity options
const PURITY_OPTIONS = [
  { label: "22K (91.6% Hallmark)", karat: "22K", fineness: 91.6 },
  { label: "24K (99.9% Pure Gold)", karat: "24K", fineness: 99.9 },
  { label: "20K (83.3% Traditional)", karat: "20K", fineness: 83.3 },
  { label: "18K (75.0% Studded)", karat: "18K", fineness: 75.0 },
  { label: "14K (58.5% Low Karat)", karat: "14K", fineness: 58.5 },
  { label: "Silver 92.5% (Fine Chandi)", karat: "92.5%", fineness: 92.5 },
  { label: "Silver 70.0% (Payal / Bichhiya)", karat: "70%", fineness: 70.0 },
  { label: "Silver 50.0% (Utensils / Kada)", karat: "50%", fineness: 50.0 },
];

const ITEM_PRESETS = [
  "42 Mani, 1 Pendal Pot",
  "Gold Chain",
  "Gold Kangan / Bangles",
  "Gold Ring / Anguthi",
  "Gold Jhumka / Earrings",
  "Gold Mangalsutra",
  "Gold Necklace / Haar",
  "Silver Payal / Anklet",
];

interface CollateralRowState {
  id: string;
  metalType: "GOLD" | "SILVER";
  category: string;
  description: string;
  quantity: number;
  grossWeight: number | "";
  stoneWeight: number | "";
  netWeight: number | "";
  purityKarat: string;
  fineness: number;
  valuationRate: number | "";
  fineWeight: number | "";
  valuation: number | "";
}

interface ToastMessage {
  id: string;
  message: string;
  title?: string;
  type: "error" | "success" | "warning" | "info";
}

function createDefaultRow(idNum: number): CollateralRowState {
  return {
    id: `row-${idNum}-${Date.now()}`,
    metalType: "GOLD",
    category: "Pot / Mani",
    description: "42 Mani, 1 Pendal Pot",
    quantity: 1,
    grossWeight: "",
    stoneWeight: 0,
    netWeight: "",
    purityKarat: "22K",
    fineness: 91.6,
    valuationRate: "",
    fineWeight: "",
    valuation: "",
  };
}

function fmtINR(val?: number | null): string {
  if (val == null) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

function deriveBoxNumber(customerCode?: string | null): string {
  if (!customerCode) return "Box 1";
  const match = customerCode.match(/\d+$/);
  if (!match) return "Box 1";
  const num = parseInt(match[0], 10);
  if (isNaN(num)) return "Box 1";
  const remainder = num % 100;
  const boxNum = remainder === 0 ? 100 : remainder;
  return `Box ${boxNum}`;
}

export default function CounterOriginationPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const chitthiPrintRef = useRef<HTMLDivElement>(null);

  // ─── Toasts State ───────────────────
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (
    message: string,
    type: "error" | "success" | "warning" | "info" = "error",
    title?: string,
  ) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, title, type }]);
    setTimeout(() => {
      setToasts((current) => current.filter((t) => t.id !== id));
    }, 3600);
  };

  const removeToast = (id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  };

  // ─── Customer Selection / Directory ─────────────────────────
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE_DUE" | "NIL"
  >("ALL");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );

  // Zero-Rewrite Direct Inputs
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerMobile, setBorrowerMobile] = useState("");
  const [borrowerGuardian, setBorrowerGuardian] = useState("");
  const [borrowerCity, setBorrowerCity] = useState("");

  // Reference & Header Fields
  const [legacyPledgeNo, setLegacyPledgeNo] = useState("");
  const [startDate, setStartDate] = useState<string>(
    () => new Date().toISOString().split("T")[0],
  );
  const [paymentMode, setPaymentMode] = useState<
    "CASH" | "BANK_TRANSFER" | "UPI"
  >("CASH");
  const [packetBoxNo, setPacketBoxNo] = useState<string>("Box 1");
  const [isBoxUnlocked, setIsBoxUnlocked] = useState<boolean>(false);

  // Financial Terms
  const [principalAmount, setPrincipalAmount] = useState<number | "">(50000);
  const [lendingLimit, setLendingLimit] = useState("");
  const [interestRatePm, setInterestRatePm] = useState<number | "">(2.5);
  const [deductFirstMonthInterest, setDeductFirstMonthInterest] =
    useState<boolean>(false);
  const [tenureMonths, setTenureMonths] = useState<number>(12);
  const [notes, setNotes] = useState<string>("Counter verified.");

  // Collateral Rows
  const [collateralRows, setCollateralRows] = useState<CollateralRowState[]>([
    createDefaultRow(1),
  ]);

  // Submission & Modals
  const [submissionResult, setSubmissionResult] =
    useState<CounterOriginationResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Fetch Directory
  const { data: customerData, isLoading: isLoadingCustomers } = useQuery({
    queryKey: ["origination-customers", directoryQuery, statusFilter],
    queryFn: () =>
      getCustomers({
        q: directoryQuery || undefined,
        statusFilter: statusFilter,
        sortBy: "fullName",
        sortOrder: "asc",
        limit: 100,
      }),
  });

  const customers: Customer[] = customerData?.items ?? [];

  // Select Customer
  const handleSelectCustomer = (c: Customer) => {
    if (selectedCustomer?.id !== c.id) setLendingLimit("");
    setSelectedCustomer(c);
    setBorrowerName(c.fullName);
    setBorrowerMobile(c.mobile || "");
    setBorrowerGuardian(c.guardianName || "");
    setBorrowerCity(c.city || "");
    if (!isBoxUnlocked) {
      setPacketBoxNo(deriveBoxNumber(c.customerCode));
    }
    showToast(`Loaded ${c.fullName}`, "info", "Customer Selected");
  };

  // Direct Entry Clear
  const handleClearToDirectEntry = () => {
    setLendingLimit("");
    setSelectedCustomer(null);
    setBorrowerName("");
    setBorrowerMobile("");
    setBorrowerGuardian("");
    setBorrowerCity("");
    if (!isBoxUnlocked) {
      setPacketBoxNo("Box 1");
    }
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
    showToast(
      "Direct entry mode: Type directly to register on-the-fly.",
      "info",
      "Direct Entry",
    );
  };

  // Collateral Row Updates
  const handleUpdateRow = (
    index: number,
    patch: Partial<CollateralRowState>,
  ) => {
    setCollateralRows((prev) => {
      const next = [...prev];
      const current = { ...next[index], ...patch };

      if ("grossWeight" in patch || "stoneWeight" in patch) {
        const g = Number(current.grossWeight) || 0;
        const s = Number(current.stoneWeight) || 0;
        current.netWeight = Math.max(0, Math.round((g - s) * 1000) / 1000);
      }

      if ("metalType" in patch) {
        current.purityKarat = current.metalType === "GOLD" ? "22K" : "92.5%";
      }
      if ("purityKarat" in patch || "metalType" in patch) {
        const matched = PURITY_OPTIONS.find(
          (p) => p.karat === current.purityKarat,
        );
        if (matched) {
          current.fineness = matched.fineness;
          current.valuationRate = "";
        }
      }

      const net = Number(current.netWeight) || 0;
      const fineness = Number(current.fineness) || 91.6;
      current.fineWeight = Math.round(net * (fineness / 100) * 1000) / 1000;

      if (
        "grossWeight" in patch ||
        "stoneWeight" in patch ||
        "netWeight" in patch ||
        "valuationRate" in patch ||
        "purityKarat" in patch ||
        "metalType" in patch
      ) {
        const rate = Number(current.valuationRate) || 0;
        current.valuation = Math.round(net * rate);
      }

      next[index] = current;
      return next;
    });
  };

  const handleAddRow = () => {
    setCollateralRows((prev) => [...prev, createDefaultRow(prev.length + 1)]);
  };

  const handleRemoveRow = (index: number) => {
    if (collateralRows.length <= 1) return;
    setCollateralRows((prev) => prev.filter((_, i) => i !== index));
  };

  // Computed Totals
  const totals = useMemo(() => {
    let totalGross = 0;
    let totalStone = 0;
    let totalNet = 0;
    let totalFine = 0;
    let totalValuation = 0;
    let totalQty = 0;

    for (const row of collateralRows) {
      const qty = Number(row.quantity) || 1;
      const gross = Number(row.grossWeight) || 0;
      const stone = Number(row.stoneWeight) || 0;
      const net = Number(row.netWeight) || 0;
      const fineness = Number(row.fineness) || 91.6;
      const fine = net * (fineness / 100);
      const val = Number(row.valuation) || 0;

      totalQty += qty;
      totalGross += gross;
      totalStone += stone;
      totalNet += net;
      totalFine += fine;
      totalValuation += val;
    }

    const ltvRatio =
      totalValuation > 0 && principalAmount
        ? (Number(principalAmount) / totalValuation) * 100
        : 0;

    return {
      totalQty,
      totalGross: Math.round(totalGross * 1000) / 1000,
      totalStone: Math.round(totalStone * 1000) / 1000,
      totalNet: Math.round(totalNet * 1000) / 1000,
      totalFine: Math.round(totalFine * 1000) / 1000,
      totalValuation: Math.round(totalValuation),
      ltvRatio: Math.round(ltvRatio * 10) / 10,
    };
  }, [collateralRows, principalAmount]);

  const calculatedAdvanceInterest = useMemo(() => {
    if (!deductFirstMonthInterest || !principalAmount || !interestRatePm)
      return 0;
    return Math.round((Number(principalAmount) * Number(interestRatePm)) / 100);
  }, [deductFirstMonthInterest, principalAmount, interestRatePm]);

  const netCashToDisburse = useMemo(() => {
    const p = Number(principalAmount) || 0;
    return Math.max(0, p - calculatedAdvanceInterest);
  }, [principalAmount, calculatedAdvanceInterest]);

  // Reset
  const handleResetForm = () => {
    setLendingLimit("");
    setSelectedCustomer(null);
    setBorrowerName("");
    setBorrowerMobile("");
    setBorrowerGuardian("");
    setBorrowerCity("");
    setPrincipalAmount(50000);
    setInterestRatePm(2.5);
    setDeductFirstMonthInterest(false);
    setCollateralRows([createDefaultRow(1)]);
    setPacketBoxNo("Box 1");
    setIsBoxUnlocked(false);
    setLegacyPledgeNo("");
    setSubmissionResult(null);
    showToast("Form reset", "info", "Cleared");
  };

  // Submit
  const handleSubmitLoan = async () => {
    if (!selectedCustomer && !borrowerName.trim()) {
      showToast(
        "Enter borrower name or pick an existing customer from the list.",
        "warning",
        "Borrower Required",
      );
      nameInputRef.current?.focus();
      return;
    }

    if (!selectedCustomer && !borrowerMobile.trim()) {
      showToast("Enter 10-digit mobile number.", "warning", "Mobile Required");
      return;
    }

    if (!principalAmount || Number(principalAmount) <= 0) {
      showToast(
        "Enter a valid loan sanction amount.",
        "warning",
        "Invalid Amount",
      );
      return;
    }

    for (let i = 0; i < collateralRows.length; i++) {
      const r = collateralRows[i];
      if (!r.description.trim()) {
        showToast(
          `Item #${i + 1}: Enter ornament description.`,
          "error",
          "Missing Description",
        );
        return;
      }
      if (
        Number(r.valuationRate) <= 0 ||
        Number(r.netWeight) <= 0 ||
        Number(r.stoneWeight) < 0 ||
        Number(r.valuation) <= 0
      ) {
        showToast(
          "Enter valid weights and the shop rate for item #" + (i + 1),
          "warning",
          "Check valuation",
        );
        return;
      }
      if (!r.grossWeight || Number(r.grossWeight) <= 0) {
        showToast(
          `Item #${i + 1}: Enter gross weight in grams.`,
          "error",
          "Gross Weight Required",
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const itemsDto: CounterJewelleryItemDto[] = collateralRows.map((r) => ({
        metalType: r.metalType,
        category: r.category || "Gold Ornament",
        description: r.description.trim(),
        quantity: Number(r.quantity) || 1,
        grossWeight: Number(r.grossWeight),
        stoneWeight: Number(r.stoneWeight) || 0,
        netWeight: Number(r.netWeight),
        purityKarat: r.purityKarat,
        fineness: Number(r.fineness) || 91.6,
        valuationRate: Number(r.valuationRate),
        valuation: Number(r.valuation) || 0,
      }));

      const annualRate = (Number(interestRatePm) || 2.5) * 12;

      const res = await counterOriginateLoan({
        customerId: selectedCustomer?.id,
        customerFullName: !selectedCustomer ? borrowerName.trim() : undefined,
        customerMobile: !selectedCustomer ? borrowerMobile.trim() : undefined,
        customerGuardianName: !selectedCustomer
          ? borrowerGuardian.trim() || undefined
          : undefined,
        customerCity: !selectedCustomer
          ? borrowerCity.trim() || undefined
          : undefined,
        legacyPledgeNo: legacyPledgeNo.trim() || undefined,
        principalAmount: Number(principalAmount),
        interestRate: annualRate,
        interestType: "MONTHLY_SIMPLE",
        sanctionedDate: startDate
          ? new Date(startDate).toISOString()
          : new Date().toISOString(),
        tenureMonths: Number(tenureMonths) || 12,
        deductFirstMonthInterest,
        storageLocationLabel: packetBoxNo.trim() || "Safe 1, Box 1",
        paymentMode,
        notes: notes || undefined,
        jewelleryItems: itemsDto,
      });

      setSubmissionResult(res);
      setIsPrintModalOpen(true);
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["origination-customers"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      showToast(
        `Pledge ${res.loanCode} created! Box: ${res.storageLocation}`,
        "success",
        "Saved",
      );
    } catch (err: any) {
      showToast(err?.message || "Failed to disburse pledge.", "error", "Error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-slate-100 font-sans text-slate-800 antialiased overflow-hidden">
      {/* ─── TOAST NOTIFICATIONS ────────────────────────────── */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-1.5 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg shadow-lg border text-xs ${
              t.type === "error"
                ? "bg-red-900 border-red-700 text-white"
                : t.type === "warning"
                  ? "bg-amber-900 border-amber-700 text-white"
                  : t.type === "success"
                    ? "bg-emerald-900 border-emerald-700 text-white"
                    : "bg-slate-900 border-slate-700 text-white"
            }`}
          >
            <div className="flex items-center gap-2">
              {t.type === "error" && (
                <AlertCircle className="w-4 h-4 text-red-400" />
              )}
              {t.type === "success" && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              )}
              {t.type === "warning" && (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              {t.type === "info" && <Info className="w-4 h-4 text-sky-400" />}
              <span className="font-medium">{t.message}</span>
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-white/60 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* ─── COMPACT APPLICATION TOOLBAR ─────────────────────── */}
      <header className="bg-slate-900 text-white px-4 py-2 flex items-center justify-between shrink-0 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded bg-amber-500 text-slate-950 flex items-center justify-center font-bold text-xs">
            RJ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white">
                Current Year Pledge Desk (Form No 1 Rule 15)
              </h1>
              <span className="text-[10px] font-mono font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30 px-1.5 py-0.2 rounded">
                [F1]
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Radhika Jewellers • Rapid Counter Desk
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/closures/form9"
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition"
          >
            <ArrowRight className="w-3 h-3" /> [F2] Sod Return (Form 9)
          </Link>
          <button
            type="button"
            onClick={handleResetForm}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium flex items-center gap-1 border border-slate-700 transition"
          >
            <RotateCcw className="w-3 h-3 text-slate-400" /> Reset
          </button>
        </div>
      </header>

      {/* ─── MAIN 2-COLUMN VIEWPORT (NO OUTER SCROLL) ─────────── */}
      <main className="flex-1 flex overflow-hidden">
        {/* ═══════════════════════════════════════════════════════
                    LEFT 75%: COMPACT INTEGRATED WORKSPACE
                ═══════════════════════════════════════════════════════ */}
        <div className="flex-1 flex flex-col p-3 gap-2 overflow-y-auto">
          {/* SECTION 1: TOP REFERENCE BAR & BORROWER DETAILS */}
          <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-2xs space-y-2.5">
            {/* Reference Row */}
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Serial number / गिरवी क्र.
                </label>
                <input
                  type="text"
                  placeholder="Assigned on save"
                  value={legacyPledgeNo}
                  onChange={(e) => setLegacyPledgeNo(e.target.value)}
                  className="w-full px-2 py-1 bg-amber-50/60 border border-amber-300 rounded font-mono font-bold text-amber-950 text-xs focus:outline-none focus:border-amber-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Voucher Date / दिनांक
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs text-slate-900 focus:outline-none focus:border-slate-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Payment Mode / प्रकार
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as any)}
                  className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-semibold text-slate-800 focus:outline-none"
                >
                  <option value="CASH">CASH (रोकड)</option>
                  <option value="BANK_TRANSFER">BANK TRANSFER (बँक)</option>
                  <option value="UPI">UPI (ऑनलाईन)</option>
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Safe Box
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsBoxUnlocked(!isBoxUnlocked)}
                    className="text-[10px] text-amber-700 hover:underline"
                  >
                    {isBoxUnlocked ? "Lock" : "Edit"}
                  </button>
                </div>
                <input
                  type="text"
                  value={packetBoxNo}
                  readOnly={!isBoxUnlocked}
                  onChange={(e) => setPacketBoxNo(e.target.value)}
                  className={`w-full px-2 py-1 rounded text-xs font-mono font-bold ${
                    isBoxUnlocked
                      ? "bg-white border border-amber-400 text-amber-900"
                      : "bg-slate-100 border border-slate-200 text-slate-700"
                  }`}
                />
              </div>
            </div>

            {/* Borrower Inline Details (Zero-Rewrite) */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Borrower Information
                  </span>
                  {selectedCustomer ? (
                    <span className="text-[10px] font-mono font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded border border-emerald-300">
                      Existing: {selectedCustomer.customerCode}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500 italic">
                      (Direct type registers to Khata automatically)
                    </span>
                  )}
                </div>

                {selectedCustomer && (
                  <button
                    type="button"
                    onClick={handleClearToDirectEntry}
                    className="text-[11px] text-rose-600 hover:underline font-semibold"
                  >
                    Clear / Type New Customer
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-3 text-xs">
                <div>
                  <input
                    ref={nameInputRef}
                    type="text"
                    value={borrowerName}
                    onChange={(e) => {
                      setBorrowerName(e.target.value);
                      if (selectedCustomer) setSelectedCustomer(null);
                    }}
                    placeholder="Full Name *"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <input
                    type="tel"
                    maxLength={10}
                    value={borrowerMobile}
                    onChange={(e) =>
                      setBorrowerMobile(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="Mobile (10 digits) *"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-mono font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    value={borrowerGuardian}
                    onChange={(e) => setBorrowerGuardian(e.target.value)}
                    placeholder="Father / Guardian Name"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    value={borrowerCity}
                    onChange={(e) => setBorrowerCity(e.target.value)}
                    placeholder="City / Village (e.g. Sangamner)"
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Financial Terms Strip */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-4 gap-3 text-xs items-center">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Principal Loan Amount (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-bold text-amber-700">
                    ₹
                  </span>
                  <input
                    type="number"
                    value={principalAmount}
                    onChange={(e) =>
                      setPrincipalAmount(
                        e.target.value === "" ? "" : Number(e.target.value),
                      )
                    }
                    placeholder="50000"
                    className="w-full pl-6 pr-2 py-1.5 bg-amber-50/40 border border-amber-300 rounded font-mono font-bold text-slate-900 focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Monthly Interest %
                </label>
                <input
                  type="number"
                  step="0.05"
                  value={interestRatePm}
                  onChange={(e) =>
                    setInterestRatePm(
                      e.target.value === "" ? "" : Number(e.target.value),
                    )
                  }
                  placeholder="2.5"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-mono font-semibold text-slate-900 focus:outline-none focus:border-slate-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Tenure (Months)
                </label>
                <input
                  type="number"
                  value={tenureMonths}
                  onChange={(e) =>
                    setTenureMonths(Number(e.target.value) || 12)
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-mono text-slate-900 focus:outline-none focus:border-slate-500"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded p-1.5 flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deductFirstMonthInterest}
                    onChange={(e) =>
                      setDeductFirstMonthInterest(e.target.checked)
                    }
                    className="w-3.5 h-3.5 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
                  />
                  <span className="text-[11px] font-semibold text-slate-700">
                    Deduct 1st Mo Int
                  </span>
                </label>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block">
                    Net Disbursed
                  </span>
                  <span className="font-mono font-bold text-emerald-700 text-xs">
                    {fmtINR(netCashToDisburse)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: COLLATERAL ORNAMENTS GRID */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-2xs flex-1 flex flex-col min-h-0">
            {/* Table Header & Presets */}
            <div className="p-2 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/50">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold uppercase text-slate-600 mr-1">
                  Presets:
                </span>
                {ITEM_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      const last = collateralRows.length - 1;
                      handleUpdateRow(last, {
                        description: p,
                        category: p.includes("Pot")
                          ? "Pot / Mani"
                          : "Ornaments",
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-white hover:bg-amber-50 border border-slate-200 text-slate-700 text-[11px] font-medium transition"
                  >
                    + {p}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleAddRow}
                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            {/* Scrollable Table Area */}
            <div className="flex-1 overflow-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200 text-[11px]">
                  <tr>
                    <th className="py-1.5 px-2 w-8 text-center">#</th>
                    <th className="py-1.5 px-2 w-20">Metal</th>
                    <th className="py-1.5 px-2">Description</th>
                    <th className="py-1.5 px-2 w-14 text-center">Qty</th>
                    <th className="py-1.5 px-2 w-20 text-right">Gross (g)</th>
                    <th className="py-1.5 px-2 w-16 text-right">Less (g)</th>
                    <th className="py-1.5 px-2 w-20 text-right">Net Wt</th>
                    <th className="py-1.5 px-2 w-28">Purity</th>
                    <th className="py-1.5 px-2 w-20 text-right">Fine (g)</th>
                    <th className="py-1.5 px-2 w-20 text-right">Rate/g</th>
                    <th className="py-1.5 px-2 w-24 text-right">Valuation</th>
                    <th className="py-1.5 px-1 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collateralRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-1 px-2 text-center text-slate-400 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-1 px-2">
                        <select
                          value={row.metalType}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              metalType: e.target
                                .value as CollateralRowState["metalType"],
                            })
                          }
                          className="w-full py-0.5 px-1 bg-white border border-slate-200 rounded text-xs"
                        >
                          <option value="GOLD">Gold</option>
                          <option value="SILVER">Silver</option>
                        </select>
                      </td>
                      <td className="py-1 px-2">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              description: e.target.value,
                            })
                          }
                          className="w-full py-0.5 px-1.5 bg-white border border-slate-200 rounded text-xs text-slate-900"
                        />
                      </td>
                      <td className="py-1 px-2 text-center">
                        <input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              quantity: Number(e.target.value) || 1,
                            })
                          }
                          className="w-12 py-0.5 px-1 text-center bg-white border border-slate-200 rounded text-xs font-mono"
                        />
                      </td>
                      <td className="py-1 px-2 text-right">
                        <input
                          type="number"
                          step="0.001"
                          value={row.grossWeight}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              grossWeight:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value),
                            })
                          }
                          placeholder="0.000"
                          className="w-16 py-0.5 px-1 text-right bg-white border border-slate-200 rounded text-xs font-mono font-bold text-slate-900"
                        />
                      </td>
                      <td className="py-1 px-2 text-right">
                        <input
                          type="number"
                          step="0.001"
                          value={row.stoneWeight}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              stoneWeight:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value),
                            })
                          }
                          placeholder="0"
                          className="w-14 py-0.5 px-1 text-right bg-white border border-slate-200 rounded text-xs font-mono text-slate-600"
                        />
                      </td>
                      <td className="py-1 px-2 text-right font-mono font-bold text-amber-900">
                        {Number(row.netWeight || 0).toFixed(3)}
                      </td>
                      <td className="py-1 px-2">
                        <select
                          value={row.purityKarat}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              purityKarat: e.target.value,
                            })
                          }
                          className="w-full py-0.5 px-1 bg-white border border-slate-200 rounded text-xs"
                        >
                          {PURITY_OPTIONS.filter(
                            (p) =>
                              p.karat.endsWith("K") ===
                              (row.metalType === "GOLD"),
                          ).map((p) => (
                            <option key={p.karat} value={p.karat}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1 px-2 text-right font-mono text-emerald-800">
                        {Number(row.fineWeight || 0).toFixed(3)}
                      </td>
                      <td className="py-1 px-2 text-right">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          aria-label={`Rate per net gram for item ${idx + 1}`}
                          placeholder="₹/g"
                          value={row.valuationRate}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              valuationRate:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value),
                            })
                          }
                          className="w-16 py-0.5 px-1 text-right bg-white border border-slate-200 rounded text-xs font-mono"
                        />
                      </td>
                      <td className="py-1 px-2 text-right font-mono font-bold text-slate-900">
                        {fmtINR(Number(row.valuation || 0))}
                      </td>
                      <td className="py-1 px-1 text-center">
                        {collateralRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Dense Summary Strip */}
            <div className="bg-slate-50 border-t border-slate-200 px-3 py-1.5 flex items-center justify-between text-xs font-semibold shrink-0">
              <div className="flex items-center gap-4 text-slate-700">
                <span>
                  Total Qty: <b className="font-mono">{totals.totalQty}</b>
                </span>
                <span>
                  Gross Wt:{" "}
                  <b className="font-mono text-slate-900">
                    {totals.totalGross.toFixed(3)}g
                  </b>
                </span>
                <span>
                  Net Wt:{" "}
                  <b className="font-mono text-amber-900">
                    {totals.totalNet.toFixed(3)}g
                  </b>
                </span>
                <span>
                  Fine Wt:{" "}
                  <b className="font-mono text-emerald-900">
                    {totals.totalFine.toFixed(3)}g
                  </b>
                </span>
                <span>
                  LTV: <b className="font-mono">{totals.ltvRatio}%</b>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span>
                  Valuation:{" "}
                  <b className="font-mono text-slate-950">
                    {fmtINR(totals.totalValuation)}
                  </b>
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 3: BOTTOM DISBURSAL ACTION BAR */}
          <LendingLimit
            percent={lendingLimit}
            onChange={setLendingLimit}
            valuation={totals.totalValuation}
            appraisalComplete={collateralRows.every(
              (row) =>
                Number(row.valuation) > 0 && Number(row.stoneWeight) >= 0,
            )}
            principal={Number(principalAmount)}
          />
          <div className="bg-white border border-slate-200 rounded-lg p-2.5 shadow-2xs flex items-center justify-between shrink-0">
            <div className="flex items-center gap-5 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 uppercase block">
                  Sanctioned
                </span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {fmtINR(Number(principalAmount) || 0)}
                </span>
              </div>
              {deductFirstMonthInterest && (
                <div>
                  <span className="text-[10px] text-amber-700 uppercase block">
                    Upfront 1st Mo Int
                  </span>
                  <span className="font-mono font-bold text-amber-800 text-sm">
                    - {fmtINR(calculatedAdvanceInterest)}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[10px] text-emerald-800 uppercase font-bold block">
                  Net Cash Disbursed
                </span>
                <span className="font-mono font-black text-emerald-700 text-lg">
                  {fmtINR(netCashToDisburse)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetForm}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
              >
                Clear (Esc)
              </button>
              <button
                type="button"
                onClick={handleSubmitLoan}
                disabled={isSubmitting}
                className="px-5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition disabled:opacity-50 flex items-center gap-1.5"
              >
                <Coins className="w-4 h-4" />
                {isSubmitting
                  ? "Originating…"
                  : "Disburse & Print Chitthi [F1]"}
              </button>
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════════
                    RIGHT 25%: COMPACT PERSISTENT CUSTOMER DIRECTORY (PHOTO 1 & 5)
                ═══════════════════════════════════════════════════════ */}
        <div className="w-80 border-l border-slate-200 bg-white flex flex-col shrink-0">
          {/* Header */}
          <div className="p-2.5 border-b border-slate-200 space-y-2 shrink-0 bg-slate-50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Customer Directory
              </span>
              <button
                type="button"
                onClick={handleClearToDirectEntry}
                className="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold"
              >
                + Direct New
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
                placeholder="Search A-Z Name, Phone, City..."
                className="w-full pl-8 pr-2 py-1 bg-white border border-slate-200 rounded text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Compact Tabs */}
            <div className="flex rounded bg-slate-200/80 p-0.5 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className={`flex-1 py-0.5 rounded transition ${
                  statusFilter === "ALL"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                ALL
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("ACTIVE_DUE")}
                className={`flex-1 py-0.5 rounded transition ${
                  statusFilter === "ACTIVE_DUE"
                    ? "bg-white text-amber-900 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                ACTIVE
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("NIL")}
                className={`flex-1 py-0.5 rounded transition ${
                  statusFilter === "NIL"
                    ? "bg-white text-emerald-900 shadow-2xs"
                    : "text-slate-600"
                }`}
              >
                NIL (CHUKTA)
              </button>
            </div>
          </div>

          {/* Customer List (Photo 1 & 5 High Density) */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {isLoadingCustomers ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Loading directory…
              </div>
            ) : customers.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching customers
              </div>
            ) : (
              customers.map((c) => {
                const isSelected = selectedCustomer?.id === c.id;
                const isNil = c.isNil || Number(c.activeBalance || 0) === 0;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectCustomer(c)}
                    className={`px-2.5 py-1.5 cursor-pointer text-xs transition-colors ${
                      isSelected
                        ? "bg-amber-100 text-amber-950 font-bold border-l-4 border-amber-600"
                        : "hover:bg-slate-50 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold truncate">
                        {c.fullName}
                      </span>
                      {isNil ? (
                        <span className="text-[9px] font-bold font-mono bg-emerald-100 text-emerald-800 px-1 py-0.2 rounded border border-emerald-200 shrink-0">
                          NIL
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold font-mono bg-amber-50 text-amber-900 px-1 py-0.2 rounded border border-amber-200 shrink-0">
                          ₹
                          {Math.round(c.activeBalance || 0).toLocaleString(
                            "en-IN",
                          )}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mt-0.5">
                      <span>
                        {c.mobile || "—"} {c.city ? `• ${c.city}` : ""}
                      </span>
                      <span className="font-mono text-slate-400">
                        {c.customerCode}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* ─── SUCCESS & PRINT MODAL ───────────────────────────── */}
      {isPrintModalOpen && submissionResult && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-2xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="bg-emerald-600 px-4 py-3 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                <h3 className="text-sm font-bold">
                  Pledge Disbursed Successfully
                </h3>
              </div>
              <button
                onClick={() => setIsPrintModalOpen(false)}
                className="text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="bg-emerald-50 border border-emerald-200 rounded p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">Borrower:</span>
                  <span className="font-bold text-slate-900">
                    {borrowerName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Loan number</span>
                  <b>{submissionResult.loanCode}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Serial number:</span>
                  <span className="font-mono font-bold text-amber-900">
                    {submissionResult.legacyPledgeNo}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Safe Storage:</span>
                  <span className="font-mono font-bold text-emerald-800 bg-white px-1.5 py-0.5 rounded border border-emerald-300">
                    {submissionResult.storageLocation}
                  </span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-1.5">
                  <span className="text-slate-700 font-semibold">
                    Net Cash Handed Over:
                  </span>
                  <span className="font-mono font-bold text-emerald-950 text-sm">
                    {fmtINR(submissionResult.netCashDisbursed)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded transition flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4" /> Print Form No 1 Pouch Chitthi
                  (पावती)
                </button>
                <a
                  href={getPledgeAgreementPdfUrl(submissionResult.loanId)}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded transition text-center flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> View Form 1 Legal
                  Agreement PDF
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setIsPrintModalOpen(false);
                    handleResetForm();
                  }}
                  className="w-full py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs rounded transition"
                >
                  Start Next Pledge Booking
                </button>
              </div>
            </div>

            {/* Hidden Printable Form 1 Pouch Chitthi */}
            <div
              className="hidden print:block fixed inset-0 bg-white p-6 z-[9999]"
              ref={chitthiPrintRef}
            >
              <div className="max-w-md mx-auto border-2 border-black p-4 text-black text-xs font-serif leading-tight">
                <div className="text-center border-b pb-2 mb-2">
                  <h2 className="text-base font-bold uppercase">
                    Radhika Jewellers
                  </h2>
                  <p className="text-[10px]">
                    Licensed Pawnbroker &amp; Jewellers
                  </p>
                  <p className="text-[10px]">
                    Form No 1 (Rule 15) Maharashtra Money Lenders Act
                  </p>
                  <p className="text-xs font-bold mt-1">
                    PLEDGE POUCH CHITTHI (तारण पावती)
                  </p>
                </div>
                <div className="space-y-1 mb-3">
                  <div className="flex justify-between">
                    <span>
                      Serial number: <b>{submissionResult.legacyPledgeNo}</b>
                    </span>
                    <span>
                      Date: <b>{startDate}</b>
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Loan Code: <b>{submissionResult.loanCode}</b>
                    </span>
                    <span>
                      Safe Box: <b>{submissionResult.storageLocation}</b>
                    </span>
                  </div>
                  <div>
                    Borrower: <b>{borrowerName}</b>
                  </div>
                  <div>
                    Mobile: <b>{borrowerMobile}</b> | City:{" "}
                    <b>{borrowerCity || "—"}</b>
                  </div>
                  <div>
                    Principal: <b>{fmtINR(submissionResult.principalAmount)}</b>
                  </div>
                  <div>
                    Net Disbursed:{" "}
                    <b>{fmtINR(submissionResult.netCashDisbursed)}</b>
                  </div>
                  <div>
                    Monthly Rate: <b>{interestRatePm}% p.m.</b>
                  </div>
                </div>
                <div className="border-t border-b py-1 mb-2">
                  <p className="font-bold text-[10px]">PLEDGED ORNAMENTS:</p>
                  {collateralRows.map((r, i) => (
                    <div key={i} className="flex justify-between text-[10px]">
                      <span>
                        {r.description} ({r.purityKarat}) x {r.quantity}
                      </span>
                      <span>Net: {Number(r.netWeight || 0).toFixed(3)}g</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-bold text-[10px] border-t mt-1 pt-0.5">
                    <span>Total Net Weight:</span>
                    <span>
                      {totals.totalNet.toFixed(3)}g (Fine:{" "}
                      {totals.totalFine.toFixed(3)}g)
                    </span>
                  </div>
                </div>
                <div className="flex justify-between text-[10px] mt-8 pt-4 border-t">
                  <div>Borrower Signature</div>
                  <div>Pawnbroker Stamp / Sign</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

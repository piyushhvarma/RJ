"use client";

import * as React from "react";
import { useState, useMemo, useRef, useEffect } from "react";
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
  Pencil,
  Camera,
  PenTool,
  Fingerprint,
  Images,
} from "lucide-react";
import { LendingLimit } from "@/components/loans/LendingLimit";
import { InlineLoanRatePill, useShopRates } from "@/components/shared/ShopRates";
import { PhotoCaptureModal } from "@/components/shared/PhotoCaptureModal";
import { SignaturePad } from "@/components/shared/SignaturePad";
import { BiometricScannerModal } from "@/components/shared/BiometricScannerModal";
import { getActiveBook } from "@/lib/auth/session";

import { getCustomer, getCustomers } from "@/lib/api/customers";
import {
  counterOriginateLoan,
  getNextLoanSerial,
  lookupLoanBySerial,
  verifyLoanSerialPin,
  type CounterJewelleryItemDto,
  type CounterOriginationResponse,
  type SerialLookupResult,
} from "@/lib/api/loans";
import {
  getPledgeAgreementPdfUrl,
  printPdfDocument,
} from "@/lib/api/documents";
import type { Customer } from "@/lib/api/types";

// Standard Karat / Purity options
const PURITY_OPTIONS = [
  { label: "22K (91.6% Hallmark)", karat: "22K", fineness: 91.6 },
  { label: "24K (99.9% Pure Gold)", karat: "24K", fineness: 99.9 },
  { label: "20K (83.3% Traditional)", karat: "20K", fineness: 83.3 },
  { label: "18K (75.0% Studded)", karat: "18K", fineness: 75.0 },
  { label: "14K (58.5% Low Karat)", karat: "14K", fineness: 58.5 },
  { label: "Silver 92.5%", karat: "92.5%", fineness: 92.5 },
  { label: "Silver 70.0%", karat: "70%", fineness: 70.0 },
  { label: "Silver 50.0%", karat: "50%", fineness: 50.0 },
];

const GOLD_ORNAMENT_CATALOG = [
  "Mangalsutra",
  "Dorlamani",
  "Mani",
  "Tambda Mani",
  "Anguthi",
  "Ring (Gents)",
  "Ring (Ladies)",
  "Challa",
  "Tops",
  "Jhumka",
  "Bali",
  "Kaanbali",
  "Bugadi",
  "Kudke",
  "Ear Studs",
  "Drop Earrings",
  "Sui Dhaga",
  "Nath",
  "Nathni",
  "Nose Pin / Laung",
  "Maang Tikka / Teeka",
  "Bindiya",
  "Rakhdi",
  "Borla",
  "Shishphool",
  "Chain",
  "Necklace",
  "Choker",
  "Haar",
  "Rani Haar",
  "Kantha",
  "Kanthi",
  "Thushi",
  "Kolhapuri Saaj",
  "Mohanmala",
  "Putli Haar",
  "Laxmi Haar",
  "Chapla Haar",
  "Surya Haar",
  "Bormal",
  "Panchlada",
  "Champakali",
  "Galsari",
  "Sari / Hasli",
  "Mala",
  "Poth",
  "Vati",
  "Locket",
  "Pendant",
  "Bangle",
  "Patali",
  "Kangan",
  "Kada",
  "Chudi",
  "Tode",
  "Bajubandh",
  "Vanki",
  "Hathphool",
  "Bracelet",
  "Kardhani",
  "Kamarbandh",
  "Pattiyan",
  "Panadi",
  "Ghungroo",
  "Kadi",
  "Button",
  "Watch Strap / Dial",
  "Coin / Ginni",
  "Biscuit / Bar",
  "Mudra",
  "Mukhut",
];

const SILVER_ORNAMENT_CATALOG = [
  "Jodwe",
  "Payal",
  "Pajeb",
  "Kada",
  "Patali",
  "Chain",
  "Bichiya",
  "Challa",
  "Anguthi",
  "Ring",
  "Kardhani / Kamarbandh",
  "Bajubandh",
  "Hasli",
  "Necklace",
  "Bracelet",
  "Tode",
  "Sankli",
  "Kangan",
  "Bangle",
  "Ghungroo",
  "Anklet",
  "Toe Ring",
  "Waist Chain",
  "Thali / Plate",
  "Aarti Thali",
  "Katori / Bowl",
  "Glass / Tumbler",
  "Lota",
  "Kalash",
  "Diya / Deep",
  "Chammach / Spoon",
  "Panchpatra",
  "Achmani",
  "Dhoopdani",
  "Attardani",
  "Sindoor Dabbi",
  "Kajal Dabbi",
  "Pooja Samagri",
  "Murti / Idol",
  "Ganesh Murti",
  "Laxmi Murti",
  "Singhasan",
  "Mukut",
  "Chhatra",
  "Coin / Sikka",
  "Bar / Brick",
  "Keyring / Challa",
  "Belt",
];

const DEFAULT_MONTHLY_INTEREST_RATE = 2.5;
const DEFAULT_TENURE_MONTHS = 12;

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
  photos: string[];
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
    category: "Ornaments",
    description: "",
    quantity: 1,
    grossWeight: "",
    stoneWeight: "",
    netWeight: "",
    purityKarat: "22K",
    fineness: 91.6,
    valuationRate: "",
    fineWeight: "",
    valuation: "",
    photos: [],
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

function MobileDigitInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 10 }, (_, i) => value[i] ?? "");

  const setDigitAt = (index: number, char: string) => {
    const arr = Array.from({ length: 10 }, (_, i) => value[i] ?? "");
    arr[index] = char;
    onChange(arr.join("").slice(0, 10));
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[index]) {
        setDigitAt(index, "");
      } else if (index > 0) {
        setDigitAt(index - 1, "");
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 9) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(-10);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, 9);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div
      className="flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2 focus-within:border-amber-500 focus-within:bg-white"
      aria-label="Mobile number (10 digits)"
    >
      <Phone className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
      <div className="flex items-center gap-1">
        {digits.map((digit, idx) => (
          <React.Fragment key={idx}>
            {idx === 5 && <span className="mx-0.5 text-slate-300 select-none">-</span>}
            <input
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              aria-label={`Mobile digit ${idx + 1}`}
              onFocus={(e) => e.target.select()}
              onPaste={handlePaste}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, "").slice(-1);
                if (!d) return;
                setDigitAt(idx, d);
                if (idx < 9) inputRefs.current[idx + 1]?.focus();
              }}
              className="!min-h-0 h-6 w-4 border-b-2 border-slate-300 bg-transparent text-center font-mono text-sm font-bold leading-none text-slate-900 focus:border-amber-600 focus:outline-none"
            />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function OrnamentDescriptionInput({
  metalType,
  value,
  onChange,
}: {
  metalType: "GOLD" | "SILVER";
  value: string;
  onChange: (next: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{ left: number; top: number; width: number } | null>(null);

  const { prefix, query } = useMemo(() => {
    const match = value.match(/^(.*[,+&]\s*)([^,+&]*)$/);
    if (match) {
      return { prefix: match[1], query: match[2].trim().toLocaleLowerCase() };
    }
    return { prefix: "", query: value.trim().toLocaleLowerCase() };
  }, [value]);

  const suggestions = useMemo(() => {
    const catalog = metalType === "GOLD" ? GOLD_ORNAMENT_CATALOG : SILVER_ORNAMENT_CATALOG;
    if (!query) {
      return catalog.slice(0, 18);
    }
    return catalog
      .filter((item) => item.toLocaleLowerCase().includes(query))
      .sort((a, b) => {
        const aStarts = a.toLocaleLowerCase().startsWith(query);
        const bStarts = b.toLocaleLowerCase().startsWith(query);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.localeCompare(b, "en-IN");
      })
      .slice(0, 12);
  }, [metalType, query]);

  const applySuggestion = (item: string) => {
    const base = prefix ? (prefix.endsWith(" ") ? prefix : `${prefix} `) : "";
    onChange(`${base}${item}`);
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  const updateCoords = () => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setCoords({ left: rect.left, top: rect.bottom + 4, width: Math.max(rect.width, 220) });
  };

  const showDropdown = open && suggestions.length > 0 && coords !== null;

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={value}
        placeholder="Describe the ornament"
        onFocus={() => {
          updateCoords();
          setOpen(true);
          setActiveIndex(0);
        }}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          updateCoords();
          onChange(e.target.value);
          setOpen(true);
          setActiveIndex(0);
        }}
        onKeyDown={(e) => {
          if (!showDropdown) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => (i + 1) % suggestions.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
          } else if (e.key === "Enter" && suggestions[activeIndex]) {
            e.preventDefault();
            applySuggestion(suggestions[activeIndex]);
            setOpen(false);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className="w-full py-0.5 px-1.5 bg-white border border-slate-200 rounded text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
      />
      {showDropdown && (
        <div
          style={{ position: "fixed", left: coords.left, top: coords.top, width: coords.width }}
          className="z-[80] max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-2xl"
        >
          {suggestions.map((item, i) => (
            <button
              key={item}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                applySuggestion(item);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${i === activeIndex ? "bg-amber-50 text-amber-950 font-semibold" : "text-slate-800 hover:bg-amber-50"
                }`}
            >
              <span>{item}</span>
              <span className="text-[10px] uppercase text-slate-400">{metalType === "GOLD" ? "Gold" : "Silver"}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CounterOriginationPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const chitthiPrintRef = useRef<HTMLDivElement>(null);
  const { data: shopRates } = useShopRates();
  const activeFirm = getActiveBook() === "book1" ? "VARMA" : "xyz";
  const defaultLoanRate = (metal: "GOLD" | "SILVER"): number | "" => {
    if (metal === "GOLD") {
      const val = shopRates?.rates["LOAN_GOLD"];
      return val && val > 0 ? val : "";
    }
    const silverPer100g = shopRates?.rates["LOAN_SILVER"];
    return silverPer100g && silverPer100g > 0
      ? Math.round((silverPer100g / 100) * 100) / 100
      : "";
  };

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
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );

  // Zero-Rewrite Direct Inputs
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerMobile, setBorrowerMobile] = useState("");
  const [borrowerCity, setBorrowerCity] = useState("");
  const [customerPhotoUrl, setCustomerPhotoUrl] = useState("");
  const [customerSignatureUrl, setCustomerSignatureUrl] = useState("");
  const [isCustomerPhotoOpen, setIsCustomerPhotoOpen] = useState(false);
  const [photoRowIndex, setPhotoRowIndex] = useState<number | null>(null);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [isBiometricOpen, setIsBiometricOpen] = useState(false);

  // Reference & Header Fields
  const [legacyPledgeNo, setLegacyPledgeNo] = useState("");
  const [isSerialUnlocked, setIsSerialUnlocked] = useState(false);
  const [isSerialPinOpen, setIsSerialPinOpen] = useState(false);
  const [serialPin, setSerialPin] = useState("");
  const [serialOverridePin, setSerialOverridePin] = useState("");
  const [isCheckingSerialPin, setIsCheckingSerialPin] = useState(false);
  const [serialConflict, setSerialConflict] =
    useState<SerialLookupResult | null>(null);
  const [overwriteSerialApproved, setOverwriteSerialApproved] = useState(false);
  const [isOverwriteConfirmOpen, setIsOverwriteConfirmOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>(
    () => new Date().toISOString().split("T")[0],
  );
  const [packetBoxNo, setPacketBoxNo] = useState<string>("Box 1");
  const [isBoxUnlocked, setIsBoxUnlocked] = useState<boolean>(false);

  // Financial Terms
  const [principalAmount, setPrincipalAmount] = useState<number | "">("");
  const [lendingLimit, setLendingLimit] = useState("");
  const [notes, setNotes] = useState<string>("");

  // Collateral Rows
  const [collateralRows, setCollateralRows] = useState<CollateralRowState[]>([
    createDefaultRow(1),
  ]);

  // Submission & Modals
  const [submissionResult, setSubmissionResult] =
    useState<CounterOriginationResponse | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isPrintingPavti, setIsPrintingPavti] = useState(false);

  // Fetch Directory
  const { data: customerData, isLoading: isLoadingCustomers } = useQuery({
    queryKey: ["origination-customers", directoryQuery],
    queryFn: () =>
      getCustomers({
        q: directoryQuery || undefined,
        sortBy: "fullName",
        sortOrder: "asc",
        limit: 12,
      }),
    enabled: directoryQuery.trim().length > 0,
  });

  const customers: Customer[] = useMemo(() => {
    const query = directoryQuery.trim().toLocaleLowerCase();
    return [...(customerData?.items ?? [])].sort((a, b) => {
      const aStarts = a.fullName.toLocaleLowerCase().startsWith(query);
      const bStarts = b.fullName.toLocaleLowerCase().startsWith(query);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return a.fullName.localeCompare(b.fullName, "en-IN");
    });
  }, [customerData?.items, directoryQuery]);
  const nextSerial = useQuery({
    queryKey: ["next-loan-serial"],
    queryFn: getNextLoanSerial,
    staleTime: 0,
  });
  const automaticSerial = nextSerial.data?.serial ?? "...";
  const displayedSerial = legacyPledgeNo || automaticSerial;

  useEffect(() => {
    if (!isBoxUnlocked && displayedSerial && displayedSerial !== "...") {
      setPacketBoxNo(deriveBoxNumber(displayedSerial));
    }
  }, [displayedSerial, isBoxUnlocked]);

  useEffect(() => {
    setOverwriteSerialApproved(false);
    setIsOverwriteConfirmOpen(false);
    if (!isSerialUnlocked) {
      setSerialConflict(null);
      return;
    }
    const candidate = legacyPledgeNo.trim();
    if (!candidate) {
      setSerialConflict(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      lookupLoanBySerial(candidate)
        .then((res) => {
          if (!cancelled) {
            setSerialConflict(res.exists ? res : null);
          }
        })
        .catch(() => {
          if (!cancelled) setSerialConflict(null);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isSerialUnlocked, legacyPledgeNo]);
  const [isSuggestionsDismissed, setIsSuggestionsDismissed] = useState(false);
  const showCustomerSuggestions =
    !selectedCustomer &&
    !isSuggestionsDismissed &&
    borrowerName.trim().length > 0 &&
    customers.length > 0;

  const unlockSerial = async () => {
    try {
      setIsCheckingSerialPin(true);
      await verifyLoanSerialPin(serialPin);
      setSerialOverridePin(serialPin);
      setLegacyPledgeNo(automaticSerial === "..." ? "" : automaticSerial);
      setIsSerialUnlocked(true);
      setIsSerialPinOpen(false);
      setSerialPin("");
      showToast("Serial edit unlocked for this loan only.", "warning", "Exceptional Edit");
    } catch (error) {
      showToast((error as Error).message || "Incorrect PIN", "error", "Serial Locked");
    } finally {
      setIsCheckingSerialPin(false);
    }
  };

  // Select Customer
  const handleSelectCustomer = (c: Customer) => {
    if (selectedCustomer?.id !== c.id) setLendingLimit("");
    setSelectedCustomer(c);
    setBorrowerName(c.fullName);
    setBorrowerMobile(c.mobile || "");
    setBorrowerCity(c.city || "");
    setDirectoryQuery("");
    showToast(`Loaded ${c.fullName}`, "info", "Customer Selected");
  };

  // "Create Loan" on a customer's page links here with ?customerId=: load that customer
  // instead of an empty form, which invited a duplicate customer.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("customerId");
    if (!id) return;
    getCustomer(id)
      .then(handleSelectCustomer)
      .catch(() => showToast("Could not load that customer. Search for them by name.", "error", "Customer"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Direct Entry Clear
  const handleClearToDirectEntry = () => {
    setLendingLimit("");
    setSelectedCustomer(null);
    setBorrowerName("");
    setBorrowerMobile("");
    setBorrowerCity("");
    setCustomerPhotoUrl("");
    setCustomerSignatureUrl("");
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
      const previous = next[index];
      const current = { ...previous, ...patch };

      if ("grossWeight" in patch) {
        const wasMatchingGross =
          previous.netWeight === "" ||
          Number(previous.netWeight) === Number(previous.grossWeight || 0);
        if (wasMatchingGross) {
          current.netWeight = patch.grossWeight ?? "";
        }
      }

      if ("grossWeight" in patch || "netWeight" in patch) {
        const g = Number(current.grossWeight) || 0;
        const n = Number(current.netWeight) || 0;
        current.stoneWeight = Math.max(0, Math.round((g - n) * 1000) / 1000);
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
          if ("metalType" in patch) {
            current.valuationRate = defaultLoanRate(current.metalType);
          }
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

  React.useEffect(() => {
    const goldRate = shopRates?.rates["LOAN_GOLD"];
    const silverPer100g = shopRates?.rates["LOAN_SILVER"];
    const silverRate = silverPer100g ? Math.round((silverPer100g / 100) * 100) / 100 : undefined;
    if (!goldRate && !silverRate) return;
    setCollateralRows((prev) =>
      prev.map((row) => {
        if (row.valuationRate !== "") return row;
        const rate = row.metalType === "GOLD" ? goldRate : silverRate;
        if (!rate) return row;
        const net = Number(row.netWeight) || 0;
        return { ...row, valuationRate: rate, valuation: Math.round(net * rate) };
      }),
    );
  }, [shopRates?.rates]);

  const handleAddRow = () => {
    setCollateralRows((prev) => [
      ...prev,
      { ...createDefaultRow(prev.length + 1), valuationRate: defaultLoanRate("GOLD") },
    ]);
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
    let totalMarketValue = 0;
    let totalQty = 0;

    const marketGold22K = shopRates?.rates["22K"] ?? 0;
    const marketSilver = shopRates?.rates["92.5%"] ?? 0;

    for (const row of collateralRows) {
      const qty = Number(row.quantity) || 1;
      const gross = Number(row.grossWeight) || 0;
      const stone = Number(row.stoneWeight) || 0;
      const net = Number(row.netWeight) || 0;
      const fineness = Number(row.fineness) || 91.6;
      const fine = net * (fineness / 100);
      const val = Number(row.valuation) || 0;

      if (row.metalType === "GOLD" && marketGold22K > 0) {
        totalMarketValue += net * (fineness / 91.6) * marketGold22K;
      } else if (row.metalType === "SILVER" && marketSilver > 0) {
        totalMarketValue += net * (fineness / 92.5) * marketSilver;
      }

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

    const marketRiskRatio =
      totalMarketValue > 0 && principalAmount
        ? (Number(principalAmount) / totalMarketValue) * 100
        : 0;

    return {
      totalQty,
      totalGross: Math.round(totalGross * 1000) / 1000,
      totalStone: Math.round(totalStone * 1000) / 1000,
      totalNet: Math.round(totalNet * 1000) / 1000,
      totalFine: Math.round(totalFine * 1000) / 1000,
      totalValuation: Math.round(totalValuation),
      totalMarketValue: Math.round(totalMarketValue),
      ltvRatio: Math.round(ltvRatio * 10) / 10,
      marketRiskRatio: Math.round(marketRiskRatio * 10) / 10,
    };
  }, [collateralRows, principalAmount, shopRates]);

  const netCashToDisburse = useMemo(() => {
    return Number(principalAmount) || 0;
  }, [principalAmount]);

  // Reset
  const handleResetForm = () => {
    setLendingLimit("");
    setSelectedCustomer(null);
    setBorrowerName("");
    setBorrowerMobile("");
    setBorrowerCity("");
    setCustomerPhotoUrl("");
    setCustomerSignatureUrl("");
    setPrincipalAmount("");
    setCollateralRows([createDefaultRow(1)]);
    setPacketBoxNo("Box 1");
    setIsBoxUnlocked(false);
    setLegacyPledgeNo("");
    setIsSerialUnlocked(false);
    setIsSerialPinOpen(false);
    setSerialPin("");
    setSerialOverridePin("");
    setSerialConflict(null);
    setOverwriteSerialApproved(false);
    setIsOverwriteConfirmOpen(false);
    setSubmissionResult(null);
    showToast("Form reset", "info", "Cleared");
  };

  // Submit
  const handleSubmitLoan = async () => {
    if (isSerialUnlocked && serialConflict?.exists && !overwriteSerialApproved) {
      setIsOverwriteConfirmOpen(true);
      return;
    }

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
      if (Number(r.netWeight) > Number(r.grossWeight)) {
        showToast(
          `Item #${i + 1}: Net weight cannot exceed gross weight.`,
          "warning",
          "Check weight",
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
        photos: r.photos,
      }));

      const annualRate = DEFAULT_MONTHLY_INTEREST_RATE * 12;

      const res = await counterOriginateLoan({
        customerId: selectedCustomer?.id,
        customerFullName: !selectedCustomer ? borrowerName.trim() : undefined,
        customerMobile: !selectedCustomer ? borrowerMobile.trim() : undefined,
        customerCity: !selectedCustomer
          ? borrowerCity.trim() || undefined
          : undefined,
        legacyPledgeNo:
          isSerialUnlocked && legacyPledgeNo.trim() !== automaticSerial
            ? legacyPledgeNo.trim()
            : undefined,
        serialOverridePin:
          isSerialUnlocked && legacyPledgeNo.trim() !== automaticSerial
            ? serialOverridePin
            : undefined,
        overwriteSerial:
          isSerialUnlocked &&
          legacyPledgeNo.trim() !== automaticSerial &&
          overwriteSerialApproved
            ? true
            : undefined,
        principalAmount: Number(principalAmount),
        interestRate: annualRate,
        interestType: "MONTHLY_SIMPLE",
        customerPhotoUrl: customerPhotoUrl || undefined,
        customerSignatureUrl: customerSignatureUrl || undefined,
        sanctionedDate: startDate
          ? new Date(startDate).toISOString()
          : new Date().toISOString(),
        tenureMonths: DEFAULT_TENURE_MONTHS,
        deductFirstMonthInterest: false,
        storageLocationLabel: packetBoxNo.trim() || "Safe 1, Box 1",
        paymentMode: "CASH",
        notes: notes || undefined,
        jewelleryItems: itemsDto,
      });

      setSubmissionResult(res);
      setIsPrintModalOpen(true);
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["origination-customers"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["next-loan-serial"] });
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
    <div className="loan-desk h-full flex flex-col bg-slate-100 font-sans text-slate-800 antialiased overflow-hidden">
      {/* ─── TOAST NOTIFICATIONS ────────────────────────────── */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-1.5 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg shadow-lg border text-xs ${t.type === "error"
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

      {/* ─── FOCUSED LOAN DESK NAVBAR ────────────────────────── */}
      <header className="relative flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => router.push('/loans')}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
          >
            <X className="h-3.5 w-3.5" /> Loans
          </button>
          <div className="h-6 w-px bg-slate-200" />
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 to-amber-600 text-xs font-black text-slate-950 shadow-sm ring-1 ring-amber-600/20">RJ</div>
          <div className="min-w-0 flex items-baseline gap-2">
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-950">Create Gold Loan</h1>
            <p className="hidden sm:inline truncate text-[11px] text-slate-500">Radhika Jewellers · Form No. 1</p>
          </div>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <span className="text-[10px] font-semibold uppercase text-slate-400">Firm</span>
            <span className="text-xs font-bold text-slate-900">{activeFirm}</span>
          </div>
          <InlineLoanRatePill rateKey="LOAN_GOLD" label="Gold Loan" unit="/g" variant="gold" />
          <InlineLoanRatePill rateKey="LOAN_SILVER" label="Silver Loan" unit="/100g" variant="silver" />
        </div>

        <button
          type="button"
          onClick={handleResetForm}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
        >
          <RotateCcw className="h-3.5 w-3.5 text-slate-500" /> Reset form
        </button>
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-amber-500 to-transparent" />
      </header>

      {/* ─── MAIN SINGLE-SCREEN WORKSPACE ────────────────────── */}
      <main className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col p-2.5 gap-2 overflow-y-auto">
          {/* SECTION 1: COMPACT 2-ROW REFERENCE, BORROWER & AMOUNT BAR */}
          <div className="loan-summary-card bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-sm space-y-2 shrink-0">
            {/* Row 1: Serial, Date, Safe Box, Full Name, Principal, Cash */}
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-44">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Serial No.
                </label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    readOnly={!isSerialUnlocked}
                    value={displayedSerial}
                    onChange={(e) =>
                      setLegacyPledgeNo(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""),
                      )
                    }
                    className={`!min-h-0 h-9 min-w-0 flex-1 px-2 border rounded-lg font-mono font-bold focus:outline-none ${isSerialUnlocked
                      ? "bg-white border-amber-500 text-amber-950"
                      : "bg-amber-50/60 border-amber-300 text-amber-950"
                      }`}
                  />
                  <button
                    type="button"
                    onClick={() => setIsSerialPinOpen(true)}
                    title="Edit serial number (PIN required)"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-1.5 text-slate-600 hover:border-amber-500 hover:text-amber-700"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="w-36">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Voucher Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="!min-h-0 h-9 w-full px-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="w-24">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Box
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
                  className={`!min-h-0 h-9 w-full px-2 rounded-lg font-mono font-bold ${isBoxUnlocked
                    ? "bg-white border border-amber-400 text-amber-900"
                    : "bg-slate-100 border border-slate-200 text-slate-700"
                    }`}
                />
              </div>

              <div className="relative flex-1 min-w-[210px]">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] font-semibold text-slate-600">
                    Full Name *
                  </label>
                  {selectedCustomer && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono font-semibold bg-emerald-100 text-emerald-800 px-1.5 rounded border border-emerald-300">
                        {selectedCustomer.customerCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearToDirectEntry}
                        className="text-[10px] text-rose-600 hover:underline font-semibold"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <input
                  ref={nameInputRef}
                  type="text"
                  value={borrowerName}
                  onFocus={() => setIsSuggestionsDismissed(false)}
                  onBlur={() => setIsSuggestionsDismissed(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setIsSuggestionsDismissed(true);
                  }}
                  onChange={(e) => {
                    setBorrowerName(e.target.value);
                    setDirectoryQuery(e.target.value);
                    setIsSuggestionsDismissed(false);
                    if (selectedCustomer) setSelectedCustomer(null);
                  }}
                  placeholder="Type customer full name *"
                  className="!min-h-0 h-9 w-full px-3 bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
                {showCustomerSuggestions && (
                  <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
                    {customers.map((customer) => (
                      <button
                        key={customer.id}
                        type="button"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSelectCustomer(customer)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left transition hover:bg-amber-50"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-950">{customer.fullName}</p>
                          <p className="text-xs text-slate-500">{customer.mobile || "No phone"}{customer.city ? ` · ${customer.city}` : ""}</p>
                        </div>
                        <div className="ml-3 shrink-0 text-right">
                          <p className="font-mono text-xs text-slate-500">{customer.customerCode}</p>
                          <p className="text-xs font-semibold text-amber-800">{customer._count?.loans ?? 0} loan(s)</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="w-40">
                <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                  Principal Amount (₹) *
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
                    placeholder="Amount"
                    className="!min-h-0 h-9 w-full pl-6 pr-2 bg-amber-50/50 border border-amber-300 rounded-lg font-mono font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-amber-600"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 h-9 shrink-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">Cash</span>
                <span className="font-mono text-sm font-black text-emerald-800">{fmtINR(netCashToDisburse)}</span>
              </div>
            </div>

            {isSerialUnlocked && serialConflict?.exists && serialConflict.loan && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  overwriteSerialApproved
                    ? "border-amber-400 bg-amber-50 text-amber-950"
                    : "border-red-300 bg-red-50 text-red-900"
                }`}
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>
                    {overwriteSerialApproved ? (
                      <>
                        <strong>Overwrite confirmed:</strong> saving this loan will
                        delete{" "}
                        <span className="font-mono font-bold">
                          {serialConflict.loan.loanCode}
                        </span>{" "}
                        ({serialConflict.loan.customer.fullName}) and replace{" "}
                        <span className="font-mono font-bold">
                          {serialConflict.serial}
                        </span>
                        .
                      </>
                    ) : (
                      <>
                        <strong>{serialConflict.serial}</strong> already has an
                        existing customer:{" "}
                        <strong>{serialConflict.loan.customer.fullName}</strong> (
                        <span className="font-mono">
                          {serialConflict.loan.loanCode}
                        </span>{" "}
                        · {fmtINR(serialConflict.loan.principalAmount)})
                      </>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/loans/${serialConflict.loan!.id}`)
                    }
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Show Customer
                  </button>
                  {overwriteSerialApproved ? (
                    <button
                      type="button"
                      onClick={() => setOverwriteSerialApproved(false)}
                      className="rounded border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Cancel Overwrite
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsOverwriteConfirmOpen(true)}
                      className="rounded bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700"
                    >
                      Overwrite
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Row 2: Phone Number, City/Village, Customer Photo, Biometric */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1.5 border-t border-slate-100">
              <MobileDigitInput
                value={borrowerMobile}
                onChange={setBorrowerMobile}
              />

              <div className="flex-1 min-w-[180px]">
                <input
                  type="text"
                  value={borrowerCity}
                  onChange={(e) => setBorrowerCity(e.target.value)}
                  placeholder="City / Village (e.g. Sangamner)"
                  className="!min-h-0 h-9 w-full px-3 bg-slate-50 border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setIsCustomerPhotoOpen(true)}
                className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${customerPhotoUrl ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-700 hover:border-amber-400"}`}
              >
                <Camera className="h-3.5 w-3.5" /> {customerPhotoUrl ? "Customer photo added" : "Take customer photo"}
              </button>

              <button
                type="button"
                disabled={!selectedCustomer}
                onClick={() => setIsBiometricOpen(true)}
                title={selectedCustomer ? "Enroll or verify customer biometric" : "For a new customer, biometric enrollment is available immediately after saving the loan"}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Fingerprint className="h-3.5 w-3.5" /> Biometric
              </button>
            </div>
          </div>

          {/* SECTION 2: COLLATERAL ORNAMENTS GRID */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex-1 min-h-[155px] flex flex-col overflow-hidden">
            {/* Table Header */}
            <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60">
              <div className="flex items-baseline gap-2">
                <p className="text-sm font-bold text-slate-800">Pledged jewellery</p>
                <p className="text-[11px] text-slate-500">Enter each ornament separately</p>
              </div>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition flex items-center gap-1.5 shrink-0 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            {/* Scrollable Table Area */}
            <div className="flex-1 overflow-auto">
              <table className="collateral-grid w-full text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 z-10 border-b border-slate-200 text-[11px]">
                  <tr>
                    <th className="py-1.5 px-2 w-8 text-center">#</th>
                    <th className="py-1.5 px-2 w-20">Metal</th>
                    <th className="py-1.5 px-2">Description</th>
                    <th className="py-1.5 px-2 w-14 text-center">Qty</th>
                    <th className="py-1.5 px-2 w-20 text-right">Gross (g)</th>
                    <th className="py-1.5 px-2 w-20 text-right">Net Wt (g)</th>
                    <th className="py-1.5 px-2 w-28">Purity</th>
                    <th className="py-1.5 px-2 w-20 text-right">Fine (g)</th>
                    <th className="py-1.5 px-2 w-20 text-right">Rate/g</th>
                    <th className="py-1.5 px-2 w-24 text-right">Valuation</th>
                    <th className="py-1.5 px-2 w-24 text-center">Photo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {collateralRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-amber-50/30 transition-colors">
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
                        <OrnamentDescriptionInput
                          metalType={row.metalType}
                          value={row.description}
                          onChange={(next) =>
                            handleUpdateRow(idx, { description: next })
                          }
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
                          value={row.netWeight}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              netWeight:
                                e.target.value === ""
                                  ? ""
                                  : Number(e.target.value),
                            })
                          }
                          placeholder="0.000"
                          className="w-16 py-0.5 px-1 text-right bg-white border border-slate-200 rounded text-xs font-mono font-bold text-amber-900"
                        />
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
                      <td className="py-2 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPhotoRowIndex(idx)}
                            title="Take or upload ornament photo"
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 font-semibold ${row.photos.length ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-600 hover:border-amber-400"}`}
                          >
                            <Images className="h-3.5 w-3.5" /> {row.photos.length || "Add"}
                          </button>
                          {collateralRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(idx)}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Dense Summary Strip */}
            <div className="bg-slate-50 border-t border-slate-200 px-3.5 py-1.5 flex items-center justify-between text-xs font-semibold shrink-0">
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
                {totals.totalMarketValue > 0 && Number(principalAmount) > 0 && (
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${totals.marketRiskRatio > 100
                      ? "bg-rose-100 text-rose-800"
                      : totals.marketRiskRatio > 85
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                      }`}
                  >
                    Market Value: {fmtINR(totals.totalMarketValue)} ({totals.marketRiskRatio}% risk)
                  </span>
                )}
                <span>
                  Loan Limit:{" "}
                  <b className="font-mono text-slate-950">
                    {fmtINR(totals.totalValuation)}
                  </b>
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 3: COMPACT BOTTOM DISBURSAL ACTION BAR */}
          <div className="sticky bottom-0 z-20 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-lg flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="text-[10px] text-slate-500 uppercase block">
                  Sanctioned
                </span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  {fmtINR(Number(principalAmount) || 0)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-emerald-800 uppercase font-bold block">
                  Net Cash Disbursed
                </span>
                <span className="font-mono font-black text-emerald-700 text-base">
                  {fmtINR(netCashToDisburse)}
                </span>
              </div>
              <LendingLimit
                compact
                percent={lendingLimit}
                onChange={setLendingLimit}
                valuation={totals.totalValuation}
                appraisalComplete={collateralRows.every(
                  (row) =>
                    Number(row.valuation) > 0 && Number(row.stoneWeight) >= 0,
                )}
                principal={Number(principalAmount)}
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSignatureOpen(true)}
                className={`flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${customerSignatureUrl ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-700 hover:border-amber-400"}`}
              >
                <PenTool className="h-3.5 w-3.5" /> {customerSignatureUrl ? "Signature added" : "Take signature"}
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={handleSubmitLoan}
                disabled={isSubmitting}
                className="h-9 px-5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50 flex items-center gap-2"
              >
                <Coins className="w-3.5 h-3.5" />
                {isSubmitting
                  ? "Originating…"
                  : "Disburse & Print Receipt"}
              </button>
            </div>
          </div>
        </div>

      </main>

      <PhotoCaptureModal
        isOpen={isCustomerPhotoOpen}
        onClose={() => setIsCustomerPhotoOpen(false)}
        captureTarget="customer"
        title="Customer Photo"
        subtitle="Take a clear front-facing photo or upload one from this computer."
        onConfirm={(photo) => setCustomerPhotoUrl(photo)}
      />

      <PhotoCaptureModal
        isOpen={photoRowIndex !== null}
        onClose={() => setPhotoRowIndex(null)}
        captureTarget="jewellery"
        title="Ornament Photo"
        subtitle="Capture the ornament, hallmark, or identifying details."
        showAngleSelect
        onConfirm={(photo) => {
          if (photoRowIndex === null) return;
          setCollateralRows((rows) => rows.map((row, index) =>
            index === photoRowIndex ? { ...row, photos: [...row.photos, photo] } : row,
          ));
        }}
      />

      {isSignatureOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between">
              <div><h2 className="font-bold text-slate-950">Customer signature</h2><p className="text-sm text-slate-500">Ask the customer to sign with a mouse, finger, or stylus.</p></div>
              <button type="button" onClick={() => setIsSignatureOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <SignaturePad value={customerSignatureUrl || null} onChange={(value) => setCustomerSignatureUrl(value || "")} height={190} />
            <div className="mt-4 flex justify-end"><button type="button" onClick={() => setIsSignatureOpen(false)} className="rounded-lg bg-amber-600 px-5 py-2.5 font-bold text-white hover:bg-amber-700">Save signature</button></div>
          </div>
        </div>
      )}

      {(selectedCustomer || submissionResult) && (
        <BiometricScannerModal
          isOpen={isBiometricOpen}
          onClose={() => setIsBiometricOpen(false)}
          customerId={selectedCustomer?.id || submissionResult!.customerId}
          customerName={selectedCustomer?.fullName || submissionResult!.customerName}
          mode={selectedCustomer?.biometricStatus === "ENROLLED" ? "verify" : "enroll"}
          loanId={submissionResult?.loanId}
          onSuccess={() => showToast("Biometric saved for this customer.", "success", "Biometric")}
        />
      )}

      {isSerialPinOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Edit loan serial</h2>
                <p className="mt-1 text-xs text-slate-500">This is an exceptional change and will be recorded in the activity log.</p>
              </div>
              <button type="button" onClick={() => setIsSerialPinOpen(false)} className="text-slate-400 hover:text-slate-700"><X className="h-4 w-4" /></button>
            </div>
            <label className="mt-4 block text-xs font-semibold text-slate-700">Owner PIN</label>
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              value={serialPin}
              onChange={(e) => setSerialPin(e.target.value.replace(/\D/g, ""))}
              onKeyDown={(e) => { if (e.key === "Enter") void unlockSerial(); }}
              className="mt-1 w-full rounded border border-slate-300 px-3 py-2 font-mono focus:border-amber-500 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setIsSerialPinOpen(false)} className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold">Cancel</button>
              <button type="button" disabled={!serialPin || isCheckingSerialPin} onClick={() => void unlockSerial()} className="rounded bg-amber-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                {isCheckingSerialPin ? "Checking…" : "Unlock once"}
              </button>
            </div>
          </div>
        </div>
      )}

      {isOverwriteConfirmOpen && serialConflict?.loan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-5 shadow-2xl">
            <h3 className="text-base font-bold text-red-900">
              Overwrite Existing Loan {serialConflict.serial}?
            </h3>
            <p className="mt-2 text-xs text-slate-700 leading-relaxed">
              Serial{" "}
              <span className="font-mono font-bold">
                {serialConflict.serial}
              </span>{" "}
              currently belongs to{" "}
              <strong>{serialConflict.loan.customer.fullName}</strong> (
              <span className="font-mono font-semibold">
                {serialConflict.loan.loanCode}
              </span>{" "}
              · Principal {fmtINR(serialConflict.loan.principalAmount)}).
            </p>
            <p className="mt-2 text-xs font-semibold text-red-700">
              Confirming overwrite will permanently delete the old{" "}
              {serialConflict.loan.loanCode} entry and replace it with this new
              loan when you save.
            </p>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsOverwriteConfirmOpen(false)}
                className="rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  router.push(`/loans/${serialConflict.loan!.id}`)
                }
                className="rounded border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
              >
                Show Customer
              </button>
              <button
                type="button"
                onClick={() => {
                  setOverwriteSerialApproved(true);
                  setIsOverwriteConfirmOpen(false);
                  showToast(
                    `Overwrite confirmed for ${serialConflict.serial}. Click Save / Disburse to replace ${serialConflict.loan!.loanCode}.`,
                    "warning",
                    "Overwrite Armed",
                  );
                }}
                className="rounded bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
              >
                Confirm Overwrite
              </button>
            </div>
          </div>
        </div>
      )}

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
                  disabled={isPrintingPavti}
                  onClick={async () => {
                    setIsPrintingPavti(true);
                    try {
                      await printPdfDocument(
                        getPledgeAgreementPdfUrl(submissionResult.loanId),
                      );
                    } finally {
                      setIsPrintingPavti(false);
                    }
                  }}
                  className="w-full py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-xs rounded transition flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-4 h-4" />
                  {isPrintingPavti
                    ? "Preparing Pavti..."
                    : "Print Pavti (Office Copy)"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded transition text-center flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Pledge Receipt
                  (Customer Copy)
                </button>
                <button
                  type="button"
                  onClick={() => setIsBiometricOpen(true)}
                  className="flex w-full items-center justify-center gap-2 rounded bg-blue-50 py-2 font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <Fingerprint className="h-4 w-4" /> Enroll or verify biometric
                </button>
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

            {/* Hidden printable Form No. 1 pledge receipt */}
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
                    PLEDGE POUCH RECEIPT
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
                    Interest terms: <b>As configured by the shop</b>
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
                  <div>{customerSignatureUrl ? <img src={customerSignatureUrl} alt="Borrower signature" className="h-12 w-36 object-contain" /> : "Borrower Signature"}</div>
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

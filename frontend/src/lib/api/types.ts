/**
 * Backend API types + typed fetch functions.
 * One file per backend resource, matching API_REFERENCE.md exactly.
 */
import { apiFetch } from "./client";

// ─── Shared backend types ────────────────────────────────────────────────────

export type UserRole = "OWNER" | "MANAGER" | "APPRAISER" | "CASHIER" | "STAFF";
export type LoanStatus =
  | "DRAFT"
  | "APPRAISAL_PENDING"
  | "APPRAISED"
  | "APPROVAL_PENDING"
  | "APPROVED"
  | "DOCUMENT_PENDING"
  | "DISBURSED"
  | "ACTIVE"
  | "OVERDUE"
  | "NOTICE"
  | "AUCTION_ELIGIBLE"
  | "AUCTIONED"
  | "HOLD"
  | "CLOSED";
export type PacketStatus =
  | "CREATED"
  | "SEALED"
  | "STORED"
  | "IN_CLOSURE_PROCESS"
  | "RETRIEVED"
  | "RELEASED";
export type AppraisalStatus =
  "DRAFT" | "APPRAISER_CONFIRMED" | "MANAGER_APPROVED" | "LOCKED";
export type JewelleryStatus = "PLEDGED" | "PART_RELEASE_PENDING" | "RELEASED";
export type BiometricStatus = "NOT_ENROLLED" | "ENROLLED" | "ENROLLMENT_FAILED";
export type BiometricResult = "MATCH" | "NO_MATCH" | "DEVICE_ERROR";
export type RecordLifecycle =
  "ACTIVE" | "VOIDED" | "CANCELLED" | "REVERSED" | "ARCHIVED";
export type InterestType =
  "MONTHLY_SIMPLE" | "DAILY_SIMPLE" | "ANNUAL_SIMPLE" | "CUSTOM";
export type PaymentMode = "CASH" | "UPI" | "BANK_TRANSFER" | "OTHER";
export type KycDocType =
  "AADHAAR" | "PAN" | "DRIVING_LICENCE" | "VOTER_ID" | "OTHER";
export type VerificationStatus = "PENDING" | "VERIFIED" | "REJECTED";

// ─── Entity shapes ───────────────────────────────────────────────────────────

export interface CustomerDocument {
  id: string;
  documentCode: string;
  docType: KycDocType;
  docNumberMasked: string;
  fileUrl: string;
  verificationStatus: VerificationStatus;
  verifiedAt?: string;
}

export interface BiometricEnrollment {
  id: string;
  enrollmentCode: string;
  status: BiometricStatus;
  enrolledAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Customer {
  id: string;
  customerCode: string;
  fullName: string;
  guardianName?: string | null;
  dateOfBirth?: string | null;
  mobile?: string | null;
  alternateMobile?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  occupation?: string | null;
  photoUrl?: string | null;
  signatureUrl?: string | null;
  kycStatus: VerificationStatus;
  biometricStatus: BiometricStatus;
  status: RecordLifecycle;
  createdAt: string;
  documents?: CustomerDocument[];
  biometric?: BiometricEnrollment | null;
  loans?: Loan[];
  _count?: {
    loans: number;
    documents: number;
  };
  activeLoansCount?: number;
  activeBalance?: number;
  isNil?: boolean;
  lastPledgeDate?: string | null;
  legacyPledgeNo?: string | null;
}

export interface JewelleryPhoto {
  id: string;
  angle: string;
  fileUrl: string;
  capturedAt: string;
}

export interface JewelleryItem {
  id: string;
  itemCode: string;
  category: string;
  description: string;
  grossWeight: number;
  stoneWeight: number;
  netWeight: number;
  purityKarat: string;
  fineness?: number;
  valuationRate: number;
  valuation: number;
  hallmarkDetails?: string;
  identifyingMarks?: string;
  condition?: string;
  ownershipDeclaration: boolean;
  status: JewelleryStatus;
  photos: JewelleryPhoto[];
  createdAt: string;
}

export interface Appraisal {
  id: string;
  loanId: string;
  appraiserId: string;
  status: AppraisalStatus;
  notes?: string;
  approvedById?: string;
  approvedAt?: string;
  goldRateSource?: string;
  goldRateValue?: number;
  goldRateAt?: string;
  createdAt: string;
}

export interface LedgerEntry {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  relatedPaymentId?: string | null;
  reason?: string;
  createdAt: string;
}

export interface StorageLocation {
  id: string;
  branch: string;
  safe: string;
  locker: string;
  shelf: string;
  position: string;
  label: string;
}

export interface PacketMovement {
  id: string;
  reason: string;
  timestamp: string;
  fromLocation?: StorageLocation;
  toLocation?: StorageLocation;
}

export interface Packet {
  id: string;
  packetCode: string;
  loanId: string;
  status: PacketStatus;
  storageLocation?: StorageLocation;
  storageLocationId?: string;
  sealedAt?: string;
  storedAt?: string;
  releasedAt?: string;
  createdAt: string;
  movements?: PacketMovement[];
}

export interface Payment {
  id: string;
  paymentCode: string;
  amount: number;
  paymentDate: string;
  mode: PaymentMode;
  principalComponent: number;
  interestComponent: number;
  penaltyComponent: number;
  otherCharges: number;
  receiptNumber: string;
  transactionRef?: string;
  notes?: string;
  lifecycle: RecordLifecycle;
  createdAt: string;
}

export interface Loan {
  id: string;
  loanCode: string;
  legacyPledgeNo?: string | null;
  customerId: string;
  customer?: Customer;
  schemeId?: string;
  status: LoanStatus;
  principalAmount?: number;
  interestRate?: number;
  interestType?: InterestType;
  processingCharges?: number;
  otherCharges?: number;
  sanctionedDate?: string;
  maturityDate?: string;
  createdAt: string;
  updatedAt: string;
  jewelleryItems?: JewelleryItem[];
  appraisals?: Appraisal[];
  payments?: Payment[];
  ledgerEntries?: LedgerEntry[];
  packet?: Packet;
  documents?: Array<{ id: string; type: string; documentCode?: string }>;
}

export interface AuditLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  userId: string;
  user?: {
    id: string;
    fullName: string;
    role: string;
    email?: string;
  };
  roleAtTime: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string | null;
  result: string;
  timestamp: string;
}

export interface Form9SodReturnPayload {
  verifiedJewelleryCount: boolean;
  biometricOverrideReason?: string;
  loanId: string;
  principalRefund: number;
  interestRefund: number;
  paymentMode?: PaymentMode;
  receiptNo?: string;
  notes?: string;
  returnDate?: string;
}

export interface Form9SodReturnResponse {
  success: boolean;
  loanId: string;
  loanCode: string;
  legacyPledgeNo?: string | null;
  customerName: string;
  receiptNumber: string;
  paymentCode: string;
  principalRefund: number;
  interestRefund: number;
  totalAmount: number;
  returnDate: string;
  itemsReleasedCount: number;
  message: string;
}

export interface RokadRow {
  id: string;
  date: string;
  dateFormatted: string;
  account: string;
  refPNo: string;
  loanCode?: string;
  customerId?: string;
  description: string;
  loanDate: string | null;
  interest: number;
  debit: number;
  credit: number;
  rawTimestamp: number;
}

export interface RokadDailyGroup {
  date: string;
  dateFormatted: string;
  rows: RokadRow[];
  totalInterest: number;
  totalDebit: number;
  totalCredit: number;
  netCapitalTransfer: number;
}

export interface CashBookResponse {
  title: string;
  startDate: string;
  endDate: string;
  availableDates: Array<{
    date: string;
    dateFormatted: string;
    entriesCount: number;
    totalDebit: number;
    totalCredit: number;
  }>;
  dailyGroups: RokadDailyGroup[];
  rows: RokadRow[];
  grandTotals: {
    debit: number;
    credit: number;
    interest: number;
    netBalance: number;
  };
}

export interface CapitalRegisterRow {
  date: string;
  dateFormatted: string;
  pledgedAmount: number;
  refundAmount: number;
  currentBalance: number;
}

export interface CapitalRegisterResponse {
  title: string;
  actReference: string;
  openingBalance: number;
  totalPledged: number;
  totalRefunded: number;
  closingBalance: number;
  rows: CapitalRegisterRow[];
}

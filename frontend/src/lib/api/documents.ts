import { apiFetch, API_BASE_URL } from './client';

export type DocumentType =
  | 'PLEDGE_AGREEMENT'
  | 'APPRAISAL_SHEET'
  | 'PAYMENT_RECEIPT'
  | 'RENEWAL'
  | 'CLOSURE'
  | 'GOLD_RELEASE_RECEIPT'
  | 'CUSTOMER_STATEMENT'
  | 'NOTICE';

export type DocumentStatus =
  | 'GENERATED'
  | 'PRINTED'
  | 'SIGNED_PHYSICALLY'
  | 'PACKET_CREATED'
  | 'STORED'
  | 'SUPERSEDED';

export interface DocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  fileUrl: string;
  reason?: string | null;
  createdById: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  documentCode: string;
  loanId: string;
  type: DocumentType;
  status: DocumentStatus;
  currentVersion: number;
  verificationCode: string;
  createdAt: string;
  updatedAt: string;
  versions: DocumentVersion[];
}

export async function getLoanDocuments(loanId: string): Promise<DocumentRecord[]> {
  return apiFetch<DocumentRecord[]>(`/documents/loan/${loanId}`);
}

export async function markDocumentPrinted(documentId: string): Promise<DocumentRecord> {
  return apiFetch<DocumentRecord>(`/documents/${documentId}/print`, { method: 'POST' });
}

export async function markDocumentSigned(documentId: string): Promise<DocumentRecord> {
  return apiFetch<DocumentRecord>(`/documents/${documentId}/sign`, { method: 'POST' });
}

import { getActiveBook } from '../auth/session';

function withBook(url: string): string {
  const params = new URLSearchParams({ book: getActiveBook() });
  return `${url}?${params}`;
}

export function getPledgeAgreementPdfUrl(loanId: string): string {
  return withBook(`${API_BASE_URL}/documents/pledge-agreement/${loanId}/pdf`);
}

export function getJewelleryAnnexurePdfUrl(loanId: string): string {
  return withBook(`${API_BASE_URL}/documents/jewellery-annexure/${loanId}/pdf`);
}

export function getPaymentReceiptPdfUrl(paymentId: string): string {
  return withBook(`${API_BASE_URL}/documents/payment-receipt/${paymentId}/pdf`);
}

export function getClosureReceiptPdfUrl(loanId: string): string {
  return withBook(`${API_BASE_URL}/documents/closure-receipt/${loanId}/pdf`);
}

export function getRenewalReceiptPdfUrl(loanId: string, entryId?: string): string {
  const base = withBook(`${API_BASE_URL}/documents/renewal-receipt/${loanId}/pdf`);
  return entryId ? `${base}&entryId=${encodeURIComponent(entryId)}` : base;
}

export function getRenewalReleasePdfUrl(loanId: string, entryId?: string): string {
  const base = withBook(`${API_BASE_URL}/documents/renewal-release/${loanId}/pdf`);
  return entryId ? `${base}&entryId=${encodeURIComponent(entryId)}` : base;
}

export async function printPdfDocument(url: string): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load PDF (${res.status})`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = blobUrl;

    const cleanup = () => {
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60_000);
    };

    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.open(url, '_blank', 'noopener,noreferrer');
        } finally {
          cleanup();
        }
      }, 200);
    };

    document.body.appendChild(iframe);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

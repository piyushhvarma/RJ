import type { Response } from 'express';
import type { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
import { DocumentsService } from './documents.service.js';
export declare class DocumentsController {
    private readonly documentsService;
    constructor(documentsService: DocumentsService);
    findByLoan(loanId: string): Promise<({
        versions: {
            id: string;
            createdById: string;
            createdAt: Date;
            fileUrl: string;
            reason: string | null;
            documentId: string;
            versionNumber: number;
            scannedSignedCopyUrl: string | null;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.DocumentStatus;
        createdAt: Date;
        updatedAt: Date;
        loanId: string;
        type: import("@prisma/client").$Enums.DocumentType;
        documentCode: string;
        currentVersion: number;
        verificationCode: string;
    })[]>;
    findById(id: string): Promise<{
        versions: {
            id: string;
            createdById: string;
            createdAt: Date;
            fileUrl: string;
            reason: string | null;
            documentId: string;
            versionNumber: number;
            scannedSignedCopyUrl: string | null;
        }[];
        loan: {
            customer: {
                id: string;
                status: import("@prisma/client").$Enums.RecordLifecycle;
                createdById: string;
                createdAt: Date;
                updatedAt: Date;
                customerCode: string;
                fullName: string;
                guardianName: string | null;
                dateOfBirth: Date | null;
                mobile: string | null;
                alternateMobile: string | null;
                address: string | null;
                city: string | null;
                state: string | null;
                pincode: string | null;
                occupation: string | null;
                photoUrl: string | null;
                signatureUrl: string | null;
                kycStatus: import("@prisma/client").$Enums.VerificationStatus;
                biometricStatus: import("@prisma/client").$Enums.BiometricStatus;
                legacySourceRef: string | null;
            };
            scheme: {
                id: string;
                interestRate: number;
                interestType: import("@prisma/client").$Enums.InterestType;
                name: string;
                ltvThreshold: number | null;
                active: boolean;
                config: import("@prisma/client/runtime/library").JsonValue | null;
            } | null;
            jewelleryItems: {
                id: string;
                status: import("@prisma/client").$Enums.JewelleryStatus;
                createdAt: Date;
                updatedAt: Date;
                itemCode: string;
                loanId: string;
                category: string;
                metalType: import("@prisma/client").$Enums.MetalType;
                description: string;
                grossWeight: number;
                stoneWeight: number;
                netWeight: number;
                purityKarat: string;
                fineness: number | null;
                valuationRate: number;
                valuation: number;
                hallmarkDetails: string | null;
                identifyingMarks: string | null;
                condition: string | null;
                ownershipDeclaration: boolean;
                appraisalRemarks: string | null;
                releasedAt: Date | null;
            }[];
            packet: ({
                storageLocation: {
                    id: string;
                    branch: string;
                    safe: string;
                    locker: string;
                    shelf: string;
                    position: string;
                    label: string;
                } | null;
            } & {
                id: string;
                status: import("@prisma/client").$Enums.PacketStatus;
                createdById: string;
                createdAt: Date;
                updatedAt: Date;
                loanId: string;
                releasedAt: Date | null;
                packetCode: string;
                storageLocationId: string | null;
                sealedAt: Date | null;
                storedAt: Date | null;
            }) | null;
        } & {
            id: string;
            loanCode: string;
            legacyPledgeNo: string | null;
            customerId: string;
            schemeId: string | null;
            status: import("@prisma/client").$Enums.LoanStatus;
            principalAmount: number | null;
            interestRate: number | null;
            interestType: import("@prisma/client").$Enums.InterestType | null;
            processingCharges: number | null;
            otherCharges: number | null;
            sanctionedDate: Date | null;
            maturityDate: Date | null;
            holdReason: import("@prisma/client").$Enums.HoldReason | null;
            holdNotes: string | null;
            createdById: string;
            approvedById: string | null;
            createdAt: Date;
            updatedAt: Date;
        };
    } & {
        id: string;
        status: import("@prisma/client").$Enums.DocumentStatus;
        createdAt: Date;
        updatedAt: Date;
        loanId: string;
        type: import("@prisma/client").$Enums.DocumentType;
        documentCode: string;
        currentVersion: number;
        verificationCode: string;
    }>;
    getPledgeAgreementPdf(loanId: string, res: Response, user?: AuthenticatedUser): Promise<void>;
    getJewelleryAnnexurePdf(loanId: string, res: Response, user?: AuthenticatedUser): Promise<void>;
    getPaymentReceiptPdf(paymentId: string, res: Response, user?: AuthenticatedUser): Promise<void>;
    getClosureReceiptPdf(loanId: string, res: Response, user?: AuthenticatedUser): Promise<void>;
    getRenewalReceiptPdf(loanId: string, res: Response, user?: AuthenticatedUser): Promise<void>;
    markPrinted(id: string, user: AuthenticatedUser): Promise<{
        id: string;
        status: import("@prisma/client").$Enums.DocumentStatus;
        createdAt: Date;
        updatedAt: Date;
        loanId: string;
        type: import("@prisma/client").$Enums.DocumentType;
        documentCode: string;
        currentVersion: number;
        verificationCode: string;
    }>;
    markSigned(id: string, user: AuthenticatedUser): Promise<{
        id: string;
        status: import("@prisma/client").$Enums.DocumentStatus;
        createdAt: Date;
        updatedAt: Date;
        loanId: string;
        type: import("@prisma/client").$Enums.DocumentType;
        documentCode: string;
        currentVersion: number;
        verificationCode: string;
    }>;
}

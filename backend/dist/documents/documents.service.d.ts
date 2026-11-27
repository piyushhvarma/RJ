import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { IdGeneratorService } from '../common/services/id-generator.service.js';
import { PdfGeneratorService } from './pdf-generator.service.js';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator.js';
export declare class DocumentsService {
    private readonly prisma;
    private readonly pdfGenerator;
    private readonly audit;
    private readonly idGenerator;
    constructor(prisma: PrismaService, pdfGenerator: PdfGeneratorService, audit: AuditService, idGenerator: IdGeneratorService);
    private generateVerificationCode;
    getLoanFullDetails(loanId: string): Promise<{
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
        jewelleryItems: ({
            photos: {
                id: string;
                jewelleryItemId: string;
                angle: string;
                fileUrl: string;
                capturedById: string;
                capturedAt: Date;
            }[];
        } & {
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
        })[];
        appraisals: {
            id: string;
            status: import("@prisma/client").$Enums.AppraisalStatus;
            approvedById: string | null;
            createdAt: Date;
            updatedAt: Date;
            loanId: string;
            appraiserId: string;
            notes: string | null;
            approvedAt: Date | null;
            goldRateSource: string | null;
            goldRateValue: number | null;
            goldRateAt: Date | null;
        }[];
        payments: {
            id: string;
            otherCharges: number;
            createdAt: Date;
            paymentDate: Date;
            loanId: string;
            notes: string | null;
            paymentCode: string;
            amount: number;
            mode: import("@prisma/client").$Enums.PaymentMode;
            principalComponent: number;
            interestComponent: number;
            penaltyComponent: number;
            cashierId: string;
            receiptNumber: string;
            transactionRef: string | null;
            lifecycle: import("@prisma/client").$Enums.RecordLifecycle;
        }[];
        ledgerEntries: {
            id: string;
            createdById: string;
            createdAt: Date;
            loanId: string;
            amount: number;
            type: import("@prisma/client").$Enums.LedgerEntryType;
            balanceAfter: number;
            reason: string | null;
            relatedPaymentId: string | null;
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
        documents: ({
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
        })[];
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
    }>;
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
    getDocumentById(documentId: string): Promise<{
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
    getPledgeAgreementPdf(loanId: string, user?: AuthenticatedUser): Promise<{
        buffer: Buffer;
        filename: string;
    }>;
    getJewelleryAnnexurePdf(loanId: string, user?: AuthenticatedUser): Promise<{
        buffer: Buffer;
        filename: string;
    }>;
    getPaymentReceiptPdf(paymentId: string, user?: AuthenticatedUser): Promise<{
        buffer: Buffer;
        filename: string;
    }>;
    getClosureReceiptPdf(loanId: string, user?: AuthenticatedUser): Promise<{
        buffer: Buffer;
        filename: string;
    }>;
    getRenewalReceiptPdf(loanId: string, user?: AuthenticatedUser): Promise<{
        buffer: Buffer;
        filename: string;
    }>;
    private recordDocumentGeneration;
    markPrinted(documentId: string, user: AuthenticatedUser): Promise<{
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
    markSigned(documentId: string, user: AuthenticatedUser): Promise<{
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

/**
 * Suppliers Feature Types.
 * Matches backend contracts exactly.
 */

import type { TransactionResponse } from '../financial-transactions/types';

export interface SupplierResponse {
	id: number;
	name: string;
	code: string;
	wallet: number; // Signed balance: >0 surplus/prepaid, <0 credit/debt, =0 settled
	isVerified: boolean;
	isActive: boolean;
	categories: string[];
	createdAt: string;
}

export interface CreateSupplierRequest {
	name: string;
	code: string;
	categories?: string[];
}

export interface UpdateSupplierRequest {
	name: string;
	categories?: string[];
}

export interface SupplierPaymentResponse {
	id: number;
	supplierId: number | null;
	isWalkIn?: boolean;
	supplierName?: string | null;
	amount: number;
	currency: string;
	paymentMethod: 'cash' | 'bank' | 'credit' | 'wallet' | 'supplier_wallet' | string;
	sourceType: string;
	sourceAccountId: number | null;
	sourceBankId: number | null;
	referenceNumber: string | null;
	externalReference: string | null;
	serviceType: string | null;
	description: string | null;
	status: 'pending' | 'approved' | 'rejected' | 'cancelled' | string;
	rejectionReason: string | null;
	createdBy: number;
	createdAt: string;
	rowVersion: string;
	documentNumber?: string | null;
	requestedByName?: string | null;
	sourceBankName?: string | null;
	sourceAccountName?: string | null;
	cancelledByUserId?: number | null;
	cancelledAt?: string | null;
	cancellationReason?: string | null;
}

export interface SupplierPaymentCancellationRequestItem {
	id: number;
	documentNumber: string;
	supplierPaymentId: number;
	supplierPaymentDocumentNumber?: string | null;
	supplierId: number;
	supplierName: string;
	serviceType: string;
	externalReference: string;
	bookingDocumentNumber?: string | null;
	amount: number;
	paymentMethod: string;
	reason?: string | null;
	status: 'Pending' | 'Approved' | 'Rejected' | string;
	requestedByUserId: number;
	requestedByName: string;
	requestedAt: string;
	reviewedByUserId?: number | null;
	reviewedByName?: string | null;
	reviewedAt?: string | null;
	reviewNote?: string | null;
}

export interface CreateSupplierPaymentCancellationRequest {
	supplierPaymentId: number;
	reason?: string | null;
	directApprove?: boolean;
}

export interface ReviewSupplierPaymentCancellationRequest {
	reviewNote?: string | null;
}

export interface SupplierPaymentCancellationSummaryCounts {
	pendingCount: number;
	pendingTotalAmount: number;
	approvedCount: number;
	rejectedCount: number;
}

export interface SupplierPaymentCancellationListResponse {
	items: SupplierPaymentCancellationRequestItem[];
	totalCount: number;
	page: number;
	pageSize: number;
	summary: SupplierPaymentCancellationSummaryCounts;
}

export interface CreateSupplierPaymentRequest {
	supplierId: number | null;
	isWalkIn?: boolean;
	amount: number;
	paymentMethod: string; // 'Cash', 'Bank', or 'Credit'
	sourceAccountId: string | null;
	referenceNumber?: string | null;
	externalReference?: string | null;
	serviceType?: string | null;
	description?: string | null;
	supplierName: string;
}

export interface RejectSupplierPaymentRequest {
	reason: string;
}

export interface GlReconciliationReportResponse {
	missingJournals: MissingJournalItem[];
	unbalancedJournals: UnbalancedJournalItem[];
	duplicatePostings: DuplicatePostingItem[];
	isReconciled: boolean;
}

export interface MissingJournalItem {
	originType: string;
	id: number;
	reference: string;
	amount: number;
	date: string;
	status: string;
}

export interface UnbalancedJournalItem {
	journalId: number;
	journalNumber: string;
	description: string;
	totalDebits: number;
	totalCredits: number;
	entryDate: string;
}

export interface DuplicatePostingItem {
	sourceType: string;
	sourceId: string;
	count: number;
	details: DuplicateJournalDetails[];
}

export interface DuplicateJournalDetails {
	id: number;
	journalNumber: string;
	debitSum: number;
	entryDate: string;
}

export interface PurchaseReturnResponse {
	id: number;
	supplierId: number;
	originalPurchaseReference: string;
	externalReference: string | null;
	serviceType: string | null;
	amount: number;
	currency: string;
	reason: string;
	status: 'pending' | 'approved' | 'rejected';
	rejectionReason: string | null;
	requestedByUserId: number;
	requestedAt: string;
	approvedByUserId: number | null;
	approvedAt: string | null;
	rejectedByUserId: number | null;
	rejectedAt: string | null;
	correlationId: string | null;
	destinationType: string | null;
	createdAt: string;
	updatedAt: string;
	rowVersion: string;
}

export interface CreatePurchaseReturnRequest {
	supplierId: number;
	originalPurchaseReference: string;
	amount: number;
	reason: string;
	destinationType: 'bank' | 'account' | 'supplier_wallet';
	destinationId: string;
	serviceType: string;
	supplierName: string;
}

export interface RejectPurchaseReturnRequest {
	reason: string;
}

export interface SalesReturnResponse {
	id: number;
	recipientType: 'agent' | 'head' | string;
	recipientId: number;
	originalSaleReference: string;
	externalReference: string | null;
	serviceType: string | null;
	amount: number;
	currency: string;
	reason: string;
	status: 'pending' | 'approved' | 'rejected';
	rejectionReason: string | null;
	requestedByUserId: number;
	requestedAt: string;
	approvedByUserId: number | null;
	approvedAt: string | null;
	rejectedByUserId: number | null;
	rejectedAt: string | null;
	correlationId: string | null;
	createdAt: string;
	updatedAt: string;
	rowVersion: string;
}

export interface CreateSalesReturnRequest {
	recipientType: string; // 'Agent' | 'Head'
	recipientId: number;
	serviceId: string;
	amount: number;
	returnReason: string;
	sourceType: string; // 'bank' | 'account'
	sourceId: string;
	serviceType: string;
}

export interface RejectSalesReturnRequest {
	reason: string;
}

export type { TransactionResponse };

import type { ExpenseResponse } from '$features/expenses/types';

export type PayableTypeOption = 'Tamkeen' | 'EMI' | 'Loan' | 'Credit Facility' | 'Other';
export type PayableFrequency = 'OneTime' | 'Monthly' | 'Quarterly' | 'Custom';
export type DueAdjustmentMode = 'increase' | 'decrease' | 'set_due' | 'set_balance_left';

export interface OutstandingPayableItem {
	expenseHeaderId: number;
	partyName: string;
	category: string;
	headerDescription: string | null;
	payableType: string;
	hasScheduleConfigured: boolean;
	totalDueAmount: number;
	openingPaidAmount: number;
	paidViaTreasury: number;
	totalPaidAmount: number;
	pendingAmount: number;
	balanceLeft: number;
	installmentAmount: number | null;
	nextDueDate: string | null;
	frequency: string;
	isPaused: boolean;
	status: string;
	notes: string | null;
	paymentsCount: number;
	lastPaymentDate: string | null;
	updatedAt: string | null;
}

export interface OutstandingPayablesSummary {
	totalPartiesCount: number;
	activeCount: number;
	overdueCount: number;
	settledCount: number;
	dueNotSetCount: number;
	totalDue: number;
	totalPaid: number;
	totalPendingApproval: number;
	totalBalanceLeft: number;
}

export interface OutstandingPayablesOverview {
	summary: OutstandingPayablesSummary;
	items: OutstandingPayableItem[];
}

export interface OutstandingPayableAdjustmentItem {
	id: number;
	adjustmentType: string;
	previousDueAmount: number;
	newDueAmount: number;
	deltaAmount: number;
	reason: string;
	createdBy: number;
	createdByName: string;
	createdAt: string;
}

export interface OutstandingPayablePaymentItem {
	expenseId: number;
	expenseNumber: string;
	amount: number;
	paymentMethod: string;
	sourceAccountId: number | null;
	sourceAccountName: string | null;
	sourceBankId: number | null;
	sourceBankName: string | null;
	expenseDate: string;
	status: string;
	description: string;
	notes: string | null;
	createdAt: string;
}

export interface OutstandingPayableDetail {
	payable: OutstandingPayableItem;
	adjustments: OutstandingPayableAdjustmentItem[];
	payments: OutstandingPayablePaymentItem[];
}

export interface UpsertOutstandingPayableRequest {
	payableType: string;
	totalDueAmount: number;
	openingPaidAmount: number;
	installmentAmount: number | null;
	nextDueDate: string | null;
	frequency: string;
	isPaused: boolean;
	notes: string | null;
	reason: string | null;
}

export interface AdjustOutstandingPayableDueRequest {
	adjustmentMode: DueAdjustmentMode;
	amount: number;
	reason: string;
}

export interface PayOutstandingPayableRequest {
	amount: number;
	description: string | null;
	paymentMethod: 'cash' | 'bank_transfer' | 'bank';
	sourceAccountId: number | null;
	sourceBankId: number | null;
	notes: string | null;
	expenseDate: string;
}

export type { ExpenseResponse };

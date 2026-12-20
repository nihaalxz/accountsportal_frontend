export const SUPPLIER_PAYMENT_EXCEEDS_PAYABLE_MESSAGE =
	'Supplier payment cannot exceed payable sale amount';

export interface SupplierPaymentValidationInput {
	paymentAmount: number | null | undefined;
	payableSaleAmount: number | null | undefined;
	existingPayments?: Array<{ id?: number | string; amount?: number | string; status?: string }>;
	approvedPurchaseReturnsTotal?: number;
	excludePaymentId?: number | string | null;
}

export interface SupplierPaymentValidationResult {
	valid: boolean;
	errorMessage: string | null;
	remainingAllowance: number;
}

/**
 * Validates that a booking supplier payment (and cumulative active supplier payments
 * net of approved purchase returns) does not exceed the booking's payable sale amount.
 */
export function validateSupplierPaymentAgainstPayableSale(
	input: SupplierPaymentValidationInput
): SupplierPaymentValidationResult {
	const rawPayable = input.payableSaleAmount;
	if (rawPayable == null || Number.isNaN(Number(rawPayable))) {
		return { valid: true, errorMessage: null, remainingAllowance: Number.POSITIVE_INFINITY };
	}

	const payable = Math.max(0, Number(rawPayable) || 0);
	const excludeId = input.excludePaymentId != null ? Number(input.excludePaymentId) : null;

	const otherActivePayments = (input.existingPayments ?? [])
		.filter((p) => {
			const status = (p?.status || '').toLowerCase();
			if (status === 'rejected' || status === 'cancelled') return false;
			if (excludeId != null && p?.id != null && Number(p.id) === excludeId) return false;
			return true;
		})
		.reduce((sum, p) => sum + (Number(p?.amount) || 0), 0);

	const returnsTotal = Math.max(0, Number(input.approvedPurchaseReturnsTotal) || 0);
	const netOtherPayments = Math.max(0, otherActivePayments - returnsTotal);
	const remainingAllowance = Math.max(0, payable - netOtherPayments);

	if (input.paymentAmount == null || Number.isNaN(Number(input.paymentAmount))) {
		return { valid: true, errorMessage: null, remainingAllowance };
	}

	const amount = Number(input.paymentAmount);
	if (amount < 0) {
		return { valid: true, errorMessage: null, remainingAllowance };
	}

	const tolerance = 0.0005;
	if (amount > payable + tolerance || netOtherPayments + amount > payable + tolerance) {
		return {
			valid: false,
			errorMessage: SUPPLIER_PAYMENT_EXCEEDS_PAYABLE_MESSAGE,
			remainingAllowance
		};
	}

	return { valid: true, errorMessage: null, remainingAllowance };
}

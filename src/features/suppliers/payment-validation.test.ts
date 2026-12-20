import { describe, expect, it } from 'vitest';
import {
	SUPPLIER_PAYMENT_EXCEEDS_PAYABLE_MESSAGE,
	validateSupplierPaymentAgainstPayableSale
} from './payment-validation';

describe('validateSupplierPaymentAgainstPayableSale', () => {
	it('allows payment equal to or below payable sale amount when no prior payments exist', () => {
		const equalRes = validateSupplierPaymentAgainstPayableSale({
			paymentAmount: 152,
			payableSaleAmount: 152
		});
		expect(equalRes.valid).toBe(true);
		expect(equalRes.errorMessage).toBeNull();

		const belowRes = validateSupplierPaymentAgainstPayableSale({
			paymentAmount: 120,
			payableSaleAmount: 152
		});
		expect(belowRes.valid).toBe(true);
		expect(belowRes.errorMessage).toBeNull();
	});

	it('rejects single payment exceeding payable sale amount', () => {
		const res = validateSupplierPaymentAgainstPayableSale({
			paymentAmount: 152.001,
			payableSaleAmount: 152
		});
		expect(res.valid).toBe(false);
		expect(res.errorMessage).toBe(SUPPLIER_PAYMENT_EXCEEDS_PAYABLE_MESSAGE);
	});

	it('rejects cumulative active payments exceeding payable sale amount', () => {
		const res = validateSupplierPaymentAgainstPayableSale({
			paymentAmount: 60,
			payableSaleAmount: 100,
			existingPayments: [
				{ id: 1, amount: 50, status: 'approved' },
				{ id: 2, amount: 30, status: 'rejected' }
			]
		});
		expect(res.valid).toBe(false);
		expect(res.errorMessage).toBe(SUPPLIER_PAYMENT_EXCEEDS_PAYABLE_MESSAGE);
		expect(res.remainingAllowance).toBe(50);
	});

	it('excludes the payment being edited or approved and offsets approved purchase returns', () => {
		const res = validateSupplierPaymentAgainstPayableSale({
			paymentAmount: 70,
			payableSaleAmount: 100,
			existingPayments: [
				{ id: 1, amount: 50, status: 'approved' },
				{ id: 2, amount: 40, status: 'pending' }
			],
			approvedPurchaseReturnsTotal: 20,
			excludePaymentId: 2
		});
		expect(res.valid).toBe(true);
		expect(res.remainingAllowance).toBe(70);
	});
});

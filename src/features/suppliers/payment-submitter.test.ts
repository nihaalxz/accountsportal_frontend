import { describe, it, expect } from 'vitest';
import { isAccountsOriginatedPayment, resolveSubmittedByName } from './payment-submitter';

describe('Supplier payment submitter attribution', () => {
	const accountsStaffMap: Record<number, string> = {
		1: 'Sharafudhen Thayyil',
		4: 'ZAHEES',
		8: 'ASHKAR K'
	};

	const opsStaffMap: Record<number, string> = {
		5: 'SANDRA RAJ',
		6: 'Admin',
		8: 'SHAMJAD'
	};

	it('resolves Accounts-originated SupplierWallet payment #13546 (userId=8) to ASHKAR K instead of SHAMJAD', () => {
		const payment = {
			requestedByUserId: 8,
			requestedByName: 'ASHKAR K',
			sourceType: null,
			externalReference: '',
			serviceType: 'SupplierWallet'
		};

		expect(isAccountsOriginatedPayment(payment)).toBe(true);
		expect(resolveSubmittedByName(payment, accountsStaffMap, opsStaffMap)).toBe('ASHKAR K');
	});

	it('resolves Operational Visa payment (userId=8, extRef=1546, no sourceType) to SHAMJAD instead of ASHKAR K', () => {
		const payment = {
			requestedByUserId: 8,
			requestedByName: 'ASHKAR K',
			sourceType: null,
			externalReference: '1546',
			serviceType: 'Visa'
		};

		expect(isAccountsOriginatedPayment(payment)).toBe(false);
		expect(resolveSubmittedByName(payment, accountsStaffMap, opsStaffMap)).toBe('SHAMJAD');
	});

	it('treats booking-linked payment with an Accounts sourceType (e.g. Transport from bank) as Accounts-originated', () => {
		const payment = {
			requestedByUserId: 8,
			requestedByName: null,
			sourceType: 'bank',
			externalReference: '42',
			serviceType: 'Transport'
		};

		expect(isAccountsOriginatedPayment(payment)).toBe(true);
		expect(resolveSubmittedByName(payment, accountsStaffMap, opsStaffMap)).toBe('ASHKAR K');
	});

	it('avoids leaking colliding Accounts name when Ops staff list is empty for an Ops booking payment', () => {
		const payment = {
			requestedByUserId: 8,
			requestedByName: 'ASHKAR K',
			sourceType: null,
			externalReference: '1546',
			serviceType: 'Visa'
		};

		expect(resolveSubmittedByName(payment, accountsStaffMap, {})).toBe('Operator #8');
	});
});

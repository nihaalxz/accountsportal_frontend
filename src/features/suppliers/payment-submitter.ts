export interface SupplierPaymentSubmitterInfo {
	requestedByUserId: number;
	requestedByName?: string | null;
	creatorName?: string | null;
	sourceType?: string | null;
	externalReference?: string | null;
	serviceType?: string | null;
}

function isUsableDisplayName(name?: string | null): boolean {
	if (!name) return false;
	const trimmed = name.trim();
	if (!trimmed) return false;
	const lower = trimmed.toLowerCase();
	return (
		!lower.startsWith('user #') &&
		!lower.startsWith('operator #') &&
		trimmed !== 'Master Accountant'
	);
}

/**
 * Accounts-originated payouts (Prepaid Wallet, Credit Settlement, Advance, or any
 * payout backed by an Accounts bank/cash source or without an operational booking
 * reference) carry a db59296 user ID; operational booking logs carry a db59297 user ID.
 */
export function isAccountsOriginatedPayment(
	payment: Pick<SupplierPaymentSubmitterInfo, 'sourceType' | 'externalReference' | 'serviceType'>
): boolean {
	if (payment.sourceType && payment.sourceType.trim() !== '') {
		return true;
	}
	if (!payment.externalReference || payment.externalReference.trim() === '') {
		return true;
	}
	const normalizedService = (payment.serviceType || '').toLowerCase().replace(/_/g, ' ').trim();
	return (
		normalizedService.includes('wallet') ||
		normalizedService.includes('credit') ||
		normalizedService.includes('advance')
	);
}

export function resolveSubmittedByName(
	payment: SupplierPaymentSubmitterInfo,
	accountsStaffMap: Record<number, string>,
	opsStaffMap: Record<number, string>
): string {
	const userId = payment.requestedByUserId;

	if (isAccountsOriginatedPayment(payment)) {
		const accName = userId ? accountsStaffMap[userId] : undefined;
		if (isUsableDisplayName(accName)) {
			return accName!.trim();
		}
		if (isUsableDisplayName(payment.requestedByName)) {
			return payment.requestedByName!.trim();
		}
		if (isUsableDisplayName(payment.creatorName)) {
			return payment.creatorName!.trim();
		}
		if (!userId) return 'Accountant';
		return userId === 1 ? 'Admin' : `User #${userId}`;
	}

	const opsName = userId ? opsStaffMap[userId] : undefined;
	if (isUsableDisplayName(opsName)) {
		return opsName!.trim();
	}

	const accCollisionName = userId ? accountsStaffMap[userId]?.trim() : undefined;
	if (
		isUsableDisplayName(payment.requestedByName) &&
		payment.requestedByName!.trim() !== accCollisionName
	) {
		return payment.requestedByName!.trim();
	}

	return userId === 1 ? 'Admin' : `Operator #${userId}`;
}

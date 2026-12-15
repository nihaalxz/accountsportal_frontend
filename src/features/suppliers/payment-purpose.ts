import type { SupplierPaymentResponse } from './types';

export interface SupplierPaymentPurposeInfo {
	key: 'wallet' | 'credit' | 'advance' | 'refund';
	label: string;
	sublabel: string;
	badgeClass: string;
}

export function getSupplierPaymentPurpose(
	sp: SupplierPaymentResponse
): SupplierPaymentPurposeInfo | null {
	const rawType = (sp.serviceType || '').toLowerCase().replace(/[-_]/g, '').trim();
	const desc = (sp.description || '').toLowerCase().trim();

	const isBookingService =
		rawType.includes('flight') ||
		rawType.includes('hotel') ||
		rawType.includes('visa') ||
		rawType.includes('holiday') ||
		rawType.includes('package') ||
		rawType.includes('transport') ||
		rawType.includes('vfs') ||
		rawType.includes('activity') ||
		rawType.includes('insurance');

	if (isBookingService) {
		return null;
	}

	if (
		rawType.includes('credit') ||
		desc.includes('settling credit') ||
		desc.includes('credit debt') ||
		desc.includes('credit settlement')
	) {
		return {
			key: 'credit',
			label: 'Credit Settlement',
			sublabel: 'Debt Clearance',
			badgeClass: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
		};
	}

	if (rawType.includes('advance') || desc.includes('advance')) {
		return {
			key: 'advance',
			label: 'Advance Payment',
			sublabel: 'Supplier Advance',
			badgeClass: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20'
		};
	}

	if (rawType.includes('refund') || desc.includes('refund')) {
		return {
			key: 'refund',
			label: 'Supplier Refund',
			sublabel: 'Returned Funds',
			badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
		};
	}

	if (
		rawType.includes('wallet') ||
		desc.includes('top-up') ||
		desc.includes('topup') ||
		desc.includes('wallet top-up') ||
		desc.includes('wallet')
	) {
		return {
			key: 'wallet',
			label: 'Wallet Top-up',
			sublabel: 'Prepaid Wallet',
			badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
		};
	}

	return null;
}

export function isTreasurySupplierPayment(sp: SupplierPaymentResponse): boolean {
	return getSupplierPaymentPurpose(sp) !== null;
}

export function resolvePaymentChannelInfo(
	base: string,
	sourceBankId?: number | null,
	sourceAccountId?: number | null,
	sourceBankName?: string | null,
	sourceAccountName?: string | null,
	bankAccounts: Array<{ id: number; bankName: string }> = [],
	cashAccounts: Array<{ id: number; name: string }> = []
): { method: string; accountName: string | null; full: string } {
	const accountName =
		sourceBankName ||
		sourceAccountName ||
		(sourceBankId ? bankAccounts.find((x) => x.id === sourceBankId)?.bankName : undefined) ||
		(sourceAccountId ? cashAccounts.find((x) => x.id === sourceAccountId)?.name : undefined) ||
		null;

	return {
		method: base,
		accountName,
		full: accountName ? `${base} (${accountName})` : base
	};
}

export function getSupplierPaymentChannel(
	sp: SupplierPaymentResponse,
	bankAccounts: Array<{ id: number; bankName: string }> = [],
	cashAccounts: Array<{ id: number; name: string }> = []
): string {
	const pm = (sp.paymentMethod || '').toLowerCase();
	const base =
		pm === 'bank' || pm === 'bank_transfer'
			? 'Bank'
			: pm === 'cash'
				? 'Cash'
				: pm === 'credit'
					? 'Credit'
					: pm === 'wallet' || pm === 'supplier_wallet'
						? 'Wallet'
						: pm;
	return resolvePaymentChannelInfo(
		base,
		sp.sourceBankId,
		sp.sourceAccountId,
		sp.sourceBankName,
		sp.sourceAccountName,
		bankAccounts,
		cashAccounts
	).full;
}

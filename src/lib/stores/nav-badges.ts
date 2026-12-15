import { writable, get } from 'svelte/store';
import { apiFetch } from '$lib/api/api-client';
import { hasRole, isAuthenticated } from '$lib/stores/auth';
import { getExpenseHeaders } from '$features/expenses/api';
import { getSalaryPayments } from '$features/payroll/services/payroll-api';

export interface NavBadgeCounts {
	pendingApprovalsCount: number;
	pendingReceiptsCount: number;
	pendingSalesReceiptsCount: number;
	pendingAccountsReceiptsCount: number;
}

const INITIAL_COUNTS: NavBadgeCounts = {
	pendingApprovalsCount: 0,
	pendingReceiptsCount: 0,
	pendingSalesReceiptsCount: 0,
	pendingAccountsReceiptsCount: 0
};

const EXCLUDED_TREASURY_TXN_REF_TYPES = new Set([
	'visa',
	'flight',
	'hotel',
	'holiday',
	'transport',
	'vfs',
	'other',
	'sale',
	'receipt',
	'expense',
	'supplier_wallet',
	'supplier_credit_clearance',
	'supplier_payment',
	'salary'
]);

const _navBadges = writable<NavBadgeCounts>({ ...INITIAL_COUNTS });

export const navBadges = {
	subscribe: _navBadges.subscribe
};

let inFlightPromise: Promise<void> | null = null;
let lastFetchedAt = 0;
const REFRESH_COOLDOWN_MS = 10_000;

export function resetNavBadges() {
	lastFetchedAt = 0;
	_navBadges.set({ ...INITIAL_COUNTS });
}

export function setPendingApprovalsCount(count: number) {
	_navBadges.update((prev) => ({
		...prev,
		pendingApprovalsCount: Math.max(0, count)
	}));
}

export function setPendingReceiptsCounts(salesCount: number, accountsCount: number) {
	const cleanSales = Math.max(0, salesCount);
	const cleanAccounts = Math.max(0, accountsCount);
	_navBadges.update((prev) => ({
		...prev,
		pendingSalesReceiptsCount: cleanSales,
		pendingAccountsReceiptsCount: cleanAccounts,
		pendingReceiptsCount: cleanSales + cleanAccounts
	}));
}

async function fetchPendingReceiptsSummary(): Promise<{ sales: number; accounts: number }> {
	try {
		const res = await apiFetch<{
			salesPortalPendingCount?: number;
			accountsPortalPendingCount?: number;
		}>('api/sales-entries/receipts/pending-summary');
		if (res && typeof res.salesPortalPendingCount === 'number' && typeof res.accountsPortalPendingCount === 'number') {
			return {
				sales: res.salesPortalPendingCount,
				accounts: res.accountsPortalPendingCount
			};
		}
	} catch {
		// Fall back when dedicated summary endpoint is not yet running
	}

	const [salesRes, accountsRes] = await Promise.all([
		apiFetch<{ items?: Array<{ status?: string; syncStatus?: string | null }> }>(
			'api/sales-entries/receipts?page=1&pageSize=1000'
		).catch(() => null),
		apiFetch<{ totalCount?: number }>(
			'api/sales-entries/accounts-receipts?status=pending&page=1&pageSize=1'
		).catch(() => null)
	]);

	const salesPending = Array.isArray(salesRes?.items)
		? salesRes.items.filter((r) => {
				const st = (r.status || '').toLowerCase();
				return st === 'pending' || r.syncStatus === 'PendingSync';
			}).length
		: 0;
	const accountsPending = Number(accountsRes?.totalCount) || 0;

	return { sales: salesPending, accounts: accountsPending };
}

async function fetchPendingApprovalsTotal(): Promise<number> {
	if (!hasRole('master_accountant')) return 0;

	const [
		approvalsRes,
		expensesRes,
		headersRes,
		transactionsRes,
		journalsRes,
		purchaseReturnsRes,
		salesReturnsRes,
		supplierPaymentsRes,
		salaryPaymentsRes
	] = await Promise.all([
		apiFetch<unknown[]>('api/pending-approvals?status=pending').catch(() => []),
		apiFetch<Array<{ status?: string; expenseCategoryId?: number; correlationId?: string | null }>>('api/Expenses').catch(() => []),
		getExpenseHeaders().catch(() => []),
		apiFetch<Array<{ status?: string; transactionType?: string; referenceType?: string | null }>>(
			'api/Transaction?status=pending&pageSize=1000'
		).catch(() => []),
		apiFetch<Array<{ status?: string }>>('api/JournalEntries').catch(() => []),
		apiFetch<Array<{ status?: string }>>('api/purchase-returns?status=pending').catch(() => []),
		apiFetch<Array<{ status?: string }>>('api/sales-returns?status=pending').catch(() => []),
		apiFetch<Array<{ serviceType?: string; externalReference?: string | null; status?: string }>>(
			'api/supplier-payments',
			{ params: { status: 'Pending' } }
		).catch(() => []),
		getSalaryPayments().catch(() => [])
	]);

	const categories = Array.isArray(headersRes) ? headersRes : [];

	const approvalsCount = Array.isArray(approvalsRes) ? approvalsRes.length : 0;

	const expensesCount = (Array.isArray(expensesRes) ? expensesRes : []).filter((e) => {
		if ((e.status || '').toLowerCase() !== 'pendingapproval') return false;
		const cat = categories.find((c: any) => Number(c.id) === Number(e.expenseCategoryId));
		if (cat && (cat.category === 'Contra' || cat.name === 'Internal Contra Transfer')) return false;
		if (e.correlationId && e.correlationId.startsWith('SalaryPayout_')) return false;
		if (cat && cat.name === 'Staff Salary') return false;
		return true;
	}).length;

	const txnsCount = (Array.isArray(transactionsRes) ? transactionsRes : []).filter((t) => {
		const st = (t.status || '').toLowerCase();
		const tt = (t.transactionType || '').toLowerCase();
		const refType = (t.referenceType || '').toLowerCase();
		if (st !== 'pending') return false;
		if (tt !== 'outgoing' && tt !== 'contra') return false;
		if (tt !== 'contra' && refType && EXCLUDED_TREASURY_TXN_REF_TYPES.has(refType)) return false;
		return true;
	}).length;

	const journalsCount = (Array.isArray(journalsRes) ? journalsRes : []).filter(
		(j) => (j.status || '').toLowerCase() === 'pending'
	).length;

	const purchaseReturnsCount = (Array.isArray(purchaseReturnsRes) ? purchaseReturnsRes : []).filter((r) =>
		(r.status || '').toLowerCase().includes('pending')
	).length;

	const salesReturnsCount = (Array.isArray(salesReturnsRes) ? salesReturnsRes : []).filter((r) =>
		(r.status || '').toLowerCase().includes('pending')
	).length;

	const supplierSettlementsCount = (Array.isArray(supplierPaymentsRes) ? supplierPaymentsRes : []).filter((p) => {
		const st = (p.serviceType || '').toLowerCase().trim();
		const isCredit = st === 'supplier_credit' || st.includes('credit');
		const isWallet = st === 'supplier_wallet' || st.includes('wallet') || st.includes('deposit');
		const isTreasury = !p.externalReference || p.externalReference.trim() === '';
		return (isCredit || isWallet) && isTreasury && (p.status || '').toLowerCase() === 'pending';
	}).length;

	const salaryPayoutsCount = (Array.isArray(salaryPaymentsRes) ? salaryPaymentsRes : []).filter((p: any) => {
		const st = (p.status || '').toLowerCase();
		return st === 'pendingaccount' || st === 'pending';
	}).length;

	return (
		approvalsCount +
		expensesCount +
		txnsCount +
		journalsCount +
		purchaseReturnsCount +
		salesReturnsCount +
		supplierSettlementsCount +
		salaryPayoutsCount
	);
}

export async function refreshNavBadges(force = false): Promise<void> {
	if (typeof window === 'undefined' || !get(isAuthenticated)) {
		return;
	}

	const now = Date.now();
	if (!force && inFlightPromise) {
		return inFlightPromise;
	}
	if (!force && now - lastFetchedAt < REFRESH_COOLDOWN_MS) {
		return;
	}

	inFlightPromise = (async () => {
		try {
			const [receiptCounts, approvalsCount] = await Promise.all([
				fetchPendingReceiptsSummary().catch(() => ({ sales: 0, accounts: 0 })),
				fetchPendingApprovalsTotal().catch(() => 0)
			]);

			_navBadges.set({
				pendingApprovalsCount: approvalsCount,
				pendingSalesReceiptsCount: receiptCounts.sales,
				pendingAccountsReceiptsCount: receiptCounts.accounts,
				pendingReceiptsCount: receiptCounts.sales + receiptCounts.accounts
			});
			lastFetchedAt = Date.now();
		} finally {
			inFlightPromise = null;
		}
	})();
	return inFlightPromise;
}

import { writable, get } from 'svelte/store';
import { apiFetch } from '$lib/api/api-client';
import { hasRole, isAuthenticated } from '$lib/stores/auth';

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

const _navBadges = writable<NavBadgeCounts>({ ...INITIAL_COUNTS });

export const navBadges = {
	subscribe: _navBadges.subscribe
};

let inFlightPromise: Promise<void> | null = null;
let lastFetchedAt = 0;
let debouncedRefreshTimer: ReturnType<typeof setTimeout> | null = null;
const REFRESH_COOLDOWN_MS = 10_000;

export function resetNavBadges() {
	if (debouncedRefreshTimer) {
		clearTimeout(debouncedRefreshTimer);
		debouncedRefreshTimer = null;
	}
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

	const res = await apiFetch<{ total?: number }>('api/pending-approvals/summary').catch(() => null);
	return typeof res?.total === 'number' ? Math.max(0, res.total) : 0;
}

export function scheduleNavBadgesRefresh(delayMs = 1500): void {
	if (typeof window === 'undefined' || !get(isAuthenticated)) {
		return;
	}
	if (debouncedRefreshTimer) {
		clearTimeout(debouncedRefreshTimer);
	}
	debouncedRefreshTimer = setTimeout(() => {
		debouncedRefreshTimer = null;
		refreshNavBadges(true);
	}, delayMs);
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

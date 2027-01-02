<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { hasRole } from '$lib/stores/auth';
	import { setPendingApprovalsCount, scheduleNavBadgesRefresh } from '$lib/stores/nav-badges';

	import { apiFetch } from '$lib/api/api-client';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import * as Alert from '$lib/components/ui/alert';
	import * as Card from '$lib/components/ui/card';
	import { addToast } from '$lib/stores/toast';
	import { formatDateOnly, formatDateTime, getBahrainDateString, getBahrainPresetRanges, parseDate } from '$lib/formatters/date';
	import { approveExpense, rejectExpense, getExpenseHeaders } from '$features/expenses/api';
	import { getAccounts } from '$features/cash-accounts/api';
	import { getBanks } from '$features/bank-accounts/api';
	import {
		approvePurchaseReturn,
		rejectPurchaseReturn,
		approveSalesReturn,
		rejectSalesReturn,
		approveSupplierPayment,
		rejectSupplierPayment,
		getSupplierPayments
	} from '$features/suppliers/api';
	import {
		getHeadDiscounts,
		approveHeadDiscount,
		rejectHeadDiscount,
		type HeadDiscountResponse
	} from '$features/head-discounts/api';
	import { fetchAccountsStaff } from '$features/staffs/api/staffs-api';
	import { getSalaryPayments, updateSalaryPaymentStatus } from '$features/payroll/services/payroll-api';
	import type { SalaryPayment } from '$features/payroll/types';
	import AssignSalaryAccountModal from '$features/payroll/components/AssignSalaryAccountModal.svelte';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import { exportToCSV } from '$lib/utils/csv-exporter';
	import { previewDocument } from '$lib/utils/preview-document';
	import {
		Clock,
		Check,
		X,
		CheckSquare,
		RefreshCw,
		Search,
		Filter,
		UserCheck,
		Users,
		Landmark,
		Wallet,
		Layers,
		AlertCircle,
		CheckCircle2,
		XCircle,
		ListChecks,
		ShieldAlert,
		Receipt,
		BookOpen,
		Download,
		FileText,
		Calendar,
		RotateCcw,
		ArrowRight,
		ArrowDownLeft,
		ArrowUpRight,
		ArrowUpDown,
		DollarSign,
		Building,
		CheckCheck,
		Info,
		Tag,
		Sparkles,
		ChevronRight,
		CornerDownRight,
		Coins,
		ExternalLink,
		BadgePercent
	} from 'lucide-svelte';
	import {
		fetchDealCancellations,
		toSalesBookingRouteSegment,
		type DealCancellationRequestItem
	} from '$features/deal-cancellations/api';
	import { OPERATIONAL_PORTAL_API_URL } from '$lib/config';
	import DealCancelReviewModal from '$features/deal-cancellations/components/DealCancelReviewModal.svelte';
	import { fetchSupplierPaymentCancellations } from '$features/suppliers/api';
	import type { SupplierPaymentCancellationRequestItem } from '$features/suppliers/types';
	import SupplierPaymentCancelReviewModal from '$features/suppliers/components/SupplierPaymentCancelReviewModal.svelte';

	interface PendingApprovalItem {
		id: number;
		entityType: string;
		payloadJson: string;
		submittedByName: string;
		submittedByUserId: number;
		submittedAt: string;
		status: string;
		reviewedByName: string | null;
		reviewedAt: string | null;
	}

	interface PendingExpenseItem {
		id: number;
		expenseNumber: string;
		expenseCategoryId: number;
		amount: number;
		currency: string;
		description: string;
		paymentMethod: string;
		sourceAccountId: number | null;
		sourceBankId: number | null;
		expenseDate: string;
		status: string;
		notes: string | null;
		correlationId?: string | null;
		createdBy: number;
		createdAt: string;
		approvedAt?: string | null;
		rejectedBy?: number | null;
		rejectedAt?: string | null;
		rejectionReason?: string | null;
	}

	interface PendingTransactionItem {
		id: number;
		transactionType: string;
		amount: number;
		paymentMethod: string;
		referenceType?: string | null;
		referenceId?: string | null;
		description: string | null;
		status: string;
		createdBy: number;
		createdAt: string;
		approvedBy?: number | null;
		approvedByName?: string | null;
		approvedAt?: string | null;
		rejectedBy?: number | null;
		rejectedByName?: string | null;
		rejectedAt?: string | null;
		returnReason?: string | null;
		createdByName?: string;
		sourceAccountName?: string;
		destinationAccountName?: string;
		sourceBankName?: string;
		destinationBankName?: string;
		sourceAccountId?: number | null;
		destinationAccountId?: number | null;
		sourceBankId?: number | null;
		destinationBankId?: number | null;
		destinationParty?: { type: string; id: number; name: string } | null;
	}

	interface PendingJournalItem {
		id: number;
		journalNumber: string;
		transferReference?: string | null;
		debitPartyType: string;
		debitPartyId: number;
		debitPartyName: string;
		creditPartyType: string;
		creditPartyId: number;
		creditPartyName: string;
		amount: number;
		status: string;
		note: string | null;
		createdBy: number | null;
		createdByName?: string | null;
		approvedBy?: number | null;
		approvedByName?: string | null;
		approvedAt?: string | null;
		createdAt: string;
		updatedAt: string;
		rowVersion: string;
	}

	interface PendingSupplierSettlementItem {
		id: number;
		supplierId: number | null;
		isWalkIn?: boolean;
		supplierName?: string | null;
		amount: number;
		currency: string;
		paymentMethod: string;
		sourceType?: string | null;
		sourceAccountId?: number | null;
		sourceBankId?: number | null;
		referenceNumber?: string | null;
		externalReference?: string | null;
		serviceType?: string | null;
		description?: string | null;
		status: string;
		rejectionReason?: string | null;
		createdBy?: number;
		createdAt?: string;
		requestedByUserId?: number;
		requestedByName?: string | null;
		requestedAt?: string;
		approvedByUserId?: number | null;
		approvedAt?: string | null;
		rejectedByUserId?: number | null;
		rejectedAt?: string | null;
		rowVersion?: string;
		documentNumber?: string | null;
	}

	let loading = $state(true);
	let isExportingPdf = $state(false);
	let pendingApprovals = $state<PendingApprovalItem[]>([]);
	let pendingExpenses = $state<PendingExpenseItem[]>([]);
	let pendingTransactions = $state<PendingTransactionItem[]>([]);
	let pendingJournals = $state<PendingJournalItem[]>([]);
	let pendingPurchaseReturns = $state<any[]>([]);
	let pendingSalesReturns = $state<any[]>([]);
	let pendingHeadDiscounts = $state<HeadDiscountResponse[]>([]);
	let pendingSupplierSettlements = $state<PendingSupplierSettlementItem[]>([]);
	let pendingSalaryPayouts = $state<SalaryPayment[]>([]);
	let assignSalaryTarget = $state<SalaryPayment | null>(null);
	let pendingDealCancellations = $state<DealCancellationRequestItem[]>([]);
	let dealCancelReviewTarget = $state<DealCancellationRequestItem | null>(null);
	let dealCancelReviewMode = $state<'approve' | 'reject'>('approve');
	let pendingSpCancellations = $state<SupplierPaymentCancellationRequestItem[]>([]);
	let spCancelReviewTarget = $state<SupplierPaymentCancellationRequestItem | null>(null);
	let spCancelReviewMode = $state<'approve' | 'reject'>('approve');
	let staffUsers = $state<any[]>([]);
	let headsList = $state<any[]>([]);
	let agentsList = $state<any[]>([]);
	let suppliersList = $state<any[]>([]);
	let categoriesList = $state<any[]>([]);
	let cashAccountsList = $state<any[]>([]);
	let bankAccountsList = $state<any[]>([]);
	let lookupsLoaded = $state(false);
	let activeTab = $state<string>('all');
	let processingId = $state<string | number | null>(null);
	let processingAction = $state<'approve' | 'reject' | null>(null);
	let displayLimit = $state(30);

	const staffUsersById = $derived.by(() => new Map(staffUsers.map((u: any) => [Number(u.id), u])));
	const headsById = $derived.by(() => new Map(headsList.map((h: any) => [Number(h.id), h])));
	const agentsById = $derived.by(() => new Map(agentsList.map((a: any) => [Number(a.id), a])));
	const suppliersById = $derived.by(() => new Map(suppliersList.map((s: any) => [Number(s.id), s])));
	const categoriesById = $derived.by(() => new Map(categoriesList.map((c: any) => [Number(c.id), c])));
	const cashAccountsById = $derived.by(() => new Map(cashAccountsList.map((a: any) => [Number(a.id), a])));
	const bankAccountsById = $derived.by(() => new Map(bankAccountsList.map((b: any) => [Number(b.id), b])));

	// Synchronize activeTab with URL ?tab= query parameter
	$effect(() => {
		const tabFromUrl = $page.url.searchParams.get('tab');
		if (tabFromUrl && tabFromUrl !== activeTab) {
			activeTab = tabFromUrl;
		}
	});

	function getOperationsDealCancellationsUrl(): string {
		if (typeof window !== 'undefined' && window.location.hostname.endsWith('texastravels.cloud')) {
			return 'https://operations.texastravels.cloud/deal-cancellations';
		}
		if (OPERATIONAL_PORTAL_API_URL.includes('api-operations.')) {
			return `${OPERATIONAL_PORTAL_API_URL.replace('api-operations.', 'operations.').replace(/\/$/, '')}/deal-cancellations`;
		}
		return 'http://localhost:5174/deal-cancellations';
	}

	function switchTab(tab: string) {
		activeTab = tab;
		displayLimit = 30;
		const url = new URL($page.url);
		if (tab === 'all') {
			url.searchParams.delete('tab');
		} else {
			url.searchParams.set('tab', tab);
		}
		goto(url.pathname + url.search, { replaceState: true, noScroll: true, keepFocus: true });
	}

	function getDetailUrl(category: string, id: number): string {
		const params = new URLSearchParams();
		if (statusFilter) params.set('status', statusFilter);
		if (activeTab && activeTab !== 'all') params.set('tab', activeTab);
		const qs = params.toString();
		return `/pending-approvals/${category}/${id}${qs ? `?${qs}` : ''}`;
	}

	// Filtering & Date Range State
	type StatusScope = 'pending' | 'approved_today' | 'approved_all' | 'rejected_today' | 'rejected_all' | 'all';
	type SortOrder = 'latest' | 'oldest';
	let statusFilter = $state<StatusScope>('pending');
	let sortOrder = $state<SortOrder>('latest');
	let datePreset = $state<'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom'>('all');
	let startDate = $state<string>('');
	let endDate = $state<string>('');
	let searchQuery = $state<string>('');
	let debouncedSearchQuery = $state<string>('');

	$effect(() => {
		const q = searchQuery;
		if (!q.trim()) {
			debouncedSearchQuery = '';
			displayLimit = 30;
			return;
		}
		const handle = setTimeout(() => {
			debouncedSearchQuery = q;
			displayLimit = 30;
		}, 200);
		return () => clearTimeout(handle);
	});

	// Selection State
	let selectedKeys = $state<string[]>([]);
	let isBulkProcessing = $state(false);

	// Rejection Modal State
	let rejectionModalOpen = $state(false);
	let isRejectingModal = $state(false);
	let rejectionTarget = $state<{ type: 'single-approval' | 'single-expense' | 'single-transaction' | 'single-journal' | 'single-purchase-return' | 'single-sales-return' | 'single-head-discount' | 'single-supplier-settlement' | 'single-salary-payout' | 'bulk'; item?: any } | null>(null);
	let rejectionReason = $state('Rejected by Master Accountant');

	const quickRejectionReasons = [
		'Incorrect Amount',
		'Missing Supporting Documents',
		'Invalid Payment Channel',
		'Duplicate Submission',
		'Incorrect Beneficiary Details'
	];

	function getTodayDateString(): string {
		return getBahrainDateString();
	}

	function handleDatePresetChange(preset: 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom') {
		datePreset = preset;

		if (preset === 'all') {
			startDate = '';
			endDate = '';
		} else if (preset === 'today') {
			const ranges = getBahrainPresetRanges();
			startDate = ranges.today.startDate;
			endDate = ranges.today.endDate;
		} else if (preset === 'yesterday') {
			const now = new Date();
			const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bahrain', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
			const year = parseInt(parts.find((p) => p.type === 'year')?.value || '2026', 10);
			const month = parseInt(parts.find((p) => p.type === 'month')?.value || '1', 10);
			const day = parseInt(parts.find((p) => p.type === 'day')?.value || '1', 10);
			const d = new Date(year, month - 1, day);
			d.setDate(d.getDate() - 1);
			const yestStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
			startDate = yestStr;
			endDate = yestStr;
		} else if (preset === 'this_week') {
			const ranges = getBahrainPresetRanges();
			startDate = ranges.thisWeek.startDate;
			endDate = ranges.thisWeek.endDate;
		} else if (preset === 'this_month') {
			const ranges = getBahrainPresetRanges();
			startDate = ranges.thisMonth.startDate;
			endDate = ranges.thisMonth.endDate;
		}
		displayLimit = 30;
		loadAllPending();
	}

	function handleStatusFilterChange(newStatus: StatusScope) {
		const wasTodayScope = statusFilter === 'approved_today' || statusFilter === 'rejected_today';
		statusFilter = newStatus;
		displayLimit = 30;
		if (newStatus === 'approved_today' || newStatus === 'rejected_today') {
			datePreset = 'today';
			const today = getTodayDateString();
			startDate = today;
			endDate = today;
		} else if (wasTodayScope) {
			datePreset = 'all';
			startDate = '';
			endDate = '';
		}
		loadAllPending();
	}

	function getStatusBadgeClass(status: string | null | undefined): string {
		const st = (status || '').toLowerCase();
		if (st.includes('reject')) {
			return 'bg-rose-500/10 text-rose-600 border border-rose-500/20';
		}
		return 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20';
	}

	function resetFilters() {
		statusFilter = 'pending';
		sortOrder = 'latest';
		datePreset = 'all';
		startDate = '';
		endDate = '';
		searchQuery = '';
		debouncedSearchQuery = '';
		displayLimit = 30;
		loadAllPending();
	}

	function getRecipientLabel(type: string | undefined, id: number | string | undefined, item?: any): string {
		if (item?.recipientName) return item.recipientName;
		if (!id) return 'N/A';
		const rType = (type || '').toLowerCase().trim();
		const numericId = Number(id);

		if (rType === 'agent') {
			const ag = agentsById.get(numericId);
			if (ag) {
				const name = ag.agencyName || ag.name || ag.fullName || `${ag.firstName || ''} ${ag.lastName || ''}`.trim();
				if (name) return name;
			}
			return `Agent #${id}`;
		}

		if (rType === 'head') {
			const hd = headsById.get(numericId);
			if (hd) {
				const name = hd.fullName || hd.headName || hd.name || `${hd.firstName || ''} ${hd.lastName || ''}`.trim();
				if (name) return name;
			}
			return `Head #${id}`;
		}

		return `${type || 'Recipient'} #${id}`;
	}

	function getSupplierLabel(id: number | null | undefined, item?: any): string {
		if (item?.isWalkIn || (!id && item?.supplierName)) {
			return `${item?.supplierName || 'Walk-in Supplier'} (Walk-in)`;
		}
		if (!id) return item?.supplierName || 'Walk-in Supplier';
		const s = suppliersById.get(Number(id));
		if (s) return `${s.name} (${s.code})`;
		return item?.supplierName || `Supplier #${id}`;
	}

	function getCategoryLabel(categoryId: number): string {
		const cat = categoriesById.get(Number(categoryId));
		if (cat) return `${cat.name} (${cat.category})`;
		return `Category #${categoryId}`;
	}

	function getCashAccountLabel(accId: number | null): string {
		if (!accId) return '';
		const acc = cashAccountsById.get(Number(accId));
		if (acc) return `${acc.name}`;
		return `Cash Account #${accId}`;
	}

	function getBankAccountLabel(bankId: number | null): string {
		if (!bankId) return '';
		const b = bankAccountsById.get(Number(bankId));
		if (b) return `${b.bankName}${b.accountNumber ? ` (${b.accountNumber})` : ''}`;
		return `Bank Account #${bankId}`;
	}

	function getPaymentChannelLabel(method: string, sourceAccountId: number | null, sourceBankId: number | null): string {
		const m = (method || '').toLowerCase();
		if (m === 'cash' || sourceAccountId) {
			const accName = getCashAccountLabel(sourceAccountId);
			return accName ? `Cash Account — ${accName}` : 'Cash Account';
		}
		if (m === 'bank' || m === 'bank_transfer' || sourceBankId) {
			const bankName = getBankAccountLabel(sourceBankId);
			return bankName ? `Bank Account — ${bankName}` : 'Bank Account';
		}
		return method || 'Cash / Bank Account';
	}

	function getSalesReturnChannelLabel(sr: any): string {
		if (sr?.sourceBankId) {
			return getPaymentChannelLabel('bank', null, sr.sourceBankId);
		}
		if (sr?.sourceAccountId) {
			return getPaymentChannelLabel('cash', sr.sourceAccountId, null);
		}
		const recType = (sr?.recipientType || '').toLowerCase();
		return recType === 'agent' ? 'Agent Wallet' : "Head's Wallet";
	}

	async function loadStaticLookups(force = false) {
		if (lookupsLoaded && !force) return;
		const [suppliersRes, staffRes, agentsRes, headersRes, cashRes, banksRes] = await Promise.all([
			apiFetch<any[]>('api/supplier').catch(() => []),
			fetchAccountsStaff().catch(() => []),
			apiFetch<any>('api/agent').catch(() => null),
			getExpenseHeaders().catch(() => []),
			getAccounts().catch(() => []),
			getBanks().catch(() => [])
		]);

		suppliersList = Array.isArray(suppliersRes) ? suppliersRes : (suppliersRes as any)?.items || [];
		staffUsers = staffRes || [];
		if (agentsRes) agentsList = Array.isArray(agentsRes) ? agentsRes : (agentsRes.items || []);
		categoriesList = headersRes || [];
		cashAccountsList = cashRes || [];
		bankAccountsList = banksRes || [];
		lookupsLoaded = true;
	}

	async function loadAllPending() {
		loading = true;
		selectedKeys = [];
		try {
			let paStatus = 'pending';
			let expStatus = 'pending';
			let txnStatus = 'pending';
			let jrnStatus = 'pending';
			let prStatus = 'pending';
			let srStatus = 'pending';
			let spStatus = 'Pending';
			let salStatus: string | undefined = 'PendingAccount,Pending';
			let dcStatus = 'Pending';

			if (statusFilter === 'approved_today' || statusFilter === 'approved_all') {
				paStatus = 'approved';
				expStatus = 'approved';
				txnStatus = 'approved';
				jrnStatus = 'approved';
				prStatus = 'approved';
				srStatus = 'approved';
				spStatus = 'Approved';
				salStatus = 'Paid';
				dcStatus = 'Approved';
			} else if (statusFilter === 'rejected_today' || statusFilter === 'rejected_all') {
				paStatus = 'rejected';
				expStatus = 'rejected';
				txnStatus = 'rejected';
				jrnStatus = 'rejected';
				prStatus = 'rejected';
				srStatus = 'rejected';
				spStatus = 'Rejected';
				salStatus = 'Cancelled';
				dcStatus = 'Rejected';
			} else if (statusFilter === 'all') {
				paStatus = 'all';
				expStatus = 'all';
				txnStatus = 'all';
				jrnStatus = 'all';
				prStatus = 'all';
				srStatus = 'all';
				spStatus = 'all';
				salStatus = undefined;
				dcStatus = 'All';
			}

			const isTodayScope = statusFilter === 'approved_today' || statusFilter === 'rejected_today';
			const queryStart = startDate || (isTodayScope ? getTodayDateString() : '');
			const queryEnd = endDate || (isTodayScope ? getTodayDateString() : '');
			const historyLimit = statusFilter === 'pending' ? undefined : 250;

			const commonParams: Record<string, string | number | boolean> = {};
			if (queryStart) commonParams.startDate = queryStart;
			if (queryEnd) commonParams.endDate = queryEnd;
			if (historyLimit) commonParams.pageSize = historyLimit;

			const failedSources: string[] = [];
			const track = <T>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
				p.catch((err) => {
					console.error(`[PendingApprovals] Failed to load ${label}:`, err);
					failedSources.push(label);
					return fallback;
				});

			const [
				approvalsRes,
				expensesRes,
				transactionsRes,
				journalsRes,
				purchaseReturnsRes,
				salesReturnsRes,
				headDiscountsRes,
				supplierPaymentsRes,
				salaryPaymentsRes,
				dealCancellationsRes,
				spCancellationsRes
			] = await Promise.all([
				track(
					'Registrations',
					apiFetch<PendingApprovalItem[]>('api/pending-approvals', {
						params: { status: paStatus, ...commonParams }
					}),
					[] as PendingApprovalItem[]
				),
				track(
					'Payment Vouchers',
					apiFetch<PendingExpenseItem[]>('api/Expenses', {
						params: { status: expStatus, ...commonParams }
					}),
					[] as PendingExpenseItem[]
				),
				track(
					'Treasury Transactions',
					apiFetch<PendingTransactionItem[]>('api/Transaction', {
						params: {
							status: txnStatus,
							treasuryOnly: true,
							pageSize: statusFilter === 'pending' ? 1000 : 250,
							...(queryStart ? { startDate: queryStart } : {}),
							...(queryEnd ? { endDate: queryEnd } : {})
						}
					}),
					[] as PendingTransactionItem[]
				),
				track(
					'Party Transfers',
					apiFetch<PendingJournalItem[]>('api/JournalEntries', {
						params: { status: jrnStatus, ...commonParams }
					}),
					[] as PendingJournalItem[]
				),
				track(
					'Purchase Returns',
					apiFetch<any[]>('api/purchase-returns', {
						params: { status: prStatus, ...commonParams }
					}),
					[] as any[]
				),
				track(
					'Sales Returns',
					apiFetch<any[]>('api/sales-returns', {
						params: { status: srStatus, ...commonParams }
					}),
					[] as any[]
				),
				track(
					'Head Discounts',
					getHeadDiscounts({
						status: srStatus,
						...(queryStart ? { startDate: queryStart } : {}),
						...(queryEnd ? { endDate: queryEnd } : {}),
						...(historyLimit ? { pageSize: historyLimit } : {})
					}),
					[] as HeadDiscountResponse[]
				),
				track(
					'Supplier Settlements',
					apiFetch<PendingSupplierSettlementItem[]>('api/supplier-payments', {
						params: { status: spStatus, treasuryOnly: true, ...commonParams }
					}),
					[] as PendingSupplierSettlementItem[]
				),
				track(
					'Salary Payouts',
					getSalaryPayments(
						salStatus,
						undefined,
						undefined,
						undefined,
						undefined,
						queryStart || undefined,
						queryEnd || undefined,
						undefined,
						historyLimit
					),
					[] as SalaryPayment[]
				),
				track(
					'Deal Cancellations',
					fetchDealCancellations({
						status: dcStatus,
						startDate: queryStart || undefined,
						endDate: queryEnd || undefined,
						pageSize: historyLimit ?? 250
					}),
					null
				),
				track(
					'Supplier Payment Cancellations',
					fetchSupplierPaymentCancellations({
						status: dcStatus,
						startDate: queryStart || undefined,
						endDate: queryEnd || undefined,
						pageSize: historyLimit ?? 250
					}),
					null
				),
				loadStaticLookups(false)
			]);

			if (failedSources.length > 0) {
				addToast(`Some approval sections failed to load: ${failedSources.join(', ')}.`, 'error');
			}

			pendingApprovals = approvalsRes || [];

			pendingExpenses = (expensesRes || []).filter((e) => {
				const st = (e.status || '').toLowerCase();
				if (expStatus === 'pending') return st === 'pendingapproval';
				if (expStatus === 'approved') return st === 'approved' || st === 'posted';
				if (expStatus === 'rejected') return st === 'rejected';
				return true;
			});

			pendingTransactions = (transactionsRes || []).filter((t) => {
				const st = (t.status || '').toLowerCase();
				const tt = (t.transactionType || '').toLowerCase();
				const isRelevant = tt === 'outgoing' || tt === 'contra';
				if (!isRelevant) return false;
				if (txnStatus === 'pending') return st === 'pending';
				if (txnStatus === 'approved') return st === 'approved' || st === 'posted';
				if (txnStatus === 'rejected') return st === 'rejected';
				return true;
			});

			pendingJournals = (journalsRes || []).filter((j) => {
				const st = (j.status || '').toLowerCase();
				if (jrnStatus === 'pending') return st === 'pending';
				if (jrnStatus === 'approved') return st === 'approved' || st === 'posted';
				if (jrnStatus === 'rejected') return st === 'rejected';
				return true;
			});

			pendingPurchaseReturns = (purchaseReturnsRes || []).filter((r) => {
				const st = (r.status || '').toLowerCase();
				if (prStatus === 'pending') return st.includes('pending');
				if (prStatus === 'approved') return st.includes('approved') || st.includes('posted');
				if (prStatus === 'rejected') return st.includes('rejected');
				return true;
			});

			pendingSalesReturns = (salesReturnsRes || []).filter((r) => {
				const st = (r.status || '').toLowerCase();
				if (srStatus === 'pending') return st.includes('pending');
				if (srStatus === 'approved') return st.includes('approved') || st.includes('posted');
				if (srStatus === 'rejected') return st.includes('rejected');
				return true;
			});

			pendingHeadDiscounts = (headDiscountsRes || []).filter((d) => {
				const st = (d.status || '').toLowerCase();
				if (srStatus === 'pending') return st.includes('pending');
				if (srStatus === 'approved') return st.includes('approved') || st.includes('posted');
				if (srStatus === 'rejected') return st.includes('rejected');
				return true;
			});

			// Strictly isolate Supplier Deposits and Supplier Credit Settlements (Treasury only, no booking/operational payments)
			pendingSupplierSettlements = (supplierPaymentsRes || []).filter((p) => {
				const st = (p.serviceType || '').toLowerCase().trim();
				const isCredit = st === 'supplier_credit' || st.includes('credit');
				const isWallet = st === 'supplier_wallet' || st.includes('wallet') || st.includes('deposit');
				const isTreasury = !p.externalReference || p.externalReference.trim() === '';
				if (!((isCredit || isWallet) && isTreasury)) return false;

				const statusVal = (p.status || '').toLowerCase();
				if (spStatus === 'Pending') return statusVal === 'pending';
				if (spStatus === 'Approved') return statusVal === 'approved' || statusVal === 'posted';
				if (spStatus === 'Rejected') return statusVal === 'rejected';
				return true;
			});

			pendingSalaryPayouts = (salaryPaymentsRes || []).filter((p) => {
				const st = (p.status || '').toLowerCase();
				if (expStatus === 'pending') return st === 'pendingaccount' || st === 'pending';
				if (expStatus === 'approved') return st === 'paid';
				if (expStatus === 'rejected') return st === 'cancelled';
				return true;
			});

			pendingDealCancellations = dealCancellationsRes?.items ?? [];
			pendingSpCancellations = spCancellationsRes?.items ?? [];

			if (statusFilter === 'pending' && datePreset === 'all' && !startDate && !endDate && !searchQuery.trim()) {
				setPendingApprovalsCount(counts.total);
			}
		} catch (err: any) {
			addToast(err.message || 'Failed to load requests.', 'error');
		} finally {
			loading = false;
		}
	}

	function isMasterAccountantUserId(userId: number | null | undefined): boolean {
		if (!userId) return false;
		if (staffUsers.length === 0) return true;
		const u = staffUsersById.get(Number(userId));
		if (!u) return false;
		const role = (u.role || u.userType || '').toLowerCase().trim();
		return role === 'master_accountant' || role === 'master accountant';
	}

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

	function getUserLabel(userId: number, directName?: string | null): string {
		if (directName && directName.trim() && !directName.startsWith('User #') && !directName.startsWith('Staff #')) {
			return directName;
		}
		if (!userId) return 'System User';
		const u = staffUsersById.get(Number(userId));
		if (u && (u.name || u.displayName)) {
			return u.name || u.displayName;
		}
		return `Staff #${userId}`;
	}

	function normalizePayloadObject(payloadJson: string): Record<string, any> {
		try {
			const raw = JSON.parse(payloadJson);
			if (!raw || typeof raw !== 'object') return {};
			const normalized: Record<string, any> = { ...raw };
			for (const key of Object.keys(raw)) {
				const lower = key.toLowerCase();
				if (normalized[lower] === undefined) {
					normalized[lower] = raw[key];
				}
				const camel = key.charAt(0).toLowerCase() + key.slice(1);
				if (normalized[camel] === undefined) {
					normalized[camel] = raw[key];
				}
			}
			return normalized;
		} catch {
			return {};
		}
	}

	const parsedApprovalPayloads = $derived.by(() => {
		const map = new Map<number, Record<string, any>>();
		for (const item of pendingApprovals) {
			map.set(item.id, normalizePayloadObject(item.payloadJson));
		}
		return map;
	});

	function parsePayload(item: PendingApprovalItem): Record<string, any> {
		return parsedApprovalPayloads.get(item.id) ?? normalizePayloadObject(item.payloadJson);
	}

	const BAHRAIN_OFFSET_MS = 3 * 60 * 60 * 1000;
	function fastBahrainDateStr(d: Date): string {
		return new Date(d.getTime() + BAHRAIN_OFFSET_MS).toISOString().slice(0, 10);
	}

	function isWithinDateRange(dateStr: string | null | undefined, todayStr?: string): boolean {
		if (!dateStr) return true;
		const d = new Date(dateStr);
		if (isNaN(d.getTime())) return true;
		const dateOnly = fastBahrainDateStr(d);

		if (statusFilter === 'approved_today' || statusFilter === 'rejected_today') {
			return dateOnly === (todayStr ?? getTodayDateString());
		}

		if (startDate && dateOnly < startDate) return false;
		if (endDate && dateOnly > endDate) return false;
		return true;
	}

	function matchesNormalizedSearch(text: string | null | undefined, needle: string): boolean {
		if (!needle) return true;
		if (!text) return false;
		return text.toLowerCase().includes(needle);
	}

	function getTimestampMs(value: string | null | undefined): number {
		if (!value) return 0;
		const parsed = parseDate(value);
		return parsed ? parsed.getTime() : 0;
	}

	type UnifiedFeedKind =
		| 'deal_cancellation'
		| 'sp_cancellation'
		| 'salary_payout'
		| 'approval'
		| 'expense'
		| 'transaction'
		| 'journal'
		| 'supplier_settlement'
		| 'purchase_return'
		| 'sales_return'
		| 'head_discount';

	type UnifiedFeedEntry =
		| { key: string; kind: 'deal_cancellation'; item: DealCancellationRequestItem; sortMs: number; id: number }
		| { key: string; kind: 'sp_cancellation'; item: SupplierPaymentCancellationRequestItem; sortMs: number; id: number }
		| { key: string; kind: 'salary_payout'; item: SalaryPayment; sortMs: number; id: number }
		| { key: string; kind: 'approval'; item: PendingApprovalItem; sortMs: number; id: number }
		| { key: string; kind: 'expense'; item: PendingExpenseItem; sortMs: number; id: number }
		| { key: string; kind: 'transaction'; item: PendingTransactionItem; sortMs: number; id: number }
		| { key: string; kind: 'journal'; item: PendingJournalItem; sortMs: number; id: number }
		| { key: string; kind: 'supplier_settlement'; item: PendingSupplierSettlementItem; sortMs: number; id: number }
		| { key: string; kind: 'purchase_return'; item: any; sortMs: number; id: number }
		| { key: string; kind: 'sales_return'; item: any; sortMs: number; id: number }
		| { key: string; kind: 'head_discount'; item: HeadDiscountResponse; sortMs: number; id: number };

	function getItemSortTimestamp(kind: UnifiedFeedKind, item: any, scope: StatusScope): string | null | undefined {
		const isApproved = scope === 'approved_today' || scope === 'approved_all';
		const isRejected = scope === 'rejected_today' || scope === 'rejected_all';
		const isReviewed = isApproved || isRejected;

		switch (kind) {
			case 'approval':
				return isReviewed ? (item.reviewedAt || item.submittedAt) : item.submittedAt;
			case 'deal_cancellation':
			case 'sp_cancellation':
				return isReviewed ? (item.reviewedAt || item.requestedAt) : item.requestedAt;
			case 'salary_payout':
				return isReviewed ? (item.updatedAt || item.createdAt || item.paymentDate) : (item.createdAt || item.paymentDate);
			case 'expense':
				return isRejected
					? (item.rejectedAt || item.createdAt || item.expenseDate)
					: isApproved
						? (item.approvedAt || item.createdAt || item.expenseDate)
						: (item.createdAt || item.expenseDate);
			case 'transaction':
				return isRejected ? (item.rejectedAt || item.createdAt) : isApproved ? (item.approvedAt || item.createdAt) : item.createdAt;
			case 'journal':
				return isRejected ? (item.updatedAt || item.createdAt) : isApproved ? (item.approvedAt || item.createdAt) : item.createdAt;
			case 'supplier_settlement':
			case 'purchase_return':
			case 'sales_return':
			case 'head_discount':
				return isRejected
					? (item.rejectedAt || item.requestedAt || item.createdAt)
					: isApproved
						? (item.approvedAt || item.requestedAt || item.createdAt)
						: (item.requestedAt || item.createdAt);
		}
	}

	function sortQueueItems<T extends { id?: number }>(
		items: T[],
		getDateStr: (item: T) => string | null | undefined,
		order: SortOrder
	): T[] {
		const dir = order === 'oldest' ? 1 : -1;
		return items.slice().sort((a, b) => {
			const diff = getTimestampMs(getDateStr(a)) - getTimestampMs(getDateStr(b));
			if (diff !== 0) return diff * dir;
			return ((Number(a.id) || 0) - (Number(b.id) || 0)) * dir;
		});
	}

	// Filtered items derivations (memoized via $derived.by)
	const filteredApprovals = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingApprovals.filter((p) => {
			const dt = p.reviewedAt || p.submittedAt;
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const payload = parsePayload(p);
				const party = payload.name || payload.agencyName || payload.bankName || payload.firstName || '';
				const match =
					matchesNormalizedSearch(p.entityType, needle) ||
					matchesNormalizedSearch(p.submittedByName, needle) ||
					matchesNormalizedSearch(p.reviewedByName, needle) ||
					matchesNormalizedSearch(party, needle) ||
					matchesNormalizedSearch(String(p.id), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (p) => getItemSortTimestamp('approval', p, scope), order);
	});

	const filteredExpenses = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useApprovedDate = scope === 'approved_today' || scope === 'approved_all';
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingExpenses.filter((e) => {
			// Exclude contra-transfer expenses — these are treasury movements and
			// should only appear in the "Treasury Txns" tab, not "Payment Vouchers".
			const cat = categoriesById.get(Number(e.expenseCategoryId));
			if (cat && (cat.category === 'Contra' || cat.name === 'Internal Contra Transfer')) return false;
			// Exclude salary payout expenses — they appear in the dedicated "Salary Payouts" section.
			if (e.correlationId && e.correlationId.startsWith('SalaryPayout_')) return false;
			if (cat && cat.name === 'Staff Salary') return false;

			const dt = useRejectedDate
				? (e.rejectedAt || e.createdAt || e.expenseDate)
				: useApprovedDate
					? (e.approvedAt || e.createdAt || e.expenseDate)
					: (e.expenseDate || e.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const catLabel = getCategoryLabel(e.expenseCategoryId);
				const user = getUserLabel(e.createdBy);
				const match =
					matchesNormalizedSearch(e.expenseNumber, needle) ||
					matchesNormalizedSearch(e.description, needle) ||
					matchesNormalizedSearch(e.notes, needle) ||
					matchesNormalizedSearch(catLabel, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(String(e.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (e) => getItemSortTimestamp('expense', e, scope), order);
	});

	const filteredTransactions = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useApprovedDate = scope === 'approved_today' || scope === 'approved_all';
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingTransactions.filter((t) => {
			const txType = (t.transactionType || '').toLowerCase();
			const refType = (t.referenceType || '').toLowerCase();
			if (txType !== 'contra' && refType && EXCLUDED_TREASURY_TXN_REF_TYPES.has(refType)) {
				return false;
			}
			if (useApprovedDate && !isMasterAccountantUserId(t.approvedBy)) {
				return false;
			}

			const dt = useRejectedDate
				? (t.rejectedAt || t.createdAt)
				: useApprovedDate
					? (t.approvedAt || t.createdAt)
					: t.createdAt;
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const user = getUserLabel(t.createdBy, t.createdByName);
				const src = t.sourceAccountName || t.sourceBankName || '';
				const dest = t.destinationAccountName || t.destinationBankName || t.destinationParty?.name || '';
				const match =
					matchesNormalizedSearch(String(t.id), needle) ||
					matchesNormalizedSearch(t.transactionType, needle) ||
					matchesNormalizedSearch(t.description, needle) ||
					matchesNormalizedSearch(t.paymentMethod, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(src, needle) ||
					matchesNormalizedSearch(dest, needle) ||
					matchesNormalizedSearch(String(t.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (t) => getItemSortTimestamp('transaction', t, scope), order);
	});

	const filteredJournals = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingJournals.filter((j) => {
			const dt = useRejectedDate ? (j.approvedAt || j.updatedAt || j.createdAt) : (j.approvedAt || j.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const match =
					matchesNormalizedSearch(j.journalNumber, needle) ||
					matchesNormalizedSearch(j.debitPartyName, needle) ||
					matchesNormalizedSearch(j.creditPartyName, needle) ||
					matchesNormalizedSearch(j.note, needle) ||
					matchesNormalizedSearch(j.createdByName, needle) ||
					matchesNormalizedSearch(String(j.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (j) => getItemSortTimestamp('journal', j, scope), order);
	});

	const filteredPurchaseReturns = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingPurchaseReturns.filter((pr) => {
			const dt = useRejectedDate ? (pr.rejectedAt || pr.requestedAt || pr.createdAt) : (pr.approvedAt || pr.requestedAt || pr.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const sup = getSupplierLabel(pr.supplierId);
				const user = getUserLabel(pr.requestedByUserId, pr.creatorName || pr.requestedByName);
				const match =
					matchesNormalizedSearch(String(pr.id), needle) ||
					matchesNormalizedSearch(pr.documentNumber, needle) ||
					matchesNormalizedSearch(sup, needle) ||
					matchesNormalizedSearch(pr.reason, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(String(pr.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (pr) => getItemSortTimestamp('purchase_return', pr, scope), order);
	});

	const filteredSalesReturns = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingSalesReturns.filter((sr) => {
			const dt = useRejectedDate ? (sr.rejectedAt || sr.requestedAt || sr.createdAt) : (sr.approvedAt || sr.requestedAt || sr.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const rec = getRecipientLabel(sr.recipientType, sr.recipientId, sr);
				const user = getUserLabel(sr.requestedByUserId, sr.creatorName || sr.requestedByName);
				const match =
					matchesNormalizedSearch(String(sr.id), needle) ||
					matchesNormalizedSearch(sr.documentNumber, needle) ||
					matchesNormalizedSearch(rec, needle) ||
					matchesNormalizedSearch(sr.reason, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(String(sr.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (sr) => getItemSortTimestamp('sales_return', sr, scope), order);
	});

	const filteredHeadDiscounts = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingHeadDiscounts.filter((hd) => {
			const dt = useRejectedDate ? (hd.rejectedAt || hd.requestedAt || hd.createdAt) : (hd.approvedAt || hd.requestedAt || hd.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const rec = getRecipientLabel(hd.recipientType, hd.recipientId, { recipientName: hd.recipientName });
				const user = getUserLabel(hd.requestedByUserId, hd.requestedByName);
				const match =
					matchesNormalizedSearch(String(hd.id), needle) ||
					matchesNormalizedSearch(hd.documentNumber, needle) ||
					matchesNormalizedSearch(rec, needle) ||
					matchesNormalizedSearch(hd.description, needle) ||
					matchesNormalizedSearch(hd.reference, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(String(hd.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (hd) => getItemSortTimestamp('head_discount', hd, scope), order);
	});

	const filteredSupplierSettlements = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useApprovedDate = scope === 'approved_today' || scope === 'approved_all';
		const useRejectedDate = scope === 'rejected_today' || scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingSupplierSettlements.filter((s) => {
			if (useApprovedDate && !isMasterAccountantUserId(s.approvedByUserId)) {
				return false;
			}
			const dt = useRejectedDate
				? (s.rejectedAt || s.requestedAt || s.createdAt)
				: useApprovedDate
					? (s.approvedAt || s.requestedAt || s.createdAt)
					: (s.requestedAt || s.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const sup = getSupplierLabel(s.supplierId, s);
				const user = getUserLabel(s.requestedByUserId || s.createdBy || 0, s.requestedByName);
				const match =
					matchesNormalizedSearch(String(s.id), needle) ||
					matchesNormalizedSearch(s.documentNumber, needle) ||
					matchesNormalizedSearch(s.referenceNumber, needle) ||
					matchesNormalizedSearch(sup, needle) ||
					matchesNormalizedSearch(s.description, needle) ||
					matchesNormalizedSearch(user, needle) ||
					matchesNormalizedSearch(s.serviceType, needle) ||
					matchesNormalizedSearch(s.paymentMethod, needle) ||
					matchesNormalizedSearch(String(s.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (s) => getItemSortTimestamp('supplier_settlement', s, scope), order);
	});

	const filteredSalaryPayouts = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useUpdatedDate =
			scope === 'approved_today' ||
			scope === 'approved_all' ||
			scope === 'rejected_today' ||
			scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingSalaryPayouts.filter((sp) => {
			const dt = useUpdatedDate
				? (sp.updatedAt || sp.paymentDate || sp.createdAt)
				: (sp.paymentDate || sp.createdAt);
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const channel = sp.bankAccountName || sp.cashAccountName || sp.paymentMethod || '';
				const match =
					matchesNormalizedSearch(String(sp.id), needle) ||
					matchesNormalizedSearch(sp.employeeName, needle) ||
					matchesNormalizedSearch(sp.employeeCode, needle) ||
					matchesNormalizedSearch(sp.portalType, needle) ||
					matchesNormalizedSearch(sp.transactionReference, needle) ||
					matchesNormalizedSearch(channel, needle) ||
					matchesNormalizedSearch(sp.remarks, needle) ||
					matchesNormalizedSearch(String(sp.netSalary), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (sp) => getItemSortTimestamp('salary_payout', sp, scope), order);
	});

	const filteredDealCancellations = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useReviewedDate =
			scope === 'approved_today' ||
			scope === 'approved_all' ||
			scope === 'rejected_today' ||
			scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingDealCancellations.filter((dc) => {
			const dt = useReviewedDate ? (dc.reviewedAt || dc.requestedAt) : dc.requestedAt;
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const match =
					matchesNormalizedSearch(String(dc.id), needle) ||
					matchesNormalizedSearch(dc.documentNumber, needle) ||
					matchesNormalizedSearch(dc.serviceType, needle) ||
					matchesNormalizedSearch(dc.recipientName, needle) ||
					matchesNormalizedSearch(dc.salesmanName, needle) ||
					matchesNormalizedSearch(dc.requestedByName, needle) ||
					matchesNormalizedSearch(dc.reason, needle) ||
					matchesNormalizedSearch(String(dc.payableAmount), needle) ||
					matchesNormalizedSearch(String(dc.recreditAmount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (dc) => getItemSortTimestamp('deal_cancellation', dc, scope), order);
	});

	const filteredSpCancellations = $derived.by(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const useReviewedDate =
			scope === 'approved_today' ||
			scope === 'approved_all' ||
			scope === 'rejected_today' ||
			scope === 'rejected_all';
		const needle = debouncedSearchQuery.trim().toLowerCase();
		const todayStr = getTodayDateString();
		const list = pendingSpCancellations.filter((spc) => {
			const dt = useReviewedDate ? (spc.reviewedAt || spc.requestedAt) : spc.requestedAt;
			if (!isWithinDateRange(dt, todayStr)) return false;
			if (needle) {
				const match =
					matchesNormalizedSearch(String(spc.id), needle) ||
					matchesNormalizedSearch(spc.documentNumber, needle) ||
					matchesNormalizedSearch(spc.supplierPaymentDocumentNumber, needle) ||
					matchesNormalizedSearch(spc.bookingDocumentNumber, needle) ||
					matchesNormalizedSearch(spc.serviceType, needle) ||
					matchesNormalizedSearch(spc.supplierName, needle) ||
					matchesNormalizedSearch(spc.requestedByName, needle) ||
					matchesNormalizedSearch(spc.reason, needle) ||
					matchesNormalizedSearch(String(spc.amount), needle);
				if (!match) return false;
			}
			return true;
		});
		return sortQueueItems(list, (spc) => getItemSortTimestamp('sp_cancellation', spc, scope), order);
	});

	const tabFilteredApprovals = $derived.by(() => {
		if (activeTab === 'all') return filteredApprovals;
		return filteredApprovals.filter((p) => {
			const type = (p.entityType || '').toLowerCase();
			if (activeTab === 'headers') return type === 'payment_header' || type === 'account_category' || type === 'expense_header';
			if (activeTab === 'agents') return type === 'agent';
			if (activeTab === 'suppliers') return type === 'supplier';
			if (activeTab === 'banks') return type === 'bank';
			if (activeTab === 'accounts') return type === 'account';
			return false;
		});
	});

	const unifiedAllFeed = $derived.by<UnifiedFeedEntry[]>(() => {
		const order = sortOrder;
		const scope = statusFilter;
		const dir = order === 'oldest' ? 1 : -1;
		const entries: UnifiedFeedEntry[] = [
			...filteredDealCancellations.map((item) => ({
				key: `deal_cancellation-${item.sourcePortal || ((item.serviceType || '').toLowerCase() === 'visa' ? 'operations' : 'accounts')}-${item.id}`,
				kind: 'deal_cancellation' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('deal_cancellation', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredSpCancellations.map((item) => ({
				key: `sp_cancellation-${item.id}`,
				kind: 'sp_cancellation' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('sp_cancellation', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredSalaryPayouts.map((item) => ({
				key: `salary_payout-${item.id}`,
				kind: 'salary_payout' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('salary_payout', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredApprovals.map((item) => ({
				key: `approval-${item.id}`,
				kind: 'approval' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('approval', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredExpenses.map((item) => ({
				key: `expense-${item.id}`,
				kind: 'expense' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('expense', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredTransactions.map((item) => ({
				key: `txn-${item.id}`,
				kind: 'transaction' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('transaction', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredJournals.map((item) => ({
				key: `journal-${item.id}`,
				kind: 'journal' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('journal', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredSupplierSettlements.map((item) => ({
				key: `supplier_settlement-${item.id}`,
				kind: 'supplier_settlement' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('supplier_settlement', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredPurchaseReturns.map((item) => ({
				key: `purchase_return-${item.id}`,
				kind: 'purchase_return' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('purchase_return', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredSalesReturns.map((item) => ({
				key: `sales_return-${item.id}`,
				kind: 'sales_return' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('sales_return', item, scope)),
				id: Number(item.id) || 0
			})),
			...filteredHeadDiscounts.map((item) => ({
				key: `head_discount-${item.id}`,
				kind: 'head_discount' as const,
				item,
				sortMs: getTimestampMs(getItemSortTimestamp('head_discount', item, scope)),
				id: Number(item.id) || 0
			}))
		];

		return entries.sort((a, b) => {
			const diff = a.sortMs - b.sortMs;
			if (diff !== 0) return diff * dir;
			return (a.id - b.id) * dir;
		});
	});

	// Visible keys derivation based on active tab and filtered results
	const visibleKeys = $derived.by(() => {
		const keys: string[] = [];

		for (const p of filteredApprovals) {
			const type = (p.entityType || '').toLowerCase();
			const isHeader = type === 'payment_header' || type === 'account_category' || type === 'expense_header';
			const isAgent = type === 'agent';
			const isSupplier = type === 'supplier';
			const isBank = type === 'bank';
			const isAccount = type === 'account';

			if (activeTab === 'all' || (activeTab === 'headers' && isHeader) || (activeTab === 'agents' && isAgent) || (activeTab === 'suppliers' && isSupplier) || (activeTab === 'banks' && isBank) || (activeTab === 'accounts' && isAccount)) {
				keys.push(`approval-${p.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'expenses') {
			for (const exp of filteredExpenses) {
				keys.push(`expense-${exp.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'transactions') {
			for (const tx of filteredTransactions) {
				keys.push(`txn-${tx.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'journals') {
			for (const j of filteredJournals) {
				keys.push(`journal-${j.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'purchase_returns') {
			for (const pr of filteredPurchaseReturns) {
				keys.push(`purchase_return-${pr.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'sales_returns') {
			for (const sr of filteredSalesReturns) {
				keys.push(`sales_return-${sr.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'head_discounts') {
			for (const hd of filteredHeadDiscounts) {
				keys.push(`head_discount-${hd.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'supplier_settlements') {
			for (const sp of filteredSupplierSettlements) {
				keys.push(`supplier_settlement-${sp.id}`);
			}
		}

		if (activeTab === 'all' || activeTab === 'salary_payouts') {
			for (const sal of filteredSalaryPayouts) {
				keys.push(`salary_payout-${sal.id}`);
			}
		}

		return keys;
	});

	const isAllSelected = $derived(
		visibleKeys.length > 0 && visibleKeys.every((k) => selectedKeys.includes(k))
	);

	function toggleSelect(key: string) {
		if (selectedKeys.includes(key)) {
			selectedKeys = selectedKeys.filter((k) => k !== key);
		} else {
			selectedKeys = [...selectedKeys, key];
		}
	}

	function toggleSelectAll() {
		const allKeys = visibleKeys;
		if (isAllSelected) {
			selectedKeys = selectedKeys.filter((k) => !allKeys.includes(k));
		} else {
			const union = new Set([...selectedKeys, ...allKeys]);
			selectedKeys = Array.from(union);
		}
	}

	// Entity type counts based on filtered items
	const counts = $derived.by(() => {
		let headersCount = 0;
		let agentsCount = 0;
		let suppliersCount = 0;
		let banksCount = 0;
		let accountsCount = 0;

		for (const p of filteredApprovals) {
			const type = (p.entityType || '').toLowerCase();
			if (type === 'payment_header' || type === 'account_category' || type === 'expense_header') {
				headersCount++;
			} else if (type === 'agent') {
				agentsCount++;
			} else if (type === 'supplier') {
				suppliersCount++;
			} else if (type === 'bank') {
				banksCount++;
			} else if (type === 'account') {
				accountsCount++;
			}
		}

		const expensesCount = filteredExpenses.length;
		const transactionsCount = filteredTransactions.length;
		const journalsCount = filteredJournals.length;
		const purchaseReturnsCount = filteredPurchaseReturns.length;
		const salesReturnsCount = filteredSalesReturns.length;
		const headDiscountsCount = filteredHeadDiscounts.length;
		const supplierSettlementsCount = filteredSupplierSettlements.length;
		const salaryPayoutsCount = filteredSalaryPayouts.length;
		const dealCancellationsCount = filteredDealCancellations.length;
		const spCancellationsCount = filteredSpCancellations.length;
		const total =
			filteredApprovals.length +
			expensesCount +
			transactionsCount +
			journalsCount +
			purchaseReturnsCount +
			salesReturnsCount +
			headDiscountsCount +
			supplierSettlementsCount +
			salaryPayoutsCount +
			dealCancellationsCount +
			spCancellationsCount;

		// Calculate total financial amount across pending financial requests
		const financialTotal =
			filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0) +
			filteredTransactions.reduce((sum, t) => sum + (t.amount || 0), 0) +
			filteredJournals.reduce((sum, j) => sum + (j.amount || 0), 0) +
			filteredPurchaseReturns.reduce((sum, pr) => sum + (pr.amount || 0), 0) +
			filteredSalesReturns.reduce((sum, sr) => sum + (sr.amount || 0), 0) +
			filteredHeadDiscounts.reduce((sum, hd) => sum + (hd.amount || 0), 0) +
			filteredSupplierSettlements.reduce((sum, sp) => sum + (sp.amount || 0), 0) +
			filteredSalaryPayouts.reduce((sum, sal) => sum + (sal.netSalary || 0), 0) +
			filteredDealCancellations.reduce((sum, dc) => sum + (dc.recreditAmount || 0), 0) +
			filteredSpCancellations.reduce((sum, spc) => sum + (spc.amount || 0), 0);

		return {
			total,
			headers: headersCount,
			expenses: expensesCount,
			transactions: transactionsCount,
			journals: journalsCount,
			agents: agentsCount,
			suppliers: suppliersCount,
			banks: banksCount,
			accounts: accountsCount,
			purchaseReturns: purchaseReturnsCount,
			salesReturns: salesReturnsCount,
			headDiscounts: headDiscountsCount,
			supplierSettlements: supplierSettlementsCount,
			salaryPayouts: salaryPayoutsCount,
			dealCancellations: dealCancellationsCount,
			spCancellations: spCancellationsCount,
			financialTotal
		};
	});

	const visibleApprovalTabs = $derived.by(() =>
		activeTab === 'all' || activeTab === 'headers' || activeTab === 'agents' || activeTab === 'suppliers' || activeTab === 'banks' || activeTab === 'accounts'
	);

	const hasMoreItemsToDisplay = $derived.by(() => {
		if (activeTab === 'all') return unifiedAllFeed.length > displayLimit;
		if (activeTab === 'deal_cancellations') return filteredDealCancellations.length > displayLimit;
		if (activeTab === 'sp_cancellations') return filteredSpCancellations.length > displayLimit;
		if (activeTab === 'salary_payouts') return filteredSalaryPayouts.length > displayLimit;
		if (visibleApprovalTabs) return tabFilteredApprovals.length > displayLimit;
		if (activeTab === 'expenses') return filteredExpenses.length > displayLimit;
		if (activeTab === 'transactions') return filteredTransactions.length > displayLimit;
		if (activeTab === 'journals') return filteredJournals.length > displayLimit;
		if (activeTab === 'supplier_settlements') return filteredSupplierSettlements.length > displayLimit;
		if (activeTab === 'purchase_returns') return filteredPurchaseReturns.length > displayLimit;
		if (activeTab === 'sales_returns') return filteredSalesReturns.length > displayLimit;
		if (activeTab === 'head_discounts') return filteredHeadDiscounts.length > displayLimit;
		return false;
	});

	const categoryTabs = $derived([
		{ id: 'all', label: 'All Categories', icon: ListChecks, iconColor: '', count: counts.total, wide: true },
		{ id: 'deal_cancellations', label: 'Deal Cancellations', icon: ShieldAlert, iconColor: 'text-rose-500', count: counts.dealCancellations, wide: false },
		{ id: 'sp_cancellations', label: 'Supplier Pay Cancels', icon: RotateCcw, iconColor: 'text-rose-500', count: counts.spCancellations, wide: false },
		{ id: 'salary_payouts', label: 'Salary Payouts', icon: Users, iconColor: 'text-violet-500', count: counts.salaryPayouts, wide: false },
		{ id: 'expenses', label: 'Payment Vouchers', icon: Wallet, iconColor: 'text-blue-500', count: counts.expenses, wide: false },
		{ id: 'journals', label: 'Party Transfers', icon: BookOpen, iconColor: 'text-indigo-500', count: counts.journals, wide: false },
		{ id: 'supplier_settlements', label: 'Supplier Deposits & Settlements', icon: Coins, iconColor: 'text-amber-500', count: counts.supplierSettlements, wide: true },
		{ id: 'purchase_returns', label: 'Purchase Returns', icon: ArrowDownLeft, iconColor: 'text-orange-500', count: counts.purchaseReturns, wide: false },
		{ id: 'sales_returns', label: 'Sales Returns', icon: ArrowUpRight, iconColor: 'text-emerald-500', count: counts.salesReturns, wide: false },
		{ id: 'head_discounts', label: 'Head Discounts', icon: BadgePercent, iconColor: 'text-emerald-500', count: counts.headDiscounts, wide: false },
		{ id: 'transactions', label: 'Treasury Txns', icon: Receipt, iconColor: 'text-purple-500', count: counts.transactions, wide: false },
		{ id: 'headers', label: 'Payment Headers', icon: Layers, iconColor: '', count: counts.headers, wide: false },
		{ id: 'agents', label: 'Agents', icon: UserCheck, iconColor: '', count: counts.agents, wide: false },
		{ id: 'suppliers', label: 'Suppliers', icon: Users, iconColor: '', count: counts.suppliers, wide: false },
		{ id: 'banks', label: 'Banks', icon: Building, iconColor: '', count: counts.banks, wide: false },
		{ id: 'accounts', label: 'Cash Accounts', icon: Landmark, iconColor: '', count: counts.accounts, wide: false }
	]);

	// CSV Export Handler
	function exportCurrentToCSV() {
		const rows: (string | number | null | undefined)[][] = [];

		const headers = [
			'Category / Type',
			'Document / Reference #',
			'Party / Beneficiary',
			'Amount (BHD)',
			'Payment Channel',
			'Description / Narration',
			'Submitted By',
			'Submitted Date',
			'Status',
			'Reviewed / Approved By',
			'Reviewed / Approved Date'
		];

		if (activeTab === 'all' || activeTab === 'headers' || activeTab === 'agents' || activeTab === 'suppliers' || activeTab === 'banks' || activeTab === 'accounts') {
			for (const p of filteredApprovals) {
				const type = (p.entityType || '').toLowerCase();
				const isHeader = type === 'payment_header' || type === 'account_category' || type === 'expense_header';
				const isAgent = type === 'agent';
				const isSupplier = type === 'supplier';
				const isBank = type === 'bank';
				const isAccount = type === 'account';

				if (activeTab === 'all' || (activeTab === 'headers' && isHeader) || (activeTab === 'agents' && isAgent) || (activeTab === 'suppliers' && isSupplier) || (activeTab === 'banks' && isBank) || (activeTab === 'accounts' && isAccount)) {
					const payload = parsePayload(p);
					const party = payload.name || payload.agencyName || payload.bankName || `${payload.firstName || ''} ${payload.lastName || ''}`.trim() || '—';
					rows.push([
						`${p.entityType.toUpperCase()} REGISTRATION`,
						`PA-${p.id}`,
						party,
						'—',
						'—',
						'Entity registration request',
						p.submittedByName,
						formatDateTime(p.submittedAt),
						p.status.toUpperCase(),
						p.reviewedByName || '—',
						p.reviewedAt ? formatDateTime(p.reviewedAt) : '—'
					]);
				}
			}
		}

		if (activeTab === 'all' || activeTab === 'deal_cancellations') {
			for (const dc of filteredDealCancellations) {
				rows.push([
					`DEAL CANCELLATION (${dc.serviceType.toUpperCase()})`,
					dc.documentNumber || `${dc.serviceType}-${dc.entityId}`,
					`${dc.recipientName} (${dc.clientType})`,
					dc.recreditAmount.toFixed(3),
					dc.clientType === 'agent' ? 'Agent Wallet / Credit Receivable' : 'Customer Head Balance',
					`Payable: ${dc.payableAmount.toFixed(3)} | Cost: ${dc.approvedSupplierCost.toFixed(3)} | Deduction: ${dc.additionalDeduction.toFixed(3)}${dc.reason ? ` | Reason: ${dc.reason}` : ''}`,
					dc.requestedByName,
					formatDateTime(dc.requestedAt),
					dc.status.toUpperCase(),
					dc.reviewedByName || '—',
					dc.reviewedAt ? formatDateTime(dc.reviewedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'sp_cancellations') {
			for (const spc of filteredSpCancellations) {
				rows.push([
					`SUPPLIER PAYMENT CANCEL (${spc.serviceType.toUpperCase()})`,
					spc.documentNumber || `SPC-${spc.id}`,
					spc.supplierName,
					spc.amount.toFixed(3),
					'Recredit to Supplier Wallet',
					`Booking: ${spc.bookingDocumentNumber || spc.externalReference} | Payment: ${spc.supplierPaymentDocumentNumber || `#${spc.supplierPaymentId}`}${spc.reason ? ` | Reason: ${spc.reason}` : ''}`,
					spc.requestedByName,
					formatDateTime(spc.requestedAt),
					spc.status.toUpperCase(),
					spc.reviewedByName || '—',
					spc.reviewedAt ? formatDateTime(spc.reviewedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'salary_payouts') {
			for (const sal of filteredSalaryPayouts) {
				const ch = sal.bankAccountName || sal.cashAccountName || sal.paymentMethod || 'Unassigned';
				rows.push([
					'SALARY PAYOUT',
					`SALPAY-${sal.id}`,
					`${sal.employeeName} (${sal.employeeCode})`,
					sal.netSalary.toFixed(3),
					ch,
					`${sal.payoutType || 'SalaryPayout'} - ${String(sal.payrollMonth).padStart(2, '0')}/${sal.payrollYear}${sal.remarks ? ` (${sal.remarks})` : ''}`,
					getUserLabel(sal.paidByUserId),
					formatDateTime(sal.createdAt || sal.paymentDate),
					sal.status.toUpperCase(),
					sal.status === 'Paid' ? 'Master Accountant' : '—',
					'—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'expenses') {
			for (const exp of filteredExpenses) {
				rows.push([
					'PAYMENT VOUCHER',
					exp.expenseNumber,
					getCategoryLabel(exp.expenseCategoryId),
					exp.amount.toFixed(3),
					getPaymentChannelLabel(exp.paymentMethod, exp.sourceAccountId, exp.sourceBankId),
					exp.description || exp.notes || 'Expense Payment',
					getUserLabel(exp.createdBy),
					formatDateTime(exp.createdAt || exp.expenseDate),
					exp.status.toUpperCase(),
					'Master Accountant',
					'—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'transactions') {
			for (const tx of filteredTransactions) {
				const isTxContra = (tx.transactionType || '').toLowerCase() === 'contra';
				const txDest = tx.destinationAccountName || tx.destinationBankName || (tx.destinationAccountId ? getCashAccountLabel(tx.destinationAccountId) : (tx.destinationBankId ? getBankAccountLabel(tx.destinationBankId) : ''));
				const channelLabel = isTxContra && txDest
					? `${tx.sourceAccountName || tx.sourceBankName || 'Internal'} → ${txDest}`
					: (tx.sourceAccountName || tx.sourceBankName || getPaymentChannelLabel(tx.paymentMethod, null, null));

				rows.push([
					`${tx.transactionType.toUpperCase()} TRANSACTION`,
					`TXN-${tx.id}`,
					channelLabel,
					tx.amount.toFixed(3),
					tx.paymentMethod,
					tx.description || 'Treasury Movement',
					getUserLabel(tx.createdBy, tx.createdByName),
					formatDateTime(tx.createdAt),
					tx.status.toUpperCase(),
					'Master Accountant',
					'—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'journals') {
			for (const j of filteredJournals) {
				rows.push([
					'PARTY TRANSFER JOURNAL',
					j.journalNumber,
					`${j.debitPartyName} → ${j.creditPartyName}`,
					j.amount.toFixed(3),
					'Party Wallet Transfer',
					j.note || j.transferReference || 'Inter-party transfer',
					j.createdByName || 'System User',
					formatDateTime(j.createdAt),
					j.status.toUpperCase(),
					j.approvedByName || '—',
					j.approvedAt ? formatDateTime(j.approvedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'purchase_returns') {
			for (const pr of filteredPurchaseReturns) {
				rows.push([
					'PURCHASE RETURN',
					pr.documentNumber || `PR-${pr.id}`,
					getSupplierLabel(pr.supplierId),
					pr.amount.toFixed(3),
					getPaymentChannelLabel(pr.destinationType || 'cash', pr.destinationAccountId, pr.destinationBankId),
					pr.reason || pr.originalPurchaseReference || 'Supplier return',
					getUserLabel(pr.requestedByUserId, pr.creatorName || pr.requestedByName),
					formatDateTime(pr.requestedAt || pr.createdAt),
					(pr.status || 'PENDING').toUpperCase(),
					pr.approvedByUserName || '—',
					pr.approvedAt ? formatDateTime(pr.approvedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'sales_returns') {
			for (const sr of filteredSalesReturns) {
				rows.push([
					'SALES RETURN',
					sr.documentNumber || `SR-${sr.id}`,
					getRecipientLabel(sr.recipientType, sr.recipientId, sr),
					sr.amount.toFixed(3),
					getSalesReturnChannelLabel(sr),
					sr.reason || sr.originalSaleReference || 'Sales return refund',
					getUserLabel(sr.requestedByUserId, sr.creatorName || sr.requestedByName),
					formatDateTime(sr.requestedAt || sr.createdAt),
					(sr.status || 'PENDING').toUpperCase(),
					sr.approvedByUserName || '—',
					sr.approvedAt ? formatDateTime(sr.approvedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'head_discounts') {
			for (const hd of filteredHeadDiscounts) {
				rows.push([
					'HEAD DISCOUNT',
					hd.documentNumber,
					getRecipientLabel(hd.recipientType, hd.recipientId, { recipientName: hd.recipientName }),
					hd.amount.toFixed(3),
					(hd.recipientType || '').toLowerCase() === 'agent' ? 'Agent Wallet' : "Customer Head Wallet",
					hd.description || hd.reference || 'Head discount credit',
					getUserLabel(hd.requestedByUserId, hd.requestedByName),
					formatDateTime(hd.requestedAt || hd.createdAt),
					(hd.status || 'PENDING').toUpperCase(),
					hd.approvedByName || '—',
					hd.approvedAt ? formatDateTime(hd.approvedAt) : '—'
				]);
			}
		}

		if (activeTab === 'all' || activeTab === 'supplier_settlements') {
			for (const sp of filteredSupplierSettlements) {
				const st = (sp.serviceType || '').toLowerCase();
				const isCredit = st.includes('credit');
				rows.push([
					isCredit ? 'SUPPLIER CREDIT SETTLEMENT' : 'SUPPLIER DEPOSIT (WALLET)',
					sp.documentNumber || `SP-${sp.id}`,
					sp.isWalkIn || (!sp.supplierId && sp.supplierName) ? `${sp.supplierName || 'Walk-in Supplier'} (Walk-in)` : getSupplierLabel(sp.supplierId),
					sp.amount.toFixed(3),
					getPaymentChannelLabel(sp.paymentMethod, sp.sourceAccountId || null, sp.sourceBankId || null),
					sp.description || (isCredit ? 'Credit debt settlement' : 'Prepaid wallet deposit'),
					getUserLabel(sp.requestedByUserId || sp.createdBy || 0, sp.requestedByName),
					formatDateTime(sp.requestedAt || sp.createdAt),
					(sp.status || 'PENDING').toUpperCase(),
					'Master Accountant',
					'—'
				]);
			}
		}

		if (rows.length === 0) {
			addToast('No records available to export for current filter.', 'info');
			return;
		}

		const todayStr = getTodayDateString();
		const filename = `${statusFilter}_approvals_export_${todayStr}.csv`;
		exportToCSV(filename, headers, rows);
		addToast(`Exported ${rows.length} record(s) to CSV.`, 'success');
	}

	// Server-Sided PDF Export Handler
	async function exportCurrentToPDF() {
		isExportingPdf = true;
		try {
			const todayStr = getTodayDateString();
			const isTodayScope = statusFilter === 'approved_today' || statusFilter === 'rejected_today';
			await previewDocument('report', 'pending-approvals', {
				status: statusFilter,
				startDate: startDate || (datePreset === 'today' || isTodayScope ? todayStr : undefined),
				endDate: endDate || (datePreset === 'today' || isTodayScope ? todayStr : undefined),
				approvedToday: statusFilter === 'approved_today' ? 'true' : 'false'
			});
			addToast('Generated PDF audit statement.', 'success');
		} catch (err: any) {
			addToast(err.message || 'Failed to export PDF.', 'error');
		} finally {
			isExportingPdf = false;
		}
	}

	async function afterSingleMutation(key: string, reloadLookups = false) {
		if (statusFilter === 'pending') {
			removeKeysLocally([key]);
			if (reloadLookups) {
				loadStaticLookups(true).catch(() => {});
			}
			scheduleNavBadgesRefresh(500);
			return;
		}
		if (reloadLookups) lookupsLoaded = false;
		await loadAllPending();
		scheduleNavBadgesRefresh(500);
	}

	function removeKeysLocally(keys: string[]) {
		if (keys.length === 0) return;
		const keySet = new Set(keys);
		const removedIds = (prefix: string) => {
			const set = new Set<number>();
			for (const k of keys) {
				if (k.startsWith(prefix)) {
					set.add(parseInt(k.slice(prefix.length), 10));
				}
			}
			return set;
		};

		const appIds = removedIds('approval-');
		if (appIds.size > 0) pendingApprovals = pendingApprovals.filter((x) => !appIds.has(x.id));

		const expIds = removedIds('expense-');
		if (expIds.size > 0) pendingExpenses = pendingExpenses.filter((x) => !expIds.has(x.id));

		const txnIds = removedIds('txn-');
		if (txnIds.size > 0) pendingTransactions = pendingTransactions.filter((x) => !txnIds.has(x.id));

		const jrnIds = removedIds('journal-');
		if (jrnIds.size > 0) pendingJournals = pendingJournals.filter((x) => !jrnIds.has(x.id));

		const prIds = removedIds('purchase_return-');
		if (prIds.size > 0) pendingPurchaseReturns = pendingPurchaseReturns.filter((x) => !prIds.has(x.id));

		const srIds = removedIds('sales_return-');
		if (srIds.size > 0) pendingSalesReturns = pendingSalesReturns.filter((x) => !srIds.has(x.id));

		const hdIds = removedIds('head_discount-');
		if (hdIds.size > 0) pendingHeadDiscounts = pendingHeadDiscounts.filter((x) => !hdIds.has(x.id));

		const spIds = removedIds('supplier_settlement-');
		if (spIds.size > 0) pendingSupplierSettlements = pendingSupplierSettlements.filter((x) => !spIds.has(x.id));

		const salIds = removedIds('salary_payout-');
		if (salIds.size > 0) pendingSalaryPayouts = pendingSalaryPayouts.filter((x) => !salIds.has(x.id));

		selectedKeys = selectedKeys.filter((k) => !keySet.has(k));
		if (statusFilter === 'pending' && datePreset === 'all' && !startDate && !endDate && !debouncedSearchQuery.trim()) {
			setPendingApprovalsCount(counts.total);
		}
	}

	async function runInBatches<T>(items: T[], batchSize: number, worker: (item: T) => Promise<void>) {
		for (let i = 0; i < items.length; i += batchSize) {
			const chunk = items.slice(i, i + batchSize);
			await Promise.all(chunk.map((item) => worker(item)));
		}
	}

	// Actions for PendingApprovals API items
	async function approvePendingItem(item: PendingApprovalItem) {
		processingId = `approval-${item.id}`;
		processingAction = 'approve';
		try {
			await apiFetch(`api/pending-approvals/${item.id}/approve`, { method: 'POST' });
			addToast(`Approved ${item.entityType.replace('_', ' ')} request successfully.`, 'success');
			await afterSingleMutation(`approval-${item.id}`, true);
		} catch (err: any) {
			addToast(err.message || 'Approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	function openRejectModalForApprovalItem(item: PendingApprovalItem) {
		rejectionTarget = { type: 'single-approval', item };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForExpenseItem(expense: PendingExpenseItem) {
		rejectionTarget = { type: 'single-expense', item: expense };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForTransactionItem(txn: PendingTransactionItem) {
		rejectionTarget = { type: 'single-transaction', item: txn };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForJournalItem(journal: PendingJournalItem) {
		rejectionTarget = { type: 'single-journal', item: journal };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForPurchaseReturnItem(item: any) {
		rejectionTarget = { type: 'single-purchase-return', item };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForSalesReturnItem(item: any) {
		rejectionTarget = { type: 'single-sales-return', item };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForHeadDiscountItem(item: HeadDiscountResponse) {
		rejectionTarget = { type: 'single-head-discount', item };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openRejectModalForSalaryPayoutItem(item: SalaryPayment) {
		rejectionTarget = { type: 'single-salary-payout', item };
		rejectionReason = 'Rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	function openBulkRejectModal() {
		if (selectedKeys.length === 0) return;
		rejectionTarget = { type: 'bulk' };
		rejectionReason = 'Bulk rejected by Master Accountant';
		rejectionModalOpen = true;
	}

	async function confirmRejectionModal() {
		if (!rejectionTarget) return;
		isRejectingModal = true;
		processingAction = 'reject';

		try {
			if (rejectionTarget.type === 'single-approval' && rejectionTarget.item) {
				const item = rejectionTarget.item as PendingApprovalItem;
				processingId = `approval-${item.id}`;
				try {
					await apiFetch(`api/pending-approvals/${item.id}/reject`, { method: 'POST' });
					addToast('Request rejected.', 'success');
					await afterSingleMutation(`approval-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-expense' && rejectionTarget.item) {
				const expense = rejectionTarget.item as PendingExpenseItem;
				processingId = `expense-${expense.id}`;
				try {
					await rejectExpense(expense.id, { reason: rejectionReason || 'Rejected by Master Accountant' });
					addToast(`Payment voucher ${expense.expenseNumber} rejected.`, 'success');
					await afterSingleMutation(`expense-${expense.id}`);
				} catch (err: any) {
					addToast(err.message || 'Expense rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-transaction' && rejectionTarget.item) {
				const txn = rejectionTarget.item as PendingTransactionItem;
				processingId = `txn-${txn.id}`;
				try {
					await apiFetch(`api/Transaction/${txn.id}/reject`, {
						method: 'POST',
						body: JSON.stringify({ reason: rejectionReason || 'Rejected by Master Accountant' })
					});
					addToast(`Transaction #${txn.id} rejected.`, 'success');
					await afterSingleMutation(`txn-${txn.id}`);
				} catch (err: any) {
					addToast(err.message || 'Transaction rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-journal' && rejectionTarget.item) {
				const journal = rejectionTarget.item as PendingJournalItem;
				processingId = `journal-${journal.id}`;
				try {
					await apiFetch(`api/JournalEntries/${journal.id}/reject`, { method: 'POST' });
					addToast(`Party Transfer Journal ${journal.journalNumber} rejected.`, 'success');
					await afterSingleMutation(`journal-${journal.id}`);
				} catch (err: any) {
					addToast(err.message || 'Journal rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-purchase-return' && rejectionTarget.item) {
				const item = rejectionTarget.item as any;
				processingId = `purchase_return-${item.id}`;
				try {
					await rejectPurchaseReturn(item.id, rejectionReason || 'Rejected by Master Accountant');
					addToast('Purchase Return rejected.', 'success');
					await afterSingleMutation(`purchase_return-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-sales-return' && rejectionTarget.item) {
				const item = rejectionTarget.item as any;
				processingId = `sales_return-${item.id}`;
				try {
					await rejectSalesReturn(item.id, rejectionReason || 'Rejected by Accountant');
					addToast('Sales Return rejected.', 'success');
					await afterSingleMutation(`sales_return-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-head-discount' && rejectionTarget.item) {
				const item = rejectionTarget.item as HeadDiscountResponse;
				processingId = `head_discount-${item.id}`;
				try {
					await rejectHeadDiscount(item.id, rejectionReason || 'Rejected by Master Accountant');
					addToast(`Head discount ${item.documentNumber} rejected.`, 'success');
					await afterSingleMutation(`head_discount-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-supplier-settlement' && rejectionTarget.item) {
				const item = rejectionTarget.item as PendingSupplierSettlementItem;
				processingId = `supplier_settlement-${item.id}`;
				try {
					await rejectSupplierPayment(item.id, rejectionReason || 'Rejected by Master Accountant');
					addToast('Supplier settlement rejected.', 'success');
					await afterSingleMutation(`supplier_settlement-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'single-salary-payout' && rejectionTarget.item) {
				const item = rejectionTarget.item as SalaryPayment;
				processingId = `salary_payout-${item.id}`;
				try {
					await updateSalaryPaymentStatus(item.id, {
						status: 'Cancelled',
						remarks: rejectionReason || 'Rejected by Master Accountant'
					});
					addToast(`Salary payout for ${item.employeeName} rejected.`, 'success');
					await afterSingleMutation(`salary_payout-${item.id}`);
				} catch (err: any) {
					addToast(err.message || 'Rejection failed.', 'error');
				}
			} else if (rejectionTarget.type === 'bulk') {
				isBulkProcessing = true;
				let successCount = 0;
				let failCount = 0;
				const succeededKeys: string[] = [];

				await runInBatches([...selectedKeys], 5, async (key) => {
					try {
						if (key.startsWith('approval-')) {
							const id = parseInt(key.replace('approval-', ''), 10);
							await apiFetch(`api/pending-approvals/${id}/reject`, { method: 'POST' });
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('expense-')) {
							const id = parseInt(key.replace('expense-', ''), 10);
							await rejectExpense(id, { reason: rejectionReason || 'Bulk rejected by Master Accountant' });
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('txn-')) {
							const id = parseInt(key.replace('txn-', ''), 10);
							await apiFetch(`api/Transaction/${id}/reject`, {
								method: 'POST',
								body: JSON.stringify({ reason: rejectionReason || 'Bulk rejected by Master Accountant' })
							});
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('journal-')) {
							const id = parseInt(key.replace('journal-', ''), 10);
							await apiFetch(`api/JournalEntries/${id}/reject`, { method: 'POST' });
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('purchase_return-')) {
							const id = parseInt(key.replace('purchase_return-', ''), 10);
							await rejectPurchaseReturn(id, rejectionReason || 'Bulk rejected by Master Accountant');
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('sales_return-')) {
							const id = parseInt(key.replace('sales_return-', ''), 10);
							await rejectSalesReturn(id, rejectionReason || 'Bulk rejected by Accountant');
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('head_discount-')) {
							const id = parseInt(key.replace('head_discount-', ''), 10);
							await rejectHeadDiscount(id, rejectionReason || 'Bulk rejected by Master Accountant');
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('supplier_settlement-')) {
							const id = parseInt(key.replace('supplier_settlement-', ''), 10);
							await rejectSupplierPayment(id, rejectionReason || 'Bulk rejected by Master Accountant');
							successCount++;
							succeededKeys.push(key);
						} else if (key.startsWith('salary_payout-')) {
							const id = parseInt(key.replace('salary_payout-', ''), 10);
							await updateSalaryPaymentStatus(id, {
								status: 'Cancelled',
								remarks: rejectionReason || 'Bulk rejected by Master Accountant'
							});
							successCount++;
							succeededKeys.push(key);
						}
					} catch {
						failCount++;
					}
				});

				isBulkProcessing = false;
				if (successCount > 0) {
					addToast(`Bulk rejected ${successCount} request${successCount === 1 ? '' : 's'}.`, 'success');
				}
				if (failCount > 0) {
					addToast(`Failed to reject ${failCount} request${failCount === 1 ? '' : 's'}.`, 'error');
				}
				if (statusFilter === 'pending') {
					removeKeysLocally(succeededKeys);
					scheduleNavBadgesRefresh(500);
				} else {
					await loadAllPending();
					scheduleNavBadgesRefresh(500);
				}
			}
		} finally {
			isRejectingModal = false;
			processingId = null;
			processingAction = null;
			rejectionModalOpen = false;
			rejectionTarget = null;
		}
	}

	// Actions for Pending Expenses (Payment Vouchers)
	async function handleApproveExpense(expense: PendingExpenseItem) {
		processingId = `expense-${expense.id}`;
		processingAction = 'approve';
		try {
			await approveExpense(expense.id);
			addToast(`Payment voucher ${expense.expenseNumber} approved and posted.`, 'success');
			await afterSingleMutation(`expense-${expense.id}`);
		} catch (err: any) {
			addToast(err.message || 'Expense approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleApproveSalaryPayout(payout: SalaryPayment) {
		processingId = `salary_payout-${payout.id}`;
		processingAction = 'approve';
		try {
			await updateSalaryPaymentStatus(payout.id, { status: 'Paid' });
			addToast(`Salary payout for ${payout.employeeName} approved and paid.`, 'success');
			await afterSingleMutation(`salary_payout-${payout.id}`);
		} catch (err: any) {
			addToast(err.message || 'Salary payout approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	// Actions for Pending Transactions
	async function handleApproveTransaction(txn: PendingTransactionItem) {
		processingId = `txn-${txn.id}`;
		processingAction = 'approve';
		try {
			await apiFetch(`api/Transaction/${txn.id}/approve`, { method: 'POST' });
			addToast(`Transaction #${txn.id} approved and posted.`, 'success');
			await afterSingleMutation(`txn-${txn.id}`);
		} catch (err: any) {
			addToast(err.message || 'Transaction approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	// Actions for Pending Journals
	async function handleApproveJournal(journal: PendingJournalItem) {
		processingId = `journal-${journal.id}`;
		processingAction = 'approve';
		try {
			await apiFetch(`api/JournalEntries/${journal.id}/approve`, {
				method: 'POST',
				headers: {
					'Idempotency-Key': `approve-journal-${journal.id}-${Date.now()}`,
					'Row-Version': journal.rowVersion || ''
				}
			});
			addToast(`Party Transfer Journal ${journal.journalNumber} approved and posted.`, 'success');
			await afterSingleMutation(`journal-${journal.id}`);
		} catch (err: any) {
			addToast(err.message || 'Journal approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleApprovePurchaseReturn(item: any) {
		processingId = `purchase_return-${item.id}`;
		processingAction = 'approve';
		try {
			await approvePurchaseReturn(item.id);
			addToast('Approved purchase return successfully.', 'success');
			await afterSingleMutation(`purchase_return-${item.id}`);
		} catch (err: any) {
			addToast(err.message || 'Approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleApproveSalesReturn(item: any) {
		processingId = `sales_return-${item.id}`;
		processingAction = 'approve';
		try {
			await approveSalesReturn(item.id);
			addToast('Approved sales return successfully.', 'success');
			await afterSingleMutation(`sales_return-${item.id}`);
		} catch (err: any) {
			addToast(err.message || 'Approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleApproveHeadDiscount(item: HeadDiscountResponse) {
		processingId = `head_discount-${item.id}`;
		processingAction = 'approve';
		try {
			await approveHeadDiscount(item.id, item.rowVersion);
			addToast(`Approved head discount ${item.documentNumber} successfully.`, 'success');
			await afterSingleMutation(`head_discount-${item.id}`);
		} catch (err: any) {
			addToast(err.message || 'Approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	async function handleApproveSupplierSettlement(item: PendingSupplierSettlementItem) {
		processingId = `supplier_settlement-${item.id}`;
		processingAction = 'approve';
		try {
			await approveSupplierPayment(item.id, item.rowVersion);
			const st = (item.serviceType || '').toLowerCase();
			const label = st.includes('credit') ? 'Supplier Credit Settlement' : 'Supplier Deposit';
			addToast(`${label} approved successfully.`, 'success');
			await afterSingleMutation(`supplier_settlement-${item.id}`);
		} catch (err: any) {
			addToast(err.message || 'Approval failed.', 'error');
		} finally {
			processingId = null;
			processingAction = null;
		}
	}

	function openRejectModalForSupplierSettlement(item: PendingSupplierSettlementItem) {
		rejectionTarget = { type: 'single-supplier-settlement', item };
		const st = (item.serviceType || '').toLowerCase();
		const label = st.includes('credit') ? 'Supplier Credit Settlement' : 'Supplier Deposit';
		rejectionReason = `Rejected ${label} by Master Accountant`;
		rejectionModalOpen = true;
	}

	// Bulk Actions
	async function executeBulkApprove() {
		if (selectedKeys.length === 0) return;
		isBulkProcessing = true;
		processingAction = 'approve';
		let successCount = 0;
		let failCount = 0;
		const succeededKeys: string[] = [];
		let approvedEntityRegistration = false;

		try {
			await runInBatches([...selectedKeys], 5, async (key) => {
				try {
					if (key.startsWith('approval-')) {
						const id = parseInt(key.replace('approval-', ''), 10);
						await apiFetch(`api/pending-approvals/${id}/approve`, { method: 'POST' });
						successCount++;
						succeededKeys.push(key);
						approvedEntityRegistration = true;
					} else if (key.startsWith('expense-')) {
						const id = parseInt(key.replace('expense-', ''), 10);
						await approveExpense(id);
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('txn-')) {
						const id = parseInt(key.replace('txn-', ''), 10);
						await apiFetch(`api/Transaction/${id}/approve`, { method: 'POST' });
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('journal-')) {
						const id = parseInt(key.replace('journal-', ''), 10);
						const journal = pendingJournals.find((j) => j.id === id);
						await apiFetch(`api/JournalEntries/${id}/approve`, {
							method: 'POST',
							headers: {
								'Idempotency-Key': `approve-journal-${id}-${Date.now()}`,
								'Row-Version': journal?.rowVersion || ''
							}
						});
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('purchase_return-')) {
						const id = parseInt(key.replace('purchase_return-', ''), 10);
						await approvePurchaseReturn(id);
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('sales_return-')) {
						const id = parseInt(key.replace('sales_return-', ''), 10);
						await approveSalesReturn(id);
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('head_discount-')) {
						const id = parseInt(key.replace('head_discount-', ''), 10);
						const hd = pendingHeadDiscounts.find((d) => d.id === id);
						await approveHeadDiscount(id, hd?.rowVersion);
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('supplier_settlement-')) {
						const id = parseInt(key.replace('supplier_settlement-', ''), 10);
						const sp = pendingSupplierSettlements.find((s) => s.id === id);
						await approveSupplierPayment(id, sp?.rowVersion);
						successCount++;
						succeededKeys.push(key);
					} else if (key.startsWith('salary_payout-')) {
						const id = parseInt(key.replace('salary_payout-', ''), 10);
						const sal = pendingSalaryPayouts.find((p) => p.id === id);
						if (sal && sal.status === 'Pending') {
							await updateSalaryPaymentStatus(id, { status: 'Paid' });
							successCount++;
							succeededKeys.push(key);
						} else {
							failCount++;
						}
					}
				} catch {
					failCount++;
				}
			});

			if (successCount > 0) {
				addToast(`Bulk approved ${successCount} request${successCount === 1 ? '' : 's'} successfully.`, 'success');
			}
			if (failCount > 0) {
				addToast(`Failed to approve ${failCount} request${failCount === 1 ? '' : 's'}.`, 'error');
			}
			if (statusFilter === 'pending') {
				removeKeysLocally(succeededKeys);
				if (approvedEntityRegistration) {
					loadStaticLookups(true).catch(() => {});
				}
				scheduleNavBadgesRefresh(500);
			} else {
				if (approvedEntityRegistration) lookupsLoaded = false;
				await loadAllPending();
				scheduleNavBadgesRefresh(500);
			}
		} finally {
			isBulkProcessing = false;
			processingAction = null;
		}
	}

	onMount(() => {
		if (!hasRole('master_accountant')) {
			addToast('Pending Approvals is only accessible for Master Accountants.', 'error');
			goto('/payments');
			return;
		}
		loadAllPending();
	});
</script>

<svelte:head>
	<title>Pending Approvals — Accounts Portal</title>
</svelte:head>

<div class="space-y-3 pb-24 font-sans max-w-7xl mx-auto">
	<!-- Top Executive Header & Action Hub -->
	<div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-card border border-border/80 rounded-2xl px-4 py-3 shadow-xs relative overflow-hidden">
		<div class="space-y-0.5 min-w-0 z-10">
			<div class="flex items-center gap-2 flex-wrap">
				<div class="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center justify-center shrink-0">
					<CheckSquare class="h-4 w-4" />
				</div>
				<h1 class="text-base sm:text-lg font-bold tracking-tight text-foreground leading-tight">
					Approvals Command Center
				</h1>
				<Badge variant="outline" class="bg-primary/5 text-primary border-primary/20 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0 rounded-full">
					Master Accountant
				</Badge>
			</div>
			<p class="text-[11px] text-muted-foreground leading-snug truncate">
				Centralized verification hub for registrations, party transfers, supplier returns, and payment vouchers.
			</p>
		</div>

		<div class="flex flex-wrap items-center gap-2 z-10 shrink-0">
			<Button
				variant="outline"
				size="sm"
				class="h-8 px-2.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold hover:border-emerald-500/30 hover:bg-emerald-500/5 transition-all shadow-xs"
				onclick={exportCurrentToCSV}
				disabled={loading || counts.total === 0}
			>
				<Download class="h-3.5 w-3.5 text-emerald-600" />
				<span>Export CSV</span>
			</Button>

			<Button
				variant="outline"
				size="sm"
				class="h-8 px-2.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold hover:border-blue-500/30 hover:bg-blue-500/5 transition-all shadow-xs"
				onclick={exportCurrentToPDF}
				disabled={loading || isExportingPdf || counts.total === 0}
			>
				<FileText class="h-3.5 w-3.5 text-blue-600" />
				<span>{isExportingPdf ? 'Exporting...' : 'Export PDF'}</span>
			</Button>

			<Button
				variant="outline"
				size="sm"
				class="h-8 px-2.5 rounded-lg cursor-pointer inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-muted/60 transition-all shadow-xs"
				onclick={loadAllPending}
				disabled={loading || isBulkProcessing}
			>
				<RefreshCw class="h-3.5 w-3.5 text-foreground {loading ? 'animate-spin' : ''}" />
				<span>Refresh</span>
			</Button>
		</div>
	</div>

	<!-- Refined Filter Panel -->
	<div class="bg-card border border-border rounded-2xl px-4 py-3 shadow-xs space-y-2.5">
		<!-- First Row: Status Segmentation -->
		<div class="flex flex-wrap items-center gap-2.5 pt-0.5">
			<span class="text-xs uppercase font-bold text-muted-foreground tracking-wider flex items-center gap-1.5 shrink-0">
				<Filter class="h-3.5 w-3.5 text-primary" />
				<span>Status</span>
			</span>
			<div class="flex flex-wrap items-center bg-muted/40 p-1 rounded-xl border border-border/80 gap-1 max-w-full">
				{#each [
					{ id: 'pending', label: 'Pending Review', icon: Clock, activeClass: 'bg-amber-500 text-white shadow-xs' },
					{ id: 'approved_today', label: 'Approved Today', icon: CheckCircle2, activeClass: 'bg-emerald-600 text-white shadow-xs' },
					{ id: 'approved_all', label: 'All Approved History', icon: Check, activeClass: 'bg-emerald-700 text-white shadow-xs' },
					{ id: 'rejected_today', label: 'Rejected Today', icon: XCircle, activeClass: 'bg-rose-600 text-white shadow-xs' },
					{ id: 'rejected_all', label: 'All Rejected History', icon: X, activeClass: 'bg-rose-700 text-white shadow-xs' },
					{ id: 'all', label: 'All Statuses', icon: null, activeClass: 'bg-primary text-primary-foreground shadow-xs' }
				] as opt (opt.id)}
					<div class="relative inline-flex">
						<button
							type="button"
							onclick={() => handleStatusFilterChange(opt.id as typeof statusFilter)}
							class={[
								'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap',
								statusFilter === opt.id ? opt.activeClass : 'text-muted-foreground hover:text-foreground'
							].join(' ')}
						>
							{#if opt.icon}
								<opt.icon class="h-3.5 w-3.5 shrink-0" />
							{/if}
							<span>{opt.label}</span>
						</button>
						{#if opt.id === 'pending' && statusFilter === 'pending' && counts.total > 0}
							<span
								title="{counts.total} pending request{counts.total === 1 ? '' : 's'}"
								class="pointer-events-none absolute -top-2 -right-1.5 z-10 h-5 min-w-5 px-1.5 rounded-full bg-amber-600 text-white text-[10px] font-mono font-bold flex items-center justify-center shadow-xs ring-2 ring-background"
							>
								{counts.total}
							</span>
						{/if}
					</div>
				{/each}
			</div>
		</div>

		<!-- Second Row: Timeline Scope + Date Filters + Live Search + Reset -->
		<div class="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pt-2.5 border-t border-border/60">
			<div class="flex flex-wrap items-center gap-2">
				<div class="flex items-center gap-1.5">
					<label for="timeline-scope" class="text-[11px] text-muted-foreground font-semibold flex items-center gap-1 whitespace-nowrap">
						<Calendar class="h-3 w-3 text-primary" />
						<span>Timeline:</span>
					</label>
					<select
						id="timeline-scope"
						value={datePreset}
						onchange={(e) => handleDatePresetChange(e.currentTarget.value as 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom')}
						class="h-8 min-w-[125px] rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
					>
						<option value="all">All Time</option>
						<option value="today">Today</option>
						<option value="yesterday">Yesterday</option>
						<option value="this_week">This Week</option>
						<option value="this_month">This Month</option>
						{#if datePreset === 'custom'}
							<option value="custom">Custom Range</option>
						{/if}
					</select>
				</div>
				<div class="flex items-center gap-1.5">
					<span class="text-[11px] text-muted-foreground font-semibold">From:</span>
					<input
						type="date"
						bind:value={startDate}
						onchange={() => { datePreset = 'custom'; loadAllPending(); }}
						class="h-8 text-xs px-2 border border-border rounded-lg bg-background text-foreground focus:outline-none cursor-pointer shadow-xs"
					/>
				</div>
				<div class="flex items-center gap-1.5">
					<span class="text-[11px] text-muted-foreground font-semibold">To:</span>
					<input
						type="date"
						bind:value={endDate}
						onchange={() => { datePreset = 'custom'; loadAllPending(); }}
						class="h-8 text-xs px-2 border border-border rounded-lg bg-background text-foreground focus:outline-none cursor-pointer shadow-xs"
					/>
				</div>
				<div class="flex items-center gap-1.5">
					<label for="sort-order" class="text-[11px] text-muted-foreground font-semibold flex items-center gap-1 whitespace-nowrap">
						<ArrowUpDown class="h-3 w-3 text-primary" />
						<span>Sort:</span>
					</label>
					<select
						id="sort-order"
						value={sortOrder}
						onchange={(e) => {
							sortOrder = e.currentTarget.value as SortOrder;
							displayLimit = 30;
						}}
						class="h-8 min-w-[120px] rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
					>
						<option value="latest">Latest First</option>
						<option value="oldest">Oldest First</option>
					</select>
				</div>
				{#if startDate || endDate || searchQuery || statusFilter !== 'pending' || datePreset !== 'all' || sortOrder !== 'latest'}
					<Button
						variant="ghost"
						size="sm"
						onclick={resetFilters}
						class="h-8 px-2 text-[11px] text-muted-foreground hover:text-foreground rounded-lg cursor-pointer flex items-center gap-1 border border-border/60"
					>
						<RotateCcw class="h-3 w-3" />
						<span>Reset</span>
					</Button>
				{/if}
			</div>

			<div class="relative min-w-[230px] max-w-sm w-full lg:w-auto">
				<Search class="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
				<input
					type="text"
					placeholder="Search reference #, submitter, beneficiary..."
					bind:value={searchQuery}
					class="h-8 w-full pl-8 pr-7 text-xs rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground shadow-xs"
				/>
				{#if searchQuery}
					<button
						type="button"
						onclick={() => (searchQuery = '')}
						class="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
					>
						<X class="h-3.5 w-3.5" />
					</button>
				{/if}
			</div>
		</div>
	</div>

	<!-- Not Accountant Alert Box -->
	{#if !hasRole('accountant')}
		<Alert.Root class="rounded-2xl border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 p-4">
			<AlertCircle class="h-4 w-4 text-amber-500" />
			<Alert.Title class="font-bold text-xs">Read-Only Approvals View</Alert.Title>
			<Alert.Description class="text-xs text-amber-700/80 dark:text-amber-400/80">
				You are viewing submitted approval requests. Only authorized accounting staff can approve or reject items.
			</Alert.Description>
		</Alert.Root>
	{/if}

	<!-- Category Segment Cards -->
	<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1.5 pb-3 border-b border-border/80">
		{#each categoryTabs as tab (tab.id)}
			{@const isActive = activeTab === tab.id}
			<div class={['relative min-w-0', tab.wide ? 'col-span-2' : ''].join(' ')}>
				<button
					type="button"
					onclick={() => switchTab(tab.id)}
					class={[
						'w-full h-full px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-2 border min-w-0',
						isActive
							? 'bg-primary text-primary-foreground border-primary shadow-xs'
							: 'bg-card text-muted-foreground border-border/70 hover:bg-muted/60 hover:text-foreground'
					].join(' ')}
				>
					<tab.icon class={['h-4 w-4 shrink-0', isActive ? 'text-primary-foreground' : tab.iconColor].join(' ')} />
					<span class="truncate">{tab.label}</span>
				</button>
				<span
					title="{tab.count} request{tab.count === 1 ? '' : 's'}"
					class={[
						'pointer-events-none absolute -top-2 -right-1.5 h-5 min-w-5 px-1.5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center shadow-xs ring-2 ring-background',
						tab.count > 0
							? 'bg-amber-500 text-white'
							: 'bg-muted text-muted-foreground border border-border'
					].join(' ')}
				>
					{tab.count}
				</span>
			</div>
		{/each}
	</div>

	<!-- Master Checkbox & Quick Selection Counter Bar -->
	{#if visibleKeys.length > 0 && hasRole('accountant') && statusFilter === 'pending'}
		<div class="flex items-center justify-between gap-3 px-4 py-2.5 bg-muted/40 border border-border/80 rounded-2xl text-xs">
			<label class="flex items-center gap-2.5 font-semibold cursor-pointer select-none">
				<input
					type="checkbox"
					checked={isAllSelected}
					onchange={toggleSelectAll}
					class="h-4 w-4 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
				/>
				<span>Select all ({visibleKeys.length} request{visibleKeys.length === 1 ? '' : 's'} in view)</span>
			</label>

			<span class="text-muted-foreground font-mono">
				{#if selectedKeys.length > 0}
					<span class="font-bold text-foreground">{selectedKeys.length}</span> of {visibleKeys.length} selected
				{:else}
					Select checkboxes to trigger bulk approval or rejection
				{/if}
			</span>
		</div>
	{/if}

	<!-- Content Feed Area -->
	{#if loading}
		<div class="flex flex-col items-center justify-center p-16 space-y-4 bg-card rounded-3xl border border-border shadow-xs">
			<div class="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center animate-spin">
				<RefreshCw class="h-6 w-6" />
			</div>
			<div class="text-center space-y-1">
				<p class="text-sm font-bold text-foreground">Loading Approval Queue...</p>
				<p class="text-xs text-muted-foreground">Aggregating cross-department records and financial ledgers</p>
			</div>
		</div>
	{:else if counts.total === 0}
		<div class="flex flex-col items-center justify-center p-16 space-y-4 bg-card rounded-3xl border border-border shadow-xs text-center">
			<div class="w-16 h-16 rounded-3xl bg-muted/60 text-muted-foreground/50 flex items-center justify-center">
				<ListChecks class="h-8 w-8" />
			</div>
			<div class="space-y-1.5 max-w-sm">
				<p class="text-base font-bold text-foreground">
					{#if statusFilter === 'rejected_today'}
						No Requests Rejected Today
					{:else if statusFilter === 'rejected_all'}
						No Rejected History Found
					{:else if statusFilter === 'approved_today'}
						No Requests Approved Today
					{:else if statusFilter === 'approved_all'}
						No Approved History Found
					{:else}
						Zero Pending Approvals
					{/if}
				</p>
				<p class="text-xs text-muted-foreground leading-relaxed">
					{#if statusFilter === 'rejected_today' || statusFilter === 'rejected_all'}
						There are no rejected approval requests matching the current date and search filters.
					{:else if statusFilter === 'approved_today' || statusFilter === 'approved_all'}
						There are no approved requests matching the current date and search filters.
					{:else}
						All financial transactions, payment vouchers, and master registrations are fully reconciled and up-to-date.
					{/if}
				</p>
			</div>
			{#if statusFilter !== 'pending' || datePreset !== 'all' || searchQuery}
				<Button variant="outline" size="sm" onclick={resetFilters} class="rounded-xl text-xs font-semibold cursor-pointer mt-2">
					<RotateCcw class="h-3.5 w-3.5 mr-1.5" />
					Reset All Filters
				</Button>
			{/if}
		</div>
	{:else if visibleKeys.length === 0 && !((activeTab === 'all' || activeTab === 'deal_cancellations') && filteredDealCancellations.length > 0) && !((activeTab === 'all' || activeTab === 'sp_cancellations') && filteredSpCancellations.length > 0)}
		<div class="flex flex-col items-center justify-center p-16 space-y-4 bg-card rounded-3xl border border-border shadow-xs text-center">
			<div class="w-16 h-16 rounded-3xl bg-muted/60 text-muted-foreground/50 flex items-center justify-center">
				<ListChecks class="h-8 w-8" />
			</div>
			<div class="space-y-1.5 max-w-sm">
				<p class="text-base font-bold text-foreground">
					No Items in this Category
				</p>
				<p class="text-xs text-muted-foreground leading-relaxed">
					There are no pending requests matching the selected category and filter criteria.
				</p>
			</div>
			{#if statusFilter !== 'pending' || datePreset !== 'all' || searchQuery}
				<Button variant="outline" size="sm" onclick={resetFilters} class="rounded-xl text-xs font-semibold cursor-pointer mt-2">
					<RotateCcw class="h-3.5 w-3.5 mr-1.5" />
					Reset All Filters
				</Button>
			{/if}
		</div>
	{:else}
		<div class="space-y-2.5">
			{#snippet dealCancellationCard(dc: DealCancellationRequestItem)}
						{@const isOpsVisa = Boolean(dc.isReadOnly) || (dc.serviceType || '').toLowerCase() === 'visa'}
						<div class="bg-card border border-border hover:border-border/90 rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden">
							<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-rose-500/10 text-rose-600 border border-rose-500/20">
										<ShieldAlert class="h-3 w-3" />
										Deal Cancel · {dc.serviceType}
									</span>

									<a
										href={`/sales/bookings/${toSalesBookingRouteSegment(dc.serviceType)}/${dc.entityId}`}
										class="inline-flex items-center gap-1 text-xs font-mono font-bold text-primary hover:underline"
									>
										{dc.documentNumber || `#${dc.entityId}`}
										<ExternalLink class="h-3 w-3" />
									</a>

									{#if dc.status === 'Pending'}
										{#if isOpsVisa}
											<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
												<span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
												Operations Portal Approval (Read-Only)
											</span>
										{:else}
											<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
												<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
												Pending Master Approval
											</span>
										{/if}
									{:else}
										<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(dc.status)}`}>
											{dc.status}
										</span>
									{/if}
								</div>

								<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
									<span>Requested by <strong class="text-foreground">{dc.requestedByName}</strong></span>
									<span>·</span>
									<span class="font-mono text-foreground">{formatDateTime(dc.requestedAt)}</span>
									{#if dc.status !== 'Pending' && (dc.reviewedByName || dc.reviewedAt)}
										<span>·</span>
										<span>
											{dc.status === 'Rejected' ? 'Rejected' : 'Approved'} by
											<strong class="text-foreground">{dc.reviewedByName || (isOpsVisa ? 'Operations Admin' : 'Master Accountant')}</strong>
										</span>
										{#if dc.reviewedAt}
											<span>·</span>
											<span class="font-mono text-foreground">{formatDateTime(dc.reviewedAt)}</span>
										{/if}
									{/if}
								</div>
							</div>

							<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">
										{dc.clientType === 'agent' ? 'Agent' : 'Customer Head'}
									</span>
									<span class="font-bold text-foreground text-[13px] leading-tight">{dc.recipientName}</span>
									{#if dc.salesmanName}
										<span class="block text-[10px] text-muted-foreground">Salesman: {dc.salesmanName}</span>
									{/if}
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Payable Sale</span>
									<span class="font-mono font-semibold text-foreground text-sm">
										<MoneyDisplay amount={dc.payableAmount} />
									</span>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Approved Cost &amp; Deduction</span>
									<span class="font-mono font-semibold text-amber-600 dark:text-amber-400">
										Cost: {Number(dc.approvedSupplierCost).toFixed(3)} BHD
									</span>
									{#if dc.additionalDeduction > 0}
										<span class="block text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
											Deduction: {Number(dc.additionalDeduction).toFixed(3)} BHD
										</span>
									{/if}
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">
										{dc.status === 'Approved' ? 'Recredited Amount' : 'Estimated Recredit'}
									</span>
									<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
										<MoneyDisplay amount={dc.recreditAmount} />
									</span>
								</div>
							</div>

							{#if dc.reason || dc.reviewNote}
								<div class="text-xs text-muted-foreground bg-muted/15 px-3 py-1.5 rounded-lg border border-border/40 space-y-0.5">
									{#if dc.reason}
										<div><span class="font-semibold text-foreground">Reason:</span> {dc.reason}</div>
									{/if}
									{#if dc.reviewNote}
										<div>
											<span class="font-semibold text-foreground">Review Note ({dc.reviewedByName ?? 'Master Accountant'}):</span>
											{dc.reviewNote}
										</div>
									{/if}
								</div>
							{/if}

							{#if dc.status === 'Pending' && isOpsVisa}
								<div class="flex items-center justify-between gap-2 pt-1 flex-wrap">
									<span class="text-[11px] text-muted-foreground">
										Visa deal cancellations are reviewed and approved in the Operations Portal.
									</span>
									<a
										href={getOperationsDealCancellationsUrl()}
										target="_blank"
										rel="noopener noreferrer"
										class="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300 dark:hover:bg-sky-950/30"
									>
										<ExternalLink class="h-3.5 w-3.5" />
										Review in Operations Portal
									</a>
								</div>
							{:else if dc.status === 'Pending' && hasRole('master_accountant')}
								<div class="flex items-center justify-end gap-2 pt-1">
									<Button
										variant="outline"
										size="sm"
										class="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300"
										onclick={() => {
											dealCancelReviewTarget = dc;
											dealCancelReviewMode = 'reject';
										}}
									>
										<X class="h-3.5 w-3.5 mr-1" />
										Reject
									</Button>
									<Button
										size="sm"
										class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
										onclick={() => {
											dealCancelReviewTarget = dc;
											dealCancelReviewMode = 'approve';
										}}
									>
										<Check class="h-3.5 w-3.5 mr-1.5" />
										Approve &amp; Recredit
									</Button>
								</div>
							{/if}
						</div>
			{/snippet}

			{#snippet spCancellationCard(spc: SupplierPaymentCancellationRequestItem)}
						{@const routeSeg = (spc.serviceType || '').toLowerCase() === 'visa' ? 'visa' : toSalesBookingRouteSegment(spc.serviceType)}
						<div class="bg-card border border-border hover:border-border/90 rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden">
							<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
								<div class="flex items-center gap-2 flex-wrap">
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-rose-500/10 text-rose-600 border border-rose-500/20">
										<RotateCcw class="h-3 w-3" />
										Supplier Pay Cancel · {spc.serviceType}
									</span>

									<a
										href={`/sales/bookings/${routeSeg}/${spc.externalReference}`}
										class="inline-flex items-center gap-1 text-xs font-mono font-bold text-primary hover:underline"
									>
										{spc.bookingDocumentNumber || `#${spc.externalReference}`}
										<ExternalLink class="h-3 w-3" />
									</a>

									<span class="text-[11px] font-mono text-muted-foreground">
										{spc.documentNumber} · {spc.supplierPaymentDocumentNumber || `Pay #${spc.supplierPaymentId}`}
									</span>

									{#if spc.status === 'Pending'}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
											<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
											Pending Master Approval
										</span>
									{:else}
										<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(spc.status)}`}>
											{spc.status}
										</span>
									{/if}
								</div>

								<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
									<span>Requested by <strong class="text-foreground">{spc.requestedByName}</strong></span>
									<span>·</span>
									<span class="font-mono text-foreground">{formatDateTime(spc.requestedAt)}</span>
								</div>
							</div>

							<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Supplier</span>
									<a href={`/suppliers/${spc.supplierId}`} class="font-bold text-foreground hover:text-primary hover:underline text-[13px] leading-tight">
										{spc.supplierName}
									</a>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Original Method</span>
									<span class="font-semibold text-foreground capitalize">{spc.paymentMethod}</span>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Destination</span>
									<span class="font-semibold text-emerald-700 dark:text-emerald-400">Recredit Supplier Wallet</span>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">
										{spc.status === 'Approved' ? 'Recredited Amount' : 'Refund Amount'}
									</span>
									<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
										<MoneyDisplay amount={spc.amount} />
									</span>
								</div>
							</div>

							{#if spc.reason || spc.reviewNote}
								<div class="text-xs text-muted-foreground bg-muted/15 px-3 py-1.5 rounded-lg border border-border/40 space-y-0.5">
									{#if spc.reason}
										<div><span class="font-semibold text-foreground">Reason:</span> {spc.reason}</div>
									{/if}
									{#if spc.reviewNote}
										<div>
											<span class="font-semibold text-foreground">Review Note ({spc.reviewedByName ?? 'Master Accountant'}):</span>
											{spc.reviewNote}
										</div>
									{/if}
								</div>
							{/if}

							{#if spc.status === 'Pending' && hasRole('master_accountant')}
								<div class="flex items-center justify-end gap-2 pt-1">
									<Button
										variant="outline"
										size="sm"
										class="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300"
										onclick={() => {
											spCancelReviewTarget = spc;
											spCancelReviewMode = 'reject';
										}}
									>
										<X class="h-3.5 w-3.5 mr-1" />
										Reject
									</Button>
									<Button
										size="sm"
										class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
										onclick={() => {
											spCancelReviewTarget = spc;
											spCancelReviewMode = 'approve';
										}}
									>
										<Check class="h-3.5 w-3.5 mr-1.5" />
										Approve &amp; Recredit Wallet
									</Button>
								</div>
							{/if}
						</div>
			{/snippet}

			{#snippet salaryPayoutCard(payout: SalaryPayment)}
						{@const itemKey = `salary_payout-${payout.id}`}
						{@const isSelected = selectedKeys.includes(itemKey)}
						{@const needsAccount = payout.status === 'PendingAccount'}
						{@const isPendingApproval = payout.status === 'Pending'}
						{@const channelName = payout.bankAccountName || payout.cashAccountName}

						<div class={[
							'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
							isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
						].join(' ')}>
							<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
								<div class="flex items-center gap-2.5 flex-wrap">
									{#if hasRole('master_accountant') && isPendingApproval}
										<input
											type="checkbox"
											checked={isSelected}
											onchange={() => toggleSelect(itemKey)}
											class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
										/>
									{/if}

									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-violet-500/10 text-violet-600 border border-violet-500/20">
										<Users class="h-3 w-3" />
										Salary Payout
									</span>

									<span class="text-xs font-mono font-bold text-foreground">SALPAY-{payout.id}</span>

									{#if needsAccount}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-blue-500/10 text-blue-600 border border-blue-500/20">
											Stage 1 · Needs Bank/Cash Account
										</span>
									{:else if isPendingApproval}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
											<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
											Stage 2 · Pending Master Approval
										</span>
									{:else}
										<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(payout.status)}`}>
											{payout.status}
										</span>
									{/if}
								</div>

								<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
									{#if payout.paymentDate}
										<span>Payment Date:</span>
										<span class="font-mono text-foreground font-semibold">{formatDateOnly(payout.paymentDate)}</span>
										<span>·</span>
									{/if}
									{#if payout.createdAt}
										<span>Submitted:</span>
										<span class="font-mono text-foreground font-semibold">{formatDateTime(payout.createdAt)}</span>
										<span>·</span>
									{/if}
									<span>{String(payout.payrollMonth).padStart(2, '0')}/{payout.payrollYear}</span>
								</div>
							</div>

							<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Staff Member</span>
									<span class="font-bold text-foreground text-[13px] leading-tight">{payout.employeeName}</span>
									<span class="block text-[10px] text-muted-foreground font-mono">{payout.employeeCode} · {payout.portalType}</span>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Net Salary Amount</span>
									<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
										<MoneyDisplay amount={payout.netSalary} />
									</span>
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Payment Account</span>
									{#if channelName}
										<span class="font-semibold text-foreground">{payout.paymentMethod}: {channelName}</span>
									{:else}
										<span class="italic text-blue-600 font-semibold">Awaiting Accountant Selection</span>
									{/if}
								</div>
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Type & Remarks</span>
									<span class="text-foreground font-medium block">
										{payout.payoutType || 'SalaryPayout'}{payout.remarks ? ` — ${payout.remarks}` : ''}
									</span>
								</div>
							</div>

							{#if (hasRole('accounts') && needsAccount) || (hasRole('master_accountant') && isPendingApproval)}
								<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40 flex-wrap">
									{#if hasRole('accounts') && needsAccount}
										<Button
											variant="default"
											size="sm"
											class="h-8 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
											disabled={processingId !== null || isBulkProcessing}
											onclick={() => (assignSalaryTarget = payout)}
										>
											<Landmark class="h-3.5 w-3.5 mr-1.5" />
											<span>Assign Bank / Cash Account</span>
										</Button>
									{/if}

									{#if hasRole('master_accountant') && isPendingApproval}
										<Button
											variant="outline"
											size="sm"
											class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
											disabled={processingId !== null || isBulkProcessing}
											onclick={() => openRejectModalForSalaryPayoutItem(payout)}
										>
											<X class="h-3.5 w-3.5 mr-1" />
											<span>Reject</span>
										</Button>
										<Button
											size="sm"
											class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
											disabled={processingId !== null || isBulkProcessing}
											onclick={() => handleApproveSalaryPayout(payout)}
										>
											{#if processingId === `salary_payout-${payout.id}` && processingAction === 'approve'}
												<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
												<span>Approving...</span>
											{:else}
												<Check class="h-3.5 w-3.5 mr-1.5" />
												<span>Approve & Pay</span>
											{/if}
										</Button>
									{/if}
								</div>
							{/if}
						</div>
			{/snippet}

			{#snippet approvalCard(item: PendingApprovalItem)}
					{@const type = (item.entityType || '').toLowerCase()}
					{@const isHeader = type === 'payment_header' || type === 'account_category' || type === 'expense_header'}
					{@const isAgent = type === 'agent'}
					{@const isSupplier = type === 'supplier'}
					{@const isBank = type === 'bank'}
					{@const isAccount = type === 'account'}
					{@const payload = parsePayload(item)}
					{@const itemKey = `approval-${item.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}
						
						<div class={[
							'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
							isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
						].join(' ')}>
							<!-- Header Bar -->
							<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
								<div class="flex items-center gap-2.5 flex-wrap">
									{#if hasRole('master_accountant') && statusFilter === 'pending'}
										<input
											type="checkbox"
											checked={isSelected}
											onchange={() => toggleSelect(itemKey)}
											class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
										/>
									{/if}

									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-blue-500/10 text-blue-600 border border-blue-500/20">
										<Layers class="h-3 w-3" />
										{item.entityType === 'payment_header' ? 'Payment Category Header' : item.entityType.replace('_', ' ')} Registration
									</span>

									<span class="text-xs font-mono font-bold text-foreground">PA-{item.id}</span>

									{#if item.status !== 'pending'}
										<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${item.status === 'approved' ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-600 border border-rose-500/20'}`}>
											{item.status}
										</span>
									{:else}
										<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
											<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
											Pending Review
										</span>
									{/if}
								</div>

								<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
									<span>Submitted by</span>
									<span class="font-bold text-foreground">{item.submittedByName}</span>
									<span>·</span>
									<span class="font-mono">{formatDateTime(item.submittedAt)}</span>
									<a
										href={getDetailUrl('approval', item.id)}
										class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
									>
										<span>View Details</span>
										<ChevronRight class="h-3 w-3" />
									</a>
								</div>
							</div>

							<!-- Details Matrix -->
							<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
								{#if isHeader}
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Header Name</span>
										<span class="font-bold text-foreground text-[13px]">{payload.name || payload.Name || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Category Bucket</span>
										<span class="font-semibold capitalize text-foreground">{payload.category || payload.Category || 'Expenses'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Description</span>
										<span class="font-medium text-foreground break-words whitespace-normal block" title={payload.description || payload.Description || '—'}>{payload.description || payload.Description || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Status</span>
										<span class="font-mono font-bold text-foreground capitalize">{item.status || 'Pending'}</span>
									</div>
								{:else if isAgent}
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Agency Name</span>
										<span class="font-bold text-foreground text-[13px]">{payload.agencyName || `${payload.firstName || ''} ${payload.lastName || ''}` || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Contact Email</span>
										<span class="font-semibold text-foreground">{payload.emailId || payload.email || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Phone Number</span>
										<span class="font-semibold text-foreground">{payload.phoneNo || payload.phone || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Opening Balance</span>
										<span class="font-bold text-foreground font-mono">{payload.wallet || 0} BHD</span>
									</div>
								{:else if isSupplier}
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Supplier Name</span>
										<span class="font-bold text-foreground text-[13px]">{payload.name || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Supplier Code</span>
										<span class="font-mono font-bold text-foreground">{payload.code || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Currency</span>
										<span class="font-semibold text-foreground">{payload.currency || 'BHD'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Opening Balance</span>
										<span class="font-bold text-foreground font-mono">{payload.openingBalance || 0} BHD</span>
									</div>
								{:else if isBank}
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Bank Name</span>
										<span class="font-bold text-foreground text-[13px]">{payload.bankName || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Account Number</span>
										<span class="font-mono font-bold text-foreground">{payload.accountNumber || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">IBAN / Swift</span>
										<span class="font-mono text-foreground">{payload.iban || payload.swiftCode || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Opening Balance</span>
										<span class="font-bold text-foreground font-mono">{payload.balance || 0} BHD</span>
									</div>
								{:else if isAccount}
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Account Name</span>
										<span class="font-bold text-foreground text-[13px]">{payload.name || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Account Code</span>
										<span class="font-mono font-bold text-foreground">{payload.code || '—'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Currency</span>
										<span class="font-semibold text-foreground">{payload.currency || 'BHD'}</span>
									</div>
									<div>
										<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Opening Balance</span>
										<span class="font-bold text-foreground font-mono">{payload.balance || 0} BHD</span>
									</div>
								{/if}
							</div>

							<!-- Action Buttons -->
							{#if hasRole('master_accountant') && item.status === 'pending'}
								<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
									<Button
										variant="outline"
										size="sm"
										class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
										disabled={processingId !== null || isBulkProcessing}
										onclick={() => openRejectModalForApprovalItem(item)}
									>
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Request</span>
									</Button>
									<Button
										size="sm"
										class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
										disabled={processingId !== null || isBulkProcessing}
										onclick={() => approvePendingItem(item)}
									>
										{#if processingId === `approval-${item.id}` && processingAction === 'approve'}
											<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
											<span>Approving...</span>
										{:else}
											<Check class="h-3.5 w-3.5 mr-1.5" />
											<span>Approve & Register</span>
										{/if}
									</Button>
								</div>
							{:else if item.reviewedByName}
								<div class="text-[11px] text-muted-foreground pt-1.5 border-t border-border/40 flex justify-end items-center gap-1">
									<CheckCheck class="h-3.5 w-3.5 text-emerald-600" />
									<span>Reviewed by <strong class="text-foreground">{item.reviewedByName}</strong></span>
									{#if item.reviewedAt}
										<span>on {formatDateTime(item.reviewedAt)}</span>
									{/if}
								</div>
							{/if}
						</div>
			{/snippet}

			{#snippet expenseCard(expense: PendingExpenseItem)}
					{@const itemKey = `expense-${expense.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}
					
					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('master_accountant') && (expense.status || '').toLowerCase() === 'pendingapproval'}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-blue-500/10 text-blue-600 border border-blue-500/20">
									<Wallet class="h-3 w-3" />
									Payment Voucher
								</span>

								<span class="text-xs font-mono font-bold text-foreground">{expense.expenseNumber}</span>

								{#if (expense.status || '').toLowerCase() === 'pendingapproval'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Approval
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(expense.status)}`}>
										{expense.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{getUserLabel(expense.createdBy)}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(expense.createdAt || expense.expenseDate)}</span>
								<a
									href={getDetailUrl('expense', expense.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Expense Category</span>
								<span class="font-bold text-foreground text-[13px]">{getCategoryLabel(expense.expenseCategoryId)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Voucher Amount</span>
								<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
									<MoneyDisplay amount={expense.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Payment Channel</span>
								<span class="font-semibold text-foreground">{getPaymentChannelLabel(expense.paymentMethod, expense.sourceAccountId, expense.sourceBankId)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Description / Narration</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={expense.description || expense.notes || '—'}>{expense.description || expense.notes || '—'}</span>
							</div>
						</div>

						{#if hasRole('master_accountant') && (expense.status || '').toLowerCase() === 'pendingapproval'}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForExpenseItem(expense)}
								>
									{#if processingId === `expense-${expense.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Voucher</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveExpense(expense)}
								>
									{#if processingId === `expense-${expense.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Post</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#snippet transactionCard(txn: PendingTransactionItem)}
					{@const itemKey = `txn-${txn.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}
					{@const isContra = (txn.transactionType || '').toLowerCase() === 'contra'}
					{@const destChannel = txn.destinationAccountName || txn.destinationBankName || (txn.destinationAccountId ? getCashAccountLabel(txn.destinationAccountId) : (txn.destinationBankId ? getBankAccountLabel(txn.destinationBankId) : (txn.destinationParty?.name || (isContra ? 'Internal treasury' : ''))))}
					{@const showDest = isContra || Boolean(destChannel)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('master_accountant') && (txn.status || '').toLowerCase() === 'pending'}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-purple-500/10 text-purple-600 border border-purple-500/20">
									<Receipt class="h-3 w-3" />
									{txn.transactionType} Treasury Movement
								</span>

								<span class="text-xs font-mono font-bold text-foreground">TXN #{txn.id}</span>

								{#if (txn.status || '').toLowerCase() === 'pending'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Review
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(txn.status)}`}>
										{txn.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{getUserLabel(txn.createdBy, txn.createdByName)}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(txn.createdAt)}</span>
								<a
									href={getDetailUrl('transaction', txn.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<div class={['grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs', showDest ? 'lg:grid-cols-5' : 'lg:grid-cols-4'].join(' ')}>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Transaction Amount</span>
								<span class="font-bold text-purple-600 dark:text-purple-400 text-sm">
									<MoneyDisplay amount={txn.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Payment Method</span>
								<span class="font-semibold text-foreground capitalize">{txn.paymentMethod || 'Cash'}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Source Channel</span>
								<span class="font-semibold text-foreground">{txn.sourceAccountName || txn.sourceBankName || (txn.sourceAccountId ? getCashAccountLabel(txn.sourceAccountId) : (txn.sourceBankId ? getBankAccountLabel(txn.sourceBankId) : 'Internal treasury'))}</span>
							</div>
							{#if showDest}
								<div>
									<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Destination Channel</span>
									<span class="font-semibold text-foreground">{destChannel || 'Internal treasury'}</span>
								</div>
							{/if}
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Description</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={txn.description || 'Direct treasury movement'}>{txn.description || 'Direct treasury movement'}</span>
							</div>
						</div>

						{#if hasRole('master_accountant') && (txn.status || '').toLowerCase() === 'pending'}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForTransactionItem(txn)}
								>
									{#if processingId === `txn-${txn.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Transaction</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveTransaction(txn)}
								>
									{#if processingId === `txn-${txn.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Post</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#snippet journalCard(journal: PendingJournalItem)}
					{@const itemKey = `journal-${journal.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('master_accountant') && (journal.status || '').toLowerCase() === 'pending'}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
									<BookOpen class="h-3 w-3" />
									Party Transfer Journal
								</span>

								<span class="text-xs font-mono font-bold text-foreground">{journal.journalNumber}</span>

								{#if (journal.status || '').toLowerCase() === 'pending'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Approval
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(journal.status)}`}>
										{journal.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{journal.createdByName || 'System User'}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(journal.createdAt)}</span>
								<a
									href={getDetailUrl('journal', journal.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<!-- Visual Party Transfer Flow -->
						<div class="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div class="md:col-span-4 space-y-0.5">
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Debit Party (Deducted From)</span>
								<div class="flex items-center gap-2">
									<span class="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-red-500/10 text-red-600 border border-red-500/20">
										{journal.debitPartyType}
									</span>
									<span class="font-bold text-foreground text-[13px] truncate">{journal.debitPartyName}</span>
								</div>
							</div>

							<div class="md:col-span-4 flex flex-col items-center justify-center py-1.5 px-2.5 bg-background/80 rounded-lg border border-border/80 text-center shadow-xs">
								<span class="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">Transfer Amount</span>
								<span class="font-bold text-indigo-600 dark:text-indigo-400 text-sm">
									<MoneyDisplay amount={journal.amount} />
								</span>
								<span class="text-[10px] text-muted-foreground break-words whitespace-normal text-center max-w-[240px]" title={journal.note || journal.transferReference || 'Wallet balance transfer'}>
									{journal.note || journal.transferReference || 'Wallet balance transfer'}
								</span>
							</div>

							<div class="md:col-span-4 space-y-0.5 text-left md:text-right">
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Credit Party (Credited To)</span>
								<div class="flex items-center gap-2 justify-start md:justify-end">
									<span class="font-bold text-foreground text-[13px] truncate">{journal.creditPartyName}</span>
									<span class="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
										{journal.creditPartyType}
									</span>
								</div>
							</div>
						</div>

						{#if hasRole('master_accountant') && (journal.status || '').toLowerCase() === 'pending'}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForJournalItem(journal)}
								>
									{#if processingId === `journal-${journal.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Journal</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveJournal(journal)}
								>
									{#if processingId === `journal-${journal.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Post</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#snippet supplierSettlementCard(item: PendingSupplierSettlementItem)}
					{@const itemKey = `supplier_settlement-${item.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}
					{@const st = (item.serviceType || '').toLowerCase()}
					{@const isCredit = st.includes('credit')}
					{@const supLabel = getSupplierLabel(item.supplierId, item)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<!-- Header Bar -->
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('master_accountant') && (item.status || '').toLowerCase() === 'pending'}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								{#if isCredit}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<Coins class="h-3 w-3 text-amber-600" />
										Supplier Credit Settlement
									</span>
								{:else}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
										<Coins class="h-3 w-3 text-emerald-600" />
										Supplier Deposit (Wallet Top-up)
									</span>
								{/if}

								<span class="text-xs font-mono font-bold text-foreground">
									{item.documentNumber || `SP-${item.id}`}
								</span>

								{#if (item.status || '').toLowerCase() === 'pending'}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Review
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(item.status)}`}>
										{item.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">
									{item.requestedByName || getUserLabel(item.requestedByUserId || item.createdBy || 0)}
								</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(item.requestedAt || item.createdAt)}</span>
								<a
									href={getDetailUrl('supplier-settlement', item.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<!-- Settlement Details Grid -->
						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Settlement Amount</span>
								<span class="font-bold text-amber-600 dark:text-amber-400 text-sm">
									<MoneyDisplay amount={item.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Supplier Partner</span>
								<span class="font-bold text-foreground truncate block">{supLabel}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Payment Channel</span>
								<span class="font-semibold text-foreground">
									{getPaymentChannelLabel(item.paymentMethod, item.sourceAccountId || null, item.sourceBankId || null)}
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Reference / Note</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={item.description || (isCredit ? 'Credit debt settlement' : 'Prepaid wallet deposit')}>
									{item.referenceNumber ? `#${item.referenceNumber} • ` : ''}{item.description || (isCredit ? 'Credit debt settlement' : 'Prepaid wallet deposit')}
								</span>
							</div>
						</div>

						<!-- Master Accountant Actions -->
						{#if hasRole('master_accountant') && (item.status || '').toLowerCase() === 'pending'}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForSupplierSettlement(item)}
								>
									{#if processingId === `supplier_settlement-${item.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveSupplierSettlement(item)}
								>
									{#if processingId === `supplier_settlement-${item.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Settle</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#snippet purchaseReturnCard(pr: any)}
					{@const itemKey = `purchase_return-${pr.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('accountant') && (pr.status || '').toLowerCase().includes('pending')}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-orange-500/10 text-orange-600 border border-orange-500/20">
									<ArrowDownLeft class="h-3 w-3" />
									Purchase Return
								</span>

								<span class="text-xs font-mono font-bold text-foreground">{pr.documentNumber || `PR-${pr.id}`}</span>

								{#if (pr.status || '').toLowerCase().includes('pending')}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Review
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(pr.status)}`}>
										{pr.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{getUserLabel(pr.requestedByUserId, pr.creatorName || pr.requestedByName)}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(pr.requestedAt || pr.createdAt)}</span>
								<a
									href={getDetailUrl('purchase-return', pr.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Supplier</span>
								<span class="font-bold text-foreground text-[13px]">{getSupplierLabel(pr.supplierId)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Return Refund Amount</span>
								<span class="font-bold text-orange-600 dark:text-orange-400 text-sm">
									<MoneyDisplay amount={pr.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Destination Channel</span>
								<span class="font-semibold text-foreground">{getPaymentChannelLabel(pr.destinationType || 'cash', pr.destinationAccountId, pr.destinationBankId)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Reason / Reference</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={pr.reason || pr.originalPurchaseReference || 'Supplier return refund'}>{pr.reason || pr.originalPurchaseReference || 'Supplier return refund'}</span>
							</div>
						</div>

						{#if hasRole('accountant') && (pr.status || '').toLowerCase().includes('pending')}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForPurchaseReturnItem(pr)}
								>
									{#if processingId === `purchase_return-${pr.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Return</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApprovePurchaseReturn(pr)}
								>
									{#if processingId === `purchase_return-${pr.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Post</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#snippet salesReturnCard(sr: any)}
					{@const itemKey = `sales_return-${sr.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('accountant') && (sr.status || '').toLowerCase().includes('pending')}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
									<ArrowUpRight class="h-3 w-3" />
									Sales Return
								</span>

								<span class="text-xs font-mono font-bold text-foreground">{sr.documentNumber || `SR-${sr.id}`}</span>

								{#if (sr.status || '').toLowerCase().includes('pending')}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Review
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(sr.status)}`}>
										{sr.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{getUserLabel(sr.requestedByUserId, sr.creatorName || sr.requestedByName)}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(sr.requestedAt || sr.createdAt)}</span>
								<a
									href={getDetailUrl('sales-return', sr.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Recipient Account</span>
								<span class="font-bold text-foreground text-[13px]">{getRecipientLabel(sr.recipientType, sr.recipientId, sr)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Refund Amount</span>
								<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
									<MoneyDisplay amount={sr.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">{(sr.sourceAccountId || sr.sourceBankId) ? 'Refund Source Channel' : 'Refund Credit Destination'}</span>
								<span class="font-semibold text-foreground">{getSalesReturnChannelLabel(sr)}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Reason / Reference</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={sr.reason || sr.originalSaleReference || 'Sales return refund'}>{sr.reason || sr.originalSaleReference || 'Sales return refund'}</span>
							</div>
						</div>

						{#if hasRole('accountant') && (sr.status || '').toLowerCase().includes('pending')}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForSalesReturnItem(sr)}
								>
									{#if processingId === `sales_return-${sr.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Return</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveSalesReturn(sr)}
								>
									{#if processingId === `sales_return-${sr.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
									<span>Approve & Post</span>
							{/if}
						</Button>
					</div>
				{/if}
			</div>
			{/snippet}

			{#snippet headDiscountCard(hd: HeadDiscountResponse)}
					{@const itemKey = `head_discount-${hd.id}`}
					{@const isSelected = selectedKeys.includes(itemKey)}

					<div class={[
						'bg-card border rounded-2xl px-4 py-3 shadow-xs transition-all space-y-2 relative overflow-hidden',
						isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border hover:border-border/90'
					].join(' ')}>
						<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
							<div class="flex items-center gap-2.5 flex-wrap">
								{#if hasRole('master_accountant') && (hd.status || '').toLowerCase().includes('pending')}
									<input
										type="checkbox"
										checked={isSelected}
										onchange={() => toggleSelect(itemKey)}
										class="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary/20 accent-primary cursor-pointer"
									/>
								{/if}

								<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded-md bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
									<BadgePercent class="h-3 w-3" />
									Head Discount
								</span>

								<span class="text-xs font-mono font-bold text-foreground">{hd.documentNumber}</span>

								{#if (hd.status || '').toLowerCase().includes('pending')}
									<span class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-500/10 text-amber-600 border border-amber-500/20">
										<span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
										Pending Review
									</span>
								{:else}
									<span class={`px-2 py-0.5 text-[10px] font-bold uppercase rounded ${getStatusBadgeClass(hd.status)}`}>
										{hd.status}
									</span>
								{/if}
							</div>

							<div class="text-[11px] text-muted-foreground flex items-center gap-2 flex-wrap">
								<span>Submitted by</span>
								<span class="font-bold text-foreground">{getUserLabel(hd.requestedByUserId, hd.requestedByName)}</span>
								<span>·</span>
								<span class="font-mono">{formatDateTime(hd.requestedAt || hd.createdAt)}</span>
								<a
									href={getDetailUrl('head-discount', hd.id)}
									class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-muted/60 hover:bg-primary/10 text-foreground hover:text-primary border border-border/60 transition-colors"
								>
									<span>View Details</span>
									<ChevronRight class="h-3 w-3" />
								</a>
							</div>
						</div>

						<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 bg-muted/20 px-3 py-2 rounded-xl border border-border/50 text-xs">
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Recipient Account</span>
								<span class="font-bold text-foreground text-[13px]">{getRecipientLabel(hd.recipientType, hd.recipientId, { recipientName: hd.recipientName })}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Discount Amount</span>
								<span class="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
									+<MoneyDisplay amount={hd.amount} />
								</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Credit Destination</span>
								<span class="font-semibold text-foreground">{(hd.recipientType || '').toLowerCase() === 'agent' ? 'Agent Wallet (No Bank/Cash)' : "Customer Head Wallet (No Bank/Cash)"}</span>
							</div>
							<div>
								<span class="text-muted-foreground block text-[10px] uppercase tracking-wider font-bold">Narrative / Reference</span>
								<span class="text-foreground break-words whitespace-normal block font-medium" title={hd.description || hd.reference || 'Head discount'}>{hd.description || hd.reference || 'Head discount'}</span>
							</div>
						</div>

						{#if hasRole('master_accountant') && (hd.status || '').toLowerCase().includes('pending')}
							<div class="flex items-center justify-end gap-2 pt-1.5 border-t border-border/40">
								<Button
									variant="outline"
									size="sm"
									class="h-8 px-3 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => openRejectModalForHeadDiscountItem(hd)}
								>
									{#if processingId === `head_discount-${hd.id}` && processingAction === 'reject'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Rejecting...</span>
									{:else}
										<X class="h-3.5 w-3.5 mr-1" />
										<span>Reject Discount</span>
									{/if}
								</Button>
								<Button
									size="sm"
									class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
									disabled={processingId !== null || isBulkProcessing}
									onclick={() => handleApproveHeadDiscount(hd)}
								>
									{#if processingId === `head_discount-${hd.id}` && processingAction === 'approve'}
										<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
										<span>Approving...</span>
									{:else}
										<Check class="h-3.5 w-3.5 mr-1.5" />
										<span>Approve & Credit Wallet</span>
									{/if}
								</Button>
							</div>
						{/if}
					</div>
			{/snippet}

			{#if activeTab === 'all'}
				{#each unifiedAllFeed.slice(0, displayLimit) as entry (entry.key)}
					{#if entry.kind === 'deal_cancellation'}
						{@render dealCancellationCard(entry.item)}
					{:else if entry.kind === 'sp_cancellation'}
						{@render spCancellationCard(entry.item)}
					{:else if entry.kind === 'salary_payout'}
						{@render salaryPayoutCard(entry.item)}
					{:else if entry.kind === 'approval'}
						{@render approvalCard(entry.item)}
					{:else if entry.kind === 'expense'}
						{@render expenseCard(entry.item)}
					{:else if entry.kind === 'transaction'}
						{@render transactionCard(entry.item)}
					{:else if entry.kind === 'journal'}
						{@render journalCard(entry.item)}
					{:else if entry.kind === 'supplier_settlement'}
						{@render supplierSettlementCard(entry.item)}
					{:else if entry.kind === 'purchase_return'}
						{@render purchaseReturnCard(entry.item)}
					{:else if entry.kind === 'sales_return'}
						{@render salesReturnCard(entry.item)}
					{:else if entry.kind === 'head_discount'}
						{@render headDiscountCard(entry.item)}
					{/if}
				{/each}
			{:else if activeTab === 'deal_cancellations' && filteredDealCancellations.length > 0}
				<div class="space-y-2">
					<div class="flex items-center justify-between px-1">
						<div class="flex items-center gap-2">
							<ShieldAlert class="h-4 w-4 text-rose-600" />
							<h2 class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
								Deal Cancellations Queue ({filteredDealCancellations.length})
							</h2>
						</div>
					</div>
					{#each filteredDealCancellations.slice(0, displayLimit) as dc (`${dc.sourcePortal || ((dc.serviceType || '').toLowerCase() === 'visa' ? 'operations' : 'accounts')}-${dc.id}`)}
						{@render dealCancellationCard(dc)}
					{/each}
				</div>
			{:else if activeTab === 'sp_cancellations' && filteredSpCancellations.length > 0}
				<div class="space-y-2">
					<div class="flex items-center justify-between px-1">
						<div class="flex items-center gap-2">
							<RotateCcw class="h-4 w-4 text-rose-600" />
							<h2 class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
								Supplier Payment Cancellations Queue ({filteredSpCancellations.length})
							</h2>
						</div>
					</div>
					{#each filteredSpCancellations.slice(0, displayLimit) as spc (spc.id)}
						{@render spCancellationCard(spc)}
					{/each}
				</div>
			{:else if activeTab === 'salary_payouts' && filteredSalaryPayouts.length > 0}
				<div class="space-y-2">
					<div class="flex items-center justify-between px-1">
						<div class="flex items-center gap-2">
							<Users class="h-4 w-4 text-violet-600" />
							<h2 class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
								Salary Payouts Queue ({filteredSalaryPayouts.length})
							</h2>
						</div>
						<a
							href="/payroll/payout-requests"
							class="text-[11px] font-semibold text-primary hover:underline"
						>
							Open Full Payroll Queue &rarr;
						</a>
					</div>
					{#each filteredSalaryPayouts.slice(0, displayLimit) as payout (payout.id)}
						{@render salaryPayoutCard(payout)}
					{/each}
				</div>
			{:else if visibleApprovalTabs}
				{#each tabFilteredApprovals.slice(0, displayLimit) as item (item.id)}
					{@render approvalCard(item)}
				{/each}
			{:else if activeTab === 'expenses'}
				{#each filteredExpenses.slice(0, displayLimit) as expense (expense.id)}
					{@render expenseCard(expense)}
				{/each}
			{:else if activeTab === 'transactions'}
				{#each filteredTransactions.slice(0, displayLimit) as txn (txn.id)}
					{@render transactionCard(txn)}
				{/each}
			{:else if activeTab === 'journals'}
				{#each filteredJournals.slice(0, displayLimit) as journal (journal.id)}
					{@render journalCard(journal)}
				{/each}
			{:else if activeTab === 'supplier_settlements'}
				{#each filteredSupplierSettlements.slice(0, displayLimit) as item (item.id)}
					{@render supplierSettlementCard(item)}
				{/each}
			{:else if activeTab === 'purchase_returns'}
				{#each filteredPurchaseReturns.slice(0, displayLimit) as pr (pr.id)}
					{@render purchaseReturnCard(pr)}
				{/each}
			{:else if activeTab === 'sales_returns'}
				{#each filteredSalesReturns.slice(0, displayLimit) as sr (sr.id)}
					{@render salesReturnCard(sr)}
				{/each}
			{:else if activeTab === 'head_discounts'}
				{#each filteredHeadDiscounts.slice(0, displayLimit) as hd (hd.id)}
					{@render headDiscountCard(hd)}
				{/each}
			{/if}

			{#if hasMoreItemsToDisplay}
				<div class="flex justify-center pt-2">
					<Button
						variant="outline"
						size="sm"
						onclick={() => (displayLimit += 30)}
						class="h-9 px-5 rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
					>
						Show More (+30)
					</Button>
				</div>
			{/if}
		</div>
	{/if}

	<!-- Sticky / Floating Bulk Action Dock (When items are selected) -->
	{#if selectedKeys.length > 0 && hasRole('accountant')}
		<div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-card/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl px-5 py-3 flex items-center gap-4 animate-in fade-in-50 zoom-in-95">
			<div class="flex items-center gap-2">
				<span class="w-6 h-6 rounded-full bg-primary text-primary-foreground font-mono text-xs font-bold flex items-center justify-center">
					{selectedKeys.length}
				</span>
				<span class="text-xs font-bold text-foreground">Items Selected</span>
			</div>

			<div class="h-4 w-px bg-border"></div>

			<div class="flex items-center gap-2">
				<Button
					variant="outline"
					size="sm"
					class="h-8 rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
					disabled={isBulkProcessing}
					onclick={openBulkRejectModal}
				>
					<X class="h-3.5 w-3.5 mr-1" />
					Reject Selected
				</Button>

				<Button
					size="sm"
					class="h-8 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
					disabled={isBulkProcessing}
					onclick={executeBulkApprove}
				>
					{#if isBulkProcessing && processingAction === 'approve'}
						<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
						Approving...
					{:else}
						<Check class="h-3.5 w-3.5 mr-1.5" />
						Approve Selected ({selectedKeys.length})
					{/if}
				</Button>

				<button
					type="button"
					onclick={() => (selectedKeys = [])}
					class="text-xs text-muted-foreground hover:text-foreground font-semibold px-2 py-1 cursor-pointer transition-colors"
				>
					Deselect
				</button>
			</div>
		</div>
	{/if}

	<!-- Interactive Modern Rejection Modal -->
	{#if rejectionModalOpen}
		<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-50">
			<div class="w-full max-w-lg bg-card border border-border shadow-2xl rounded-3xl p-6 space-y-5 animate-in zoom-in-95">
				<div class="flex items-center justify-between pb-3 border-b border-border/80">
					<div class="flex items-center gap-3">
						<div class="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center border border-rose-500/20">
							<XCircle class="h-5 w-5" />
						</div>
						<div>
							<h3 class="text-base font-bold text-foreground">Reject Approval Request</h3>
							<p class="text-xs text-muted-foreground">This will decline the submission and notify the submitter.</p>
						</div>
					</div>

					<button
						type="button"
						onclick={() => (rejectionModalOpen = false)}
						class="w-8 h-8 rounded-xl bg-muted/60 text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
					>
						<X class="h-4 w-4" />
					</button>
				</div>

				<!-- Quick Chips -->
				<div class="space-y-1.5">
					<span class="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Quick Preset Reasons</span>
					<div class="flex flex-wrap gap-1.5">
						{#each quickRejectionReasons as chip}
							<button
								type="button"
								onclick={() => (rejectionReason = chip)}
								class={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-all cursor-pointer ${rejectionReason === chip ? 'bg-rose-500/10 text-rose-600 border-rose-500/30 font-bold' : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted'}`}
							>
								{chip}
							</button>
						{/each}
					</div>
				</div>

				<div class="space-y-1.5">
					<label for="rejection-reason" class="text-xs font-bold text-foreground block">
						Detailed Reason / Audit Remarks <span class="text-destructive">*</span>
					</label>
					<textarea
						id="rejection-reason"
						bind:value={rejectionReason}
						rows="3"
						class="w-full text-xs p-3 rounded-2xl border border-border bg-background focus:outline-none focus:ring-2 focus:ring-rose-500/20 text-foreground resize-none shadow-xs"
						placeholder="Explain why this request is being rejected..."
					></textarea>
				</div>

				<div class="flex items-center justify-end gap-2.5 pt-2 border-t border-border/80">
					<Button
						variant="outline"
						size="sm"
						class="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
						disabled={isRejectingModal}
						onclick={() => (rejectionModalOpen = false)}
					>
						Cancel
					</Button>
					<Button
						variant="destructive"
						size="sm"
						class="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer shadow-xs"
						disabled={isRejectingModal || !rejectionReason.trim()}
						onclick={confirmRejectionModal}
					>
						{#if isRejectingModal}
							<RefreshCw class="h-3.5 w-3.5 mr-1.5 animate-spin" />
							Rejecting...
						{:else}
							<XCircle class="h-3.5 w-3.5 mr-1.5" />
							Confirm Rejection
						{/if}
					</Button>
				</div>
			</div>
		</div>
	{/if}

	<AssignSalaryAccountModal
		payment={assignSalaryTarget}
		onClose={() => (assignSalaryTarget = null)}
		onAssigned={(updated) => {
			addToast(`Assigned account to ${updated.employeeName}'s payout. Ready for final Master Accountant approval.`, 'success');
			loadAllPending();
		}}
	/>

	<DealCancelReviewModal
		open={dealCancelReviewTarget !== null}
		mode={dealCancelReviewMode}
		request={dealCancelReviewTarget}
		onCompleted={async () => {
			dealCancelReviewTarget = null;
			await loadAllPending();
			scheduleNavBadgesRefresh(300);
		}}
		onClose={() => (dealCancelReviewTarget = null)}
	/>

	<SupplierPaymentCancelReviewModal
		open={spCancelReviewTarget !== null}
		mode={spCancelReviewMode}
		request={spCancelReviewTarget}
		onCompleted={async () => {
			spCancelReviewTarget = null;
			await loadAllPending();
			scheduleNavBadgesRefresh(300);
		}}
		onClose={() => (spCancelReviewTarget = null)}
	/>
</div>

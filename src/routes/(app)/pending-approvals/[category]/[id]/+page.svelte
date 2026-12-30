<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { hasRole } from '$lib/stores/auth';
	import { apiFetch } from '$lib/api/api-client';
	import { addToast } from '$lib/stores/toast';
	import { formatDateTime, formatDateOnly } from '$lib/formatters/date';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import { Button } from '$lib/components/ui/button';
	import {
		getExpenseById,
		approveExpense,
		rejectExpense,
		getExpenseHeaders
	} from '$features/expenses/api';
	import { getTransactionById } from '$features/financial-transactions/api';
	import { getAccounts } from '$features/cash-accounts/api';
	import { getBanks } from '$features/bank-accounts/api';
	import {
		getSuppliers,
		getSupplierPaymentById,
		approveSupplierPayment,
		rejectSupplierPayment,
		getPurchaseReturnById,
		approvePurchaseReturn,
		rejectPurchaseReturn,
		getSalesReturnById,
		approveSalesReturn,
		rejectSalesReturn
	} from '$features/suppliers/api';
	import {
		getHeadDiscountById,
		approveHeadDiscount,
		rejectHeadDiscount
	} from '$features/head-discounts/api';
	import { fetchAccountsStaff } from '$features/staffs/api/staffs-api';
	import {
		ArrowLeft,
		Check,
		X,
		RefreshCw,
		Layers,
		Wallet,
		Receipt,
		BookOpen,
		Coins,
		ArrowDownLeft,
		ArrowUpRight,
		Clock,
		CheckCircle2,
		XCircle,
		ExternalLink,
		Scale,
		FileText,
		BadgePercent
	} from 'lucide-svelte';

	type ApprovalCategory =
		| 'approval'
		| 'expense'
		| 'transaction'
		| 'journal'
		| 'supplier-settlement'
		| 'purchase-return'
		| 'sales-return'
		| 'head-discount';

	const VALID_CATEGORIES = new Set<ApprovalCategory>([
		'approval',
		'expense',
		'transaction',
		'journal',
		'supplier-settlement',
		'purchase-return',
		'sales-return',
		'head-discount'
	]);

	const rawCategory = $derived(($page.params.category || '').toLowerCase() as ApprovalCategory);
	const itemId = $derived(Number($page.params.id));

	const backUrl = $derived.by(() => {
		const params = new URLSearchParams();
		const tab = $page.url.searchParams.get('tab');
		const status = $page.url.searchParams.get('status');
		if (tab && tab !== 'all') params.set('tab', tab);
		if (status) params.set('status', status);
		const qs = params.toString();
		return `/pending-approvals${qs ? `?${qs}` : ''}`;
	});

	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let processingAction = $state<'approve' | 'reject' | null>(null);

	let record = $state<any>(null);
	let staffUsers = $state<any[]>([]);
	let categoriesList = $state<any[]>([]);
	let cashAccountsList = $state<any[]>([]);
	let bankAccountsList = $state<any[]>([]);
	let suppliersList = $state<any[]>([]);
	let agentsList = $state<any[]>([]);
	let headsList = $state<any[]>([]);

	const HIDDEN_PAYLOAD_KEYS = new Set([
		'id',
		'rowversion',
		'correlationid',
		'submittedbyuserid',
		'createdby',
		'updatedby',
		'createdat',
		'updatedat',
		'passwordhash',
		'externalid'
	]);

	// Rejection modal state
	let rejectionModalOpen = $state(false);
	let rejectionReason = $state('Rejected by Master Accountant');
	const quickRejectionReasons = [
		'Incorrect Amount',
		'Missing Supporting Documents',
		'Invalid Payment Channel',
		'Duplicate Submission',
		'Incorrect Beneficiary Details'
	];

	function parsePayloadJson(jsonStr?: string | null): Record<string, any> {
		if (!jsonStr) return {};
		try {
			const parsed = JSON.parse(jsonStr);
			return parsed && typeof parsed === 'object' ? parsed : {};
		} catch {
			return {};
		}
	}

	function formatPayloadKey(key: string): string {
		return key
			.replace(/([a-z])([A-Z])/g, '$1 $2')
			.replace(/_/g, ' ')
			.replace(/\b\w/g, (c) => c.toUpperCase());
	}

	function formatPayloadValue(val: unknown): string {
		if (val === null || val === undefined || val === '') return '—';
		if (typeof val === 'boolean') return val ? 'Yes' : 'No';
		if (typeof val === 'object') return JSON.stringify(val);
		return String(val);
	}

	function getUserLabel(userId?: number | null, directName?: string | null): string {
		if (directName && directName.trim() && !directName.startsWith('User #') && !directName.startsWith('Staff #')) {
			return directName;
		}
		if (!userId) return 'System / Unknown';
		const u = staffUsers.find((user) => Number(user.id) === Number(userId));
		if (u && (u.name || u.displayName)) return u.name || u.displayName;
		return `Staff #${userId}`;
	}

	function getCategoryLabel(categoryId?: number | null): string {
		if (!categoryId) return '—';
		const cat = categoriesList.find((c) => Number(c.id) === Number(categoryId));
		return cat ? `${cat.name} (${cat.category})` : `Category #${categoryId}`;
	}

	function getCashAccountLabel(accId?: number | null): string {
		if (!accId) return '';
		const acc = cashAccountsList.find((a) => Number(a.id) === Number(accId));
		return acc ? acc.name : `Cash Account #${accId}`;
	}

	function getBankAccountLabel(bankId?: number | null): string {
		if (!bankId) return '';
		const b = bankAccountsList.find((x) => Number(x.id) === Number(bankId));
		return b ? `${b.bankName}${b.accountNumber ? ` (${b.accountNumber})` : ''}` : `Bank Account #${bankId}`;
	}

	function getChannelLabel(method?: string | null, accountId?: number | null, bankId?: number | null, accountName?: string | null, bankName?: string | null): string {
		if (bankName) return `Bank — ${bankName}`;
		if (accountName) return `Cash — ${accountName}`;
		const m = (method || '').toLowerCase();
		if (bankId) return `Bank — ${getBankAccountLabel(bankId)}`;
		if (accountId) return `Cash — ${getCashAccountLabel(accountId)}`;
		if (m === 'cash') return 'Cash Account';
		if (m === 'bank' || m === 'bank_transfer' || m === 'banktransfer') return 'Bank Account';
		return method || '—';
	}

	function getSupplierLabel(id?: number | null, fallbackName?: string | null, isWalkIn?: boolean): string {
		if (isWalkIn || (!id && fallbackName)) {
			return `${fallbackName || 'Walk-in Supplier'} (Walk-in)`;
		}
		if (!id) return fallbackName || '—';
		const s = suppliersList.find((sup) => Number(sup.id) === Number(id));
		if (s) return `${s.name} (${s.code})`;
		return fallbackName || `Supplier #${id}`;
	}

	function getRecipientLabel(type?: string | null, id?: number | null, directName?: string | null): string {
		if (directName) return directName;
		if (!id) return '—';
		const rType = (type || '').toLowerCase().trim();
		if (rType === 'agent') {
			const ag = agentsList.find((a) => Number(a.id) === Number(id));
			if (ag) return ag.agencyName || ag.name || `${ag.firstName || ''} ${ag.lastName || ''}`.trim() || `Agent #${id}`;
			return `Agent #${id}`;
		}
		if (rType === 'head') {
			const hd = headsList.find((h) => Number(h.id) === Number(id));
			if (hd) return hd.fullName || hd.headName || hd.name || `${hd.firstName || ''} ${hd.lastName || ''}`.trim() || `Head #${id}`;
			return `Head #${id}`;
		}
		return `${type || 'Recipient'} #${id}`;
	}

	const statusNormalized = $derived((record?.status || '').toLowerCase());
	const isPendingStatus = $derived(
		statusNormalized === 'pending' ||
			statusNormalized === 'pendingapproval' ||
			statusNormalized.includes('pending')
	);
	const isRejectedStatus = $derived(statusNormalized.includes('reject'));

	const headerMeta = $derived.by(() => {
		switch (rawCategory) {
			case 'approval':
				return {
					label: `${(record?.entityType || 'Entity').replace(/_/g, ' ')} Registration`,
					docNo: record ? `PA-${record.id}` : `PA-${itemId}`,
					badgeClass: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
					icon: Layers
				};
			case 'expense':
				return {
					label: 'Payment Voucher',
					docNo: record?.expenseNumber || `EXP-${itemId}`,
					badgeClass: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
					icon: Wallet
				};
			case 'transaction':
				return {
					label: `${record?.transactionType || 'Treasury'} Movement`,
					docNo: record?.documentNumber || `TXN-${itemId}`,
					badgeClass: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
					icon: Receipt
				};
			case 'journal':
				return {
					label: 'Party Transfer Journal',
					docNo: record?.journalNumber || `JRN-${itemId}`,
					badgeClass: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
					icon: BookOpen
				};
			case 'supplier-settlement': {
				const st = (record?.serviceType || '').toLowerCase();
				const isCredit = st.includes('credit');
				return {
					label: isCredit ? 'Supplier Credit Settlement' : 'Supplier Deposit (Wallet)',
					docNo: record?.documentNumber || `SP-${itemId}`,
					badgeClass: isCredit
						? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
						: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
					icon: Coins
				};
			}
			case 'purchase-return':
				return {
					label: 'Purchase Return',
					docNo: record?.documentNumber || `PR-${itemId}`,
					badgeClass: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
					icon: ArrowDownLeft
				};
			case 'sales-return':
				return {
					label: 'Sales Return',
					docNo: record?.documentNumber || `SR-${itemId}`,
					badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
					icon: ArrowUpRight
				};
			case 'head-discount':
				return {
					label: 'Head Discount',
					docNo: record?.documentNumber || `DISC-${itemId}`,
					badgeClass: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
					icon: BadgePercent
				};
			default:
				return {
					label: 'Approval Record',
					docNo: `#${itemId}`,
					badgeClass: 'bg-muted text-foreground border-border',
					icon: FileText
				};
		}
	});

	async function loadDetail() {
		if (!VALID_CATEGORIES.has(rawCategory) || !itemId || Number.isNaN(itemId)) {
			errorMsg = 'Invalid approval category or record ID.';
			loading = false;
			return;
		}

		loading = true;
		errorMsg = null;

		try {
			const [staffRes, headersRes, cashRes, banksRes, supRes, agentsRes, headsRes] = await Promise.all([
				fetchAccountsStaff().catch(() => []),
				getExpenseHeaders().catch(() => []),
				getAccounts().catch(() => []),
				getBanks().catch(() => []),
				getSuppliers().catch(() => []),
				(rawCategory === 'sales-return' || rawCategory === 'head-discount') ? apiFetch<any>('api/agent').catch(() => null) : Promise.resolve(null),
				(rawCategory === 'sales-return' || rawCategory === 'head-discount') ? apiFetch<any>('api/sales-entries/heads?pageSize=5000').catch(() => null) : Promise.resolve(null)
			]);

			staffUsers = staffRes || [];
			categoriesList = headersRes || [];
			cashAccountsList = cashRes || [];
			bankAccountsList = banksRes || [];
			suppliersList = Array.isArray(supRes) ? supRes : (supRes as any)?.items || [];
			if (agentsRes) agentsList = Array.isArray(agentsRes) ? agentsRes : agentsRes.items || [];
			if (headsRes?.items) headsList = headsRes.items;

			if (rawCategory === 'approval') {
				record = await apiFetch(`api/pending-approvals/${itemId}`);
			} else if (rawCategory === 'expense') {
				record = await getExpenseById(itemId);
			} else if (rawCategory === 'transaction') {
				record = await getTransactionById(itemId);
			} else if (rawCategory === 'journal') {
				record = await apiFetch(`api/JournalEntries/${itemId}`);
			} else if (rawCategory === 'supplier-settlement') {
				record = await getSupplierPaymentById(itemId);
			} else if (rawCategory === 'purchase-return') {
				record = await getPurchaseReturnById(itemId);
			} else if (rawCategory === 'sales-return') {
				record = await getSalesReturnById(itemId);
				if (record && !record.recipientName && (record.recipientType || '').toLowerCase() === 'head' && record.recipientId) {
					const existsInList = headsList.some((h) => Number(h.id) === Number(record.recipientId));
					if (!existsInList) {
						const hd = await apiFetch<any>(`api/sales-entries/heads/${record.recipientId}`).catch(() => null);
						if (hd) headsList = [...headsList, hd];
					}
				}
			} else if (rawCategory === 'head-discount') {
				record = await getHeadDiscountById(itemId);
				if (record && !record.recipientName && (record.recipientType || '').toLowerCase() === 'head' && record.recipientId) {
					const existsInList = headsList.some((h) => Number(h.id) === Number(record.recipientId));
					if (!existsInList) {
						const hd = await apiFetch<any>(`api/sales-entries/heads/${record.recipientId}`).catch(() => null);
						if (hd) headsList = [...headsList, hd];
					}
				}
			}
		} catch (err: any) {
			errorMsg = err?.message || 'Unable to load approval record details.';
		} finally {
			loading = false;
		}
	}

	async function handleApprove() {
		if (!record || processingAction) return;
		processingAction = 'approve';
		try {
			if (rawCategory === 'approval') {
				await apiFetch(`api/pending-approvals/${itemId}/approve`, { method: 'POST' });
			} else if (rawCategory === 'expense') {
				await approveExpense(itemId, undefined, record.rowVersion);
			} else if (rawCategory === 'transaction') {
				await apiFetch(`api/Transaction/${itemId}/approve`, { method: 'POST' });
			} else if (rawCategory === 'journal') {
				await apiFetch(`api/JournalEntries/${itemId}/approve`, {
					method: 'POST',
					headers: {
						'Idempotency-Key': `approve-journal-${itemId}-${Date.now()}`,
						'Row-Version': record.rowVersion || ''
					}
				});
			} else if (rawCategory === 'supplier-settlement') {
				await approveSupplierPayment(itemId, record.rowVersion);
			} else if (rawCategory === 'purchase-return') {
				await approvePurchaseReturn(itemId, record.rowVersion);
			} else if (rawCategory === 'sales-return') {
				await approveSalesReturn(itemId, record.rowVersion);
			} else if (rawCategory === 'head-discount') {
				await approveHeadDiscount(itemId, record.rowVersion);
			}
			addToast(`${headerMeta.docNo} approved successfully.`, 'success');
			await loadDetail();
		} catch (err: any) {
			addToast(err?.message || 'Approval failed.', 'error');
		} finally {
			processingAction = null;
		}
	}

	async function handleConfirmReject() {
		if (!record || processingAction) return;
		processingAction = 'reject';
		const reason = rejectionReason.trim() || 'Rejected by Master Accountant';
		try {
			if (rawCategory === 'approval') {
				await apiFetch(`api/pending-approvals/${itemId}/reject`, { method: 'POST' });
			} else if (rawCategory === 'expense') {
				await rejectExpense(itemId, { reason });
			} else if (rawCategory === 'transaction') {
				await apiFetch(`api/Transaction/${itemId}/reject`, {
					method: 'POST',
					body: JSON.stringify({ reason })
				});
			} else if (rawCategory === 'journal') {
				await apiFetch(`api/JournalEntries/${itemId}/reject`, { method: 'POST' });
			} else if (rawCategory === 'supplier-settlement') {
				await rejectSupplierPayment(itemId, reason);
			} else if (rawCategory === 'purchase-return') {
				await rejectPurchaseReturn(itemId, reason);
			} else if (rawCategory === 'sales-return') {
				await rejectSalesReturn(itemId, reason);
			} else if (rawCategory === 'head-discount') {
				await rejectHeadDiscount(itemId, reason);
			}
			addToast(`${headerMeta.docNo} rejected.`, 'success');
			rejectionModalOpen = false;
			await loadDetail();
		} catch (err: any) {
			addToast(err?.message || 'Rejection failed.', 'error');
		} finally {
			processingAction = null;
		}
	}

	onMount(() => {
		loadDetail();
	});

	const parsedPayload = $derived(rawCategory === 'approval' ? parsePayloadJson(record?.payloadJson) : {});
	const payloadEntries = $derived(
		Object.entries(parsedPayload).filter(
			([k, v]) => !HIDDEN_PAYLOAD_KEYS.has(k.toLowerCase()) && v !== null && v !== undefined && v !== ''
		)
	);

	function formatSettlementTypeLabel(serviceType?: string | null): string {
		const st = (serviceType || '').toLowerCase();
		if (st.includes('credit')) return 'Credit Settlement';
		if (st.includes('wallet') || st.includes('deposit')) return 'Wallet Top-Up Deposit';
		return serviceType ? formatPayloadKey(serviceType) : 'Supplier Settlement';
	}

	function formatTransactionTypeLabel(txType?: string | null): string {
		const tt = (txType || '').toLowerCase();
		if (tt === 'contra') return 'Contra Transfer';
		if (tt === 'outgoing') return 'Outgoing Payment';
		if (tt === 'incoming') return 'Incoming Receipt';
		return txType ? formatPayloadKey(txType) : 'Treasury Movement';
	}

	function formatPartyTypeLabel(partyType?: string | null): string {
		const pt = (partyType || '').toLowerCase();
		if (pt === 'agent') return 'Agent Account';
		if (pt === 'supplier') return 'Supplier Account';
		if (pt === 'head') return 'Head Account';
		return partyType ? formatPayloadKey(partyType) : 'Account';
	}

	const submittedByDisplay = $derived.by(() => {
		if (!record) return '—';
		if (rawCategory === 'approval') return record.submittedByName || getUserLabel(record.submittedByUserId);
		if (rawCategory === 'expense') return getUserLabel(record.createdBy);
		if (rawCategory === 'transaction') return getUserLabel(record.createdBy, record.createdByName);
		if (rawCategory === 'journal') return record.createdByName || getUserLabel(record.createdBy);
		return record.requestedByName || getUserLabel(record.requestedByUserId);
	});

	const submittedAtDisplay = $derived.by(() => {
		if (!record) return null;
		return record.submittedAt || record.requestedAt || record.createdAt || null;
	});

	const reviewedByDisplay = $derived.by(() => {
		if (!record) return null;
		if (rawCategory === 'approval') return record.reviewedByName;
		if (rawCategory === 'expense') {
			if (record.approvedBy) return getUserLabel(record.approvedBy);
			if (record.rejectedBy) return getUserLabel(record.rejectedBy);
			return null;
		}
		if (rawCategory === 'transaction') {
			if (record.approvedByName || record.approvedBy) return getUserLabel(record.approvedBy, record.approvedByName);
			if (record.rejectedByName || record.rejectedBy) return getUserLabel(record.rejectedBy, record.rejectedByName);
			return null;
		}
		if (rawCategory === 'journal') {
			return record.approvedByName || (record.approvedBy ? getUserLabel(record.approvedBy) : null);
		}
		if (record.approvedByUserId) return getUserLabel(record.approvedByUserId);
		if (record.rejectedByUserId) return getUserLabel(record.rejectedByUserId);
		return null;
	});

	const reviewedAtDisplay = $derived.by(() => {
		if (!record) return null;
		return record.reviewedAt || record.approvedAt || record.rejectedAt || null;
	});

	const rejectionReasonText = $derived(record?.rejectionReason || record?.returnReason || null);
</script>

<div class="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 pb-16">
	<!-- Top Navigation Bar -->
	<div class="flex flex-wrap items-center justify-between gap-3">
		<Button
			variant="outline"
			size="sm"
			onclick={() => goto(backUrl)}
			class="h-9 px-3.5 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
		>
			<ArrowLeft class="h-3.5 w-3.5" />
			<span>Back to Pending Approvals</span>
		</Button>

		{#if record}
			<div class="flex items-center gap-2 flex-wrap">
				{#if rawCategory === 'expense'}
					<Button
						variant="outline"
						size="sm"
						onclick={() => goto(`/payments/${record.id}`)}
						class="h-9 px-3 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
					>
						<ExternalLink class="h-3.5 w-3.5" />
						<span>Open Payment Voucher</span>
					</Button>
				{:else if rawCategory === 'transaction'}
					<Button
						variant="outline"
						size="sm"
						onclick={() => goto(`/transactions/${record.id}`)}
						class="h-9 px-3 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
					>
						<ExternalLink class="h-3.5 w-3.5" />
						<span>Open Treasury Transaction</span>
					</Button>
				{:else if rawCategory === 'journal'}
					<Button
						variant="outline"
						size="sm"
						onclick={() => goto(`/accounting/journals/${record.id}`)}
						class="h-9 px-3 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
					>
						<ExternalLink class="h-3.5 w-3.5" />
						<span>Open Journal Entry</span>
					</Button>
				{:else if (rawCategory === 'supplier-settlement' || rawCategory === 'purchase-return') && record.supplierId}
					<Button
						variant="outline"
						size="sm"
						onclick={() => goto(`/suppliers/${record.supplierId}`)}
						class="h-9 px-3 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
					>
						<ExternalLink class="h-3.5 w-3.5" />
						<span>View Supplier Profile</span>
					</Button>
				{/if}

				<Button
					variant="outline"
					size="sm"
					onclick={loadDetail}
					disabled={loading}
					class="h-9 px-3 rounded-xl cursor-pointer text-xs font-semibold gap-1.5"
				>
					<RefreshCw class="h-3.5 w-3.5 {loading ? 'animate-spin' : ''}" />
					<span>Refresh</span>
				</Button>
			</div>
		{/if}
	</div>

	{#if loading}
		<div class="flex flex-col items-center justify-center p-20 bg-card border border-border rounded-3xl space-y-3">
			<Spinner size="lg" />
			<p class="text-xs font-medium text-muted-foreground">Loading approval details...</p>
		</div>
	{:else if errorMsg}
		<ErrorState title="Could not load approval details" message={errorMsg} retryAction={loadDetail} />
	{:else if record}
		<!-- Header Banner Card -->
		<div class="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-5">
			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
				<div class="space-y-2">
					<div class="flex items-center gap-2.5 flex-wrap">
						<span class={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg border ${headerMeta.badgeClass}`}>
							<headerMeta.icon class="h-3.5 w-3.5" />
							{headerMeta.label}
						</span>

						{#if isPendingStatus}
							<span class="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg bg-amber-500/10 text-amber-600 border border-amber-500/20">
								<Clock class="h-3.5 w-3.5" />
								Pending Review
							</span>
						{:else if isRejectedStatus}
							<span class="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg bg-rose-500/10 text-rose-600 border border-rose-500/20">
								<XCircle class="h-3.5 w-3.5" />
								{record.status}
							</span>
						{:else}
							<span class="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold uppercase rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
								<CheckCircle2 class="h-3.5 w-3.5" />
								{record.status}
							</span>
						{/if}
					</div>

					<h1 class="text-2xl font-bold font-mono tracking-tight text-foreground">{headerMeta.docNo}</h1>
					<p class="text-xs text-muted-foreground">
						Submitted by <strong class="text-foreground">{submittedByDisplay}</strong>
						{#if submittedAtDisplay}
							on <span class="font-mono">{formatDateTime(submittedAtDisplay)}</span>
						{/if}
					</p>
				</div>

				{#if record.amount !== undefined && record.amount !== null}
					<div class="bg-muted/30 border border-border/70 rounded-2xl px-5 py-3.5 text-left sm:text-right shrink-0 sm:min-w-[180px]">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Amount ({record.currency || 'BHD'})</span>
						<span class="text-2xl font-bold text-foreground">
							<MoneyDisplay amount={record.amount} />
						</span>
					</div>
				{/if}
			</div>

			{#if rejectionReasonText}
				<div class="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-4 text-xs text-rose-700 dark:text-rose-300 space-y-1">
					<span class="font-bold uppercase tracking-wider text-[10px] block">Rejection Reason</span>
					<p class="font-medium">{rejectionReasonText}</p>
				</div>
			{/if}

			{#if hasRole('master_accountant') && isPendingStatus}
				<div class="flex items-center justify-end gap-3 pt-4 border-t border-border/60">
					<Button
						variant="outline"
						size="sm"
						class="h-9 px-4 rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
						disabled={processingAction !== null}
						onclick={() => {
							rejectionReason = 'Rejected by Master Accountant';
							rejectionModalOpen = true;
						}}
					>
						<X class="h-3.5 w-3.5 mr-1.5" />
						<span>Reject Request</span>
					</Button>
					<Button
						size="sm"
						class="h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
						disabled={processingAction !== null}
						onclick={handleApprove}
					>
						{#if processingAction === 'approve'}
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

		<!-- Category-Specific Details -->
		<div class="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-5">
			<h2 class="text-xs font-bold uppercase tracking-wider text-muted-foreground">Details</h2>

			{#if rawCategory === 'approval'}
				{#if payloadEntries.length > 0}
					<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
						{#each payloadEntries as [key, val]}
							<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
								<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
									{formatPayloadKey(key)}
								</span>
								<span class="text-sm font-semibold text-foreground break-words">
									{formatPayloadValue(val)}
								</span>
							</div>
						{/each}
					</div>
				{:else}
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 text-xs text-muted-foreground">
						No additional registration details recorded.
					</div>
				{/if}
			{:else if rawCategory === 'expense'}
				<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Expense Category</span>
						<span class="text-sm font-bold text-foreground break-words">{getCategoryLabel(record.expenseCategoryId)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Payment Method</span>
						<span class="text-sm font-semibold text-foreground capitalize">{record.paymentMethod || '—'}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Paid From</span>
						<span class="text-sm font-semibold text-foreground break-words">{getChannelLabel(record.paymentMethod, record.sourceAccountId, record.sourceBankId)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Voucher Date</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.expenseDate ? formatDateOnly(record.expenseDate) : '—'}</span>
					</div>
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-2">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Description</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.description || '—'}</p>
					{#if record.notes}
						<div class="pt-2 border-t border-border/40">
							<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">Additional Notes</span>
							<p class="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{record.notes}</p>
						</div>
					{/if}
				</div>
			{:else if rawCategory === 'transaction'}
				<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Movement Type</span>
						<span class="text-sm font-bold text-foreground">{formatTransactionTypeLabel(record.transactionType)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Payment Method</span>
						<span class="text-sm font-semibold capitalize text-foreground">{record.paymentMethod || '—'}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Source Account</span>
						<span class="text-sm font-semibold text-foreground break-words">{getChannelLabel(record.paymentMethod, record.sourceAccountId, record.sourceBankId, record.sourceAccountName, record.sourceBankName)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Destination</span>
						<span class="text-sm font-semibold text-foreground break-words">
							{record.destinationParty?.name || getChannelLabel(record.paymentMethod, record.destinationAccountId, record.destinationBankId, record.destinationAccountName, record.destinationBankName)}
						</span>
					</div>
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Description</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.description || '—'}</p>
				</div>

				{#if Array.isArray(record.glPostings) && record.glPostings.length > 0}
					<div class="space-y-2.5 pt-2">
						<div class="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
							<Scale class="h-3.5 w-3.5" />
							<span>Accounting Entries</span>
						</div>
						<div class="border border-border rounded-2xl overflow-hidden">
							<table class="w-full text-xs">
								<thead class="bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground">
									<tr>
										<th class="px-4 py-3 text-left">Account</th>
										<th class="px-4 py-3 text-right">Debit (BHD)</th>
										<th class="px-4 py-3 text-right">Credit (BHD)</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-border/50">
									{#each record.glPostings as gl}
										<tr>
											<td class="px-4 py-3 font-medium text-foreground">{gl.accountName || gl.accountCode || `Account #${gl.chartOfAccountId}`}</td>
											<td class="px-4 py-3 text-right font-mono">{Number(gl.debit || 0).toFixed(3)}</td>
											<td class="px-4 py-3 text-right font-mono">{Number(gl.credit || 0).toFixed(3)}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				{/if}
			{:else if rawCategory === 'journal'}
				<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
					<div class="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-rose-600">Deducted From (Debit)</span>
						<span class="text-base font-bold text-foreground">{record.debitPartyName}</span>
						<span class="text-xs font-medium text-muted-foreground">{formatPartyTypeLabel(record.debitPartyType)}</span>
					</div>
					<div class="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Credited To (Credit)</span>
						<span class="text-base font-bold text-foreground">{record.creditPartyName}</span>
						<span class="text-xs font-medium text-muted-foreground">{formatPartyTypeLabel(record.creditPartyType)}</span>
					</div>
				</div>
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Transfer Reference</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.transferReference || '—'}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Note</span>
						<span class="text-sm font-medium text-foreground break-words">{record.note || '—'}</span>
					</div>
				</div>
			{:else if rawCategory === 'supplier-settlement'}
				<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Supplier</span>
						<span class="text-sm font-bold text-foreground break-words">{getSupplierLabel(record.supplierId, record.supplierName, record.isWalkIn)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Settlement Type</span>
						<span class="text-sm font-semibold text-foreground">{formatSettlementTypeLabel(record.serviceType)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Paid From</span>
						<span class="text-sm font-semibold text-foreground break-words">{getChannelLabel(record.paymentMethod, record.sourceAccountId, record.sourceBankId, record.sourceAccountName, record.sourceBankName)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Reference Number</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.referenceNumber || '—'}</span>
					</div>
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Description / Note</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.description || '—'}</p>
				</div>
			{:else if rawCategory === 'purchase-return'}
				<div class="grid grid-cols-1 {record.externalReference ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Supplier</span>
						<span class="text-sm font-bold text-foreground break-words">{getSupplierLabel(record.supplierId)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Purchase Reference</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.originalPurchaseReference || '—'}</span>
					</div>
					{#if record.externalReference}
						<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
							<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Booking Reference</span>
							<span class="text-sm font-mono font-semibold text-foreground">{record.externalReference}</span>
						</div>
					{/if}
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Return Reason</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.reason || '—'}</p>
				</div>
			{:else if rawCategory === 'sales-return'}
				<div class="grid grid-cols-1 {record.externalReference ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Recipient Account</span>
						<span class="text-sm font-bold text-foreground break-words">{getRecipientLabel(record.recipientType, record.recipientId, record.recipientName)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{(record.sourceAccountId || record.sourceBankId) ? 'Refund Source Channel' : 'Refund Credit Destination'}</span>
						<span class="text-sm font-semibold text-foreground break-words">
							{#if record.sourceBankId || record.sourceAccountId}
								{getChannelLabel(record.sourceType, record.sourceAccountId, record.sourceBankId)}
							{:else}
								{(record.recipientType || '').toLowerCase() === 'agent' ? 'Agent Wallet' : "Head's Wallet"}
							{/if}
						</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Sale Reference</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.originalSaleReference || '—'}</span>
					</div>
					{#if record.externalReference}
						<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
							<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Booking Reference</span>
							<span class="text-sm font-mono font-semibold text-foreground">{record.externalReference}</span>
						</div>
					{/if}
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Return Reason</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.reason || '—'}</p>
				</div>
			{:else if rawCategory === 'head-discount'}
				<div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Recipient Account</span>
						<span class="text-sm font-bold text-foreground break-words">{getRecipientLabel(record.recipientType, record.recipientId, record.recipientName)}</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Credit Destination</span>
						<span class="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
							{(record.recipientType || '').toLowerCase() === 'agent' ? 'Agent Wallet (No Bank/Cash)' : "Customer Head Wallet (No Bank/Cash)"}
						</span>
					</div>
					<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
						<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Reference</span>
						<span class="text-sm font-mono font-semibold text-foreground">{record.reference || '—'}</span>
					</div>
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 space-y-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">Discount Narrative</span>
					<p class="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{record.description || '—'}</p>
					{#if record.notes}
						<p class="text-xs text-muted-foreground pt-2 border-t border-border/40">Notes: {record.notes}</p>
					{/if}
				</div>
			{/if}
		</div>

		<!-- Audit & Approval Trail Card -->
		<div class="bg-card border border-border rounded-3xl p-6 shadow-xs space-y-4">
			<h2 class="text-xs font-bold uppercase tracking-wider text-muted-foreground">Approval Timeline</h2>
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Submitted By</span>
					<span class="text-sm font-bold text-foreground">{submittedByDisplay}</span>
					<span class="font-mono text-muted-foreground text-xs">
						{submittedAtDisplay ? formatDateTime(submittedAtDisplay) : '—'}
					</span>
				</div>
				<div class="bg-muted/20 border border-border/50 rounded-2xl p-4 flex flex-col justify-between gap-1.5">
					<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
						{isRejectedStatus ? 'Rejected By' : 'Approved By'}
					</span>
					<span class="text-sm font-bold text-foreground">{reviewedByDisplay || (isPendingStatus ? 'Awaiting Master Accountant Approval' : '—')}</span>
					<span class="font-mono text-muted-foreground text-xs">
						{reviewedAtDisplay ? formatDateTime(reviewedAtDisplay) : '—'}
					</span>
				</div>
			</div>
		</div>
	{/if}
</div>

{#if rejectionModalOpen}
	<div class="fixed inset-0 z-50 bg-background/80 backdrop-blur-xs flex items-center justify-center p-4">
		<div class="w-full max-w-lg bg-card border border-border shadow-2xl rounded-3xl p-6 space-y-5">
			<div class="flex items-center justify-between pb-3 border-b border-border/80">
				<div>
					<h3 class="text-base font-bold text-foreground">Reject Approval Request</h3>
					<p class="text-xs text-muted-foreground">Provide a reason for rejecting {headerMeta.docNo}.</p>
				</div>
				<button
					type="button"
					onclick={() => (rejectionModalOpen = false)}
					class="w-8 h-8 rounded-xl bg-muted/60 text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer"
				>
					<X class="h-4 w-4" />
				</button>
			</div>

			<div class="flex flex-wrap gap-1.5">
				{#each quickRejectionReasons as chip}
					<button
						type="button"
						onclick={() => (rejectionReason = chip)}
						class={`px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${rejectionReason === chip ? 'bg-rose-500/10 text-rose-600 border-rose-500/30 font-bold' : 'border-border bg-background text-muted-foreground hover:text-foreground'}`}
					>
						{chip}
					</button>
				{/each}
			</div>

			<textarea
				bind:value={rejectionReason}
				rows="3"
				placeholder="Enter rejection reason..."
				class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
			></textarea>

			<div class="flex items-center justify-end gap-2">
				<Button variant="outline" size="sm" onclick={() => (rejectionModalOpen = false)} class="rounded-xl cursor-pointer">
					Cancel
				</Button>
				<Button
					variant="destructive"
					size="sm"
					disabled={processingAction !== null}
					onclick={handleConfirmReject}
					class="rounded-xl cursor-pointer"
				>
					{processingAction === 'reject' ? 'Rejecting...' : 'Confirm Reject'}
				</Button>
			</div>
		</div>
	</div>
{/if}

<script lang="ts">
	import { onMount, onDestroy } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { hasRole } from '$lib/stores/auth';
	import { apiFetch } from '$lib/api/api-client';
	import { ReceiptRealtimeController } from '$lib/realtime/receipt-realtime-controller';
	import { refreshNavBadges } from '$lib/stores/nav-badges';
	import ConfirmationDialog from '$lib/components/ConfirmationDialog.svelte';
	import { toast } from '$lib/stores/toast';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import { DateDisplay } from '$lib/components';
	import { Button } from '$lib/components/ui/button';
	import { getAccounts } from '$features/cash-accounts/api';
	import type { AccountResponse } from '$features/cash-accounts/types';
	import { getBanks } from '$features/bank-accounts/api';
	import type { BankResponse } from '$features/bank-accounts/types';
	import {
		ArrowLeft,
		FileText,
		RefreshCw,
		AlertCircle,
		Printer,
		Coins,
		Landmark
	} from 'lucide-svelte';
	import { getSalesPortalFileUrl } from '$lib/config';
	import { Input } from '$lib/components/ui/input';
	import { previewDocument } from '$lib/utils/preview-document';

	let receiptDetail = $state<any>(null);
	const receiptParam = $derived($page.params.id ?? '');
	const parsedId = $derived(parseInt(receiptParam));
	const receiptId = $derived(receiptDetail?.id || (!isNaN(parsedId) && parsedId > 0 ? parsedId : 0));

	let loading = $state(false);
	let actionLoading = $state(false);
	let error = $state<string | null>(null);

	let cashAccounts = $state<AccountResponse[]>([]);
	let bankAccounts = $state<BankResponse[]>([]);
	let destinationMode = $state<'cash' | 'bank'>('cash');
	let selectedCashAccountIdVal = $state('');
	let selectedBankIdVal = $state('');

	let realtimeController: ReceiptRealtimeController | null = null;

	// Confirmation modal & approval inputs state
	let showConfirmModal = $state(false);
	let onlineReferenceIdVal = $state('');
	let refIdError = $state<string | null>(null);
	let accountantNarrationVal = $state('');
	let narrationManuallyEdited = $state(false);
	let confirmTitle = $state('');
	let confirmMessage = $state('');
	let confirmActionLabel = $state('');
	let confirmIsDestructive = $state(false);
	let targetStatusToApply = $state('');

	function buildAutoNarration(mode: 'cash' | 'bank', detail: any, refVal: string): string {
		const rawName = (detail?.headName || detail?.agentName || '').trim();
		const headUpper = rawName ? rawName.toUpperCase() : 'CLIENT';
		if (mode === 'cash') {
			return `BEING CASH RECEIVED ${headUpper}`;
		}
		const cleanRef = (refVal || '').trim();
		return cleanRef
			? `BEING PAYMENT RECEIVED ${headUpper} REF:${cleanRef}`
			: `BEING PAYMENT RECEIVED ${headUpper}`;
	}

	function syncAutoNarrationIfNeeded() {
		if (!narrationManuallyEdited && receiptDetail) {
			accountantNarrationVal = buildAutoNarration(destinationMode, receiptDetail, onlineReferenceIdVal);
		}
	}

	function resetToAutoNarration() {
		narrationManuallyEdited = false;
		if (receiptDetail) {
			accountantNarrationVal = buildAutoNarration(destinationMode, receiptDetail, onlineReferenceIdVal);
		}
	}

	onMount(() => {
		realtimeController = new ReceiptRealtimeController({
			isGlobalList: true,
			isApprovalQueue: true,
			onReceiptChanged: () => fetchReceiptDetails()
		});
		realtimeController.mount();
	});

	onDestroy(() => {
		realtimeController?.unmount();
	});

	// Map service name to segment
	function getSegment(type: string): string {
		const clean = (type ?? '').toLowerCase().replace(/_/g, '').trim();
		if (clean.includes('flight')) return 'flights';
		if (clean.includes('hotel')) return 'hotels';
		if (clean.includes('visa')) return 'visa';
		if (clean.includes('vfs')) return 'vfs';
		if (clean.includes('holiday') || clean.includes('package')) return 'holiday-packages';
		if (clean.includes('transport')) return 'transportation';
		if (clean.includes('other')) return 'other-services';
		return type;
	}

	async function loadDestinationAccounts() {
		try {
			const [cashRes, bankRes] = await Promise.all([
				getAccounts().catch(() => []),
				getBanks().catch(() => [])
			]);
			cashAccounts = cashRes.filter((a) => a.type.toLowerCase() === 'cash' && a.isActive);
			bankAccounts = bankRes.filter((b) => b.isActive);
		} catch (err) {
			console.error('Failed to load destination accounts', err);
		}
	}

	async function fetchReceiptDetails() {
		if (!receiptParam || receiptParam.trim() === '' || receiptParam === '0') {
			error = 'Invalid receipt identifier.';
			return;
		}
		loading = true;
		error = null;
		try {
			receiptDetail = await apiFetch<any>(`api/sales-entries/receipts/${encodeURIComponent(receiptParam.trim())}`);
			await loadDestinationAccounts();
			if (receiptDetail) {
				if (receiptDetail.destinationAccountId) {
					destinationMode = 'cash';
					selectedCashAccountIdVal = String(receiptDetail.destinationAccountId);
					selectedBankIdVal = '';
				} else if (receiptDetail.bankId) {
					destinationMode = 'bank';
					selectedBankIdVal = String(receiptDetail.bankId);
					selectedCashAccountIdVal = '';
				} else {
					const pm = (receiptDetail.paymentMode || receiptDetail.paymentMethod || '').toLowerCase().trim();
					destinationMode = pm === 'cash' ? 'cash' : 'bank';
				}

				onlineReferenceIdVal =
					receiptDetail.paymentReference ||
					receiptDetail.paymentReferenceId ||
					receiptDetail.referenceId ||
					'';
				refIdError = null;
				narrationManuallyEdited = false;
				accountantNarrationVal = receiptDetail.accountantNarration?.trim()
					? receiptDetail.accountantNarration
					: buildAutoNarration(destinationMode, receiptDetail, onlineReferenceIdVal);
			}
		} catch (err: any) {
			error = err?.message || 'Failed to load receipt details.';
			console.error('Failed to load receipt details:', err);
		} finally {
			loading = false;
		}
	}

	const isAccountsCreatedReceipt = $derived(receiptDetail?.source === 'Accounts');

	const canApproveOrReject = $derived.by(() => {
		if (!receiptDetail || receiptDetail.status?.toLowerCase() !== 'pending') return false;
		if (isAccountsCreatedReceipt) {
			return hasRole('master_accountant');
		}
		return hasRole('accountant');
	});

	function requestStatusChange(newStatus: string) {
		if (actionLoading || !receiptDetail) return;

		targetStatusToApply = newStatus;
		refIdError = null;

		if (newStatus === 'success') {
			if (destinationMode === 'cash' && !selectedCashAccountIdVal) {
				toast.warning('Please select a destination Cash Account before approving.');
				return;
			}
			if (destinationMode === 'bank' && !selectedBankIdVal) {
				toast.warning('Please select a Receiving Bank Account before approving.');
				return;
			}
			if (destinationMode === 'bank' && !onlineReferenceIdVal.trim()) {
				refIdError = 'Bank Reference ID is required when crediting a Bank Account.';
				toast.warning('Please enter a Transaction / Bank Reference ID before approving.');
				return;
			}
		}

		const docRef = receiptDetail?.documentNumber || `#${receiptId}`;

		if (newStatus === 'success') {
			confirmTitle = 'Approve Payment Receipt';
			confirmMessage = `Are you sure you want to approve Receipt ${docRef}? This will credit the selected Cash/Bank account and apply financial postings.`;
			confirmActionLabel = 'Approve Payment';
			confirmIsDestructive = false;
		} else {
			confirmTitle = 'Reject Payment Receipt';
			confirmMessage = `Are you sure you want to reject Receipt ${docRef}? No cash or bank balances will be credited.`;
			confirmActionLabel = 'Reject Payment';
			confirmIsDestructive = true;
		}
		showConfirmModal = true;
	}

	async function executeStatusUpdate() {
		if (!receiptDetail) return;
		const statusToApply = targetStatusToApply || 'success';
		actionLoading = true;
		refIdError = null;

		try {
			const cashAccountId =
				statusToApply === 'success' && destinationMode === 'cash' && selectedCashAccountIdVal
					? parseInt(selectedCashAccountIdVal, 10)
					: null;
			const bankId =
				statusToApply === 'success' && destinationMode === 'bank' && selectedBankIdVal
					? parseInt(selectedBankIdVal, 10)
					: null;
			const refId =
				statusToApply === 'success' && destinationMode === 'bank'
					? onlineReferenceIdVal.trim() || null
					: null;
			const accountantNarration =
				statusToApply === 'success'
					? (accountantNarrationVal.trim() || buildAutoNarration(destinationMode, receiptDetail, onlineReferenceIdVal))
					: null;

			const endpoint =
				isAccountsCreatedReceipt && (receiptDetail.accountsReceiptId || receiptDetail.id)
					? `api/sales-entries/accounts-receipts/${receiptDetail.accountsReceiptId || receiptDetail.id}/payment-status`
					: `api/sales-entries/receipts/${receiptId}/payment-status`;

			await apiFetch<any>(endpoint, {
				method: 'POST',
				body: JSON.stringify({
					status: statusToApply,
					cashAccountId,
					bankId,
					referenceId: refId,
					accountantNarration
				})
			});
			toast.success(
				statusToApply === 'success'
					? 'Payment receipt approved and credited to destination account.'
					: 'Payment receipt rejected.'
			);
			showConfirmModal = false;
			refreshNavBadges(true);
			await fetchReceiptDetails();
		} catch (err: any) {
			const msg = err?.message ?? 'Failed to update payment status.';
			toast.error(msg);
			if (msg.toLowerCase().includes('reference')) {
				refIdError = msg;
			}
			showConfirmModal = false;
		} finally {
			actionLoading = false;
		}
	}

	$effect(() => {
		if (receiptParam) {
			fetchReceiptDetails();
		}
	});

	function statusClass(status: string): string {
		const s = (status ?? '').toLowerCase();
		if (s === 'success' || s === 'posted') {
			return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
		}
		if (s === 'pending' || s === 'processing') {
			return 'bg-amber-50 text-amber-700 border border-amber-200';
		}
		return 'bg-red-50 text-red-700 border border-red-200';
	}
</script>

<svelte:head>
	<title>Receipt {receiptDetail?.documentNumber || ''} — Accounts Portal</title>
</svelte:head>

<div class="space-y-6 print:space-y-2">
	<!-- Header -->
	<div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
		<div class="flex items-center gap-3">
			<Button
				variant="outline"
				class="h-8.5 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs"
				onclick={() => goto('/sales/receipts')}
			>
				<ArrowLeft class="h-3.5 w-3.5" /> Back to Receipts
			</Button>
			<div>
				<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
					Receipt <span class="font-mono text-primary"
						>{receiptDetail?.documentNumber || ''}</span
					>
				</h1>
				{#if receiptDetail}
					<p class="text-xs text-muted-foreground mt-0.5 font-mono">
						Receipt Ref: {receiptDetail.documentNumber || receiptDetail.receiptId}
					</p>
				{/if}
			</div>
		</div>
		<div class="flex items-center gap-2">
			{#if receiptDetail}
				<Button
					variant="default"
					class="h-8.5 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs bg-primary text-primary-foreground"
					onclick={() => previewDocument('receipt', 'receipt', receiptId)}
				>
					<Printer class="h-3.5 w-3.5" /> Print Receipt
				</Button>
			{/if}
			<Button
				variant="outline"
				class="h-8.5 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs"
				onclick={fetchReceiptDetails}
				disabled={loading}
			>
				<RefreshCw class={['h-3.5 w-3.5', loading ? 'animate-spin' : ''].join(' ')} /> Reload
			</Button>
		</div>
	</div>

	<!-- Main Details Area -->
	{#if loading && !receiptDetail}
		<div
			class="bg-card border border-border rounded-2xl p-16 flex items-center justify-center animate-pulse"
		>
			<RefreshCw class="h-8 w-8 text-primary animate-spin" />
		</div>
	{:else if error}
		<div class="bg-card border border-border rounded-2xl p-16 text-center text-red-600 text-sm">
			{error}
		</div>
	{:else if receiptDetail}
		<div class="max-w-3xl mx-auto">
			<!-- General Summary Card -->
			<div class="bg-card border border-border rounded-2xl p-6 space-y-6 shadow-xs font-sans">
				<div class="flex justify-between border-b border-border/40 pb-4">
					<div class="flex items-center gap-3">
						<div class="p-2.5 bg-primary/10 text-primary rounded-xl">
							<FileText class="h-6 w-6" />
						</div>
						<div>
							<h3 class="text-sm font-bold text-foreground">Receipt Summary</h3>
							<p
								class="text-[10px] text-muted-foreground mt-0.5 uppercase tracking-wider font-semibold"
							>
								{receiptDetail.service} Booking Payment
							</p>
						</div>
					</div>
					<span
						class="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold capitalize h-fit border {statusClass(
							receiptDetail.status
						)}"
					>
						{receiptDetail.status}
					</span>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs leading-relaxed">
					<div class="space-y-1">
						<span class="text-muted-foreground block">Payer Head Account</span>
						<strong class="text-foreground text-sm block"
							>{receiptDetail.headName || '—'}</strong
						>
						<span
							class="text-[10px] text-muted-foreground/80 bg-muted px-2 py-0.5 rounded capitalize"
							>{receiptDetail.clientType}</span
						>
					</div>
					<div class="space-y-1">
						<span class="text-muted-foreground block">Payment Mode / Method</span>
						<div class="flex items-center gap-2 flex-wrap">
							<span class="capitalize text-sm font-semibold text-foreground block"
								>{receiptDetail.paymentMode}</span
							>
							{#if receiptDetail.paymentMode?.toLowerCase() === 'cash' && receiptDetail.bankName && receiptDetail.bankName.toLowerCase() !== 'cash account'}
								<span
									class="text-[11px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 font-mono font-medium border border-emerald-200/50"
								>
									{receiptDetail.bankName}
								</span>
							{/if}
						</div>
					</div>
					<div class="space-y-1">
						<span class="text-muted-foreground block">Total Receipt Amount</span>
						<strong class="text-foreground font-mono text-base block"
							><MoneyDisplay amount={receiptDetail.amount} /></strong
						>
					</div>
					<div class="space-y-1">
						<span class="text-muted-foreground block">Logged At</span>
						<span class="block font-mono text-muted-foreground text-sm"
							><DateDisplay value={receiptDetail.createdAt} /></span
						>
					</div>
					{#if receiptDetail.bankName}
						<div class="space-y-1">
							<span class="text-muted-foreground block">
								{receiptDetail.paymentMode?.toLowerCase() === 'cash'
									? 'Target Cash Drawer / Account'
									: 'Target Bank'}
							</span>
							<span class="font-semibold text-primary text-sm block"
								>{receiptDetail.bankName}</span
							>
						</div>
					{/if}
					{#if receiptDetail.narration}
						<div class="sm:col-span-2 space-y-1">
							<span class="text-muted-foreground block">Narration / Note</span>
							<p class="text-foreground text-xs leading-relaxed bg-muted/20 p-3 rounded-xl border border-border/40 font-medium">
								{receiptDetail.narration}
							</p>
						</div>
					{/if}
					{#if receiptDetail.accountantNarration && !canApproveOrReject}
						<div class="sm:col-span-2 space-y-1">
							<span class="text-muted-foreground block">Accountant Receipt Narration</span>
							<p class="text-foreground text-xs leading-relaxed bg-primary/5 p-3 rounded-xl border border-primary/20 font-mono font-semibold">
								{receiptDetail.accountantNarration}
							</p>
						</div>
					{/if}
					{#if receiptDetail.paymentReference}
						<div class="sm:col-span-2 space-y-1">
							<span class="text-muted-foreground block">Bank / Transaction Reference ID</span>
							<p class="text-foreground text-xs font-mono font-semibold bg-muted/20 px-3 py-2.5 rounded-xl border border-border/40">
								{receiptDetail.paymentReference}
							</p>
						</div>
					{/if}
					<div class="sm:col-span-2 space-y-1">
						<span class="text-muted-foreground block">Payment Proof / Reference</span>
						<div
							class="flex items-center gap-3 font-mono text-muted-foreground bg-muted/30 p-2.5 rounded-xl border border-border/40 break-all"
						>
							{#if receiptDetail.paymentProof}
								<span
									class="truncate max-w-[200px] sm:max-w-[400px]"
									title={receiptDetail.paymentProof}
								>
									{receiptDetail.paymentProof.split('/').pop()}
								</span>
								<div class="ml-auto flex gap-2">
									<a
										href={getSalesPortalFileUrl(receiptDetail.paymentProof)}
										target="_blank"
										rel="noopener noreferrer"
										class="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-all cursor-pointer inline-flex items-center"
									>
										View
									</a>
									<a
										href={getSalesPortalFileUrl(receiptDetail.paymentProof)}
										download
										class="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-all cursor-pointer inline-flex items-center"
									>
										Download
									</a>
								</div>
							{:else}
								<span>No Proof Attached</span>
							{/if}
						</div>
					</div>
				</div>

				<!-- Destination Cash / Bank Account Selector + Reference ID + Accountant Narration -->
				{#if canApproveOrReject}
					<div class="flex flex-col gap-3 pt-4 border-t border-border/40 text-xs">
						<div class="flex flex-col gap-1.5">
							<span class="font-semibold text-muted-foreground">Move Amount To *</span>
							<div class="grid grid-cols-2 gap-2">
								<button
									type="button"
									disabled={actionLoading}
									onclick={() => {
										destinationMode = 'cash';
										selectedBankIdVal = '';
										refIdError = null;
										syncAutoNarrationIfNeeded();
									}}
									class="flex items-center justify-center gap-1.5 h-9.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 {destinationMode === 'cash' ? 'bg-emerald-50 border-emerald-500 text-emerald-700 ring-1 ring-emerald-500/30' : 'bg-background border-border text-muted-foreground hover:text-foreground'}"
								>
									<Coins class="h-3.5 w-3.5" />
									<span>Cash Account</span>
								</button>
								<button
									type="button"
									disabled={actionLoading}
									onclick={() => {
										destinationMode = 'bank';
										selectedCashAccountIdVal = '';
										syncAutoNarrationIfNeeded();
									}}
									class="flex items-center justify-center gap-1.5 h-9.5 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 {destinationMode === 'bank' ? 'bg-blue-50 border-blue-500 text-blue-700 ring-1 ring-blue-500/30' : 'bg-background border-border text-muted-foreground hover:text-foreground'}"
								>
									<Landmark class="h-3.5 w-3.5" />
									<span>Bank Account</span>
								</button>
							</div>
						</div>

						{#if destinationMode === 'cash'}
							<div class="flex flex-col gap-1.5">
								<label for="cashAccountId" class="font-semibold text-muted-foreground"
									>Destination Cash Account *</label
								>
								<select
									id="cashAccountId"
									class="h-9.5 w-full bg-background border border-border rounded-xl px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground disabled:opacity-50"
									disabled={actionLoading}
									bind:value={selectedCashAccountIdVal}
								>
									<option value="">-- Select Cash Account --</option>
									{#each cashAccounts as acc}
										<option value={String(acc.id)}
											>{acc.name} (Bal: {acc.currentBalance.toFixed(3)} BHD)</option
										>
									{/each}
								</select>
							</div>
						{:else}
							<div class="flex flex-col gap-1.5">
								<label for="bankAccountId" class="font-semibold text-muted-foreground"
									>Receiving Bank Account *</label
								>
								<select
									id="bankAccountId"
									class="h-9.5 w-full bg-background border border-border rounded-xl px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground disabled:opacity-50"
									disabled={actionLoading}
									bind:value={selectedBankIdVal}
								>
									<option value="">-- Select Bank Account --</option>
									{#each bankAccounts as bank}
										<option value={String(bank.id)}
											>{bank.bankName} ({bank.accountNumber}) — {bank.currentBalance.toFixed(3)} BHD</option
										>
									{/each}
								</select>
							</div>

							<div class="flex flex-col gap-1.5">
								<label for="refIdInputReceipt" class="font-semibold text-muted-foreground"
									>Enter Bank Reference ID *</label
								>
								<Input
									id="refIdInputReceipt"
									type="text"
									placeholder="e.g. TXN-987654321"
									disabled={actionLoading}
									bind:value={onlineReferenceIdVal}
									oninput={() => {
										refIdError = null;
										syncAutoNarrationIfNeeded();
									}}
									class={[
										'h-9.5 text-xs font-mono rounded-xl',
										refIdError ? 'border-red-500 ring-2 ring-red-500/20' : ''
									].join(' ')}
								/>
								<p class="text-[11px] text-muted-foreground">
									Unique Bank / Online Transaction Reference ID (duplicate reference IDs cannot be reused).
								</p>
								{#if refIdError}
									<p class="text-[11px] font-semibold text-red-600 flex items-center gap-1 animate-in fade-in duration-150">
										<AlertCircle class="h-3.5 w-3.5 shrink-0 text-red-600" />
										<span>{refIdError}</span>
									</p>
								{/if}
							</div>
						{/if}

						<div class="flex flex-col gap-1.5">
							<div class="flex items-center justify-between">
								<label for="accountantNarrationInput" class="font-semibold text-muted-foreground"
									>Accountant Receipt Narration</label
								>
								{#if narrationManuallyEdited}
									<button
										type="button"
										onclick={resetToAutoNarration}
										class="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
									>
										Reset to Auto
									</button>
								{/if}
							</div>
							<textarea
								id="accountantNarrationInput"
								rows="2"
								disabled={actionLoading}
								bind:value={accountantNarrationVal}
								oninput={() => (narrationManuallyEdited = true)}
								placeholder={buildAutoNarration(destinationMode, receiptDetail, onlineReferenceIdVal)}
								class="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 resize-y"
							></textarea>
						</div>
					</div>
				{/if}

				<!-- Action Buttons (Approve / Reject) -->
				{#if canApproveOrReject}
					<div class="flex gap-3 pt-4 border-t border-border/40 justify-end">
						<button
							class="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
							onclick={() => requestStatusChange('success')}
							disabled={actionLoading ||
								(destinationMode === 'cash' && !selectedCashAccountIdVal) ||
								(destinationMode === 'bank' && (!selectedBankIdVal || !onlineReferenceIdVal.trim()))}
						>
							{#if actionLoading}
								<RefreshCw class="h-3.5 w-3.5 animate-spin" />
							{/if}
							Approve &amp; Credit Account
						</button>
						<button
							class="px-4 py-2 text-xs font-bold rounded-xl cursor-pointer bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 transition-all shadow-sm"
							onclick={() => requestStatusChange('rejected')}
							disabled={actionLoading}
						>
							{#if actionLoading}
								<RefreshCw class="h-3.5 w-3.5 animate-spin" />
							{/if}
							Reject Payment
						</button>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	<ConfirmationDialog
		bind:open={showConfirmModal}
		title={confirmTitle}
		message={confirmMessage}
		confirmLabel={confirmActionLabel}
		isDestructive={confirmIsDestructive}
		onConfirm={executeStatusUpdate}
	/>
</div>

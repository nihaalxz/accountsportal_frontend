<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { IS_DEV } from '$lib/config';
	import OutstandingPayablesComingSoon from '$features/outstanding-payables/OutstandingPayablesComingSoon.svelte';
	import {
		getOutstandingPayablesOverview,
		upsertOutstandingPayable,
		adjustOutstandingPayableDue,
		recordOutstandingPayablePayment
	} from '$features/outstanding-payables/api';
	import type {
		DueAdjustmentMode,
		OutstandingPayableItem,
		OutstandingPayablesSummary
	} from '$features/outstanding-payables/types';
	import { getAccounts } from '$features/cash-accounts/api';
	import { getBanks } from '$features/bank-accounts/api';
	import type { AccountResponse } from '$features/cash-accounts/types';
	import type { BankResponse } from '$features/bank-accounts/types';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import FinancialTableSkeleton from '$lib/components/financial/FinancialTableSkeleton.svelte';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { Button } from '$lib/components/ui/button';
	import { toast } from '$lib/stores/toast';
	import { hasRole } from '$lib/stores/auth';
	import { formatDateOnly, getBahrainDateString } from '$lib/formatters/date';
	import { exportToCSV } from '$lib/utils/csv-exporter';
	import { createIdempotentOperation } from '$lib/utils/idempotency';
	import {
		CreditCard,
		Search,
		Plus,
		RefreshCw,
		FileSpreadsheet,
		Landmark,
		Coins,
		Calendar,
		SlidersHorizontal,
		Eye,
		CheckCircle2,
		Clock,
		AlertTriangle,
		X
	} from 'lucide-svelte';

	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let items = $state<OutstandingPayableItem[]>([]);
	let summary = $state<OutstandingPayablesSummary | null>(null);
	let cashAccounts = $state<AccountResponse[]>([]);
	let banks = $state<BankResponse[]>([]);

	let searchVal = $state('');
	let typeFilter = $state('all');
	let statusFilter = $state('all');
	let hideSettled = $state(false);

	// Set / Edit Schedule Modal
	let showProfileModal = $state(false);
	let activeItem = $state<OutstandingPayableItem | null>(null);
	let profType = $state('Tamkeen');
	let profDue = $state('');
	let profOpeningPaid = $state('0');
	let profInstallment = $state('');
	let profNextDueDate = $state('');
	let profFrequency = $state('Monthly');
	let profIsPaused = $state(false);
	let profNotes = $state('');
	let profReason = $state('');
	let savingProfile = $state(false);

	// Adjust Due / Balance Modal
	let showAdjustModal = $state(false);
	let adjustMode = $state<DueAdjustmentMode>('increase');
	let adjustAmount = $state('');
	let adjustReason = $state('');
	let savingAdjust = $state(false);

	// Pay Modal
	let showPayModal = $state(false);
	let payAmount = $state('');
	let payMethod = $state<'cash' | 'bank_transfer' | 'bank'>('bank_transfer');
	let payAccountId = $state('');
	let payBankId = $state('');
	let payDate = $state(getBahrainDateString());
	let payDesc = $state('');
	let payNotes = $state('');
	let savingPay = $state(false);
	const payIdempotency = createIdempotentOperation();

	let abortController: AbortController | null = null;

	async function loadData() {
		if (abortController) abortController.abort();
		abortController = new AbortController();
		loading = true;
		errorMsg = null;

		try {
			const [overview, accList, bankList] = await Promise.all([
				getOutstandingPayablesOverview(
					{
						type: typeFilter,
						status: statusFilter,
						search: searchVal,
						includeSettled: !hideSettled
					},
					abortController.signal
				),
				getAccounts(abortController.signal).catch(() => []),
				getBanks(abortController.signal).catch(() => [])
			]);

			summary = overview.summary;
			items = overview.items || [];
			cashAccounts = (accList || []).filter((a) => a.isActive);
			banks = (bankList || []).filter((b) => b.isActive);

			if (!payAccountId && cashAccounts[0]) payAccountId = String(cashAccounts[0].id);
			if (!payBankId && banks[0]) payBankId = String(banks[0].id);
		} catch (err: any) {
			if (err?.name === 'AbortError') return;
			errorMsg = err?.message || 'Failed to load outstanding payables.';
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		if (!IS_DEV) {
			loading = false;
			return;
		}
		loadData();
		return () => abortController?.abort();
	});

	function getStatusBadge(status: string): string {
		switch (status) {
			case 'Overdue':
				return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
			case 'Settled':
				return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
			case 'Partially Paid':
				return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
			case 'Active':
				return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
			case 'Paused':
				return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30';
			default:
				return 'bg-muted text-muted-foreground border-border';
		}
	}

	function openProfileModal(item: OutstandingPayableItem) {
		activeItem = item;
		profType = item.payableType || 'Other';
		profDue = item.totalDueAmount > 0 ? item.totalDueAmount.toFixed(3) : '';
		profOpeningPaid = item.openingPaidAmount > 0 ? item.openingPaidAmount.toFixed(3) : '0';
		profInstallment = item.installmentAmount ? item.installmentAmount.toFixed(3) : '';
		profNextDueDate = item.nextDueDate ? item.nextDueDate.slice(0, 10) : '';
		profFrequency = item.frequency || 'Monthly';
		profIsPaused = item.isPaused;
		profNotes = item.notes || '';
		profReason = '';
		showProfileModal = true;
	}

	async function handleSaveProfile(e: Event) {
		e.preventDefault();
		if (!activeItem) return;

		const dueNum = parseFloat(profDue || '0');
		const openingNum = parseFloat(profOpeningPaid || '0');
		const instNum = profInstallment.trim() ? parseFloat(profInstallment) : null;

		if (isNaN(dueNum) || dueNum < 0) {
			toast.error('Due amount must be 0 or greater.');
			return;
		}
		if (isNaN(openingNum) || openingNum < 0) {
			toast.error('Opening paid amount must be 0 or greater.');
			return;
		}
		if (instNum !== null && (isNaN(instNum) || instNum < 0)) {
			toast.error('Installment amount cannot be negative.');
			return;
		}

		savingProfile = true;
		try {
			await upsertOutstandingPayable(activeItem.expenseHeaderId, {
				payableType: profType,
				totalDueAmount: dueNum,
				openingPaidAmount: openingNum,
				installmentAmount: instNum,
				nextDueDate: profNextDueDate ? profNextDueDate : null,
				frequency: profFrequency,
				isPaused: profIsPaused,
				notes: profNotes.trim() ? profNotes.trim() : null,
				reason: profReason.trim() ? profReason.trim() : null
			});
			toast.success(`Saved due schedule for '${activeItem.partyName}'.`);
			showProfileModal = false;
			await loadData();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to save schedule.');
		} finally {
			savingProfile = false;
		}
	}

	function openAdjustModal(item: OutstandingPayableItem) {
		activeItem = item;
		adjustMode = item.totalDueAmount > 0 ? 'increase' : 'set_due';
		adjustAmount = '';
		adjustReason = '';
		showAdjustModal = true;
	}

	const adjustPreviewNewDue = $derived.by(() => {
		if (!activeItem) return 0;
		const amt = parseFloat(adjustAmount || '0') || 0;
		if (adjustMode === 'increase') return activeItem.totalDueAmount + amt;
		if (adjustMode === 'decrease') return Math.max(0, activeItem.totalDueAmount - amt);
		if (adjustMode === 'set_balance_left') return activeItem.totalPaidAmount + amt;
		return amt;
	});

	const adjustPreviewBalanceLeft = $derived.by(() => {
		if (!activeItem) return 0;
		return adjustPreviewNewDue - activeItem.totalPaidAmount;
	});

	async function handleSaveAdjust(e: Event) {
		e.preventDefault();
		if (!activeItem) return;
		const amt = parseFloat(adjustAmount || '0');
		if ((adjustMode === 'increase' || adjustMode === 'decrease') && (isNaN(amt) || amt <= 0)) {
			toast.error('Adjustment amount must be greater than zero.');
			return;
		}
		if ((adjustMode === 'set_due' || adjustMode === 'set_balance_left') && (isNaN(amt) || amt < 0)) {
			toast.error('Target amount cannot be negative.');
			return;
		}
		if (!adjustReason.trim()) {
			toast.error('Please enter a reason for the due adjustment.');
			return;
		}

		savingAdjust = true;
		try {
			await adjustOutstandingPayableDue(activeItem.expenseHeaderId, {
				adjustmentMode: adjustMode,
				amount: amt,
				reason: adjustReason.trim()
			});
			toast.success(`Updated due amount for '${activeItem.partyName}'.`);
			showAdjustModal = false;
			await loadData();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to adjust due amount.');
		} finally {
			savingAdjust = false;
		}
	}

	function openPayModal(item: OutstandingPayableItem) {
		activeItem = item;
		payIdempotency.regenerate();
		const suggested =
			item.installmentAmount && item.installmentAmount > 0 && item.balanceLeft > 0
				? Math.min(item.installmentAmount, item.balanceLeft)
				: item.balanceLeft > 0
					? item.balanceLeft
					: 0;
		payAmount = suggested > 0 ? suggested.toFixed(3) : '';
		payMethod = banks.length > 0 ? 'bank_transfer' : 'cash';
		if (!payBankId && banks[0]) payBankId = String(banks[0].id);
		if (!payAccountId && cashAccounts[0]) payAccountId = String(cashAccounts[0].id);
		payDate = getBahrainDateString();
		payDesc = `Liability Payment — ${item.partyName}`;
		payNotes = '';
		showPayModal = true;
	}

	const payNumeric = $derived(parseFloat(payAmount || '0') || 0);
	const exceedsRemaining = $derived(
		Boolean(activeItem && activeItem.totalDueAmount > 0 && payNumeric > activeItem.balanceLeft + 0.0005)
	);
	const balanceLeftAfterPay = $derived(
		activeItem ? activeItem.balanceLeft - payNumeric : 0
	);

	async function handleSavePay(e: Event) {
		e.preventDefault();
		if (!activeItem) return;
		if (isNaN(payNumeric) || payNumeric <= 0) {
			toast.error('Payment amount must be greater than zero.');
			return;
		}
		if (exceedsRemaining) {
			toast.error(`Payment exceeds balance left (${activeItem.balanceLeft.toFixed(3)} BHD). Adjust due amount first.`);
			return;
		}
		if (payMethod === 'cash' && !payAccountId) {
			toast.error('Please select a Cash Account.');
			return;
		}
		if ((payMethod === 'bank' || payMethod === 'bank_transfer') && !payBankId) {
			toast.error('Please select a Bank Account.');
			return;
		}

		savingPay = true;
		try {
			await recordOutstandingPayablePayment(
				activeItem.expenseHeaderId,
				{
					amount: payNumeric,
					description: payDesc.trim() || `Liability Settlement — ${activeItem.partyName}`,
					paymentMethod: payMethod,
					sourceAccountId: payMethod === 'cash' ? Number(payAccountId) : null,
					sourceBankId: payMethod !== 'cash' ? Number(payBankId) : null,
					notes: payNotes.trim() ? payNotes.trim() : null,
					expenseDate: payDate
				},
				payIdempotency.key
			);
			payIdempotency.retire();
			if (hasRole('master_accountant')) {
				toast.success(`Paid ${payNumeric.toFixed(3)} BHD towards '${activeItem.partyName}'.`);
			} else {
				toast.info(`Payment of ${payNumeric.toFixed(3)} BHD submitted for Master Accountant approval.`);
			}
			showPayModal = false;
			await loadData();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to record payment.');
		} finally {
			savingPay = false;
		}
	}

	function handleExportCSV() {
		if (items.length === 0) return;
		const headers = [
			'Header ID',
			'Party / Liability Header',
			'Type',
			'Total Due (BHD)',
			'Opening Paid (BHD)',
			'Paid Via Treasury (BHD)',
			'Total Paid (BHD)',
			'Pending Approval (BHD)',
			'Balance Left (BHD)',
			'Installment (BHD)',
			'Next Due Date',
			'Frequency',
			'Status'
		];
		const rows = items.map((x) => [
			x.expenseHeaderId,
			x.partyName,
			x.payableType,
			x.totalDueAmount.toFixed(3),
			x.openingPaidAmount.toFixed(3),
			x.paidViaTreasury.toFixed(3),
			x.totalPaidAmount.toFixed(3),
			x.pendingAmount.toFixed(3),
			x.balanceLeft.toFixed(3),
			x.installmentAmount !== null ? x.installmentAmount.toFixed(3) : '',
			x.nextDueDate ? formatDateOnly(x.nextDueDate) : '',
			x.frequency,
			x.status
		]);
		exportToCSV(`Outstanding_Payables_${getBahrainDateString()}.csv`, headers, rows);
		toast.success('CSV exported.');
	}
</script>

<svelte:head>
	<title>Outstanding Payables — Accounts Portal</title>
</svelte:head>

{#if !IS_DEV}
	<OutstandingPayablesComingSoon />
{:else}
<div class="space-y-6">
	<!-- Header -->
	<div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
		<div class="min-w-0 flex-1">
			<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
				<CreditCard class="h-5 w-5 text-amber-500 shrink-0" />
				<span>Outstanding Payables</span>
			</h1>
			<p class="text-xs text-muted-foreground mt-0.5">
				Track external obligations linked to your <strong>Liability</strong> bucket headers (Tamkeen, EMIs, Loans) — Due Amount, Paid, Pending, and Balance Left to Pay.
			</p>
		</div>

		<div class="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
			<Button variant="outline" class="rounded-xl text-xs h-9 cursor-pointer whitespace-nowrap" onclick={() => goto('/payments')}>
				<Landmark class="h-3.5 w-3.5 mr-1.5 shrink-0" /> Payments (Liability Bucket)
			</Button>
			<Button
				class="rounded-xl text-xs h-9 cursor-pointer font-semibold whitespace-nowrap"
				onclick={() => goto('/payments/expenses/create-header?bucket=Liability')}
			>
				<Plus class="h-3.5 w-3.5 mr-1 shrink-0" /> New Liability Header
			</Button>
		</div>
	</div>

	<!-- Summary KPI Cards -->
	{#if summary}
		<div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
			<div class="bg-card border border-border rounded-2xl p-4 space-y-1 shadow-xs">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Liability Parties</span>
				<div class="flex items-baseline justify-between">
					<span class="text-lg font-bold text-foreground">{summary.totalPartiesCount}</span>
					<span class="text-[11px] text-muted-foreground">{summary.activeCount} active • {summary.settledCount} settled</span>
				</div>
			</div>

			<div class="bg-card border border-border rounded-2xl p-4 space-y-1 shadow-xs">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Due</span>
				<div class="text-lg font-bold text-foreground"><MoneyDisplay amount={summary.totalDue} /></div>
			</div>

			<div class="bg-card border border-border rounded-2xl p-4 space-y-1 shadow-xs">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Paid</span>
				<div class="text-lg font-bold text-emerald-600 dark:text-emerald-400"><MoneyDisplay amount={summary.totalPaid} /></div>
			</div>

			<div class="bg-card border border-border rounded-2xl p-4 space-y-1 shadow-xs">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Pending Approval</span>
				<div class="text-lg font-bold text-sky-600 dark:text-sky-400"><MoneyDisplay amount={summary.totalPendingApproval} /></div>
			</div>

			<div class="bg-amber-500/5 border border-amber-500/30 rounded-2xl p-4 space-y-1 shadow-xs col-span-2 lg:col-span-1">
				<div class="flex items-center justify-between">
					<span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Balance Left to Pay</span>
					{#if summary.overdueCount > 0}
						<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 text-[10px] font-bold">{summary.overdueCount} Overdue</span>
					{/if}
				</div>
				<div class="text-lg font-bold text-amber-700 dark:text-amber-300"><MoneyDisplay amount={summary.totalBalanceLeft} /></div>
			</div>
		</div>
	{/if}

	<!-- Toolbar / Filters -->
	<div class="bg-card border border-border rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs shadow-xs">
		<div class="relative flex-1 min-w-[210px]">
			<Search class="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
			<input
				type="text"
				placeholder="Search party, description, notes..."
				bind:value={searchVal}
				onkeydown={(e) => e.key === 'Enter' && loadData()}
				class="h-9 w-full bg-background border border-border rounded-xl pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
			/>
		</div>

		<select
			bind:value={typeFilter}
			onchange={() => loadData()}
			class="h-9 bg-background border border-border rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
		>
			<option value="all">All Types</option>
			<option value="Tamkeen">Tamkeen</option>
			<option value="EMI">EMI</option>
			<option value="Loan">Loan</option>
			<option value="Credit Facility">Credit Facility</option>
			<option value="Other">Other</option>
		</select>

		<select
			bind:value={statusFilter}
			onchange={() => loadData()}
			class="h-9 bg-background border border-border rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
		>
			<option value="all">All Statuses</option>
			<option value="Active">Active</option>
			<option value="Partially Paid">Partially Paid</option>
			<option value="Overdue">Overdue</option>
			<option value="Due Not Set">Due Not Set</option>
			<option value="Settled">Settled</option>
			<option value="Paused">Paused</option>
		</select>

		<label class="flex items-center gap-1.5 cursor-pointer text-muted-foreground font-medium px-2 whitespace-nowrap shrink-0">
			<input type="checkbox" bind:checked={hideSettled} onchange={() => loadData()} class="rounded border-border" />
			<span>Hide Settled</span>
		</label>

		<div class="flex items-center gap-2 ml-auto shrink-0">
			<Button variant="outline" class="h-9 rounded-xl text-xs cursor-pointer whitespace-nowrap" onclick={() => loadData()}>
				<RefreshCw class="h-3.5 w-3.5 mr-1 shrink-0" /> Refresh
			</Button>
			<Button variant="outline" class="h-9 rounded-xl text-xs cursor-pointer whitespace-nowrap" onclick={handleExportCSV} disabled={items.length === 0}>
				<FileSpreadsheet class="h-3.5 w-3.5 mr-1 shrink-0" /> Export CSV
			</Button>
		</div>
	</div>

	<!-- Table -->
	{#if loading}
		<FinancialTableSkeleton rows={6} columns={8} />
	{:else if errorMsg}
		<ErrorState message={errorMsg} retryAction={loadData} />
	{:else if items.length === 0}
		<EmptyState
			title="No Liability headers found"
			description="Create a category under the 'Liability' bucket (e.g. Tamkeen, Loan, Car EMI) to start tracking due amounts and balances left."
			actionLabel="Create Liability Header"
			actionClick={() => goto('/payments/expenses/create-header?bucket=Liability')}
		/>
	{:else}
		<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
			<div class="overflow-x-auto">
				<table class="w-full text-left border-collapse text-xs">
					<thead>
						<tr class="bg-muted/30 border-b border-border text-muted-foreground font-semibold">
							<th class="p-4">Party / Liability Header</th>
							<th class="p-4">Type</th>
							<th class="p-4 text-right">Total Due</th>
							<th class="p-4 text-right">Paid</th>
							<th class="p-4 text-right">Balance Left</th>
							<th class="p-4">Next Due / EMI</th>
							<th class="p-4 text-center">Status</th>
							<th class="p-4 text-right">Actions</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border/60">
						{#each items as item}
							<tr class="hover:bg-muted/10 transition-colors">
								<td class="p-4">
									<button
										type="button"
										onclick={() => goto(`/outstanding-payables/${item.expenseHeaderId}`)}
										class="font-bold text-foreground hover:text-primary text-left cursor-pointer"
									>
										{item.partyName}
									</button>
									{#if item.headerDescription || item.notes}
										<div class="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
											{item.notes || item.headerDescription}
										</div>
									{/if}
								</td>
								<td class="p-4">
									<span class="px-2 py-0.5 rounded-md bg-muted text-foreground font-semibold text-[11px]">
										{item.payableType}
									</span>
								</td>
								<td class="p-4 text-right font-mono font-semibold text-foreground">
									<MoneyDisplay amount={item.totalDueAmount} />
								</td>
								<td class="p-4 text-right font-mono">
									<div class="font-semibold text-emerald-600 dark:text-emerald-400">
										<MoneyDisplay amount={item.totalPaidAmount} />
									</div>
									{#if item.pendingAmount > 0}
										<div class="text-[10px] text-sky-600 dark:text-sky-400 flex items-center justify-end gap-1">
											<Clock class="h-2.5 w-2.5" /> +<MoneyDisplay amount={item.pendingAmount} /> pending
										</div>
									{/if}
								</td>
								<td class="p-4 text-right font-mono font-bold {item.balanceLeft > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'}">
									<MoneyDisplay amount={item.balanceLeft} />
								</td>
								<td class="p-4 text-muted-foreground">
									{#if item.nextDueDate}
										<div class="font-medium text-foreground flex items-center gap-1">
											<Calendar class="h-3 w-3 text-muted-foreground" />
											{formatDateOnly(item.nextDueDate)}
										</div>
									{:else}
										<span>—</span>
									{/if}
									{#if item.installmentAmount}
										<div class="text-[10px] text-muted-foreground">
											EMI: <MoneyDisplay amount={item.installmentAmount} /> ({item.frequency})
										</div>
									{/if}
								</td>
								<td class="p-4 text-center">
									<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border {getStatusBadge(item.status)}">
										{item.status}
									</span>
								</td>
								<td class="p-4 text-right">
									<div class="flex items-center justify-end gap-1.5 whitespace-nowrap">
										<Button
											variant="outline"
											class="h-7 px-2.5 text-[11px] rounded-lg cursor-pointer whitespace-nowrap"
											onclick={() => openProfileModal(item)}
										>
											{item.hasScheduleConfigured ? 'Edit Schedule' : 'Set Due'}
										</Button>
										<Button
											variant="outline"
											class="h-7 px-2.5 text-[11px] rounded-lg cursor-pointer whitespace-nowrap"
											onclick={() => openAdjustModal(item)}
										>
											<SlidersHorizontal class="h-3 w-3 mr-1 shrink-0" /> Adjust
										</Button>
										<Button
											class="h-7 px-2.5 text-[11px] rounded-lg cursor-pointer whitespace-nowrap"
											disabled={item.totalDueAmount > 0 && item.balanceLeft <= 0}
											onclick={() => openPayModal(item)}
										>
											Pay
										</Button>
										<Button
											variant="ghost"
											class="h-7 px-2 text-[11px] rounded-lg cursor-pointer shrink-0"
											onclick={() => goto(`/outstanding-payables/${item.expenseHeaderId}`)}
											title="View Statement & Payments"
										>
											<Eye class="h-3.5 w-3.5" />
										</Button>
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{/if}
</div>

<!-- Set / Edit Schedule Modal -->
{#if showProfileModal && activeItem}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs">
		<div class="w-full max-w-lg bg-card border border-border rounded-2xl p-6 shadow-lg space-y-4 text-xs">
			<div class="flex items-center justify-between border-b border-border pb-3">
				<div>
					<h2 class="text-sm font-bold text-foreground">Set / Edit Payable Schedule — {activeItem.partyName}</h2>
					<p class="text-[11px] text-muted-foreground">Linked to Liability header #{activeItem.expenseHeaderId}</p>
				</div>
				<button type="button" onclick={() => (showProfileModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSaveProfile} class="space-y-3.5">
				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label for="profType" class="font-semibold text-muted-foreground">Payable Type</label>
						<select id="profType" bind:value={profType} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
							<option value="Tamkeen">Tamkeen</option>
							<option value="EMI">EMI</option>
							<option value="Loan">Loan</option>
							<option value="Credit Facility">Credit Facility</option>
							<option value="Other">Other</option>
						</select>
					</div>

					<div class="space-y-1">
						<label for="profFreq" class="font-semibold text-muted-foreground">Frequency</label>
						<select id="profFreq" bind:value={profFrequency} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
							<option value="OneTime">One-Time</option>
							<option value="Monthly">Monthly</option>
							<option value="Quarterly">Quarterly</option>
							<option value="Custom">Custom</option>
						</select>
					</div>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label for="profDue" class="font-semibold text-muted-foreground">Total Due Amount (BHD) *</label>
						<input id="profDue" type="number" step="0.001" min="0" required bind:value={profDue} placeholder="0.000" class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
					</div>

					<div class="space-y-1">
						<label for="profOpeningPaid" class="font-semibold text-muted-foreground">Already Paid Before Portal (BHD)</label>
						<input id="profOpeningPaid" type="number" step="0.001" min="0" bind:value={profOpeningPaid} placeholder="0.000" class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
					</div>
				</div>

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label for="profInstallment" class="font-semibold text-muted-foreground">Installment / EMI Amount (Optional)</label>
						<input id="profInstallment" type="number" step="0.001" min="0" bind:value={profInstallment} placeholder="0.000" class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
					</div>

					<div class="space-y-1">
						<label for="profDueDate" class="font-semibold text-muted-foreground">Next Due Date (Optional)</label>
						<input id="profDueDate" type="date" bind:value={profNextDueDate} class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
					</div>
				</div>

				<div class="space-y-1">
					<label for="profNotes" class="font-semibold text-muted-foreground">Notes / Agreement Ref (Optional)</label>
					<input id="profNotes" type="text" bind:value={profNotes} placeholder="Contract #, bank facility reference, remarks..." class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
				</div>

				{#if activeItem.totalDueAmount !== (parseFloat(profDue || '0') || 0)}
					<div class="space-y-1">
						<label for="profReason" class="font-semibold text-muted-foreground">Reason for Due Amount Change</label>
						<input id="profReason" type="text" bind:value={profReason} placeholder="e.g. Initial Tamkeen facility setup" class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
					</div>
				{/if}

				<label class="flex items-center gap-2 pt-1 cursor-pointer">
					<input type="checkbox" bind:checked={profIsPaused} class="rounded border-border" />
					<span class="font-medium text-foreground">Pause schedule / mark on hold</span>
				</label>

				<div class="flex justify-end gap-2 pt-3 border-t border-border">
					<Button variant="outline" class="rounded-xl h-9 px-4" onclick={() => (showProfileModal = false)} disabled={savingProfile}>Cancel</Button>
					<Button type="submit" class="rounded-xl h-9 px-4" disabled={savingProfile}>
						{savingProfile ? 'Saving...' : 'Save Schedule'}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Adjust Due / Balance Modal -->
{#if showAdjustModal && activeItem}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs">
		<div class="w-full max-w-md bg-card border border-border rounded-2xl p-6 shadow-lg space-y-4 text-xs">
			<div class="flex items-center justify-between border-b border-border pb-3">
				<div>
					<h2 class="text-sm font-bold text-foreground">Adjust Due / Balance Left — {activeItem.partyName}</h2>
					<p class="text-[11px] text-muted-foreground">Current Due: {activeItem.totalDueAmount.toFixed(3)} • Paid: {activeItem.totalPaidAmount.toFixed(3)} • Left: {activeItem.balanceLeft.toFixed(3)} BHD</p>
				</div>
				<button type="button" onclick={() => (showAdjustModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSaveAdjust} class="space-y-3.5">
				<div class="space-y-1">
					<label for="adjMode" class="font-semibold text-muted-foreground">Adjustment Type</label>
					<select id="adjMode" bind:value={adjustMode} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
						<option value="increase">Increase Due (+ Add New Obligation / Interest / Tranche)</option>
						<option value="decrease">Decrease Due (- Waiver / Discount / Settlement Rebate)</option>
						<option value="set_balance_left">Set Exact Balance Left to Pay</option>
						<option value="set_due">Overwrite Total Due Amount</option>
					</select>
				</div>

				<div class="space-y-1">
					<label for="adjAmt" class="font-semibold text-muted-foreground">Amount (BHD) *</label>
					<input id="adjAmt" type="number" step="0.001" min="0" required bind:value={adjustAmount} placeholder="0.000" class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
				</div>

				<div class="space-y-1">
					<label for="adjReason" class="font-semibold text-muted-foreground">Reason *</label>
					<input id="adjReason" type="text" required bind:value={adjustReason} placeholder="Why is the due amount changing?" class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
				</div>

				<div class="p-3 rounded-xl bg-muted/40 border border-border grid grid-cols-2 gap-2 text-center">
					<div>
						<span class="text-[10px] text-muted-foreground block">New Total Due</span>
						<span class="font-mono font-bold text-foreground">{adjustPreviewNewDue.toFixed(3)} BHD</span>
					</div>
					<div>
						<span class="text-[10px] text-muted-foreground block">New Balance Left</span>
						<span class="font-mono font-bold text-amber-600">{adjustPreviewBalanceLeft.toFixed(3)} BHD</span>
					</div>
				</div>

				<div class="flex justify-end gap-2 pt-3 border-t border-border">
					<Button variant="outline" class="rounded-xl h-9 px-4" onclick={() => (showAdjustModal = false)} disabled={savingAdjust}>Cancel</Button>
					<Button type="submit" class="rounded-xl h-9 px-4" disabled={savingAdjust}>
						{savingAdjust ? 'Applying...' : 'Apply Adjustment'}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Pay / Settle Liability Modal -->
{#if showPayModal && activeItem}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs">
		<div class="w-full max-w-lg bg-card border border-border rounded-2xl p-6 shadow-lg space-y-4 text-xs">
			<div class="flex items-center justify-between border-b border-border pb-3">
				<div>
					<h2 class="text-sm font-bold text-foreground">Record Liability Payment — {activeItem.partyName}</h2>
					<p class="text-[11px] text-muted-foreground">Creates an outgoing payout under the Liability bucket</p>
				</div>
				<button type="button" onclick={() => (showPayModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleSavePay} class="space-y-3.5">
				<div class="grid grid-cols-3 gap-2 p-3 rounded-xl bg-muted/40 border border-border text-center">
					<div>
						<span class="text-[10px] text-muted-foreground block">Balance Left</span>
						<span class="font-mono font-bold text-foreground"><MoneyDisplay amount={activeItem.balanceLeft} /></span>
					</div>
					<div>
						<span class="text-[10px] text-muted-foreground block">This Payment</span>
						<span class="font-mono font-bold text-rose-600">-{payNumeric.toFixed(3)} BHD</span>
					</div>
					<div>
						<span class="text-[10px] text-muted-foreground block">Remaining After</span>
						<span class="font-mono font-bold {exceedsRemaining ? 'text-rose-600' : 'text-emerald-600'}">{balanceLeftAfterPay.toFixed(3)} BHD</span>
					</div>
				</div>

				{#if exceedsRemaining}
					<div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 flex items-start gap-2">
						<AlertTriangle class="h-4 w-4 shrink-0 mt-0.5" />
						<span>Amount exceeds current Balance Left ({activeItem.balanceLeft.toFixed(3)} BHD). Adjust the Due Amount first if more is owed.</span>
					</div>
				{/if}

				<div class="grid grid-cols-2 gap-3">
					<div class="space-y-1">
						<label for="payAmt" class="font-semibold text-muted-foreground">Payment Amount (BHD) *</label>
						<input id="payAmt" type="number" step="0.001" min="0.001" required bind:value={payAmount} class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
					</div>
					<div class="space-y-1">
						<label for="payDt" class="font-semibold text-muted-foreground">Payment Date *</label>
						<input id="payDt" type="date" required bind:value={payDate} class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
					</div>
				</div>

				<div class="space-y-1.5">
					<span class="font-semibold text-muted-foreground block">Pay From *</span>
					<div class="grid grid-cols-3 gap-2">
						<button type="button" onclick={() => (payMethod = 'bank_transfer')} class="h-9 rounded-xl border text-xs font-semibold cursor-pointer {payMethod === 'bank_transfer' ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}">Bank Transfer</button>
						<button type="button" onclick={() => (payMethod = 'bank')} class="h-9 rounded-xl border text-xs font-semibold cursor-pointer {payMethod === 'bank' ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}">Bank / Card</button>
						<button type="button" onclick={() => (payMethod = 'cash')} class="h-9 rounded-xl border text-xs font-semibold cursor-pointer {payMethod === 'cash' ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'}">Cash Account</button>
					</div>
				</div>

				{#if payMethod === 'cash'}
					<div class="space-y-1">
						<label for="payCash" class="font-semibold text-muted-foreground flex items-center gap-1"><Coins class="h-3.5 w-3.5" /> Source Cash Account *</label>
						<select id="payCash" bind:value={payAccountId} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
							{#each cashAccounts as acc}
								<option value={String(acc.id)}>{acc.name} — {acc.currentBalance.toFixed(3)} BHD</option>
							{/each}
						</select>
					</div>
				{:else}
					<div class="space-y-1">
						<label for="payBank" class="font-semibold text-muted-foreground flex items-center gap-1"><Landmark class="h-3.5 w-3.5" /> Source Bank Account *</label>
						<select id="payBank" bind:value={payBankId} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
							{#each banks as b}
								<option value={String(b.id)}>{b.bankName} ({b.accountNumber}) — {b.currentBalance.toFixed(3)} BHD</option>
							{/each}
						</select>
					</div>
				{/if}

				<div class="space-y-1">
					<label for="payDesc" class="font-semibold text-muted-foreground">Description *</label>
					<input id="payDesc" type="text" required bind:value={payDesc} class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
				</div>

				<div class="space-y-1">
					<label for="payNotes" class="font-semibold text-muted-foreground">Reference / Notes (Optional)</label>
					<input id="payNotes" type="text" bind:value={payNotes} placeholder="Cheque #, transfer ref, installment month..." class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
				</div>

				<div class="flex justify-end gap-2 pt-3 border-t border-border">
					<Button variant="outline" class="rounded-xl h-9 px-4" onclick={() => (showPayModal = false)} disabled={savingPay}>Cancel</Button>
					<Button type="submit" class="rounded-xl h-9 px-4" disabled={savingPay || exceedsRemaining}>
						{#if savingPay}
							Submitting...
						{:else if hasRole('master_accountant')}
							<CheckCircle2 class="h-3.5 w-3.5 mr-1" /> Pay & Approve
						{:else}
							Submit for Approval
						{/if}
					</Button>
				</div>
			</form>
		</div>
	</div>
{/if}
{/if}

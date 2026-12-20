<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { IS_DEV } from '$lib/config';
	import OutstandingPayablesComingSoon from '$features/outstanding-payables/OutstandingPayablesComingSoon.svelte';
	import {
		getOutstandingPayableDetail,
		adjustOutstandingPayableDue
	} from '$features/outstanding-payables/api';
	import type {
		DueAdjustmentMode,
		OutstandingPayableDetail
	} from '$features/outstanding-payables/types';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import FinancialStatusBadge from '$lib/components/financial/FinancialStatusBadge.svelte';
	import { Button } from '$lib/components/ui/button';
	import { toast } from '$lib/stores/toast';
	import { formatDateOnly, formatDateTime } from '$lib/formatters/date';
	import { ArrowLeft, CreditCard, SlidersHorizontal, ExternalLink, Calendar, X } from 'lucide-svelte';

	const headerId = $derived(Number($page.params.id));
	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let detail = $state<OutstandingPayableDetail | null>(null);
	let activeTab = $state<'payments' | 'adjustments'>('payments');

	// Adjust modal
	let showAdjustModal = $state(false);
	let adjustMode = $state<DueAdjustmentMode>('increase');
	let adjustAmount = $state('');
	let adjustReason = $state('');
	let savingAdjust = $state(false);

	let abortController: AbortController | null = null;

	async function loadDetail() {
		if (!headerId) return;
		if (abortController) abortController.abort();
		abortController = new AbortController();
		loading = true;
		errorMsg = null;
		try {
			detail = await getOutstandingPayableDetail(headerId, abortController.signal);
		} catch (err: any) {
			if (err?.name === 'AbortError') return;
			errorMsg = err?.message || 'Failed to load payable statement.';
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		if (!IS_DEV) {
			loading = false;
			return;
		}
		loadDetail();
		return () => abortController?.abort();
	});

	async function handleAdjustSubmit(e: Event) {
		e.preventDefault();
		if (!detail) return;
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
			toast.error('Reason is required.');
			return;
		}
		savingAdjust = true;
		try {
			await adjustOutstandingPayableDue(detail.payable.expenseHeaderId, {
				adjustmentMode: adjustMode,
				amount: amt,
				reason: adjustReason.trim()
			});
			toast.success('Due amount updated.');
			showAdjustModal = false;
			await loadDetail();
		} catch (err: any) {
			toast.error(err?.message || 'Failed to adjust due.');
		} finally {
			savingAdjust = false;
		}
	}
</script>

<svelte:head>
	<title>{detail ? `${detail.payable.partyName} — Outstanding Payable` : 'Outstanding Payable'}</title>
</svelte:head>

{#if !IS_DEV}
	<OutstandingPayablesComingSoon />
{:else}
<div class="space-y-6">
	<div>
		<button
			type="button"
			onclick={() => goto('/outstanding-payables')}
			class="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer mb-2"
		>
			<ArrowLeft class="h-3.5 w-3.5" /> Back to Outstanding Payables
		</button>

		{#if detail}
			<div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
				<div class="min-w-0 flex-1">
					<h1 class="text-xl font-bold text-foreground flex items-center gap-2">
						<CreditCard class="h-5 w-5 text-amber-500 shrink-0" />
						<span>{detail.payable.partyName}</span>
						<span class="px-2 py-0.5 rounded-md bg-muted text-foreground text-xs font-semibold">{detail.payable.payableType}</span>
					</h1>
					<p class="text-xs text-muted-foreground mt-0.5">
						Liability Bucket Header #{detail.payable.expenseHeaderId}
						{#if detail.payable.nextDueDate}
							• Next Due: <strong>{formatDateOnly(detail.payable.nextDueDate)}</strong>
						{/if}
						{#if detail.payable.installmentAmount}
							• Installment: <strong><MoneyDisplay amount={detail.payable.installmentAmount} /> ({detail.payable.frequency})</strong>
						{/if}
					</p>
				</div>

				<div class="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
					<Button
						variant="outline"
						class="rounded-xl text-xs h-9 cursor-pointer whitespace-nowrap"
						onclick={() => {
							adjustMode = 'increase';
							adjustAmount = '';
							adjustReason = '';
							showAdjustModal = true;
						}}
					>
						<SlidersHorizontal class="h-3.5 w-3.5 mr-1.5 shrink-0" /> Adjust Due
					</Button>
					<Button
						class="rounded-xl text-xs h-9 cursor-pointer whitespace-nowrap"
						onclick={() => goto(`/payments/new?categoryId=${detail?.payable.expenseHeaderId}`)}
					>
						Log Payment in Treasury
					</Button>
				</div>
			</div>
		{/if}
	</div>

	{#if loading}
		<div class="py-16 flex justify-center"><Spinner /></div>
	{:else if errorMsg}
		<ErrorState message={errorMsg} retryAction={loadDetail} />
	{:else if detail}
		<div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
			<div class="bg-card border border-border rounded-2xl p-4 space-y-1">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Due</span>
				<div class="text-lg font-bold text-foreground"><MoneyDisplay amount={detail.payable.totalDueAmount} /></div>
			</div>
			<div class="bg-card border border-border rounded-2xl p-4 space-y-1">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Paid</span>
				<div class="text-lg font-bold text-emerald-600"><MoneyDisplay amount={detail.payable.totalPaidAmount} /></div>
				{#if detail.payable.openingPaidAmount > 0}
					<div class="text-[10px] text-muted-foreground">
						Includes <MoneyDisplay amount={detail.payable.openingPaidAmount} /> opening paid
					</div>
				{/if}
			</div>
			<div class="bg-card border border-border rounded-2xl p-4 space-y-1">
				<span class="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Pending Approval</span>
				<div class="text-lg font-bold text-sky-600"><MoneyDisplay amount={detail.payable.pendingAmount} /></div>
			</div>
			<div class="bg-amber-500/5 border border-amber-500/30 rounded-2xl p-4 space-y-1">
				<span class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Balance Left</span>
				<div class="text-lg font-bold text-amber-700 dark:text-amber-300"><MoneyDisplay amount={detail.payable.balanceLeft} /></div>
			</div>
		</div>

		<!-- Tabs -->
		<div class="flex items-center gap-2 p-1 bg-card border border-border rounded-xl w-fit">
			<button
				type="button"
				onclick={() => (activeTab = 'payments')}
				class="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer {activeTab === 'payments' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}"
			>
				Payments ({detail.payments.length})
			</button>
			<button
				type="button"
				onclick={() => (activeTab = 'adjustments')}
				class="px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer {activeTab === 'adjustments' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}"
			>
				Due Adjustments ({detail.adjustments.length})
			</button>
		</div>

		{#if activeTab === 'payments'}
			<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
				<div class="overflow-x-auto">
					<table class="w-full text-left border-collapse text-xs">
						<thead>
							<tr class="bg-muted/30 border-b border-border text-muted-foreground font-semibold">
								<th class="p-4">Payment #</th>
								<th class="p-4">Date</th>
								<th class="p-4">Description / Notes</th>
								<th class="p-4">Source Account</th>
								<th class="p-4 text-right">Amount</th>
								<th class="p-4 text-center">Status</th>
								<th class="p-4 text-right">View</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-border/60">
							{#if detail.payments.length === 0}
								<tr>
									<td colspan="7" class="p-8 text-center text-muted-foreground">No payments logged yet under this Liability header.</td>
								</tr>
							{:else}
								{#each detail.payments as p}
									<tr class="hover:bg-muted/10">
										<td class="p-4 font-mono font-bold text-foreground">{p.expenseNumber}</td>
										<td class="p-4 text-muted-foreground flex items-center gap-1"><Calendar class="h-3 w-3" /> {formatDateOnly(p.expenseDate)}</td>
										<td class="p-4">
											<div class="font-medium text-foreground">{p.description}</div>
											{#if p.notes}<div class="text-[11px] text-muted-foreground">{p.notes}</div>{/if}
										</td>
										<td class="p-4 text-muted-foreground">{p.sourceBankName || p.sourceAccountName || p.paymentMethod}</td>
										<td class="p-4 text-right font-mono font-bold text-foreground"><MoneyDisplay amount={p.amount} /></td>
										<td class="p-4 text-center"><FinancialStatusBadge status={p.status} /></td>
										<td class="p-4 text-right">
											<Button variant="ghost" class="h-7 px-2 rounded-lg cursor-pointer" onclick={() => goto(`/payments/${p.expenseId}`)}>
												<ExternalLink class="h-3.5 w-3.5" />
											</Button>
										</td>
									</tr>
								{/each}
							{/if}
						</tbody>
					</table>
				</div>
			</div>
		{:else}
			<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
				<div class="overflow-x-auto">
					<table class="w-full text-left border-collapse text-xs">
						<thead>
							<tr class="bg-muted/30 border-b border-border text-muted-foreground font-semibold">
								<th class="p-4">Date</th>
								<th class="p-4">Type</th>
								<th class="p-4 text-right">Previous Due</th>
								<th class="p-4 text-right">Change</th>
								<th class="p-4 text-right">New Due</th>
								<th class="p-4">Reason</th>
								<th class="p-4">By</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-border/60">
							{#if detail.adjustments.length === 0}
								<tr>
									<td colspan="7" class="p-8 text-center text-muted-foreground">No due amount adjustments recorded yet.</td>
								</tr>
							{:else}
								{#each detail.adjustments as a}
									<tr class="hover:bg-muted/10">
										<td class="p-4 text-muted-foreground">{formatDateTime(a.createdAt)}</td>
										<td class="p-4 font-semibold text-foreground">{a.adjustmentType}</td>
										<td class="p-4 text-right font-mono"><MoneyDisplay amount={a.previousDueAmount} /></td>
										<td class="p-4 text-right font-mono font-bold {a.deltaAmount >= 0 ? 'text-amber-600' : 'text-emerald-600'}">
											{a.deltaAmount >= 0 ? '+' : ''}{a.deltaAmount.toFixed(3)} BHD
										</td>
										<td class="p-4 text-right font-mono font-bold"><MoneyDisplay amount={a.newDueAmount} /></td>
										<td class="p-4 text-muted-foreground">{a.reason}</td>
										<td class="p-4 text-muted-foreground">{a.createdByName}</td>
									</tr>
								{/each}
							{/if}
						</tbody>
					</table>
				</div>
			</div>
		{/if}
	{/if}
</div>

{#if showAdjustModal && detail}
	<div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs">
		<div class="w-full max-w-md bg-card border border-border rounded-2xl p-6 shadow-lg space-y-4 text-xs">
			<div class="flex items-center justify-between border-b border-border pb-3">
				<h2 class="text-sm font-bold text-foreground">Adjust Due — {detail.payable.partyName}</h2>
				<button type="button" onclick={() => (showAdjustModal = false)} class="text-muted-foreground hover:text-foreground">
					<X class="h-4 w-4" />
				</button>
			</div>

			<form onsubmit={handleAdjustSubmit} class="space-y-3.5">
				<div class="space-y-1">
					<label for="detAdjMode" class="font-semibold text-muted-foreground">Adjustment Type</label>
					<select id="detAdjMode" bind:value={adjustMode} class="h-9 w-full bg-background border border-border rounded-xl px-2.5 text-xs">
						<option value="increase">Increase Due (+ Add New Obligation / Fee)</option>
						<option value="decrease">Decrease Due (- Waiver / Rebate)</option>
						<option value="set_balance_left">Set Exact Balance Left to Pay</option>
						<option value="set_due">Overwrite Total Due Amount</option>
					</select>
				</div>
				<div class="space-y-1">
					<label for="detAdjAmt" class="font-semibold text-muted-foreground">Amount (BHD) *</label>
					<input id="detAdjAmt" type="number" step="0.001" min="0" required bind:value={adjustAmount} class="h-9 w-full bg-background border border-border rounded-xl px-3 font-mono text-xs" />
				</div>
				<div class="space-y-1">
					<label for="detAdjReason" class="font-semibold text-muted-foreground">Reason *</label>
					<input id="detAdjReason" type="text" required bind:value={adjustReason} class="h-9 w-full bg-background border border-border rounded-xl px-3 text-xs" />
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
{/if}

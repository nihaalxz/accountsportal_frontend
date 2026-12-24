<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import { getOutstandingPayableDetail } from '$features/outstanding-payables/api';
	import type { OutstandingPayableDetail } from '$features/outstanding-payables/types';
	import MoneyDisplay from '$lib/components/MoneyDisplay.svelte';
	import Spinner from '$lib/components/Spinner.svelte';
	import ErrorState from '$lib/components/ErrorState.svelte';
	import FinancialStatusBadge from '$lib/components/financial/FinancialStatusBadge.svelte';
	import { Button } from '$lib/components/ui/button';
	import { formatDateOnly } from '$lib/formatters/date';
	import { ArrowLeft, CreditCard, ExternalLink, Calendar } from 'lucide-svelte';

	const headerId = $derived(Number($page.params.id));
	let loading = $state(true);
	let errorMsg = $state<string | null>(null);
	let detail = $state<OutstandingPayableDetail | null>(null);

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
		loadDetail();
		return () => abortController?.abort();
	});
</script>

<svelte:head>
	<title>{detail ? `${detail.payable.partyName} — Outstanding Payable` : 'Outstanding Payable'}</title>
</svelte:head>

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

		<!-- Payments Table -->
		<div class="bg-card border border-border rounded-2xl overflow-hidden shadow-xs">
			<div class="px-4 py-3 border-b border-border bg-muted/20 flex items-center justify-between">
				<h2 class="text-xs font-bold uppercase tracking-wider text-foreground">
					Payments ({detail.payments.length})
				</h2>
			</div>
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
	{/if}
</div>
